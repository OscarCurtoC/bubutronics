import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../js/dates.js';
import * as F from '../js/finance.js';
import * as G from '../js/groceries.js';

test('month maths clamps and never decays', () => {
  assert.equal(D.addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(D.addMonths('2026-11-30', 3), '2027-02-28');
  assert.equal(D.addMonths('2026-03-15', -3), '2025-12-15');
  assert.deepEqual(D.occurrences({ date: '2026-01-31', repeat: 'month' }, '2026-01-01', '2026-04-30'), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
});
test('month grid starts on Monday', () => {
  const g = D.monthGrid('2026-12');
  assert.equal(g[0][0], '2026-11-30');
  assert.equal(g.at(-1)[6], '2027-01-03');
  assert.equal(D.weekday('2026-12-13'), 6);
});
test('repeats: weekly far ahead, until, except, leap year', () => {
  assert.deepEqual(D.occurrences({ date: '2026-01-05', repeat: 'week' }, '2026-12-01', '2026-12-14'), ['2026-12-07', '2026-12-14']);
  assert.deepEqual(D.occurrences({ date: '2026-12-01', repeat: 'week', until: '2026-12-15', except: ['2026-12-08'] }, '2026-12-01', '2026-12-31'), ['2026-12-01', '2026-12-15']);
  assert.deepEqual(D.occurrences({ date: '2024-02-29', repeat: 'year' }, '2027-01-01', '2028-12-31'), ['2027-02-28', '2028-02-29']);
  assert.deepEqual(D.occurrences({ date: '2026-12-13' }, '2026-12-14', '2026-12-20'), []);
});
test('money parsing', () => {
  for (const [t, c] of [['12,50', 1250], ['12.5', 1250], ['1.250', 125000], ['1.250,50 €', 125050], ['730', 73000], ['', null], ['abc', null], ['1,2,3', null]]) assert.equal(F.parseMoney(t), c, t);
});
const plan = { from: '2026-01', total: 100000, rent: 20000, rentPayer: 'b', shareA: 0.55444 };
test('contributions: rent goes through the pot, rounded to euros', () => {
  const c = F.contributions(plan);
  assert.deepEqual(c.pays, { a: 35400, b: 64600 });
  assert.deepEqual(c.own, { a: 55444, b: 44556 });
});
test('contributions never go negative', () => {
  const c = F.contributions({ ...plan, shareA: 0.1 });
  assert.deepEqual(c.pays, { a: 0, b: 100000 });
  assert.equal(c.direct, 10000);
});
test('freelance payment split', () => {
  assert.deepEqual(F.jobSplit({ base: 100000, vat: 21, irpf: 15 }), { base: 100000, vatAmount: 21000, irpfAmount: 15000, received: 106000, mine: 85000 });
});
test('bills: pending, paid, moved due day, overdue', () => {
  const bill = { id: 'x', title: 'Luz', date: '2026-11-05', repeat: 'month', amount: 6000, account: 'common' };
  const paid = [{ id: F.billPaymentId(bill, '2026-11-05'), bill: 'x', type: 'expense', account: 'common', amount: 6000, date: '2026-11-06' }];
  assert.deepEqual(F.pendingBills([bill], [], '2026-12-31').map((p) => p.due), ['2026-11-05', '2026-12-05']);
  assert.deepEqual(F.pendingBills([bill], paid, '2026-12-31').map((p) => p.due), ['2026-12-05']);
  assert.deepEqual(F.pendingBills([{ ...bill, date: '2026-11-20' }], paid, '2026-12-31').map((p) => p.due), ['2026-12-20']);
});
test('shared balance ignores the future, personal moves and skips', () => {
  const moves = [
    { type: 'adjust', account: 'common', amount: 10000, date: '2026-12-01' },
    { type: 'contribution', account: 'common', amount: 10000, date: '2026-12-01' },
    { type: 'expense', account: 'common', amount: 5000, date: '2026-12-03' },
    { type: 'expense', account: 'common', amount: 9999, date: '2026-12-30' },
    { type: 'expense', account: 'a', amount: 700, date: '2026-12-03' },
    { type: 'skip', account: 'common', amount: 0, date: '2026-12-03' },
  ];
  assert.equal(F.commonBalance(moves, '2026-12-13'), 15000);
});
test('person month, tax pot and year share', () => {
  const now = '2026-12-13';
  const jobs = [{ account: 'b', base: 100000, vat: 21, irpf: 15, paidDate: '2026-12-02' }, { account: 'b', base: 50000, vat: 21, irpf: 15, paidDate: '' }];
  const moves = [
    { id: '1', type: 'expense', account: 'b', work: true, amount: 30000, date: '2026-12-01' },
    { id: '2', type: 'expense', account: 'b', amount: 2000, date: '2026-12-05' },
    { id: '3', type: 'tax', account: 'b', amount: 5000, date: '2026-12-06' },
    { id: '4', type: 'income', account: 'a', amount: 55000, date: '2026-12-01' },
  ];
  const b = F.personMonth('b', '2026-12', { moves, jobs, plan, now });
  assert.equal(b.net, 55000);
  assert.equal(b.left, 55000 - 64600 - 2000);
  assert.equal(F.personMonth('b', '2026-11', { moves, jobs, plan, now }).contribution, 0);
  assert.equal(F.taxPot('b', moves, jobs), 16000);
  assert.equal(F.yearShare(moves, jobs, now).shareA, 0.5);
  assert.equal(F.yearShare([], jobs, now), null);
});
test('agenda covers multi-day events that began before the range', () => {
  const a = F.agenda({ events: [{ id: 'e', title: 'Viaje', date: '2026-11-29', end: '2026-12-02' }], bills: [], moves: [] }, '2026-12-01', '2026-12-31');
  assert.deepEqual([...a.keys()], ['2026-12-01', '2026-12-02']);
});
test('groceries', () => {
  assert.deepEqual(G.parseItem('2 leche'), { qty: '2', name: 'Leche' });
  assert.deepEqual(G.parseItem('500 g de arroz'), { qty: '500 g', name: 'Arroz' });
  assert.deepEqual(G.parseItem('huevos x2'), { qty: '2', name: 'Huevos' });
  for (const [n, s] of [['Tomates', 'Fruta y verdura'], ['tomate frito', 'Despensa'], ['Pan de molde', 'Panadería'], ['Limones', 'Fruta y verdura'], ['yogures', 'Lácteos y huevos'], ['Papel higiénico', 'Higiene'], ['Champiñones', 'Fruta y verdura'], ['pilas', 'Otros'], ['Panecillos raros', 'Otros'], ['Leche', 'Lácteos y huevos']]) assert.equal(G.guessSection(n), s, n);
});
test('event emoji: from the title, chosen, or by type', async () => {
  const { eventEmoji, SECTION_LOOK } = await import('../js/emoji.js');
  for (const [title, e] of [['Pedir cita en el dentista', '🦷'], ['Cumpleaños de Ana', '🎂'], ['Cena con unas amigas', '🍽️'], ['Quedar con unas amigas', '📅'], ['Sesión de fotos', '📸'], ['San Juan', '📅']]) assert.equal(eventEmoji({ title, type: 'event' }), e, title);
  assert.equal(eventEmoji({ title: 'Cena', emoji: '❤️' }), '❤️');
  assert.equal(eventEmoji({ title: 'Cosas', type: 'reminder' }), '🔔');
  for (const s of G.SECTIONS) assert.ok(SECTION_LOOK[s], s);
});
test('upcoming: once per event, in order, without what is on screen or done', () => {
  const events = [
    { id: 'far', title: 'Viaje', date: '2026-12-20', end: '2026-12-22' },
    { id: 'week', title: 'Yoga', date: '2026-12-06', repeat: 'week' },
    { id: 'today', title: 'Cena', date: '2026-12-13', end: '2026-12-14' },
    { id: 'done', title: 'Llamar', type: 'reminder', date: '2026-12-15', done: ['2026-12-15'] },
    { id: 'late', title: 'Lejos', date: '2027-06-01' },
    { id: 'soon', title: 'Cine', date: '2026-12-14', time: '20:00' },
  ];
  const list = F.upcoming(events, '2026-12-13', '2027-02-11', '2026-12-13');
  assert.deepEqual(list.map((x) => [x.event.id, x.day]), [['soon', '2026-12-14'], ['far', '2026-12-20'], ['week', '2026-12-20']]);
});
test('holidays: real dates on the right weekday, and every module is cached for offline use', async () => {
  const { HOLIDAYS, nextHoliday } = await import('../js/holidays.js');
  for (const day of Object.keys(HOLIDAYS)) assert.equal(D.addDays(day, 0), day);
  assert.equal(D.weekday('2027-03-26'), 4); // Good Friday
  assert.equal(nextHoliday('2026-12-25'), '2026-12-26');
  assert.equal(D.weekday('2027-03-29'), 0); // Easter Monday
  assert.equal(Object.keys(HOLIDAYS).filter((d) => d.startsWith('2027')).length, 12); // As in the official calendar
  assert.equal(nextHoliday('2027-12-25'), undefined);
  const { readdirSync, readFileSync } = await import('node:fs');
  const root = new URL('../', import.meta.url);
  const sw = readFileSync(new URL('sw.js', root), 'utf8');
  for (const dir of ['js/', 'js/views/']) for (const f of readdirSync(new URL(dir, root))) if (f.endsWith('.js')) assert.ok(sw.includes(`'${dir}${f}'`), f);
});
