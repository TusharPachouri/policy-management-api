// Runs in its own thread: parses the uploaded file and writes it to MongoDB,
// so a large sheet never blocks the event loop that serves requests.
const { parentPort, workerData } = require('node:worker_threads');
const mongoose = require('mongoose');
const readRows = require('./readRows');
const { toRecord, importBatch } = require('./importBatch');

const BATCH_SIZE = 500;
const MAX_REPORTED_ERRORS = 50;

async function run({ filePath, extension, mongoUri }) {
  const summary = {
    totalRows: 0,
    importedRows: 0,
    skippedRows: 0,
    created: { agents: 0, users: 0, accounts: 0, lobs: 0, carriers: 0, policies: 0 },
    errors: [],
  };
  let batch = [];

  const flush = async () => {
    if (!batch.length) return;
    const created = await importBatch(batch);
    for (const name of Object.keys(created)) summary.created[name] += created[name];
    summary.importedRows += batch.length;
    batch = [];
  };

  // The server already built the indexes, so this connection skips that.
  await mongoose.connect(mongoUri, { autoIndex: false, serverSelectionTimeoutMS: 5000 });
  try {
    for await (const row of readRows(filePath, extension)) {
      summary.totalRows += 1;
      const { record, error } = toRecord(row);
      if (error) {
        summary.skippedRows += 1;
        if (summary.errors.length < MAX_REPORTED_ERRORS) {
          summary.errors.push({ row: summary.totalRows, reason: error });
        }
        continue;
      }
      batch.push(record);
      if (batch.length === BATCH_SIZE) await flush();
    }
    await flush();
  } finally {
    await mongoose.disconnect();
  }
  return summary;
}

run(workerData).then(
  (summary) => parentPort.postMessage({ summary }),
  (error) => {
    // csv-parse reports malformed files with CSV_* codes: the file is at fault, not the server.
    const badFile = String(error.code).startsWith('CSV_') || error.name === 'InvalidSpreadsheetError'
      || error.name === 'InvalidInputError';
    parentPort.postMessage({
      error: { message: error.message, status: error.status || (badFile ? 400 : 500) },
    });
  }
);
