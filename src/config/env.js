require('dotenv').config({ quiet: true });

function positiveNumber(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a positive number, got "${raw}"`);
  }
  return value;
}

module.exports = {
  port: positiveNumber('PORT', 3000),
  mongoUri: process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/policy_management',
  // The API has no logins or cookies, so any site may call it unless this is set.
  corsOrigin: process.env.CORS_ORIGIN || '*',
  cpu: {
    threshold: positiveNumber('CPU_THRESHOLD', 70),
    intervalMs: positiveNumber('CPU_SAMPLE_INTERVAL_MS', 1000),
    windowSamples: Math.ceil(positiveNumber('CPU_WINDOW_SAMPLES', 5)),
  },
  messagePollIntervalMs: positiveNumber('MESSAGE_POLL_INTERVAL_MS', 1000),
  maxUploadBytes: 25 * 1024 * 1024,
};
