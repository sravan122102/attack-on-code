import { spawn } from 'node:child_process';
import path from 'node:path';

const portArg = process.argv.find((arg) => arg.startsWith('--port='));
const port = portArg ? portArg.split('=')[1] : process.env.PORT || '3000';
const nextBin = path.join(process.cwd(), 'node_modules', '.bin', 'next');

const child = spawn(nextBin, ['dev', '-p', String(port), '-H', '0.0.0.0'], {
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
