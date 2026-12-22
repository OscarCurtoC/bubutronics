import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bundle } from '../widget/build.mjs';
import { addDays, today } from '../js/dates.js';
import * as F from '../js/finance.js';
import { drawId, SUGGESTIONS, suggestionId } from '../js/plans.js';
import { run, texts } from './scriptable.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const tomorrow = addDays(today(), 1);
const ROWS = [
  { id: 'e1', kind: 'event', data: { title: 'Cena', type: 'event', date: tomorrow, time: '21:00', who: 'both', repeat: 'none' } },
  { id: 'i1', kind: 'item', data: { name: 'Leche', done: false } },
  { id: 'i2', kind: 'item', data: { name: 'Pan', done: true } },
];
const PLANS = SUGGESTIONS.week.slice(0, 12).map(([key, emoji, title]) => ({ id: suggestionId('b', 'week', key), kind: 'plan', data: { by: 'b', span: 'week', emoji, title } }));
const MOOD = { id: 'mood-b', kind: 'mood', data: { emoji: '🥰', date: today() } };
const newPhone = () => ({ keys: {}, disk: {} });
/** Rotates the refresh token like the real one: each works once. */
function makeServer(rows = ROWS) {
  const s = { valid: 'r0', count: 0, rows: [...rows] };
  s.answer = async (url, { method, body, headers }) => {
    if (url.includes('grant_type=password')) return JSON.parse(body).password === 'good' ? s.issue() : { status: 400, json: {} };
    if (url.includes('grant_type=refresh_token')) return JSON.parse(body).refresh_token === s.valid ? s.issue() : { status: 400, json: {} };
    if (url.includes('/logout')) { s.valid = null; return { status: 204 }; }
    if (!headers.Authorization) return { status: 401, json: {} };
    if (url.includes('/members')) return { status: 200, json: [{ person: 'a' }] };
    if (url.includes('id=eq.settings')) return { status: 200, json: [{ names: { a: 'Ana', b: 'Bea' } }] };
    if (method === 'POST') {
      assert.match(headers.Prefer, /ignore-duplicates/);
      const fresh = JSON.parse(body).filter((x) => !s.rows.some((y) => y.id === x.id));
      s.rows.push(...fresh);
      return { status: 201, json: fresh };
    }
    const id = new URL(url).searchParams.get('id');
    if (id) return { status: 200, json: s.rows.filter((x) => `eq.${x.id}` === id) };
    return { status: 200, json: s.rows.slice(Number(new URL(url).searchParams.get('offset')), Number(new URL(url).searchParams.get('offset')) + 1000) };
  };
  s.issue = () => { s.valid = `r${++s.count}`; return { status: 200, json: { access_token: `a${s.count}`, refresh_token: s.valid, expires_in: 3600 } }; };
  return s;
}
const enter = (phone, server) => run({ phone, server: server.answer, answers: [{ fields: ['x@example.com', 'good'] }, 1] });
const expire = (phone) => { const k = Object.keys(phone.keys)[0]; phone.keys[k] = JSON.stringify({ ...JSON.parse(phone.keys[k]), until: 0 }); };

test('the published widget is up to date, cached, and uses the colours of the web', () => {
  assert.equal(read('widget/bubutronics.js'), bundle(), 'Run: npm run widget');
  assert.ok(read('sw.js').includes("'widget/bubutronics.js'"));
  const css = read('css/app.css');
  for (const [, hex] of read('widget/source.js').matchAll(/'(#[0-9a-f]{6})'/g)) assert.ok(css.includes(hex), hex);
});
test('sign in once, then every size draws', async () => {
  const [phone, server] = [newPhone(), makeServer()];
  const first = await enter(phone, server);
  assert.equal(first.widget.shown, 'medium');
  assert.ok(!JSON.stringify(phone).includes('good'), 'The password is not stored');
  for (const family of ['small', 'medium', 'large', 'accessoryRectangular', 'accessoryInline', 'accessoryCircular']) {
    const r = await run({ phone, server: server.answer, family });
    assert.ok(r.complete && r.set, family);
    const all = texts(r.set).join('|');
    if (family === 'accessoryCircular') assert.match(all, /^1\|/);
    else if (family === 'large') assert.equal(all.match(/Cena/g).length, 1);
    else if (family !== 'small' && family !== 'accessoryRectangular') assert.match(all, /Mañana 21:00 Cena/);
    if (!['accessoryCircular', 'accessoryInline'].includes(family)) assert.match(all, /Bea aún prepara/);
    for (const { url } of r.requests) if (url.includes('/records?')) assert.match(url, /kind=in\.\(event,item,plan,draw,mood\)|select=names:data->names&/);
  }
});
test('wrong password: explains it and saves nothing', async () => {
  const phone = newPhone();
  const r = await run({ phone, server: makeServer().answer, answers: [{ fields: ['x@example.com', 'bad'] }] });
  assert.match(r.alerts.at(-1).message, /contraseña no son correctos/);
  assert.deepEqual(phone, newPhone());
});
test('an expired session renews itself, also with two widgets at once', async () => {
  const [phone, server] = [newPhone(), makeServer()];
  await enter(phone, server);
  expire(phone);
  await Promise.all(['small', 'medium'].map(async (family) => assert.match(texts((await run({ phone, server: server.answer, family })).set).join('|'), /Bea aún/)));
  assert.equal(server.count, 2);
});
test('no signal: last copy; never signed in: asks to', async () => {
  const [phone, server] = [newPhone(), makeServer()];
  const offline = async () => { throw new Error('offline'); };
  assert.match(texts((await run({ phone, server: offline, family: 'small' })).set).join(), /para entrar/);
  await enter(phone, server);
  assert.match(texts((await run({ phone, server: offline, family: 'medium' })).set).join(), /Cena/);
});
test('sign out forgets everything on the phone', async () => {
  const [phone, server] = [newPhone(), makeServer()];
  await enter(phone, server);
  await run({ phone, server: server.answer, answers: [4] });
  assert.deepEqual(phone, newPhone());
});
test('more than one page of records', async () => {
  const [phone, server] = [newPhone(), makeServer([...Array(1500)].map((_, i) => ({ id: `i${i}`, kind: 'item', data: { done: false } })))];
  await enter(phone, server);
  assert.match(texts((await run({ phone, server: server.answer, family: 'medium' })).set).join(), /🛒 1500/);
});
test('what is over today gives way to what comes next', () => {
  const at = (clock, e) => F.upcoming([{ id: 'x', title: 'X', date: '2026-12-13', ...e }], '2026-12-13', '2026-12-31', undefined, clock).map((x) => x.day);
  assert.deepEqual(at('10:59', { time: '10:00' }), ['2026-12-13']);
  assert.deepEqual(at('11:00', { time: '10:00' }), []);
  assert.deepEqual(at('11:00', { time: '10:00', repeat: 'week' }), ['2026-12-20']);
  assert.deepEqual(at('13:00', { time: '10:00', endTime: '14:00' }), ['2026-12-13']);
  assert.deepEqual(at('23:59', { time: '23:30' }), ['2026-12-13']);
  assert.deepEqual(at('23:59', {}), ['2026-12-13']);
});

test('the widget draws the card once, keeps it, and shows the moods', async () => {
  const [phone, server] = [newPhone(), makeServer([...ROWS, ...PLANS, MOOD])];
  await enter(phone, server);
  const saved = server.rows.filter((r) => r.kind === 'draw');
  assert.deepEqual(saved.map((r) => r.id), [drawId('week', 'a', today())]);
  assert.equal(saved[0].data.id, undefined);
  const see = async (family) => texts((await run({ phone, server: server.answer, family })).set).join('|');
  for (const family of ['small', 'medium', 'large', 'accessoryRectangular']) { const all = await see(family); assert.ok(all.includes(saved[0].data.title), family); assert.ok(all.includes('🥰'), family); }
  saved[0].data.done = true;
  assert.match(await see('medium'), /Tu plan del mes\|.*Bea aún prepara/);
  assert.equal(server.rows.filter((r) => r.kind === 'draw').length, 1);
});
test('if another device drew first, its card wins', async () => {
  const [phone, server] = [newPhone(), makeServer([...ROWS, ...PLANS])];
  const theirs = { id: drawId('week', 'a', today()), kind: 'draw', data: { to: 'a', span: 'week', period: today(), card: 'x', emoji: '🦄', title: 'La otra', done: false } };
  const slow = async (url, request) => { if (request.method === 'POST' && url.includes('/records')) server.rows.push(theirs); return server.answer(url, request); };
  await enter(phone, { answer: slow });
  assert.ok(phone.disk['lib/bubutronics.json'].includes('La otra'));
});
test('the parameter "calendario" keeps the list of events', async () => {
  const [phone, server] = [newPhone(), makeServer()];
  await enter(phone, server);
  assert.match(texts((await run({ phone, server: server.answer, family: 'medium', parameter: 'Calendario ' })).set).join('|'), /1 por comprar\|.*Cena/);
});
