const { Router } = require('express');
const HttpError = require('../utils/HttpError');
const { searchByUsername, aggregateByUser } = require('../services/policy.service');

const router = Router();

function paging({ page = '1', limit = '20' }) {
  const values = { page: Number(page), limit: Number(limit) };
  if (!Number.isSafeInteger(values.page) || values.page < 1 || values.page > 1e6) {
    throw new HttpError(400, 'page must be a positive whole number');
  }
  if (!Number.isInteger(values.limit) || values.limit < 1 || values.limit > 100) {
    throw new HttpError(400, 'limit must be between 1 and 100');
  }
  return values;
}

router.get('/search', async (req, res) => {
  const { username } = req.query;
  if (typeof username !== 'string' || !username.trim()) {
    throw new HttpError(400, 'username query parameter is required');
  }
  res.json(await searchByUsername(username.trim(), paging(req.query)));
});

router.get('/aggregate', async (req, res) => {
  res.json(await aggregateByUser(paging(req.query)));
});

module.exports = router;
