const createApp = require('./app');
const config = require('./config/env');
const db = require('./config/db');
const { CPU_RESTART } = require('./config/exitCodes');
const { startScheduler } = require('./services/message.service');
const { startCpuMonitor } = require('./services/cpu.service');

async function start() {
  await db.connect(config.mongoUri);
  const stopScheduler = startScheduler(config.messagePollIntervalMs);

  const server = createApp().listen(config.port, (error) => {
    if (error) {
      console.error('Could not start the server:', error.message);
      process.exit(1);
    }
    console.log(`Server ${process.pid} listening on port ${config.port}`);
  });

  let stopping = false;
  async function shutdown(exitCode) {
    if (stopping) return;
    stopping = true;
    // Stop taking requests and let the open ones finish, but never hang.
    setTimeout(() => process.exit(exitCode), 10000).unref();
    await new Promise((resolve) => server.close(resolve));
    await stopScheduler();
    await db.disconnect();
    process.exit(exitCode);
  }

  startCpuMonitor({
    ...config.cpu,
    onOverload: ({ average }) => {
      console.warn(`Average CPU at ${average}% (threshold ${config.cpu.threshold}%), restarting`);
      shutdown(CPU_RESTART);
    },
  });

  process.on('SIGINT', () => shutdown(0));
  process.on('SIGTERM', () => shutdown(0));
  // The supervisor went away, so do not stay behind as an orphan.
  process.on('disconnect', () => shutdown(0));
}

start().catch((error) => {
  console.error('Could not start the server:', error.message);
  process.exit(1);
});
