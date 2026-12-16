import { spawn } from 'node:child_process';
import path from 'node:path';

function readFlag(args, flagName, fallback) {
  const eqPrefix = `${flagName}=`;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith(eqPrefix)) {
      const val = arg.slice(eqPrefix.length).trim();
      if (val) return val;
    }
    if (arg === flagName && i + 1 < args.length) {
      const val = String(args[i + 1]).trim();
      if (val && !val.startsWith('-')) return val;
    }
  }
  return fallback;
}

const argv = process.argv.slice(2);
const port = readFlag(argv, '--port', readFlag(argv, '-p', process.env.PORT || '3000'));
const host = readFlag(argv, '--host', readFlag(argv, '-H', '0.0.0.0'));
const nextBin = path.join(process.cwd(), 'node_modules', '.bin', 'next');

const child = spawn(nextBin, ['dev', '-p', String(port), '-H', String(host)], {
  stdio: 'inherit',
  env: {
    ...process.env,
    NEXT_TELEMETRY_DISABLED: '1',
  },
});

const forwardSignal = (signal) => {
  if (!child.killed) {
    child.kill(signal);
  }
};

process.on('SIGINT', () => forwardSignal('SIGINT'));
process.on('SIGTERM', () => forwardSignal('SIGTERM'));

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
