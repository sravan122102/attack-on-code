import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getBinCacheDir, makeFileReadableBySandbox, resolveSafeSandboxPath } from './sandbox.js';

function makeCodeLineAndCaret(codeLines, lineNum, col) {
  if (lineNum < 1 || lineNum > codeLines.length) return {};
  const src = codeLines[lineNum - 1];
  const caretCol =
    col && col > 0
      ? Math.min(col - 1, Math.max(0, src.length))
      : Math.max(0, src.search(/\S/));
  return {
    codeLine: src,
    caret: ' '.repeat(Math.max(0, caretCol)) + '^',
  };
}

function cleanTempPaths(raw) {
  return String(raw || '')
    .replace(/\/tmp\/aoc-judge-[^/\s]+\/(?:sub_[^/\s]+\/)?/g, '')
    .trim();
}

export function parseGccDiagnostics(stderr, userCode, fileLabel) {
  const codeLines = userCode.split('\n');
  const cleanedRaw = cleanTempPaths(stderr);
  const diagnostics = [];
  const regex = new RegExp(
    `(?:${fileLabel.replace('.', '\\.')}|driver\\.(?:cpp|c)):(\\d+):(?:(\\d+):)?\\s*(fatal error|error|warning):\\s*(.+)`,
    'g'
  );
  let match;
  while ((match = regex.exec(cleanedRaw)) !== null) {
    const rawLine = Number(match[1]);
    const col = match[2] ? Number(match[2]) : undefined;
    const sev = match[3] === 'warning' ? 'warning' : 'error';
    const msg = match[4].trim();
    const userLine =
      rawLine >= 9999
        ? Math.max(1, codeLines.length)
        : Math.min(codeLines.length, Math.max(1, rawLine));
    const snippet = makeCodeLineAndCaret(codeLines, userLine, rawLine >= 9999 ? 1 : col);
    diagnostics.push({
      severity: sev,
      line: userLine,
      column: rawLine >= 9999 ? undefined : col,
      errorType: sev === 'warning' ? 'Compiler Warning' : 'Compile Error',
      message:
        rawLine >= 9999
          ? `Signature or return-type mismatch when invoking your function: ${msg}`
          : msg,
      codeLine: snippet.codeLine,
      caret: snippet.caret,
    });
  }
  if (diagnostics.length === 0 && cleanedRaw.length > 0) {
    diagnostics.push({
      severity: 'error',
      line: 1,
      errorType: 'Compile Error',
      message: cleanedRaw.split('\n')[0],
      codeLine: codeLines[0],
      caret: '^',
    });
  }
  return { diagnostics: diagnostics.slice(0, 8), cleanedRaw };
}

export function parsePythonDiagnostics(stderr, userCode, headerLineOffset = 0) {
  const codeLines = userCode.split('\n');
  const cleanedRaw = cleanTempPaths(stderr).replace(/File "[^"]*Solution\.py"/g, 'File "Solution.py"');
  const diagnostics = [];
  const lineMatches = [...cleanedRaw.matchAll(/File "Solution\.py", line (\d+)/g)];
  const errLineMatch = cleanedRaw
    .split('\n')
    .reverse()
    .find((l) => /^[A-Z]\w*(?:Error|Exception|Warning):/.test(l.trim()));
  const errorType = errLineMatch ? errLineMatch.split(':')[0].trim() : 'Runtime Error';
  const errorMsg = errLineMatch
    ? errLineMatch.slice(errLineMatch.indexOf(':') + 1).trim()
    : cleanedRaw.split('\n').pop() || 'Execution error';
  const stderrLines = cleanedRaw.split('\n');
  const caretLineIdx = stderrLines.findIndex((l) => /^\s*[\^~]+\s*$/.test(l));
  let detectedCol;
  if (caretLineIdx > 0) {
    const caretPos = stderrLines[caretLineIdx].indexOf('^');
    const sourceText = stderrLines[caretLineIdx - 1];
    if (caretPos >= 0) {
      const leadingDiff = Math.max(0, sourceText.length - sourceText.trimStart().length);
      detectedCol = Math.max(1, caretPos - leadingDiff + 1);
    }
  }
  if (lineMatches.length > 0) {
    const lastFrame = lineMatches[lineMatches.length - 1];
    const rawLineNum = Number(lastFrame[1]);
    const adjusted = Math.max(1, Math.min(codeLines.length, rawLineNum - headerLineOffset));
    const origLine = codeLines[adjusted - 1] || '';
    const origLeading = origLine.length - origLine.trimStart().length;
    const finalCol = detectedCol !== undefined ? origLeading + detectedCol : undefined;
    const snippet = makeCodeLineAndCaret(codeLines, adjusted, finalCol);
    diagnostics.push({
      severity: 'error',
      line: adjusted,
      column: finalCol,
      errorType,
      message: `${errorType}: ${errorMsg}`,
      codeLine: snippet.codeLine,
      caret: snippet.caret,
    });
  } else {
    diagnostics.push({
      severity: 'error',
      line: 1,
      errorType,
      message: `${errorType}: ${errorMsg}`,
      codeLine: codeLines[0],
      caret: '^',
    });
  }
  return { diagnostics, cleanedRaw, errorType };
}

export function parseJsDiagnostics(stderr, userCode, headerLineOffset = 0) {
  const codeLines = userCode.split('\n');
  const cleanedRaw = cleanTempPaths(stderr).replace(/[^\s]*Solution\.mjs/g, 'Solution.mjs');
  const lineMatch = /Solution\.mjs:(\d+)(?::(\d+))?/.exec(cleanedRaw);
  const msgLine = cleanedRaw
    .split('\n')
    .find((l) => /(?:SyntaxError|TypeError|ReferenceError|RangeError|Error):/.test(l));
  const rawLine = lineMatch ? Number(lineMatch[1]) : 1;
  const col = lineMatch?.[2] ? Number(lineMatch[2]) : undefined;
  const adjusted = Math.max(1, Math.min(codeLines.length, rawLine - headerLineOffset));
  const snippet = makeCodeLineAndCaret(codeLines, adjusted, col);
  const errorType = msgLine ? msgLine.split(':')[0].trim() : 'Syntax Error';
  const message = msgLine ? msgLine.trim() : cleanedRaw.split('\n')[0] || 'JavaScript compilation error';

  return {
    diagnostics: [
      {
        severity: 'error',
        line: adjusted,
        column: col,
        errorType,
        message,
        codeLine: snippet.codeLine,
        caret: snippet.caret,
      },
    ],
    cleanedRaw,
    errorType,
  };
}

function pruneCompileCacheIfNeeded(cacheDir) {
  try {
    const entries = fs.readdirSync(cacheDir).map((name) => {
      const full = path.join(cacheDir, name);
      const st = fs.statSync(full);
      return { full, mtimeMs: st.mtimeMs };
    });
    if (entries.length > 200) {
      entries.sort((a, b) => a.mtimeMs - b.mtimeMs);
      for (const old of entries.slice(0, entries.length - 160)) {
        try {
          fs.unlinkSync(old.full);
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // ignore
  }
}

export function compileCStyleSubmission({
  langSpec,
  fullSource,
  userCode,
  srcName,
  workDir,
  compileTimeoutMs = 12000,
}) {
  const binCacheDir = getBinCacheDir();
  const cacheKey = crypto
    .createHash('sha256')
    .update(JSON.stringify({ id: langSpec.id, ver: langSpec.version, flags: langSpec.flags, fullSource }))
    .digest('hex');
  const cachedBin = path.join(binCacheDir, `${langSpec.id}_${cacheKey}`);
  const localBin = resolveSafeSandboxPath(workDir, 'solution_bin');

  if (fs.existsSync(cachedBin)) {
    try {
      fs.copyFileSync(cachedBin, localBin);
      makeFileReadableBySandbox(localBin, true);
      return {
        ok: true,
        binPath: localBin,
        compileTimeMs: 0,
        cacheHit: true,
        compilerVersion: langSpec.version,
      };
    } catch {
      // fall through to fresh compile
    }
  }

  const srcPath = resolveSafeSandboxPath(workDir, srcName);
  fs.writeFileSync(srcPath, fullSource, 'utf8');

  const extraLibs = langSpec.id === 'c' ? ['-lm'] : [];
  const compileArgs = [
    ...langSpec.flags,
    '-ftemplate-depth=64',
    '-fmax-errors=8',
    '-fno-diagnostics-color',
    srcPath,
    '-o',
    localBin,
    ...extraLibs,
  ];

  const t0 = performance.now();
  const compileRes = spawnSync(langSpec.binPath, compileArgs, {
    cwd: workDir,
    timeout: compileTimeoutMs,
    maxBuffer: 256 * 1024,
    encoding: 'utf8',
    shell: false,
    env: { PATH: '/usr/bin:/bin', HOME: workDir },
  });
  const compileTimeMs = Math.max(1, Math.round(performance.now() - t0));

  if (compileRes.error && compileRes.error.code === 'ETIMEDOUT') {
    return {
      ok: false,
      timedOut: true,
      compileTimeMs,
      compilerVersion: langSpec.version,
      diagnostics: [
        {
          severity: 'error',
          line: 1,
          errorType: 'Compile Timeout',
          message: `Compilation exceeded the ${Math.round(compileTimeoutMs / 1000)}s sandbox limit.`,
        },
      ],
      rawCompilerOutput: `Compilation timed out (>${Math.round(compileTimeoutMs / 1000)}s)`,
    };
  }

  if (compileRes.error) {
    return {
      ok: false,
      infraError: `Compiler invocation error: ${compileRes.error.message}`,
      compileTimeMs,
      compilerVersion: langSpec.version,
    };
  }

  if (compileRes.status !== 0) {
    const parsed = parseGccDiagnostics(compileRes.stderr || compileRes.stdout || '', userCode, srcName);
    return {
      ok: false,
      compileTimeMs,
      compilerVersion: langSpec.version,
      diagnostics: parsed.diagnostics,
      rawCompilerOutput: parsed.cleanedRaw,
    };
  }

  makeFileReadableBySandbox(localBin, true);
  try {
    const tmpCache = `${cachedBin}.${process.pid}.tmp`;
    fs.copyFileSync(localBin, tmpCache);
    fs.chmodSync(tmpCache, 0o755);
    fs.renameSync(tmpCache, cachedBin);
    pruneCompileCacheIfNeeded(binCacheDir);
  } catch {
    // ignore cache write issues
  }

  return {
    ok: true,
    binPath: localBin,
    compileTimeMs,
    cacheHit: false,
    compilerVersion: langSpec.version,
  };
}

export function compilePythonSubmission({ langSpec, wrappedSource, userCode, headerOffset, workDir }) {
  const solPath = resolveSafeSandboxPath(workDir, 'Solution.py');
  fs.writeFileSync(solPath, wrappedSource, 'utf8');
  makeFileReadableBySandbox(solPath, false);

  const t0 = performance.now();
  const syntaxCheck = spawnSync(langSpec.binPath, ['-I', '-m', 'py_compile', solPath], {
    cwd: workDir,
    timeout: 4000,
    maxBuffer: 256 * 1024,
    encoding: 'utf8',
    shell: false,
    env: { PATH: '/usr/bin:/bin', HOME: workDir, PYTHONDONTWRITEBYTECODE: '1' },
  });
  const compileTimeMs = Math.max(1, Math.round(performance.now() - t0));

  if (syntaxCheck.error) {
    return {
      ok: false,
      infraError: `Python syntax check failed: ${syntaxCheck.error.message}`,
      compileTimeMs,
      compilerVersion: langSpec.version,
    };
  }

  if (syntaxCheck.status !== 0) {
    const parsed = parsePythonDiagnostics(syntaxCheck.stderr || syntaxCheck.stdout || '', userCode, headerOffset);
    return {
      ok: false,
      compileTimeMs,
      compilerVersion: langSpec.version,
      diagnostics: parsed.diagnostics,
      rawCompilerOutput: parsed.cleanedRaw,
    };
  }

  return {
    ok: true,
    solPath,
    compileTimeMs,
    cacheHit: false,
    compilerVersion: langSpec.version,
  };
}

export function compileJsSubmission({ langSpec, wrappedSource, userCode, headerOffset, workDir }) {
  const solPath = resolveSafeSandboxPath(workDir, 'Solution.mjs');
  fs.writeFileSync(solPath, wrappedSource, 'utf8');
  makeFileReadableBySandbox(solPath, false);

  const t0 = performance.now();
  const syntaxCheck = spawnSync(langSpec.binPath, ['--check', solPath], {
    cwd: workDir,
    timeout: 4000,
    maxBuffer: 256 * 1024,
    encoding: 'utf8',
    shell: false,
    env: { PATH: '/usr/local/bin:/usr/bin:/bin', HOME: workDir },
  });
  const compileTimeMs = Math.max(1, Math.round(performance.now() - t0));

  if (syntaxCheck.error) {
    return {
      ok: false,
      infraError: `Node syntax check failed: ${syntaxCheck.error.message}`,
      compileTimeMs,
      compilerVersion: langSpec.version,
    };
  }

  if (syntaxCheck.status !== 0) {
    const parsed = parseJsDiagnostics(syntaxCheck.stderr || syntaxCheck.stdout || '', userCode, headerOffset);
    return {
      ok: false,
      compileTimeMs,
      compilerVersion: langSpec.version,
      diagnostics: parsed.diagnostics,
      rawCompilerOutput: parsed.cleanedRaw,
    };
  }

  return {
    ok: true,
    solPath,
    compileTimeMs,
    cacheHit: false,
    compilerVersion: langSpec.version,
  };
}
