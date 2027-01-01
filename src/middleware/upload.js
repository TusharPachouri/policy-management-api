const os = require('node:os');
const path = require('node:path');
const multer = require('multer');
const HttpError = require('../utils/HttpError');
const { maxUploadBytes } = require('../config/env');

const ALLOWED = ['.csv', '.xlsx'];

module.exports = multer({
  dest: path.join(os.tmpdir(), 'policy-uploads'),
  limits: { fileSize: maxUploadBytes, files: 1 },
  fileFilter: (req, file, done) => {
    const allowed = ALLOWED.includes(path.extname(file.originalname).toLowerCase());
    done(allowed ? null : new HttpError(400, 'Only .csv and .xlsx files are accepted'), allowed);
  },
}).single('file');
