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
 * into a Date. A weekday means its next occurrence. The values are read in the server's
 * time zone, or in the caller's when `utcOffsetMinutes` is given (330 for India).
 * Returns null when either value is invalid.
 */
function resolveSchedule(day, time, now = new Date(), utcOffsetMinutes) {
  const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(String(time ?? '').trim());
  if (!timeMatch) return null;
  const [hour, minute, second] = timeMatch.slice(1).map((part) => Number(part ?? 0));

  const hasOffset = utcOffsetMinutes !== undefined;
  const offsetMs = hasOffset ? utcOffsetMinutes * 60000 : 0;
  const toDate = (year, month, date) =>
    hasOffset
      ? new Date(Date.UTC(year, month, date, hour, minute, second) - offsetMs)
      : new Date(year, month, date, hour, minute, second);

  const dayText = String(day ?? '').trim();
  const weekday = WEEKDAYS.indexOf(dayText.toLowerCase());
  if (weekday !== -1) {
    // Shifted so that the UTC getters return the caller's calendar day.
    const shifted = new Date(now.getTime() + offsetMs);
    const [year, month, date, today] = hasOffset
      ? [shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate(), shifted.getUTCDay()]
      : [now.getFullYear(), now.getMonth(), now.getDate(), now.getDay()];
    const daysAhead = (weekday - today + 7) % 7;
    const at = (days) => toDate(year, month, date + days);
    const candidate = at(daysAhead);
    return candidate > now ? candidate : at(daysAhead + 7);
  }

  const date = parseDateOnly(dayText);
  if (!date) return null;
  return toDate(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

module.exports = { parseDateOnly, resolveSchedule };
