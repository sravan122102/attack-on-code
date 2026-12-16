import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

export const JUDGE_VERSION = '2.0.0';

export const VERDICTS = {
  ACCEPTED: 'ACCEPTED',
  WRONG_ANSWER: 'WRONG_ANSWER',
  TIME_LIMIT_EXCEEDED: 'TIME_LIMIT_EXCEEDED',
  MEMORY_LIMIT_EXCEEDED: 'MEMORY_LIMIT_EXCEEDED',
  RUNTIME_ERROR: 'RUNTIME_ERROR',
  COMPILE_ERROR: 'COMPILE_ERROR',
  OUTPUT_LIMIT_EXCEEDED: 'OUTPUT_LIMIT_EXCEEDED',
  RESTRICTED_OPERATION: 'RESTRICTED_OPERATION',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
};

export const ALL_VERDICTS = Object.values(VERDICTS);

const globalStore = globalThis;

function probeVersion(binPath, args = ['--version']) {
  try {
    if (!fs.existsSync(binPath)) return { installed: false, version: null };
    const res = spawnSync(binPath, args, {
      timeout: 2500,
      encoding: 'utf8',
      shell: false,
      env: { PATH: '/usr/local/bin:/usr/bin:/bin' },
    });
    if (res.error || res.status !== 0) return { installed: false, version: null };
    const firstLine = `${res.stdout || ''}\n${res.stderr || ''}`
      .split('\n')
      .map((l) => l.trim())
      .find(Boolean);
    return { installed: true, version: firstLine || 'verified' };
  } catch {
    return { installed: false, version: null };
  }
}

export function detectJudgeCapabilities(forceRefresh = false) {
  if (!forceRefresh && globalStore._aocJudgeCapabilities) {
    return globalStore._aocJudgeCapabilities;
  }

  const pyProbe = probeVersion('/usr/bin/python3', ['--version']);
  const gppProbe = probeVersion('/usr/bin/g++', ['--version']);
  const gccProbe = probeVersion('/usr/bin/gcc', ['--version']);
  const nodeBin =
    process.execPath && fs.existsSync(process.execPath)
      ? process.execPath
      : fs.existsSync('/usr/local/bin/node')
      ? '/usr/local/bin/node'
      : 'node';
  const nodeProbe = probeVersion(nodeBin, ['--version']);
  const javacProbe = probeVersion('/usr/bin/javac', ['-version']);

  const hasPrlimit = fs.existsSync('/usr/bin/prlimit');
  const hasSetpriv = fs.existsSync('/usr/bin/setpriv');
  const hasUnshare = fs.existsSync('/usr/bin/unshare');

  let netNsIsolation = false;
  if (hasUnshare) {
    const netCheck = spawnSync('/usr/bin/unshare', ['-n', '/bin/true'], {
      timeout: 2000,
      shell: false,
    });
    netNsIsolation = netCheck.status === 0;
  }

  let privilegeDrop = false;
  if (hasSetpriv) {
    const privCheck = spawnSync(
      '/usr/bin/setpriv',
      ['--reuid=65534', '--regid=65534', '--clear-groups', '--no-new-privs', '/bin/true'],
      { timeout: 2000, shell: false }
    );
    privilegeDrop = privCheck.status === 0;
  }

  const languages = [
    {
      id: 'python',
      label: 'Python 3',
      shortLabel: 'Python 3.11',
      compilerId: 'python3',
      version: pyProbe.version || 'Python 3.11',
      binPath: '/usr/bin/python3',
      flags: ['-I'],
      installed: pyProbe.installed,
    },
    {
      id: 'cpp',
      aliases: ['cpp20'],
      label: 'C++ 20',
      shortLabel: 'C++20',
      compilerId: 'g++',
      version: gppProbe.version || 'g++ 12.2',
      binPath: '/usr/bin/g++',
      flags: ['-std=c++20', '-O2'],
      installed: gppProbe.installed,
    },
    {
      id: 'cpp17',
      label: 'C++ 17',
      shortLabel: 'C++17',
      compilerId: 'g++',
      version: gppProbe.version || 'g++ 12.2',
      binPath: '/usr/bin/g++',
      flags: ['-std=c++17', '-O2'],
      installed: gppProbe.installed,
    },
    {
      id: 'cpp23',
      label: 'C++ 23',
      shortLabel: 'C++23',
      compilerId: 'g++',
      version: gppProbe.version || 'g++ 12.2',
      binPath: '/usr/bin/g++',
      flags: ['-std=c++23', '-O2'],
      installed: gppProbe.installed,
    },
    {
      id: 'c',
      label: 'C 17',
      shortLabel: 'C17',
      compilerId: 'gcc',
      version: gccProbe.version || 'gcc 12.2',
      binPath: '/usr/bin/gcc',
      flags: ['-std=c17', '-O2'],
      installed: gccProbe.installed,
    },
    {
      id: 'javascript',
      label: 'JavaScript',
      shortLabel: 'Node 22',
      compilerId: 'node',
      version: nodeProbe.version ? `Node.js ${nodeProbe.version}` : 'Node.js 22',
      binPath: nodeBin,
      flags: ['--permission'],
      installed: nodeProbe.installed,
    },
  ];

  const caps = {
    judgeVersion: JUDGE_VERSION,
    verifiedLanguages: languages.filter((l) => l.installed),
    unavailableLanguages: javacProbe.installed
      ? []
      : [
          {
            id: 'java',
            label: 'Java 21',
            reason: 'JDK (javac/java) is not installed on this runtime image.',
          },
        ],
    sandbox: {
      hasPrlimit,
      netNsIsolation,
      privilegeDrop,
      nodeFsPermission: nodeProbe.installed,
      rusageTelemetry: gppProbe.installed || gccProbe.installed,
    },
  };

  globalStore._aocJudgeCapabilities = caps;
  return caps;
}

export function resolveLanguageSpec(rawLanguage) {
  const normalized = String(rawLanguage || '').trim().toLowerCase();
  const mapped = normalized === 'cpp20' ? 'cpp' : normalized === 'js' ? 'javascript' : normalized;
  const caps = detectJudgeCapabilities();
  const spec = caps.verifiedLanguages.find((l) => l.id === mapped);
  return {
    normalized: mapped,
    spec: spec || null,
    capabilities: caps,
  };
}

export function isSupportedRuntimeLanguage(rawLanguage) {
  return Boolean(resolveLanguageSpec(rawLanguage).spec);
}
