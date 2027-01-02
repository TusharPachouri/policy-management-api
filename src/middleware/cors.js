const { corsOrigin } = require('../config/env');

/** Lets the web front end, which is hosted on another domain, call the API. */
module.exports = function cors(req, res, next) {
  res.set('Access-Control-Allow-Origin', corsOrigin);
  if (req.method !== 'OPTIONS') return next();
  res.set('Access-Control-Allow-Methods', 'GET,POST');
  res.set('Access-Control-Allow-Headers', 'Content-Type');
  return res.sendStatus(204);
};
