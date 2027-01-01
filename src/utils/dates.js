const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** Parses YYYY-MM-DD (or an Excel date cell) as UTC midnight. Returns null when invalid. */
function parseDateOnly(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? '').trim());
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  // Rejects overflow such as 2024-02-31.
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
}

/**
 * Turns "day" (YYYY-MM-DD or a weekday name) and "time" (HH:mm or HH:mm:ss, 24h)
 * into a Date in the server's time zone. A weekday means its next occurrence.
 * Returns null when either value is invalid.
 */
function resolveSchedule(day, time, now = new Date()) {
  const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(String(time ?? '').trim());
  if (!timeMatch) return null;
  const [hour, minute, second] = timeMatch.slice(1).map((part) => Number(part ?? 0));

  const dayText = String(day ?? '').trim();
  const weekday = WEEKDAYS.indexOf(dayText.toLowerCase());
  if (weekday !== -1) {
    const daysAhead = (weekday - now.getDay() + 7) % 7;
    const at = (offset) =>
      new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hour, minute, second);
    const candidate = at(daysAhead);
    return candidate > now ? candidate : at(daysAhead + 7);
  }

  const date = parseDateOnly(dayText);
  if (!date) return null;
  return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hour, minute, second);
}

module.exports = { parseDateOnly, resolveSchedule };
