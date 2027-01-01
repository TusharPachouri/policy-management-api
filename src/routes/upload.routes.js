const fs = require('node:fs/promises');
const path = require('node:path');
const { Router } = require('express');
const upload = require('../middleware/upload');
const HttpError = require('../utils/HttpError');
const { importFile } = require('../services/import.service');

const router = Router();

router.post('/', upload, async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Attach a .csv or .xlsx file in the "file" field');
  try {
    const extension = path.extname(req.file.originalname).toLowerCase();
    res.status(201).json(await importFile(req.file.path, extension));
  } finally {
    await fs.rm(req.file.path, { force: true });
  }
});

module.exports = router;
