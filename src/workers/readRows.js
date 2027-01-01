const fs = require('node:fs');
const { parse } = require('csv-parse');
const { readSheet } = require('read-excel-file/node');

const REQUIRED_COLUMNS = [
  'agent', 'firstname', 'email', 'account_name', 'category_name',
  'company_name', 'policy_number', 'policy_start_date', 'policy_end_date',
];

function checkColumns(columns) {
  const missing = REQUIRED_COLUMNS.filter((name) => !columns.includes(name));
  if (missing.length) {
    throw Object.assign(new Error(`Missing columns: ${missing.join(', ')}`), { status: 400 });
  }
  return columns;
}

const normaliseHeader = (header) => header.map((name) => String(name ?? '').trim());

async function* readCsv(filePath) {
  const parser = parse({
    bom: true,
    trim: true,
    skip_empty_lines: true,
    columns: (header) => checkColumns(normaliseHeader(header)),
  });
  // pipe() does not forward read errors, so pass them on by hand.
  fs.createReadStream(filePath).on('error', (error) => parser.destroy(error)).pipe(parser);
  let sawRow = false;
  for await (const row of parser) {
    sawRow = true;
    yield row;
  }
  if (!sawRow) throw Object.assign(new Error('The file has no data rows'), { status: 400 });
}

async function* readXlsx(filePath) {
  const [header, ...rows] = await readSheet(filePath);
  if (!header || !rows.length) {
    throw Object.assign(new Error('The file has no data rows'), { status: 400 });
  }
  const columns = checkColumns(normaliseHeader(header));
  for (const cells of rows) {
    yield Object.fromEntries(columns.map((name, index) => [name, cells[index] ?? '']));
  }
}

/** Yields one object per data row, keyed by column name. */
module.exports = (filePath, extension) =>
  extension === '.xlsx' ? readXlsx(filePath) : readCsv(filePath);
