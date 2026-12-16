import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { detectJudgeCapabilities } from './languages.js';

const SANDBOX_ROOT = path.join(os.tmpdir(), 'aoc-judge-submissions');
const CACHE_ROOT = path.join(os.tmpdir(), 'aoc-judge-cache');
const BIN_CACHE_DIR = path.join(CACHE_ROOT, 'bins');
const SUPERVISOR_BIN = path.join(CACHE_ROOT, 'aoc_rusage_wrap_v2');

const NOBODY_UID = 65534;
const NOBODY_GID = 65534;

function ensureDir(dirPath, mode = 0o755) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true, mode });
  }
  try {
    fs.chmodSync(dirPath, mode);
  } catch {
    // ignore if non-owner
  }
}

export function getBinCacheDir() {
  ensureDir(CACHE_ROOT, 0o711);
  ensureDir(BIN_CACHE_DIR, 0o711);
  return BIN_CACHE_DIR;
}

export function resolveSafeSandboxPath(workDir, filename) {
  const safeBase = path.resolve(workDir);
  const resolved = path.resolve(safeBase, filename);
  if (resolved !== safeBase && !resolved.startsWith(safeBase + path.sep)) {
    throw new Error('Sandbox path confinement violation.');
  }
  return resolved;
}

export function createIsolatedWorkspace() {
  ensureDir(SANDBOX_ROOT, 0o711);
  const rand = crypto.randomBytes(16).toString('hex');
  const workDir = path.join(SANDBOX_ROOT, `sub_${rand}`);
  fs.mkdirSync(workDir, { mode: 0o700 });
  try {
    fs.chownSync(workDir, NOBODY_UID, NOBODY_GID);
  } catch {
    // fallback if non-root
  }
  return {
    workDir,
    cleanup() {
      try {
        fs.rmSync(workDir, { recursive: true, force: true });
      } catch {
        // ignore cleanup error
      }
    },
  };
}

export function cleanupStaleWorkspaces(maxAgeMs = 15 * 60 * 1000) {
  let removed = 0;
  try {
    if (!fs.existsSync(SANDBOX_ROOT)) return 0;
    const cutoff = Date.now() - maxAgeMs;
    for (const entry of fs.readdirSync(SANDBOX_ROOT)) {
      if (!entry.startsWith('sub_')) continue;
      const fullPath = path.join(SANDBOX_ROOT, entry);
      try {
        const stat = fs.statSync(fullPath);
        if (stat.mtimeMs < cutoff) {
          fs.rmSync(fullPath, { recursive: true, force: true });
          removed += 1;
        }
      } catch {
        // ignore per-entry error
      }
    }
  } catch {
    // ignore root read error
  }
  return removed;
}

export function makeFileReadableBySandbox(filePath, executable = false) {
  try {
    fs.chownSync(filePath, NOBODY_UID, NOBODY_GID);
  } catch {
    // ignore
  }
  try {
    fs.chmodSync(filePath, executable ? 0o755 : 0o644);
  } catch {
    // ignore
  }
}

const SUPERVISOR_C_SOURCE = `
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/resource.h>
#include <sys/time.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

static long long monotonic_ns(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (long long)ts.tv_sec * 1000000000LL + ts.tv_nsec;
}

static void apply_limit(int resource, rlim_t soft_val, rlim_t hard_val) {
    struct rlimit rl;
    rl.rlim_cur = soft_val;
    rl.rlim_max = hard_val;
    setrlimit(resource, &rl);
}

int main(int argc, char **argv) {
    if (argc < 8) {
        fprintf(stderr, "Usage: wrap <timeout_ms> <cpu_sec> <as_bytes> <fsize_bytes> <nproc> <max_out_bytes> <cmd> [args...]\\n");
        return 125;
    }

    long timeout_ms = atol(argv[1]);
    long cpu_sec = atol(argv[2]);
    unsigned long long as_bytes = strtoull(argv[3], NULL, 10);
    unsigned long long fsize_bytes = strtoull(argv[4], NULL, 10);
    long nproc_lim = atol(argv[5]);
    long max_out_bytes = atol(argv[6]);
    char **cmd_argv = &argv[7];

    int out_pipe[2], err_pipe[2];
    if (pipe(out_pipe) != 0 || pipe(err_pipe) != 0) {
        return 125;
    }

    long long t_start = monotonic_ns();
    pid_t child = fork();
    if (child < 0) {
        return 125;
    }

    if (child == 0) {
        setpgid(0, 0);
        dup2(out_pipe[1], STDOUT_FILENO);
        dup2(err_pipe[1], STDERR_FILENO);
        close(out_pipe[0]);
        close(out_pipe[1]);
        close(err_pipe[0]);
        close(err_pipe[1]);

        if (cpu_sec > 0) apply_limit(RLIMIT_CPU, (rlim_t)cpu_sec, (rlim_t)cpu_sec);
        if (as_bytes > 0) apply_limit(RLIMIT_AS, (rlim_t)as_bytes, (rlim_t)as_bytes);
        if (fsize_bytes > 0) apply_limit(RLIMIT_FSIZE, (rlim_t)fsize_bytes, (rlim_t)fsize_bytes);
        if (nproc_lim > 0) apply_limit(RLIMIT_NPROC, (rlim_t)nproc_lim, (rlim_t)nproc_lim);
        apply_limit(RLIMIT_NOFILE, 64, 64);
        apply_limit(RLIMIT_CORE, 0, 0);

        execvp(cmd_argv[0], cmd_argv);
        _exit(errno == EACCES || errno == EPERM ? 126 : 127);
    }

    setpgid(child, child);
    close(out_pipe[1]);
    close(err_pipe[1]);

    fcntl(out_pipe[0], F_SETFL, O_NONBLOCK);
    fcntl(err_pipe[0], F_SETFL, O_NONBLOCK);

    int status = 0;
    int child_done = 0;
    int timed_out = 0;
    int out_exceeded = 0;
    long total_out_bytes = 0;
    struct rusage ru;
    memset(&ru, 0, sizeof(ru));

    char buf[8192];
    while (1) {
        ssize_t n;
        while ((n = read(out_pipe[0], buf, sizeof(buf))) > 0) {
            total_out_bytes += n;
            if (max_out_bytes > 0 && total_out_bytes > max_out_bytes) {
                out_exceeded = 1;
                kill(-child, SIGKILL);
                break;
            }
            fwrite(buf, 1, (size_t)n, stdout);
        }
        while ((n = read(err_pipe[0], buf, sizeof(buf))) > 0) {
            total_out_bytes += n;
            if (max_out_bytes > 0 && total_out_bytes > max_out_bytes) {
                out_exceeded = 1;
                kill(-child, SIGKILL);
                break;
            }
            fwrite(buf, 1, (size_t)n, stderr);
        }

        if (!child_done) {
            pid_t w = wait4(child, &status, WNOHANG, &ru);
            if (w == child) {
                child_done = 1;
            } else if (w < 0 && errno != EINTR) {
                child_done = 1;
            }
        }

        long long elapsed_ms = (monotonic_ns() - t_start) / 1000000LL;
        if (!child_done && timeout_ms > 0 && elapsed_ms >= timeout_ms) {
            timed_out = 1;
            kill(-child, SIGKILL);
            wait4(child, &status, 0, &ru);
            child_done = 1;
        }

        if (child_done) {
            while ((n = read(out_pipe[0], buf, sizeof(buf))) > 0) {
                if (!out_exceeded) fwrite(buf, 1, (size_t)n, stdout);
            }
            while ((n = read(err_pipe[0], buf, sizeof(buf))) > 0) {
                if (!out_exceeded) fwrite(buf, 1, (size_t)n, stderr);
            }
            break;
        }

        struct timespec sl = {0, 2000000};
        nanosleep(&sl, NULL);
    }

    close(out_pipe[0]);
    close(err_pipe[0]);
    fflush(stdout);
    fflush(stderr);

    long long wall_ms = (monotonic_ns() - t_start) / 1000000LL;
    long long cpu_ms = ((long long)ru.ru_utime.tv_sec * 1000LL + ru.ru_utime.tv_usec / 1000LL) +
                       ((long long)ru.ru_stime.tv_sec * 1000LL + ru.ru_stime.tv_usec / 1000LL);
    long max_rss_kb = ru.ru_maxrss;
    int exit_code = WIFEXITED(status) ? WEXITSTATUS(status) : -1;
    int term_sig = WIFSIGNALED(status) ? WTERMSIG(status) : 0;

    if (fcntl(3, F_GETFD) != -1) {
        dprintf(3, "{\\"exitCode\\":%d,\\"signal\\":%d,\\"wallMs\\":%lld,\\"cpuMs\\":%lld,\\"maxRssKb\\":%ld,\\"timedOut\\":%s,\\"outputExceeded\\":%s}\\n",
                exit_code, term_sig, wall_ms, cpu_ms, max_rss_kb,
                timed_out ? "true" : "false",
                out_exceeded ? "true" : "false");
    }
    return 0;
}
`;

export function ensureSupervisorBinary() {
  getBinCacheDir();
  if (fs.existsSync(SUPERVISOR_BIN)) {
    return SUPERVISOR_BIN;
  }
  const srcPath = path.join(CACHE_ROOT, 'aoc_rusage_wrap.c');
  fs.writeFileSync(srcPath, SUPERVISOR_C_SOURCE, 'utf8');
  const compile = spawnSync('/usr/bin/gcc', ['-O2', '-Wall', srcPath, '-o', SUPERVISOR_BIN], {
    timeout: 8000,
    encoding: 'utf8',
    shell: false,
    env: { PATH: '/usr/bin:/bin' },
  });
  if (compile.status !== 0 || !fs.existsSync(SUPERVISOR_BIN)) {
    throw new Error(`Supervisor compilation failed: ${compile.stderr || 'gcc error'}`);
  }
  try {
    fs.chmodSync(SUPERVISOR_BIN, 0o755);
  } catch {
    // ignore
  }
  return SUPERVISOR_BIN;
}

export function runSandboxedProcess({
  workDir,
  command,
  args = [],
  stdinData = '',
  timeLimitMs = 1000,
  memoryLimitMb = 256,
  outputLimitKb = 256,
  applyAsLimit = true,
  nprocLimit = 64,
  extraEnv = {},
}) {
  const caps = detectJudgeCapabilities();
  const supervisor = ensureSupervisorBinary();

  const safeWallMs = Math.min(10000, Math.max(400, Math.round(timeLimitMs) + 350));
  const safeCpuSec = Math.max(1, Math.ceil((Math.round(timeLimitMs) + 500) / 1000));
  const safeAsBytes = applyAsLimit ? Math.max(128, Math.round(memoryLimitMb) + 96) * 1024 * 1024 : 0;
  const safeFsizeBytes = 2 * 1024 * 1024;
  const maxOutBytes = Math.max(32, Math.round(outputLimitKb)) * 1024;

  const supervisorArgs = [
    String(safeWallMs),
    String(safeCpuSec),
    String(safeAsBytes),
    String(safeFsizeBytes),
    String(nprocLimit),
    String(maxOutBytes),
    command,
    ...args,
  ];

  let outerBin = supervisor;
  let outerArgs = supervisorArgs;

  if (caps.sandbox.privilegeDrop) {
    outerArgs = [
      '--reuid=65534',
      '--regid=65534',
      '--clear-groups',
      '--no-new-privs',
      supervisor,
      ...supervisorArgs,
    ];
    outerBin = '/usr/bin/setpriv';
  }

  if (caps.sandbox.netNsIsolation) {
    outerArgs = ['-n', outerBin, ...outerArgs];
    outerBin = '/usr/bin/unshare';
  }

  const sanitizedEnv = {
    PATH: '/usr/local/bin:/usr/bin:/bin',
    HOME: workDir,
    TMPDIR: workDir,
    LANG: 'C.UTF-8',
    ...extraEnv,
  };

  const res = spawnSync(outerBin, outerArgs, {
    cwd: workDir,
    input: stdinData,
    timeout: safeWallMs + 1500,
    maxBuffer: Math.max(256 * 1024, maxOutBytes + 64 * 1024),
    encoding: 'utf8',
    shell: false,
    env: sanitizedEnv,
    stdio: ['pipe', 'pipe', 'pipe', 'pipe'],
  });

  if (res.error && res.error.code === 'ETIMEDOUT') {
    return {
      ok: true,
      timedOut: true,
      outputExceeded: false,
      exitCode: -1,
      signal: 9,
      wallMs: timeLimitMs,
      cpuMs: timeLimitMs,
      maxRssKb: 0,
      stdout: res.stdout || '',
      stderr: res.stderr || '',
      infraError: null,
    };
  }

  if (res.error) {
    return {
      ok: false,
      infraError: `Sandbox execution failure: ${res.error.message}`,
      stdout: '',
      stderr: '',
    };
  }

  const metaRaw = Array.isArray(res.output) && res.output[3] ? String(res.output[3]).trim() : '';
  let telemetry = null;
  if (metaRaw) {
    try {
      telemetry = JSON.parse(metaRaw.split('\n')[0]);
    } catch {
      telemetry = null;
    }
  }

  if (!telemetry) {
    return {
      ok: false,
      infraError: `Missing sandbox rusage telemetry (${res.stderr || `exit ${res.status}`})`,
      stdout: res.stdout || '',
      stderr: res.stderr || '',
    };
  }

  return {
    ok: true,
    timedOut: Boolean(telemetry.timedOut) || telemetry.signal === 24 || telemetry.cpuMs > timeLimitMs,
    outputExceeded: Boolean(telemetry.outputExceeded) || telemetry.signal === 25,
    exitCode: telemetry.exitCode,
    signal: telemetry.signal,
    wallMs: Math.max(1, Number(telemetry.wallMs) || 1),
    cpuMs: Math.max(0, Number(telemetry.cpuMs) || 0),
    maxRssKb: Math.max(0, Number(telemetry.maxRssKb) || 0),
    stdout: res.stdout || '',
    stderr: res.stderr || '',
    infraError: null,
  };
}

export function runSandboxedProcessAsync({
  workDir,
  command,
  args = [],
  stdinData = '',
  timeLimitMs = 1000,
  memoryLimitMb = 256,
  outputLimitKb = 256,
  applyAsLimit = true,
  nprocLimit = 64,
  extraEnv = {},
}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };

    try {
      const caps = detectJudgeCapabilities();
      const supervisor = ensureSupervisorBinary();

      const safeWallMs = Math.min(10000, Math.max(400, Math.round(timeLimitMs) + 350));
      const safeCpuSec = Math.max(1, Math.ceil((Math.round(timeLimitMs) + 500) / 1000));
      const safeAsBytes = applyAsLimit ? Math.max(128, Math.round(memoryLimitMb) + 96) * 1024 * 1024 : 0;
      const safeFsizeBytes = 2 * 1024 * 1024;
      const maxOutBytes = Math.max(32, Math.round(outputLimitKb)) * 1024;

      const supervisorArgs = [
        String(safeWallMs),
        String(safeCpuSec),
        String(safeAsBytes),
        String(safeFsizeBytes),
        String(nprocLimit),
        String(maxOutBytes),
        command,
        ...args,
      ];

      let outerBin = supervisor;
      let outerArgs = supervisorArgs;

      if (caps.sandbox.privilegeDrop) {
        outerArgs = [
          '--reuid=65534',
          '--regid=65534',
          '--clear-groups',
          '--no-new-privs',
          supervisor,
          ...supervisorArgs,
        ];
        outerBin = '/usr/bin/setpriv';
      }

      if (caps.sandbox.netNsIsolation) {
        outerArgs = ['-n', outerBin, ...outerArgs];
        outerBin = '/usr/bin/unshare';
      }

      const sanitizedEnv = {
        PATH: '/usr/local/bin:/usr/bin:/bin',
        HOME: workDir,
        TMPDIR: workDir,
        LANG: 'C.UTF-8',
        ...extraEnv,
      };

      const child = spawn(outerBin, outerArgs, {
        cwd: workDir,
        shell: false,
        env: sanitizedEnv,
        stdio: ['pipe', 'pipe', 'pipe', 'pipe'],
      });

      const outChunks = [];
      const errChunks = [];
      const fd3Chunks = [];
      let totalCapBytes = 0;
      const maxCapture = Math.max(256 * 1024, maxOutBytes + 64 * 1024);

      child.stdout.on('data', (chunk) => {
        if (totalCapBytes < maxCapture) {
          outChunks.push(chunk);
          totalCapBytes += chunk.length;
        }
      });
      child.stderr.on('data', (chunk) => {
        if (totalCapBytes < maxCapture) {
          errChunks.push(chunk);
          totalCapBytes += chunk.length;
        }
      });
      if (child.stdio[3]) {
        child.stdio[3].on('data', (chunk) => fd3Chunks.push(chunk));
      }

      if (stdinData) {
        child.stdin.write(stdinData);
      }
      child.stdin.end();

      let killedByOuterTimeout = false;
      const watchdog = setTimeout(() => {
        killedByOuterTimeout = true;
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
      }, safeWallMs + 1500);

      child.on('error', (err) => {
        clearTimeout(watchdog);
        finish({
          ok: false,
          infraError: `Sandbox execution failure: ${err.message}`,
          stdout: '',
          stderr: '',
        });
      });

      child.on('close', (code) => {
        clearTimeout(watchdog);
        const stdout = Buffer.concat(outChunks).toString('utf8');
        const stderr = Buffer.concat(errChunks).toString('utf8');

        if (killedByOuterTimeout) {
          return finish({
            ok: true,
            timedOut: true,
            outputExceeded: false,
            exitCode: -1,
            signal: 9,
            wallMs: timeLimitMs,
            cpuMs: timeLimitMs,
            maxRssKb: 0,
            stdout,
            stderr,
            infraError: null,
          });
        }

        const metaRaw = Buffer.concat(fd3Chunks).toString('utf8').trim();
        let telemetry = null;
        if (metaRaw) {
          try {
            telemetry = JSON.parse(metaRaw.split('\n')[0]);
          } catch {
            telemetry = null;
          }
        }

        if (!telemetry) {
          return finish({
            ok: false,
            infraError: `Missing sandbox rusage telemetry (${stderr || `exit ${code}`})`,
            stdout,
            stderr,
          });
        }

        finish({
          ok: true,
          timedOut: Boolean(telemetry.timedOut) || telemetry.signal === 24 || telemetry.cpuMs > timeLimitMs,
          outputExceeded: Boolean(telemetry.outputExceeded) || telemetry.signal === 25,
          exitCode: telemetry.exitCode,
          signal: telemetry.signal,
          wallMs: Math.max(1, Number(telemetry.wallMs) || 1),
          cpuMs: Math.max(0, Number(telemetry.cpuMs) || 0),
          maxRssKb: Math.max(0, Number(telemetry.maxRssKb) || 0),
          stdout,
          stderr,
          infraError: null,
        });
      });
    } catch (err) {
      finish({
        ok: false,
        infraError: `Async sandbox error: ${err?.message || err}`,
        stdout: '',
        stderr: '',
      });
    }
  });
}
