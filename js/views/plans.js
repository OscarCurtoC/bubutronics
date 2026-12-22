import { html, useEffect, useState } from '../../vendor/preact-htm.js';
import * as store from '../store.js';
import { addDays, monthEnd, monthOf, relativeDay, today } from '../dates.js';
import { other } from '../finance.js';
import { eventEmoji } from '../emoji.js';
import { deck, drawId, front, leadingEmoji, MIN_CARDS, MOODS, moodId, moodOf, nextDraw, periodStart, suggestionId, SUGGESTIONS } from '../plans.js';
import { Check, closeSheet, cx, DangerButton, Field, FieldGroup, Group, Header, Icon, nameOf, notify, openSheet, Row, Sheet, Text } from '../ui.js';
import { session, isConfigured } from '../sync.js';

const DONE_SHORT = 5;
const SPAN = {
  week: { label: 'Tu plan de la semana', deck: 'Semanales' },
  month: { label: 'Tu plan del mes', deck: 'Mensuales' },
};

export function PlansView() {
  const me = session.person;
  const partner = other(me);
  const now = today();
  const [plans, draws] = [store.all('plan'), store.all('draw')];
  // Only with the server's data in hand: the widget may have drawn this week's card already.
  const due = (!isConfigured || session.fresh) && nextDraw({ plans, draws, to: me, day: now });
  useEffect(() => { if (due) store.put('draw', due, due.id); }, [due && due.id]);

  const table = front(draws, me, now);
  const month = draws.find((d) => d.id === drawId('month', me, now));
  const finish = (card, done = true) => {
    store.patch(card.id, { done, doneAt: done ? now : null });
    if (done) notify('¡Plan cumplido!', () => store.patch(card.id, { done: false, doneAt: null }));
  };

  return html`<${Header} title="Planes" />
    <div class="plans">
      <div class="col">
        <section class="moods" aria-label="Cómo estáis hoy">
          <${Mood} person=${me} now=${now} mine />
          <${Mood} person=${partner} now=${now} />
        </section>
        <${Front} key=${table.card?.id ?? table.span ?? 'done'} table=${table} from=${partner} now=${now} onDone=${finish} />
        ${table.span === 'week' && table.card && (month
          ? html`<div class="group-body under"><div class="row item">
              <${Check} checked=${month.done} label=${`${month.title}, cumplido`} onChange=${(done) => finish(month, done)} />
              <span class="row-main"><span class="row-title">${month.emoji} ${month.title}</span><span class="row-sub">Tu plan del mes</span></span></div></div>`
          : html`<p class="note under"><span aria-hidden="true">🔒 </span>Al cumplirla se descubre tu tarjeta del mes.</p>`)}
      </div>
      <div class="col">
        <${Group} title=${`Tus tarjetas para ${nameOf(partner)}`}>
          ${['week', 'month'].map((span) => {
            const n = deck(plans, me, span).length;
            return html`<${Row} key=${span} title=${SPAN[span].deck} sub=${n < MIN_CARDS ? `Te faltan ${MIN_CARDS - n} para jugar` : 'Listas para jugar'} tone=${n < MIN_CARDS ? 'warn' : null} value=${String(n)} opens onClick=${() => openSheet(DeckSheet, { span })} />`;
          })}
        <//>
        <p class="note">${partnerNews(draws, partner, now)}</p>
        <${Done} draws=${draws} now=${now} />
      </div>
    </div>`;
}

/** Says how it is going without giving away the card. */
function partnerNews(draws, partner, now) {
  const { span, card } = front(draws, partner, now);
  const name = nameOf(partner);
  if (!span) return `${name} ha cumplido sus dos planes.`;
  if (span === 'month') return `${name} ya ha cumplido el plan de la semana.`;
  return card ? `${name} ya tiene una de tus tarjetas. Cuál es, es secreto.` : `${name} todavía no ha recibido la tarjeta de esta semana.`;
}

function Front({ table: { span, card }, from, now, onDone }) {
  if (!card) return html`<section class="plan-card tint-both is-empty">
    <span class="plan-emoji" aria-hidden="true">${span ? '🤫' : '🎉'}</span>
    <h2>${span ? `${nameOf(from)} aún prepara tus tarjetas` : '¡Todo cumplido!'}</h2>
    <p>${span ? `Saldrá una al azar cuando haya elegido ${MIN_CARDS} ${span === 'week' ? 'semanales' : 'mensuales'}.` : 'El lunes tendrás una tarjeta nueva.'}</p>
  </section>`;
  const last = span === 'week' ? addDays(periodStart('week', now), 6) : monthEnd(monthOf(now));
  return html`<div class=${cx('pile', span === 'week' && 'has-next')}><section class=${`plan-card tint-${from}`}>
    <p class="plan-label">${SPAN[span].label}</p>
    <span class="plan-emoji" aria-hidden="true">${card.emoji}</span>
    <h2>${card.title}</h2>
    <p>De ${nameOf(from)}. ${last === now ? 'Hoy es el último día.' : `Hasta el ${span === 'week' ? 'domingo' : `día ${Number(last.slice(8))}`}.`}</p>
    <button class="button" onClick=${() => onDone(card)}><${Icon} name="check" size=${18} />Lo hemos hecho</button>
  </section></div>`;
}

function Done({ draws, now }) {
  const [all, setAll] = useState(false);
  const list = draws.filter((d) => d.done).sort((x, y) => (y.doneAt ?? '').localeCompare(x.doneAt ?? '') || y.id.localeCompare(x.id));
  if (!list.length) return null;
  return html`<${Group} title="Planes cumplidos" action=${html`<span class="group-total num">${list.length}</span>`}>
    ${(all ? list : list.slice(0, DONE_SHORT)).map((d) => html`<${Row} key=${d.id} lead=${html`<span class="card-emoji" aria-hidden="true">${d.emoji}</span>`} title=${d.title} sub=${`Le tocó a ${nameOf(d.to)}, ${relativeDay(d.doneAt ?? d.period, now).toLowerCase()}`} />`)}
    ${list.length > DONE_SHORT && html`<button class="row more-row" onClick=${() => setAll(!all)}>${all ? 'Ver menos' : `Ver los ${list.length}`}</button>`}
  <//>`;
}

// ---------- Today's mood

function Mood({ person, now, mine }) {
  const emoji = moodOf(store.all('mood'), person, now);
  const label = MOODS.find(([e]) => e === emoji)?.[1];
  const inner = html`<span class="mood-emoji" aria-hidden="true">${emoji ?? (mine ? html`<${Icon} name="plus" />` : '·')}</span>
    <span class="mood-text"><strong>${mine ? 'Tú' : nameOf(person)}</strong><span>${emoji ? label ?? 'Hoy' : mine ? '¿Cómo estás?' : 'Sin decir'}</span></span>`;
  const name = `mood tint-${person}`;
  return mine ? html`<button type="button" class=${name} onClick=${() => openSheet(MoodSheet, { emoji })}>${inner}</button>` : html`<div class=${name}>${inner}</div>`;
}

function MoodSheet({ emoji }) {
  const [text, setText] = useState('');
  const choose = (value) => { store.put('mood', { emoji: value, date: today() }, moodId(session.person)); closeSheet(); };
  const save = () => {
    const own = leadingEmoji(text);
    if (!own) return 'Toca uno de la lista o escribe un emoji.';
    choose(own);
  };
  return html`<${Sheet} title="¿Cómo estás hoy?" onSubmit=${save}>
    <div class="mood-grid">${MOODS.map(([e, label]) => html`<button type="button" key=${e} aria-pressed=${e === emoji ? 'true' : 'false'} onClick=${() => choose(e)}><span aria-hidden="true">${e}</span><small>${label}</small></button>`)}</div>
    <${FieldGroup}><${Field} label="Otro emoji"><${Text} value=${text} onInput=${setText} placeholder="Del teclado" /><//><//>
    <p class="note">Se ve en los dos widgets y se borra solo al acabar el día.</p>
    ${emoji && html`<${DangerButton} onClick=${() => { store.remove(moodId(session.person)); closeSheet(); }}>Quitar<//>`}
  <//>`;
}

// ---------- Decks

function DeckSheet({ span }) {
  const me = session.person;
  const [text, setText] = useState('');
  const mine = deck(store.all('plan'), me, span);
  const chosen = new Set(mine.map((p) => p.id));
  const ideas = SUGGESTIONS[span].map(([key, emoji, title]) => ({ id: suggestionId(me, span, key), emoji, title }));
  const own = mine.filter((p) => !ideas.some((i) => i.id === p.id));
  const add = ({ id, emoji, title }) => store.put('plan', { by: me, span, emoji, title }, id);
  const addOwn = () => {
    const emoji = leadingEmoji(text);
    const title = text.trim().slice(emoji.length).trim();
    if (!title) return;
    add({ emoji: emoji || eventEmoji({ title, type: 'special' }), title: title.charAt(0).toUpperCase() + title.slice(1) });
    setText('');
  };
  const missing = MIN_CARDS - mine.length;
  const everyIdea = ideas.every((i) => chosen.has(i.id));
  return html`<${Sheet} title=${SPAN[span].deck} cancel="Listo">
    <p class="prose deck-status" role="status">${missing > 0 ? html`Elige al menos ${MIN_CARDS}. <strong>Te faltan ${missing}.</strong>` : html`<strong>${mine.length} elegidas.</strong> A ${nameOf(other(me))} le saldrá una al azar.`}</p>
    <div class="add-line"><${Icon} name="plus" size=${20} /><${Text} value=${text} onInput=${setText} aria-label="Añadir una tarjeta tuya" placeholder="Añadir una tuya…" enterkeyhint="done" autocapitalize="sentences" onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); addOwn(); } }} />${text.trim() && html`<button type="button" class="button small" onClick=${addOwn}>Añadir</button>`}</div>
    ${own.length > 0 && html`<${Group} title="Tuyas">${own.map((p) => html`<div class="row" key=${p.id}><span class="card-emoji" aria-hidden="true">${p.emoji}</span><span class="row-main row-title">${p.title}</span><button type="button" class="text-button tone-danger" aria-label=${`Eliminar ${p.title}`} onClick=${() => store.remove(p.id)}>Eliminar</button></div>`)}<//>`}
    <${Group} title="Ideas" action=${html`<button type="button" class="text-button" onClick=${() => (everyIdea ? store.remove(...ideas.map((i) => i.id)) : ideas.filter((i) => !chosen.has(i.id)).forEach(add))}>${everyIdea ? 'Quitar todas' : 'Elegir todas'}</button>`}>
      ${ideas.map((i) => html`<label class="row idea" key=${i.id}><span class="card-emoji" aria-hidden="true">${i.emoji}</span><span class="row-main row-title">${i.title}</span><input type="checkbox" role="switch" checked=${chosen.has(i.id)} onChange=${(e) => (e.currentTarget.checked ? add(i) : store.remove(i.id))} /></label>`)}
    <//>
  <//>`;
}
