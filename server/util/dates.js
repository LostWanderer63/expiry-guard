// dates are YYYY-MM-DD strings, math done in UTC
const DAY_MS = 24 * 60 * 60 * 1000;

function toDateOnly(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseUTC(dateOnly) {
  const [y, m, d] = dateOnly.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function isValidDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = parseUTC(value);
  return new Date(time).toISOString().slice(0, 10) === value;
}

function addDays(dateOnly, days) {
  return new Date(parseUTC(dateOnly) + days * DAY_MS).toISOString().slice(0, 10);
}

function daysBetween(from, to) {
  return Math.round((parseUTC(to) - parseUTC(from)) / DAY_MS);
}

function daysLeft(expiryDate, today = toDateOnly()) {
  return daysBetween(today, expiryDate);
}

// for CSV files. accepts 2026-12-31, 31/12/2026, 31-12-2026, 31.12.2026
// and 12/2026 (medicine style, means the last day of that month)
function parseDate(text) {
  const value = String(text || '').trim();
  if (isValidDateOnly(value)) return value;

  const dayFirst = value.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (dayFirst) {
    const [, d, m, y] = dayFirst;
    const date = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    return isValidDateOnly(date) ? date : null;
  }

  const monthOnly = value.match(/^(\d{1,2})[/.-](\d{4})$/);
  if (monthOnly) {
    const month = Number(monthOnly[1]);
    const year = Number(monthOnly[2]);
    if (month < 1 || month > 12) return null;
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return `${year}-${String(month).padStart(2, '0')}-${lastDay}`;
  }

  return null;
}

module.exports = { DAY_MS, toDateOnly, isValidDateOnly, addDays, daysBetween, daysLeft, parseDate };
