const moneyFormats = new Map();

export function money(value, currency = 'INR') {
  if (value === null || value === undefined) return '–';
  const digits = Number.isInteger(value) ? 0 : 2;
  const key = `${currency}:${digits}`;
  if (!moneyFormats.has(key)) {
    moneyFormats.set(
      key,
      new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : undefined, {
        style: 'currency',
        currency,
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      })
    );
  }
  return moneyFormats.get(key).format(value);
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const dateTimeFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

// "2026-12-14" -> "14 Dec 2026"
export function shortDate(dateOnly) {
  if (!dateOnly) return '–';
  return dateFormat.format(new Date(`${dateOnly}T00:00:00Z`));
}

export function dateTime(iso) {
  return dateTimeFormat.format(new Date(iso));
}

export function todayISO(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function plural(n, one, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

export const ACTION_LABELS = {
  sold: 'Sold',
  discounted: 'Sold at discount',
  returned: 'Returned to supplier',
  discarded: 'Discarded',
};

export const STATUS_LABELS = {
  expired: 'Past date',
  expiring: 'Expiring soon',
  safe: 'Fresh',
  out: 'Out of stock',
};
