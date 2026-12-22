import { html, useMemo, useState } from '../../vendor/preact-htm.js';
import * as store from '../store.js';
import { addDays, capital, daysBetween, longDate, monthGrid, monthOf, monthName, monthStart, parts, shiftMonth, relativeDay, shortDate, today, weekdayShort } from '../dates.js';
import { agenda, upcoming } from '../finance.js';
import { Check, closeSheet, cx, DangerButton, DateInput, Empty, Field, FieldGroup, Group, Header, Icon, money, nameOf, notify, openSheet, Row, Segmented, Select, Sheet, Who, WhoField } from '../ui.js';
import { billLook, EVENT_CHOICES, eventEmoji } from '../emoji.js';
import { HOLIDAYS, nextHoliday } from '../holidays.js';
import { session } from '../sync.js';
import { replace } from '../router.js';
import { PaySheet } from './bills.js';

const WEEK = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const CHIPS = 3;
const AHEAD_DAYS = 60;
const AHEAD_SHORT = 5;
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
    <${Header} title=${month.slice(0, 4) === now.slice(0, 4) ? capital(monthName(month)) : html`${capital(monthName(month))} <small class="num">${month.slice(0, 4)}</small>`}>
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
            const holiday = HOLIDAYS[day];
            const room = holiday ? CHIPS - 1 : CHIPS;
            const whos = ['both', 'a', 'b'].filter((w) => list.some((x) => whoOf(x) === w));
            const label = `${capital(longDate(day))}${holiday ? `, festivo, ${holiday[1]}` : ''}${list.length ? `, ${list.length === 1 ? '1 tarjeta' : `${list.length} tarjetas`}` : ''}`;
            const visible = list.slice(0, list.length > room ? room - 1 : room);
            return html`<button key=${day} data-day=${day} class=${cx('day', monthOf(day) !== month && 'outside', day === now && 'is-today', holiday && 'is-holiday')} aria-label=${label} aria-pressed=${day === selected ? 'true' : 'false'} aria-current=${day === now ? 'date' : null} tabindex=${day === selected ? 0 : -1} onClick=${() => show(day)}>
              <span class="day-number num">${parts(day)[2]}</span>
              <span class="dots">${whos.map((w) => html`<i key=${w} class=${`dot dot-${w}`} />`)}</span>
              <span class="chips">
                ${holiday && html`<span class="chip chip-holiday"><span aria-hidden="true">${holiday[0]} </span>${holiday[1]}</span>`}
                ${visible.map((x) => html`<span class=${cx(`chip chip-${whoOf(x)}`, x.done && 'is-done')}><span aria-hidden="true">${emojiOf(x)} </span>${titleOf(x)}${x.kind === 'event' && x.event.time && html` <span class="num">${x.event.time}</span>`}</span>`)}
                ${list.length > visible.length && html`<span class="chip-more">${list.length - visible.length} más</span>`}
              </span>
            </button>`;
          })}
        </div>
      </div>
      <div>
      <div class="agenda" aria-live="polite">
        <${Group} class=${(days.has(selected) || HOLIDAYS[selected]) && 'cards'} title=${capital(longDate(selected))}>
          ${HOLIDAYS[selected] && html`<div class="card tint-holiday"><${Row} lead=${html`<span class="card-emoji" aria-hidden="true">${HOLIDAYS[selected][0]}</span>`} title=${HOLIDAYS[selected][1]} sub=${HOLIDAYS[selected][2] ? 'Festivo en Cataluña' : 'Festivo en toda España'} /></div>`}
          ${(days.get(selected) ?? []).map((x) => html`<${Entry} key=${x.kind === 'bill' ? x.id : x.event.id + x.start} entry=${x} now=${now} />`)}
          ${!days.has(selected) && !HOLIDAYS[selected] && html`<${Empty} title="Día libre"><button class="button small" onClick=${() => openSheet(EventSheet, { date: selected })}>Añadir tarjeta</button><//>`}
        <//>
      </div>
      <${Upcoming} events=${events} now=${now} selected=${selected} />
      </div>
    </div>`;
}

function Upcoming({ events, now, selected }) {
  const [all, setAll] = useState(false);
  const list = useMemo(() => upcoming(events, now, addDays(now, AHEAD_DAYS), selected), [events, now, selected]);
  const more = list.length > AHEAD_SHORT;
  const holiday = nextHoliday(now);
  return html`${list.length > 0 && html`<${Group} class="upcoming cards" title="Próximos eventos" action=${more && html`<button class="text-button" aria-expanded=${all ? 'true' : 'false'} onClick=${() => setAll(!all)}>${all ? 'Ver menos' : `Ver los ${list.length}`}</button>`}>
    ${(all ? list : list.slice(0, AHEAD_SHORT)).map((x) => html`<${Entry} key=${x.event.id} entry=${x} now=${now} />`)}
  <//>`}
  ${holiday && html`<p class="next-holiday"><span aria-hidden="true">${HOLIDAYS[holiday][0]} </span>Próximo festivo: <strong>${HOLIDAYS[holiday][1]}</strong>, ${dayLabel(holiday, now).toLowerCase()}</p>`}`;
}

const dayLabel = (day, now) => (daysBetween(now, day) < 2 ? relativeDay(day, now) : `${capital(weekdayShort(day))} ${shortDate(day)}`);

/** "Mañana, 21:00" or "Vie 18 dic, 09:30 a 14:00", for cards seen away from their day. */
function dayAndTime({ event, start, day }, now) {
  const label = dayLabel(day, now);
  const plain = event.type !== 'special' && !event.time && !(event.end > event.date);
  const when = whenOf(event, start);
  return plain ? label : `${label}, ${when.charAt(0).toLowerCase()}${when.slice(1)}`;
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
      <span class="row-main"><span class="row-title">${event.title}</span><span class="row-sub">${entry.day ? dayAndTime(entry, now) : whenOf(event, start)}</span>${event.note && html`<span class="row-sub note-line">${event.note}</span>`}</span>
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
