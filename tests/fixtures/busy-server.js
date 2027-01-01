// Starts the CPU monitor, then blocks the event loop or keeps it busy, depending on the mode.
const { startCpuMonitor } = require('../../src/services/cpu.service');

const spin = (ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end);
};

startCpuMonitor({
  threshold: 70,
  intervalMs: 200,
  windowSamples: 3,
  graceMs: 500,
  onOverload: () => process.exit(75),
});

if (process.argv[2] === 'blocked') setTimeout(() => spin(60000), 500);
else if (process.argv[2] === 'busy') setInterval(() => spin(95), 100);
else setInterval(() => {}, 100);
