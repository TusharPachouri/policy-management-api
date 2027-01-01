const path = require('node:path');
const { Worker } = require('node:worker_threads');

const WORKER_FILE = path.join(__dirname, '..', 'workers', 'cpu.worker.js');

let latest = null;

/** Starts CPU tracking. `onOverload` runs once, when average usage reaches the threshold. */
function startCpuMonitor({ threshold, intervalMs, windowSamples, graceMs = 10000, onOverload }) {
  const worker = new Worker(WORKER_FILE, {
    workerData: { threshold, intervalMs, windowSamples, graceMs },
  });
  worker.on('message', (sample) => {
    latest = sample;
    if (sample.overloaded) onOverload(sample);
  });
  worker.on('error', (error) => console.error('CPU monitor failed:', error));
  worker.unref();
  return worker;
}

module.exports = { startCpuMonitor, getLatestSample: () => latest };
