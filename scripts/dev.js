import net from 'node:net';
import { spawn } from 'node:child_process';

const findPort = (start) => new Promise((resolve, reject) => {
  const server = net.createServer();
  server.once('error', reject);
  server.listen(start, '127.0.0.1', () => {
    const port = server.address().port;
    server.close(() => resolve(port));
  });
});
let apiPort = 3001;

while (true) {
  try {
    apiPort = await findPort(apiPort);
    break;
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error;
    apiPort++;
  }
}

const env = {
  ...process.env,
  PORT: String(apiPort),
  NIGHTFALL_API_PORT: String(apiPort),
  HOST: '0.0.0.0'
};

console.log(`[NIGHTFALL] Backend port: ${apiPort}`);

const backend = spawn(process.execPath, ['server.js'], {
  env,
  stdio: 'inherit'
});

const frontend = spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', '--host', '0.0.0.0'],
  { env, stdio: 'inherit' }
);

function stop(signal = 'SIGTERM') {
  backend.kill(signal);
  frontend.kill(signal);
}

process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());

backend.on('exit', (code) => {
  if (code !== null && code !== 0) stop();
});

frontend.on('exit', (code) => {
  if (code !== null && code !== 0) stop();
});
