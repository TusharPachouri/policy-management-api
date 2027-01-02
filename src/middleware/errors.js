const multer = require('multer');

const notFound = (req, res) => res.status(404).json({ error: 'Route not found' });

// Express recognises error handlers by their four arguments.
// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, next) {
  let status = error.status || 500;
  if (error instanceof multer.MulterError) status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: status === 500 ? 'Internal server error' : error.message });
}

module.exports = { notFound, errorHandler };
