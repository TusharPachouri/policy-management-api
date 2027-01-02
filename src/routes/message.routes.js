const { Router } = require('express');
const HttpError = require('../utils/HttpError');
const { Message, ScheduledMessage } = require('../models');
const { resolveSchedule } = require('../utils/dates');

const router = Router();

router.post('/', async (req, res) => {
  const { message, day, time, utcOffsetMinutes } = req.body ?? {};
  if (typeof message !== 'string' || !message.trim()) throw new HttpError(400, 'message is required');

  // UTC-14:00 to UTC+14:00 covers every time zone.
  if (utcOffsetMinutes !== undefined && !(Number.isInteger(utcOffsetMinutes) && Math.abs(utcOffsetMinutes) <= 840)) {
    throw new HttpError(400, 'utcOffsetMinutes must be a whole number between -840 and 840');
  }

  const runAt = resolveSchedule(day, time, new Date(), utcOffsetMinutes);
  if (!runAt) {
    throw new HttpError(400, 'day must be YYYY-MM-DD or a weekday name, and time must be HH:mm or HH:mm:ss');
  }
  if (runAt <= new Date()) throw new HttpError(400, 'day and time must be in the future');

  const scheduled = await ScheduledMessage.create({ message: message.trim(), runAt });
  res.status(201).json({ id: scheduled._id, message: scheduled.message, scheduledFor: runAt });
});

router.get('/', async (req, res) => {
  res.json(await Message.find().sort({ insertedAt: -1 }).limit(100).lean());
});

router.get('/scheduled', async (req, res) => {
  res.json(await ScheduledMessage.find().sort({ runAt: 1 }).limit(100).lean());
});

module.exports = router;
