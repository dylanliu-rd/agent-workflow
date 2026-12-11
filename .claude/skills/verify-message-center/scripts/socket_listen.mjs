#!/usr/bin/env node
// Connects to the agent socket (/ws) with this run's session cookie and prints received events as JSON lines.
// Usage: node scripts/socket_listen.mjs RUN_DIR EVENT_NAME [timeoutSeconds=20] [--all]
//   exit 0: at least one EVENT_NAME received (exits after the first one unless --all, then after the timeout)
//   exit 2: timeout without the event
//   exit 1: connection / auth error
// Reuses frontend/node_modules/socket.io-client (not a backend dependency).
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const [runDir, eventName, timeoutArg, ...flags] = process.argv.slice(2);
if (!runDir || !eventName) {
  console.error('usage: socket_listen.mjs RUN_DIR EVENT_NAME [timeoutSeconds] [--all]');
  process.exit(1);
}
const all = flags.includes('--all');
const timeoutMs = Number(timeoutArg || 20) * 1000;
const root = readFileSync(path.join(runDir, 'root'), 'utf8').trim();
const port = readFileSync(path.join(runDir, 'port'), 'utf8').trim();

const jar = readFileSync(path.join(runDir, 'cookies.txt'), 'utf8');
const sessionLine = jar.split('\n').find((line) => line.split('\t')[5] === 'session');
if (!sessionLine) {
  console.error('no session cookie in cookies.txt; run login.sh first');
  process.exit(1);
}
const session = sessionLine.split('\t')[6];

const require = createRequire(path.join(root, 'frontend', 'package.json'));
const { io } = require('socket.io-client');

const out = (record) => process.stdout.write(JSON.stringify({ at: new Date().toISOString(), ...record }) + '\n');
let received = 0;
const socket = io(`http://localhost:${port}`, {
  path: '/ws',
  transports: ['websocket'],
  extraHeaders: { cookie: `session=${session}` },
});
const done = (code) => { socket.close(); process.exit(code); };
const timer = setTimeout(() => { out({ type: 'timeout', event: eventName, received }); done(received ? 0 : 2); }, timeoutMs);

socket.on('connect', () => out({ type: 'connected', id: socket.id }));
socket.on('connect_error', (err) => { out({ type: 'connect_error', message: err.message }); clearTimeout(timer); done(1); });
socket.on(eventName, (payload) => {
  received += 1;
  out({ type: 'event', event: eventName, payload });
  if (!all) { clearTimeout(timer); done(0); }
});
