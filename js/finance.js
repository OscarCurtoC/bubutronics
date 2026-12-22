// Every amount is an integer number of cents.
import { addDays, monthEnd, monthOf, monthStart, occurrences } from './dates.js';

const sum = (list, pick) => list.reduce((total, item) => total + pick(item), 0);
export const other = (person) => (person === 'a' ? 'b' : 'a');

/** Accepts '12,50', '12.50', '1.250', '1.250,50 €'. Returns cents, or null when it is not an amount. */
export function parseMoney(text) {
  let t = String(text ?? '').replace(/[€\s]/g, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}

/** The split in force in a month: the latest one that had already started. */
export function planFor(plans = [], ym) {
  const sorted = [...plans].sort((x, y) => x.from.localeCompare(y.from));
  return sorted.filter((p) => p.from <= ym).pop() ?? sorted[0] ?? null;
}

/**
 * Who puts how much in the shared account.
 * The rent one person owes the other is paid through the pot: the payer puts
 * that much more and the receiver that much less, so nobody makes a second transfer.
 */
export function contributions({ total, rent = 0, rentPayer = 'b', shareA }) {
  const ownA = Math.round(total * shareA);
  const own = { a: ownA, b: total - ownA };
  const receiver = other(rentPayer);
  let received = Math.round((own[receiver] - rent) / 100) * 100;
  let direct = 0;
  if (received < 0) { direct = -received; received = 0; }
  return { own, pays: { [receiver]: received, [rentPayer]: total - received }, direct, receiver, rentPayer, rent, total };
}

/** Splits one freelance payment into "mine" and "not mine". */
export function jobSplit({ base = 0, vat = 0, irpf = 0 }) {
  const vatAmount = Math.round((base * vat) / 100);
  const irpfAmount = Math.round((base * irpf) / 100);
  return { base, vatAmount, irpfAmount, received: base + vatAmount - irpfAmount, mine: base - irpfAmount };
}

// ---------- Bills (fixed and one-off pending expenses)

/** Identifies an occurrence by its period, so moving the due day does not create a duplicate. */
export function billPeriod(bill, due) {
  if (bill.repeat === 'none' || !bill.repeat) return 'once';
  if (bill.repeat === 'week' || bill.repeat === '2weeks') return due;
  if (bill.repeat === 'year') return due.slice(0, 4);
  return monthOf(due);
}
export const billPaymentId = (bill, due) => `pay-${bill.id}-${billPeriod(bill, due)}`;

/** Unpaid occurrences from the start of each bill up to `to`. */
export function pendingBills(bills, moves, to) {
  const settled = new Set(moves.filter((m) => m.bill).map((m) => m.id));
  return bills
    .flatMap((bill) => occurrences(bill, bill.date, to)
      .filter((due) => !settled.has(billPaymentId(bill, due)))
      .map((due) => ({ bill, due, id: billPaymentId(bill, due) })))
    .sort((x, y) => x.due.localeCompare(y.due) || x.bill.title.localeCompare(y.bill.title));
}

// ---------- Shared account

export function commonEffect(move) {
  if (move.account !== 'common') return 0;
  if (move.type === 'expense') return -move.amount;
  if (move.type === 'income' || move.type === 'contribution' || move.type === 'adjust') return move.amount;
  return 0;
}
export const commonBalance = (moves, now) => sum(moves.filter((m) => m.date <= now), commonEffect);
export const contributionId = (ym, person) => `contrib-${ym}-${person}`;

/** Spending by category, biggest first. */
export function byCategory(moves, ym, account = 'common') {
  const totals = new Map();
  for (const m of moves) {
    if (m.type !== 'expense' || m.account !== account || monthOf(m.date) !== ym) continue;
    totals.set(m.category || 'Otros', (totals.get(m.category || 'Otros') ?? 0) + m.amount);
  }
  const all = sum([...totals], ([, amount]) => amount);
  return [...totals].map(([category, amount]) => ({ category, amount, share: all ? amount / all : 0 })).sort((x, y) => y.amount - x.amount);
}

// ---------- Each person

const inRange = (date, from, to) => Boolean(date) && date >= from && date <= to;

/** What a person really earned: income + own part of paid jobs − work expenses. */
export function earned(person, moves, jobs, from, to) {
  const own = moves.filter((m) => m.account === person && inRange(m.date, from, to));
  const paid = jobs.filter((j) => j.account === person && j.paidDate && inRange(j.paidDate, from, to)).map(jobSplit);
  const income = sum(own.filter((m) => m.type === 'income'), (m) => m.amount);
  const work = sum(own.filter((m) => m.type === 'expense' && m.work), (m) => m.amount);
  const received = sum(paid, (j) => j.received);
  const vat = sum(paid, (j) => j.vatAmount);
  const jobsMine = sum(paid, (j) => j.mine);
  return { income, work, received, vat, jobsMine, jobCount: paid.length, net: income + jobsMine - work };
}

export function personMonth(person, ym, { moves, jobs, plan, now }) {
  const from = monthStart(ym);
  const to = monthEnd(ym);
  const e = earned(person, moves, jobs, from, to);
  const done = moves.find((m) => m.id === contributionId(ym, person));
  // A month that is over only counts what was really put in.
  const planned = plan && ym >= monthOf(now) ? contributions(plan).pays[person] : 0;
  const contribution = done ? done.amount : planned;
  const personal = sum(moves.filter((m) => m.account === person && m.type === 'expense' && !m.work && inRange(m.date, from, to)), (m) => m.amount);
  return { ...e, contribution, contributionDone: Boolean(done), personal, left: e.net - contribution - personal };
}

/** VAT collected and not yet handed over to the tax office. */
export function taxPot(person, moves, jobs) {
  const collected = sum(jobs.filter((j) => j.account === person && j.paidDate), (j) => jobSplit(j).vatAmount);
  return collected - sum(moves.filter((m) => m.type === 'tax' && m.account === person), (m) => m.amount);
}

/** Real split of what both have earned since January, or null while there is too little data. */
export function yearShare(moves, jobs, now) {
  const from = `${now.slice(0, 4)}-01-01`;
  const net = { a: earned('a', moves, jobs, from, now).net, b: earned('b', moves, jobs, from, now).net };
  const months = { a: new Set(), b: new Set() };
  for (const m of moves) if (m.type === 'income' && months[m.account] && inRange(m.date, from, now)) months[m.account].add(monthOf(m.date));
  for (const j of jobs) if (inRange(j.paidDate, from, now)) months[j.account]?.add(monthOf(j.paidDate));
  if (!months.a.size || !months.b.size || net.a <= 0 || net.b <= 0) return null;
  return { shareA: net.a / (net.a + net.b), net, months: Math.min(months.a.size, months.b.size) };
}
export const SHARE_ALERT = 0.05;
export const SHARE_MIN_MONTHS = 3;

// ---------- Calendar (shared with the daily notification script)

/** Map of day → entries, for events and unpaid bills. */
export function agenda({ events, bills, moves }, from, to) {
  const days = new Map();
  const add = (day, entry) => { if (day >= from && day <= to) (days.get(day) ?? days.set(day, []).get(day)).push(entry); };
  for (const event of events) {
    const length = event.end && event.end > event.date ? Math.min(366, Math.round((Date.parse(event.end) - Date.parse(event.date)) / 86400000)) : 0;
    for (const start of occurrences(event, addDays(from, -length), to)) {
      for (let i = 0; i <= length; i++) add(addDays(start, i), { kind: 'event', event, start, done: Boolean(event.done?.includes(start)) });
    }
  }
  for (const p of pendingBills(bills, moves, to)) add(p.due, { kind: 'bill', ...p });
  const rank = (x) => (x.kind === 'bill' ? '2' : x.event.time ? `1${x.event.time}` : '0');
  for (const list of days.values()) list.sort((x, y) => rank(x).localeCompare(rank(y)));
  return days;
}

/** Without an end time, an event counts as one hour long. One of several days is never over by the clock. */
function isOver({ date, end, time, endTime }, clock) {
  if (!time || end > date) return false;
  const [h, m] = time.split(':');
  return clock >= (endTime || `${String(Number(h) + 1).padStart(2, '0')}:${m}`);
}

/** What comes next, once per event: a weekly one shows only its next day. `skipDay` is the day already on screen; `clock` ('HH:MM') leaves out what is already over today. */
export function upcoming(events, from, to, skipDay, clock) {
  const days = agenda({ events, bills: [], moves: [] }, from, to);
  const shown = new Set((days.get(skipDay) ?? []).map((x) => x.event.id + x.start));
  const seen = new Set();
  return [...days.keys()].sort().flatMap((day) => days.get(day)
    .filter((x) => !x.done && !(clock && day === from && isOver(x.event, clock)) && !shown.has(x.event.id + x.start) && !seen.has(x.event.id) && seen.add(x.event.id))
    .map((x) => ({ ...x, day })));
}
