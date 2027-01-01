const { Message, ScheduledMessage } = require('../models');

/**
 * Moves due messages into the messages collection.
 * The message keeps the id of its schedule entry, so if the server dies between the
 * insert and the delete, the next run hits the same id instead of inserting twice.
 */
async function deliverDue(now = new Date()) {
  const due = await ScheduledMessage.find({ runAt: { $lte: now } }).sort({ runAt: 1 }).limit(500).lean();
  for (const job of due) {
    await Message.updateOne(
      { _id: job._id },
      { $setOnInsert: { message: job.message, scheduledFor: job.runAt, insertedAt: new Date() } },
      { upsert: true }
    );
    await ScheduledMessage.deleteOne({ _id: job._id });
  }
  return due.length;
}

/** Checks for due messages until the returned stop() is called. stop() waits for a running check. */
function startScheduler(intervalMs) {
  let timer;
  let stopped = false;
  let current = Promise.resolve();

  const tick = () => {
    current = deliverDue()
      .catch((error) => console.error('Message delivery failed, will retry:', error.message))
      .finally(() => {
        if (!stopped) timer = setTimeout(tick, intervalMs);
      });
  };
  tick();

  return async function stop() {
    stopped = true;
    clearTimeout(timer);
    await current;
  };
}

module.exports = { deliverDue, startScheduler };
