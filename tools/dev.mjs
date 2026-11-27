/**
 * Watches both bundles at once. The Devvit CLI runs `scripts.dev` from
 * devvit.json while `devvit playtest` is active, so this keeps the client and
 * the server rebuild loop in a single process tree.
 */
import { spawn } from 'node:child_process';

const jobs = [
  ['vite', ['build', '--mode', 'client', '--watch']],
  ['vite', ['build', '--mode', 'server', '--watch']],
];

const children = jobs.map(([command, args]) =>
  spawn(command, args, { stdio: 'inherit', shell: process.platform === 'win32' })
);

const stop = () => {
  for (const child of children) child.kill('SIGINT');
  process.exit(0);
};

process.on('SIGINT', stop);
process.on('SIGTERM', stop);
