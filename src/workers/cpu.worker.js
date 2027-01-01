// Measures CPU from a separate thread. process.cpuUsage() covers the whole process, and this
// thread keeps running even when the main event loop is stuck, which is when it matters most.
const { parentPort, workerData } = require('node:worker_threads');

const { threshold, intervalMs, windowSamples, graceMs } = workerData;

let lastUsage = process.cpuUsage();
let lastTime = process.hrtime.bigint();
const window = [];

const timer = setInterval(() => {
  const now = process.hrtime.bigint();
  const used = process.cpuUsage(lastUsage);
  const elapsedMicros = Number(now - lastTime) / 1000;
  lastUsage = process.cpuUsage();
  lastTime = now;

  const percent = Number((((used.user + used.system) / elapsedMicros) * 100).toFixed(1));
  window.push(percent);
  if (window.length > windowSamples) window.shift();
  const average = Number((window.reduce((sum, value) => sum + value, 0) / window.length).toFixed(1));
  // Judging the average ignores short spikes, and a brief dip does not hide a real overload.
  const overloaded = window.length === windowSamples && average >= threshold;
  parentPort.postMessage({ percent, average, overloaded, sampledAt: new Date() });

  if (overloaded) {
    clearInterval(timer);
    // The main thread should now shut down cleanly. If it is blocked, end the process from here.
    setTimeout(() => process.kill(process.pid, 'SIGKILL'), graceMs);
  }
}, intervalMs);
