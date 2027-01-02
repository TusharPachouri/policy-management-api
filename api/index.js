// Entry point on Vercel. There is no long-running process there, so the database
// connection and the delivery of due messages happen as part of a request.
const createApp = require('../src/app');
const db = require('../src/config/db');
const { mongoUri } = require('../src/config/env');
const { deliverDue } = require('../src/services/message.service');
const HttpError = require('../src/utils/HttpError');

// The import worker is started by file path, which Vercel's bundler cannot follow.
// Loading its modules here makes sure their packages are part of the bundle.
require('../src/workers/readRows');
require('../src/workers/importBatch');

let connection;

async function prepare(req, res, next) {
  try {
    connection ??= db.connect(mongoUri);
    await connection;
  } catch (error) {
    connection = undefined; // try again on the next request
    console.error('Database connection failed:', error.message);
    throw new HttpError(503, 'The database is not reachable. Check MONGO_URI and its network access.');
  }
  await deliverDue().catch((error) => console.error('Message delivery failed:', error.message));
  next();
}

module.exports = createApp({ prepare });
