const path = require('node:path');
const { Worker } = require('node:worker_threads');
const HttpError = require('../utils/HttpError');
const { mongoUri } = require('../config/env');

const WORKER_FILE = path.join(__dirname, '..', 'workers', 'import.worker.js');

/** Imports a sheet in a worker thread and resolves with its summary. */
function importFile(filePath, extension) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(WORKER_FILE, { workerData: { filePath, extension, mongoUri } });
    worker.once('message', ({ summary, error }) =>
      error ? reject(new HttpError(error.status, error.message)) : resolve(summary)
    );
    worker.once('error', reject);
    worker.once('exit', (code) => reject(new Error(`Import worker stopped early (code ${code})`)));
  });
}

module.exports = { importFile };
