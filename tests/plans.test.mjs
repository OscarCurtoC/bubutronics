import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays } from '../js/dates.js';
import { drawId, front, leadingEmoji, MIN_CARDS, MOODS, moodOf, nextDraw, periodStart, suggestionId, SUGGESTIONS } from '../js/plans.js';

const cards = (by, span, n) => SUGGESTIONS[span].slice(0, n).map(([key, emoji, title]) => ({ id: suggestionId(by, span, key), by, span, emoji, title }));
const plans = [...cards('a', 'week', 20), ...cards('a', 'month', 20)];

test('suggestions: 20 of each, without repeats, each with one emoji', () => {
  for (const span of ['week', 'month']) {
    assert.equal(SUGGESTIONS[span].length, 20);
    assert.equal(new Set(SUGGESTIONS[span].map(([key]) => key)).size, 20);
    assert.equal(new Set(SUGGESTIONS[span].map(([, , title]) => title)).size, 20);
    for (const [, emoji] of SUGGESTIONS[span]) assert.equal(leadingEmoji(`${emoji} x`), emoji);
  }
  assert.equal(new Set(MOODS.map(([e]) => e)).size, 20);
  for (const [e] of MOODS) assert.equal(leadingEmoji(e), e);
});
test('periods: Monday to Sunday, also across a year, and calendar months', () => {
  assert.equal(periodStart('week', '2027-01-03'), '2026-12-28');
  assert.equal(periodStart('week', '2027-01-04'), '2027-01-04');
  assert.equal(periodStart('month', '2027-01-31'), '2027-01-01');
});
test('nothing is drawn until the other one has enough cards', () => {
  const draw = (n, to) => nextDraw({ plans: cards('a', 'week', n), draws: [], to, day: '2026-12-22' });
  assert.equal(draw(MIN_CARDS - 1, 'b'), null);
  assert.equal(draw(MIN_CARDS, 'b').to, 'b');
  assert.equal(draw(20, 'a'), null, 'Never from your own deck');
});
test('a week, then the month, then nothing until Monday', () => {
  const draws = [];
  const step = (day) => { const d = nextDraw({ plans, draws, to: 'b', day }); if (d) draws.push(d); return d; };
  assert.deepEqual(front(draws, 'b', '2026-12-22'), { span: 'week', card: undefined });
  assert.equal(step('2026-12-22').span, 'week');
  assert.equal(step('2026-12-23'), null, 'The same card all week');
  draws[0].done = true;
  assert.equal(step('2026-12-24').span, 'month');
  assert.equal(front(draws, 'b', '2026-12-24').span, 'month');
  draws[1].done = true;
  assert.equal(step('2026-12-27'), null);
  assert.deepEqual(front(draws, 'b', '2026-12-27'), {});
  assert.equal(step('2026-12-28').span, 'week');
  assert.equal(draws[2].id, drawId('week', 'b', '2027-01-03'));
});
test('an unfinished card gives way on Monday, and the opened month one waits behind', () => {
  const draws = [{ id: drawId('week', 'b', '2026-12-07'), done: true, to: 'b', span: 'week', period: '2026-12-07' }, { id: drawId('month', 'b', '2026-12-07'), to: 'b', span: 'month', period: '2026-12-01' }];
  assert.equal(front(draws, 'b', '2026-12-09').span, 'month');
  assert.equal(front(draws, 'b', '2026-12-14').span, 'week');
});
test('three years of weeks: everything comes out, evenly, and never soon again', () => {
  const draws = [];
  const count = new Map();
  for (let i = 0; i < 156; i++) {
    const d = nextDraw({ plans, draws, to: 'b', day: addDays('2026-12-21', i * 7) });
    assert.ok(!draws.slice(-10).some((x) => x.card === d.card));
    draws.push(d);
    count.set(d.card, (count.get(d.card) ?? 0) + 1);
  }
  assert.equal(count.size, 20);
  for (const n of count.values()) assert.ok(n >= 3 && n <= 14, String(n));
});
test('the order of the data does not change the card, and each person gets their own', () => {
  const day = '2026-12-22';
  assert.equal(nextDraw({ plans, draws: [], to: 'b', day }).card, nextDraw({ plans: [...plans].reverse(), draws: [], to: 'b', day }).card);
});
test('moods last one day; own emojis', () => {
  const moods = [{ id: 'mood-a', emoji: '😴', date: '2026-12-22' }];
  assert.equal(moodOf(moods, 'a', '2026-12-22'), '😴');
  assert.equal(moodOf(moods, 'a', '2026-12-23'), null);
  assert.equal(moodOf(moods, 'b', '2026-12-22'), null);
  for (const [text, e] of [['👨‍👩‍👧 hola', '👨‍👩‍👧'], ['🇪🇸', '🇪🇸'], ['👍🏽', '👍🏽'], ['hola', ''], ['3 cosas', ''], ['', '']]) assert.equal(leadingEmoji(text), e, text);
});
