import { html, useMemo, useState } from '../../vendor/preact-htm.js';
import * as store from '../store.js';
import { addDays, capital, daysBetween, longDate, monthGrid, monthOf, monthShort, monthStart, parts, shiftMonth, shortDate, today } from '../dates.js';
import { agenda } from '../finance.js';
import { Check, closeSheet, cx, DangerButton, DateInput, Empty, Field, FieldGroup, Group, Header, Icon, money, nameOf, notify, openSheet, Row, Segmented, Select, Sheet, Who, WhoField } from '../ui.js';
import { billLook, EVENT_CHOICES, eventEmoji } from '../emoji.js';
import { session } from '../sync.js';
import { replace } from '../router.js';
import { PaySheet } from './bills.js';

const WEEK = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const CHIPS = 3;
const whoOf = (x) => (x.kind === 'bill' ? (x.bill.account === 'common' ? 'both' : x.bill.account) : x.event.who);
const emojiOf = (x) => (x.kind === 'bill' ? billLook(x.bill)[0] : eventEmoji(x.event));
const titleOf = (x) => (x.kind === 'bill' ? x.bill.title : x.event.title);

export function CalendarView({ route }) {
  const now = today();
  const selected = /^\d{4}-\d{2}-\d{2}$/.test(route[0] ?? '') ? route[0] : now;
  const month = monthOf(selected);
  const weeks = monthGrid(month);
  const [events, bills, moves] = [store.all('event'), store.all('bill'), store.all('move')];
  const from = weeks[0][0];
  const to = weeks.at(-1)[6];
  const days = useMemo(() => agenda({ events, bills, moves }, from, to), [events, bills, moves, from, to]);
  const show = (day) => replace('calendario', day);
  const jump = (n) => { const m = shiftMonth(month, n); show(m === monthOf(now) ? now : monthStart(m)); };

  // Arrow keys move through the grid, as in any calendar.
  const onKey = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = addDays(selected, step);
    show(next);
    requestAnimationFrame(() => document.querySelector(`[data-day="${next}"]`)?.focus());
  };

  return html`
    <${Header} title=${monthShort(month)}>
      <button class="icon-button" aria-label="Mes anterior" onClick=${() => jump(-1)}><${Icon} name="left" /></button>
      <button class="text-button" onClick=${() => show(now)}>Hoy</button>
      <button class="icon-button" aria-label="Mes siguiente" onClick=${() => jump(1)}><${Icon} name="right" /></button>
      <button class="icon-button filled" aria-label="Añadir tarjeta" onClick=${() => openSheet(EventSheet, { date: selected })}><${Icon} name="plus" /></button>
    <//>
    <div class="calendar">
      <div class="month">
        <div class="week-names" aria-hidden="true">${WEEK.map((d) => html`<span key=${d}>${d}</span>`)}</div>
        <div class="weeks" onKeyDown=${onKey}>
          ${weeks.flat().map((day) => {
            const list = days.get(day) ?? [];
            const whos = ['both', 'a', 'b'].filter((w) => list.some((x) => whoOf(x) === w));
            const label = `${capital(longDate(day))}${list.length ? `, ${list.length === 1 ? '1 tarjeta' : `${list.length} tarjetas`}` : ''}`;
            const visible = list.slice(0, list.length > CHIPS ? CHIPS - 1 : CHIPS);
            return html`<button key=${day} data-day=${day} class=${cx('day', monthOf(day) !== month && 'outside', day === now && 'is-today')} aria-label=${label} aria-pressed=${day === selected ? 'true' : 'false'} aria-current=${day === now ? 'date' : null} tabindex=${day === selected ? 0 : -1} onClick=${() => show(day)}>
              <span class="day-number num">${parts(day)[2]}</span>
              <span class="dots">${whos.map((w) => html`<i key=${w} class=${`dot dot-${w}`} />`)}</span>
              <span class="chips">
                ${visible.map((x) => html`<span class=${cx(`chip chip-${whoOf(x)}`, x.done && 'is-done')}><span aria-hidden="true">${emojiOf(x)} </span>${x.kind === 'event' && x.event.time && html`<span class="num">${x.event.time}</span> `}${titleOf(x)}</span>`)}
                ${list.length > visible.length && html`<span class="chip-more">${list.length - visible.length} más</span>`}
              </span>
            </button>`;
          })}
        </div>
      </div>
      <div class="agenda" aria-live="polite">
        <${Group} class=${days.has(selected) && 'cards'} title=${capital(longDate(selected))}>
          ${(days.get(selected) ?? []).map((x) => html`<${Entry} key=${x.kind === 'bill' ? x.id : x.event.id + x.start} entry=${x} now=${now} />`)}
          ${!days.has(selected) && html`<${Empty} title="Día libre"><button class="button small" onClick=${() => openSheet(EventSheet, { date: selected })}>Añadir tarjeta</button><//>`}
        <//>
      </div>
    </div>`;
}

function whenOf(event, start) {
  if (event.type === 'special') {
    const years = parts(start)[0] - parts(event.date)[0];
    return years > 0 ? (years === 1 ? '1 año' : `${years} años`) : 'Fecha especial';
  }
  if (event.time) return event.endTime ? `${event.time} a ${event.endTime}` : event.time;
  if (event.end > event.date) return `Hasta el ${shortDate(addDays(start, daysBetween(event.date, event.end)))}`;
  return event.type === 'reminder' ? 'Recordatorio' : 'Todo el día';
}

function Entry({ entry, now }) {
  if (entry.kind === 'bill') {
    const late = entry.due < now;
    return html`<div class=${`card tint-${whoOf(entry)}`}><${Row} lead=${html`<span class="card-emoji" aria-hidden="true">${emojiOf(entry)}</span>`} title=${entry.bill.title} sub=${late ? 'Sin pagar' : 'Pendiente de pagar'} value=${money(entry.bill.amount)} onClick=${() => openSheet(PaySheet, { item: entry })} /></div>`;
  }
  const { event, start, done } = entry;
  const toggle = (value) => store.patch(event.id, { done: value ? [...(event.done ?? []), start] : (event.done ?? []).filter((d) => d !== start) });
  return html`<div class=${cx(`card tint-${event.who} row item`, done && 'is-done')}>
    <button class="row-open" onClick=${() => openSheet(EventSheet, { event, start })}>
      <span class="card-emoji" aria-hidden="true">${eventEmoji(event)}</span>
      <span class="row-main"><span class="row-title">${event.title}</span><span class="row-sub">${whenOf(event, start)}</span>${event.note && html`<span class="row-sub note-line">${event.note}</span>`}</span>
      <${Who} who=${event.who} />
    </button>
    ${event.type === 'reminder' && html`<${Check} checked=${done} label=${`${event.title}, hecho`} onChange=${toggle} />`}
  </div>`;
}

/** 'Automatic' follows the title; choosing one fixes it. */
const EmojiField = ({ value, auto, onChange }) => html`<div class="field-group emoji-field" role="radiogroup" aria-label="Icono">
  <span class="field-label">Icono</span>
  <div class="emoji-list">${['', ...EVENT_CHOICES].map((e) => html`<label key=${e}><input type="radio" name="emoji" checked=${(value ?? '') === e} onChange=${() => onChange(e)} aria-label=${e || 'Automático, según el título'} /><span class=${cx(!e && 'auto')}>${e || html`${auto}<small>Auto</small>`}</span></label>`)}</div>
</div>`;

function EventSheet({ event, start, date }) {
  const [v, set] = useState(event ?? { type: 'event', title: '', date, end: '', time: '', endTime: '', who: 'both', note: '', repeat: 'none', until: '' });
  const change = (key) => (value) => set((x) => ({ ...x, [key]: value }));
  const special = v.type === 'special';
  const save = () => {
    if (!v.title.trim()) return 'Escribe un título.';
    if (!v.date) return 'Elige el día.';
    if (v.type === 'event' && v.end && v.end < v.date) return 'El último día no puede ser anterior al primero.';
    if (v.type === 'event' && v.time && v.endTime && !(v.end > v.date) && v.endTime < v.time) return 'La hora de fin no puede ser anterior a la de inicio.';
    const data = { ...v, title: v.title.trim(), by: v.by ?? session.person };
    if (special) Object.assign(data, { repeat: 'year', until: '', time: '' });
    if (v.type !== 'event') data.end = '';
    if (v.type !== 'event' || !data.time) data.endTime = '';
    store.put('event', data, event?.id);
    if (!event) replace('calendario', v.date); // Shows where it went.
  };
  const erase = () => { notify(`${event.title} eliminado`, store.remove(event.id)); closeSheet(); };
  const skip = () => {
    const before = event.except ?? [];
    store.patch(event.id, { except: [...before, start] });
    notify('Quitado solo de ese día', () => store.patch(event.id, { except: before }));
    closeSheet();
  };
  const repeating = event && event.repeat !== 'none';

  return html`<${Sheet} title=${event ? 'Tarjeta' : 'Nueva tarjeta'} onSubmit=${save}>
    <${Segmented} label="Tipo" value=${v.type} onChange=${change('type')} options=${[{ value: 'event', label: 'Evento' }, { value: 'reminder', label: 'Recordatorio' }, { value: 'special', label: 'Especial' }]} />
    <input class="title-input" type="text" name="title" autocomplete="off" aria-label="Título" placeholder=${special ? 'Cumpleaños de…' : v.type === 'reminder' ? 'Llamar al dentista…' : 'Cena con…'} value=${v.title} onInput=${(e) => change('title')(e.currentTarget.value)} data-autofocus=${!event} />
    <${FieldGroup}>
      <${Field} label=${special ? 'Fecha original' : 'Día'} hint=${special && 'Con el año de verdad, contará cuántos cumple.'}><${DateInput} value=${v.date} onInput=${change('date')} /><//>
      ${v.type === 'event' && html`<${Field} label="Último día"><${DateInput} value=${v.end} min=${v.date} onInput=${change('end')} /><//>`}
      ${!special && html`<${Field} label="Hora"><input type="time" value=${v.time} onInput=${(e) => change('time')(e.currentTarget.value)} /><//>`}
      ${v.type === 'event' && v.time && html`<${Field} label="Hora de fin"><input type="time" value=${v.endTime} onInput=${(e) => change('endTime')(e.currentTarget.value)} /><//>`}
      ${!special && html`<${Field} label="Se repite"><${Select} value=${v.repeat} onChange=${change('repeat')} options=${[['none', 'Nunca'], ['week', 'Cada semana'], ['2weeks', 'Cada 2 semanas'], ['month', 'Cada mes'], ['year', 'Cada año']]} /><//>`}
      ${!special && v.repeat !== 'none' && html`<${Field} label="Hasta"><${DateInput} value=${v.until} min=${v.date} onInput=${change('until')} /><//>`}
    <//>
    <${FieldGroup}><${WhoField} value=${v.who} onChange=${change('who')} /><//>
    <${EmojiField} value=${v.emoji} auto=${eventEmoji({ ...v, emoji: '' })} onChange=${change('emoji')} />
    <${FieldGroup}><label class="field tall"><span class="field-label">Nota</span><textarea rows="3" value=${v.note} onInput=${(e) => change('note')(e.currentTarget.value)} /></label><//>
    ${event && html`<p class="note">La añadió ${nameOf(event.by ?? 'both')}.</p>
      ${repeating && html`<${DangerButton} onClick=${skip}>Quitar solo este día<//>`}
      <${DangerButton} onClick=${erase}>${repeating ? 'Eliminar todas las repeticiones' : 'Eliminar'}<//>`}
  <//>`;
}
