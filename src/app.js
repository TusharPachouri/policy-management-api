const express = require('express');
const { cpu } = require('./config/env');
const { getLatestSample } = require('./services/cpu.service');
const cors = require('./middleware/cors');
const { notFound, errorHandler } = require('./middleware/errors');

/** Builds the app. `prepare` is optional middleware that runs before the routes. */
function createApp({ prepare } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors);
  app.use(express.json());
  if (prepare) app.use(prepare);

  app.use('/api/upload', require('./routes/upload.routes'));
  app.use('/api/policies', require('./routes/policy.routes'));
  app.use('/api/messages', require('./routes/message.routes'));
  app.get('/api/system/cpu', (req, res) => {
    res.json({
      pid: process.pid,
      uptimeSeconds: Math.round(process.uptime()),
      threshold: cpu.threshold,
      latest: getLatestSample(),
    });
  });

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = createApp;
