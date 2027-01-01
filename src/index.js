// Supervisor: runs the server as a child process and starts a new one when it
// stops because of CPU load or a crash. A process cannot restart itself.
const path = require('node:path');
const { fork } = require('node:child_process');
const { CPU_RESTART } = require('./config/exitCodes');

const SERVER_FILE = path.join(__dirname, 'server.js');
const QUICK_EXIT_MS = 10000;
const MAX_QUICK_EXITS = 5;
const RESTART_DELAY_MS = 1000;

let child;
let stopping = false;
let quickExits = 0;

function startServer() {
  const startedAt = Date.now();
  child = fork(SERVER_FILE);

  child.on('exit', (code, signal) => {
    if (stopping || code === 0) process.exit(code ?? 0);

    // Give up when the server keeps failing right after it starts, e.g. MongoDB is down.
    const crashedQuickly = code !== CPU_RESTART && Date.now() - startedAt < QUICK_EXIT_MS;
    quickExits = crashedQuickly ? quickExits + 1 : 0;
    if (quickExits >= MAX_QUICK_EXITS) {
      console.error(`Server failed ${MAX_QUICK_EXITS} times in a row, giving up`);
      process.exit(1);
    }
    console.log(`Server stopped (${signal || `code ${code}`}), starting a new one`);
    setTimeout(startServer, RESTART_DELAY_MS);
  });
}

function stop() {
  if (stopping) return;
  stopping = true;
  // Closing the IPC channel makes the child shut down cleanly on every platform.
  if (child.connected) child.disconnect();
  else process.exit(0);
}

process.on('SIGINT', stop);
process.on('SIGTERM', stop);

startServer();
