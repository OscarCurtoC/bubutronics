// Dates are plain 'YYYY-MM-DD' strings, so they never shift with time zones.

export const pad = (n) => String(n).padStart(2, '0');
export const makeDate = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
export const parts = (s) => s.split('-').map(Number);
export const monthOf = (s) => s.slice(0, 7);

const DAY_MS = 86400000;
const toUtc = (s) => { const [y, m, d] = parts(s); return Date.UTC(y, m - 1, d); };
const fromUtc = (ms) => { const d = new Date(ms); return makeDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); };

export function today(timeZone) {
  if (timeZone) return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const d = new Date();
  return makeDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export const addDays = (s, n) => fromUtc(toUtc(s) + n * DAY_MS);
export const daysBetween = (a, b) => Math.round((toUtc(b) - toUtc(a)) / DAY_MS);
/** 0 = Monday. */
export const weekday = (s) => (new Date(toUtc(s)).getUTCDay() + 6) % 7;
export const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Adds months keeping the day of `s`; clamps to the last day (31 Jan → 28 Feb). */
export function addMonths(s, n) {
  const [y, m, d] = parts(s);
  const index = y * 12 + (m - 1) + n;
  const ny = Math.floor(index / 12);
  const nm = index - ny * 12 + 1;
  return makeDate(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}

export const shiftMonth = (ym, n) => monthOf(addMonths(`${ym}-01`, n));
export const monthStart = (ym) => `${ym}-01`;
export function monthEnd(ym) { const [y, m] = parts(ym); return makeDate(y, m, daysInMonth(y, m)); }

/** Full weeks (Monday first) that cover the month. */
export function monthGrid(ym) {
  let day = addDays(monthStart(ym), -weekday(monthStart(ym)));
  const end = monthEnd(ym);
  const weeks = [];
  while (day <= end) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(day, i)));
    day = addDays(day, 7);
  }
  return weeks;
}

export const REPEATS = {
  none: null,
  week: { days: 7 },
  '2weeks': { days: 14 },
  month: { months: 1 },
  '2months': { months: 2 },
  '3months': { months: 3 },
  year: { months: 12 },
};

/** Start dates of a repeating thing inside [from, to], both included. */
export function occurrences({ date, repeat = 'none', until, except = [] }, from, to) {
  const rule = REPEATS[repeat];
  const last = until && until < to ? until : to;
  const keep = (d) => d >= from && d <= last && d >= date && !except.includes(d);
  if (!rule) return keep(date) ? [date] : [];

  const out = [];
  if (rule.days) {
    let k = Math.max(0, Math.ceil(daysBetween(date, from) / rule.days));
    for (let d = addDays(date, k * rule.days); d <= last; d = addDays(date, ++k * rule.days)) if (keep(d)) out.push(d);
  } else {
    const [y0, m0] = parts(date);
    const [y1, m1] = parts(from);
    let k = Math.max(0, Math.floor(((y1 - y0) * 12 + (m1 - m0)) / rule.months));
    // Always offset from the original date, so a 31st does not decay to a 28th forever.
    for (let d = addMonths(date, k * rule.months); d <= last; d = addMonths(date, ++k * rule.months)) if (keep(d)) out.push(d);
  }
  return out;
}

const fmt = (options) => { const f = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', ...options }); return (s) => f.format(new Date(toUtc(s))); };
export const longDate = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
export const shortDate = fmt({ day: 'numeric', month: 'short' });
export const weekdayShort = fmt({ weekday: 'short' });
const monthYear = fmt({ month: 'long', year: 'numeric' });
const monthOnly = fmt({ month: 'long' });
export const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const monthTitle = (ym) => capital(monthYear(`${ym}-01`).replace(' de ', ' '));
/** 'Diciembre', or 'Enero 2027' when it is not this year. */
export const monthShort = (ym, now = today()) => (ym.slice(0, 4) === now.slice(0, 4) ? capital(monthOnly(`${ym}-01`)) : monthTitle(ym));
export const monthName = (ym) => monthOnly(`${ym}-01`);

export function relativeDay(s, now = today()) {
  const diff = daysBetween(now, s);
  if (diff === 0) return 'Hoy';
  if (diff === 1) return 'Mañana';
  if (diff === -1) return 'Ayer';
  return capital(shortDate(s));
}
