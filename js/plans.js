// The game of plans, without interface: each one fills two decks for the other, and a card is drawn from them
// every week. Completing it opens the one of the month. Shared by the web and the iPhone widget.
import { addDays, monthOf, monthStart, weekday } from './dates.js';
import { other } from './finance.js';

/** With fewer cards it would be easy to guess which one came out. */
export const MIN_CARDS = 10;

/** [key, emoji, title]. The key is part of the saved id: titles can change, keys cannot. */
export const SUGGESTIONS = {
  week: [
    ['cena', '🕯️', 'Cena romántica en casa'],
    ['masaje', '💆', 'Un masaje de los buenos'],
    ['cine', '🎬', 'Ir al cine'],
    ['desayuno', '🥐', 'Desayuno en la cama'],
    ['receta', '👩‍🍳', 'Cocinar juntos una receta nueva'],
    ['atardecer', '🌅', 'Paseo para ver el atardecer'],
    ['juegos', '🎲', 'Noche de juegos de mesa'],
    ['peli', '🍿', 'Peli, manta y palomitas'],
    ['picnic', '🧺', 'Pícnic improvisado'],
    ['cafe', '☕', 'Probar una cafetería nueva'],
    ['bano', '🛁', 'Baño relajante con velas'],
    ['bailar', '💃', 'Bailar en el salón'],
    ['carta', '💌', 'Escribir una carta de amor'],
    ['sinmovil', '📵', 'Una tarde entera sin móviles'],
    ['helado', '🍦', 'Salir a por un helado'],
    ['museo', '🖼️', 'Visitar un museo o una exposición'],
    ['deporte', '🏃', 'Hacer deporte juntos'],
    ['karaoke', '🎤', 'Karaoke en casa'],
    ['tapas', '🍢', 'Ruta de tapas por el barrio'],
    ['postre', '🍰', 'Postre sorpresa'],
  ],
  month: [
    ['montana', '⛰️', 'Excursión a la montaña'],
    ['escapada', '🧳', 'Escapada de fin de semana'],
    ['spa', '🧖', 'Tarde de spa'],
    ['concierto', '🎶', 'Ir a un concierto'],
    ['teatro', '🎭', 'Noche de teatro'],
    ['restaurante', '🍽️', 'Cenar en un restaurante especial'],
    ['pueblo', '🏘️', 'Descubrir un pueblo nuevo'],
    ['bici', '🚲', 'Ruta en bici'],
    ['atracciones', '🎢', 'Día en un parque de atracciones'],
    ['ceramica', '🏺', 'Taller de cerámica'],
    ['cocina', '🍣', 'Clase de cocina'],
    ['cata', '🍷', 'Cata de vinos o de quesos'],
    ['playa', '🏖️', 'Día de playa o de cala escondida'],
    ['fotos', '📸', 'Sesión de fotos juntos'],
    ['escape', '🗝️', 'Escape room'],
    ['hotel', '🏨', 'Una noche de hotel'],
    ['estrellas', '🌌', 'Ver las estrellas lejos de la ciudad'],
    ['kayak', '🛶', 'Kayak o pádel surf'],
    ['caballo', '🐴', 'Paseo a caballo'],
    ['sorpresa', '🎁', 'Un día sorpresa de principio a fin'],
  ],
};

export const periodStart = (span, day) => (span === 'week' ? addDays(day, -weekday(day)) : monthStart(monthOf(day)));
export const suggestionId = (by, span, key) => `plan-${by}-${span}-${key}`;
/** One draw per person and period, so two devices can never keep two different cards. */
export const drawId = (span, to, day) => `draw-${span}-${periodStart(span, day)}-${to}`;
export const deck = (plans, by, span) => plans.filter((p) => p.by === by && p.span === span);

// The same data gives the same card on every device, yet it cannot be guessed by looking.
function hash(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

function pick({ plans, draws, to, span, day }) {
  const cards = deck(plans, other(to), span);
  if (cards.length < MIN_CARDS) return null;
  // Only the last half is kept out: with no repeats at all, the author could work out the last ones.
  const recent = draws.filter((d) => d.to === to && d.span === span)
    .sort((x, y) => y.period.localeCompare(x.period)).slice(0, Math.floor(cards.length / 2)).map((d) => d.card);
  const id = drawId(span, to, day);
  const rank = (c) => hash(`${id}|${c.id}`);
  const [card] = cards.filter((c) => !recent.includes(c.id)).sort((x, y) => rank(x) - rank(y) || x.id.localeCompare(y.id));
  return { id, to, span, period: periodStart(span, day), card: card.id, emoji: card.emoji, title: card.title, done: false };
}

/** The card that has to be drawn now for this person, or null. */
export function nextDraw({ plans, draws, to, day }) {
  const drawn = (span) => draws.find((d) => d.id === drawId(span, to, day));
  if (!drawn('week')) return pick({ plans, draws, to, span: 'week', day });
  return drawn('week').done && !drawn('month') ? pick({ plans, draws, to, span: 'month', day }) : null;
}

/** What is on the table: { span, card }. Without a card, that deck is not ready; without a span, everything is done. */
export function front(draws, to, day) {
  for (const span of ['week', 'month']) {
    const card = draws.find((d) => d.id === drawId(span, to, day));
    if (!card?.done) return { span, card };
  }
  return {};
}

// ---------- How each one is today

export const MOODS = [
  ['😊', 'Feliz'], ['🥰', 'Con amor'], ['🤩', 'Con ilusión'], ['😎', 'A tope'], ['😌', 'En calma'],
  ['🥳', 'De fiesta'], ['🤪', 'Con ganas de tonterías'], ['😏', 'Con ganas de mimos'], ['💪', 'Con energía'], ['🤓', 'En modo trabajo'],
  ['😴', 'Con sueño'], ['🫠', 'Sin pilas'], ['😵‍💫', 'Con mil cosas'], ['😰', 'Con agobio'], ['😤', 'De mal humor'],
  ['😢', 'Triste'], ['🥺', 'Necesito un abrazo'], ['🤒', 'Con malestar'], ['🤯', 'Flipando'], ['🐻', 'Mejor no molestar'],
];
export const moodId = (person) => `mood-${person}`;
/** Only today's counts: yesterday's says nothing about now. */
export const moodOf = (moods, person, day) => moods.find((m) => m.id === moodId(person) && m.date === day)?.emoji ?? null;

/** The emoji a text starts with, whole (families, flags and skin tones are several characters), or ''. */
export function leadingEmoji(text) {
  const [first] = new Intl.Segmenter('es', { granularity: 'grapheme' }).segment(text.trim());
  return first && /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(first.segment) ? first.segment : '';
}
