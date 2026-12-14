import { spawn } from 'node:child_process';
import http from 'node:http';

const DEV_URL = 'http://localhost:5179';

const vite = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', '--port', '5179'], {
  stdio: 'inherit',
  shell: true,
});

function waitForServer(url, retries = 40) {
  return new Promise((resolve, reject) => {
    const attempt = (n) => {
      http
        .get(url, (res) => {
          res.resume();
          resolve();
        })
        .on('error', () => {
          if (n <= 0) return reject(new Error('Vite server timed out'));
          setTimeout(() => attempt(n - 1), 300);
        });
    };
    attempt(retries);
  });
}

try {
  await waitForServer(DEV_URL);
  const electron = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['electron', '.'], {
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, VITE_DEV_SERVER_URL: DEV_URL },
  });
  electron.on('close', () => {
    vite.kill();
    process.exit(0);
  });
} catch (err) {
  console.error(err);
  vite.kill();
  process.exit(1);
}
