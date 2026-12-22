import { html, useEffect, useLayoutEffect, useReducer, useRef, useState } from '../vendor/preact-htm.js';
import { parseMoney } from './finance.js';
import { settings } from './store.js';

// ---------- Formatting

const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const eurosRound = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' });
/** Whole amounts lose the decimals: 12 €, 12,50 €. The `|| 0` turns a negative zero into a plain one. */
export const money = (cents) => (cents % 100 === 0 ? eurosRound : euros).format((cents || 0) / 100).replace('-', '−');
export const percent = (n, digits = 0) => new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: digits }).format(n);
export const plain = (cents) => (cents == null ? '' : (cents / 100).toLocaleString('es-ES', { useGrouping: false, minimumFractionDigits: cents % 100 ? 2 : 0 }));
export const nameOf = (person) => (person === 'both' ? 'Los dos' : settings()?.names?.[person] || (person === 'a' ? 'Persona 1' : 'Persona 2'));
export const cx = (...names) => names.filter(Boolean).join(' ');

// ---------- Icons: one 24px grid, one stroke

const PATHS = {
  calendar: 'M4 9.5h16M8 3.5v3M16 3.5v3M6.5 5h11A2.5 2.5 0 0 1 20 7.5v10a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-10A2.5 2.5 0 0 1 6.5 5Z',
  money: 'M4 8.5A2.5 2.5 0 0 1 6.5 6H17a2 2 0 0 1 2 2v1M4 8.5v8A2.5 2.5 0 0 0 6.5 19H18a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2H6.5M16 14h.01',
  cart: 'M3 4h1.6a1 1 0 0 1 1 .8L7.4 14a1.5 1.5 0 0 0 1.5 1.2h7.9a1.5 1.5 0 0 0 1.5-1.1L20 7.5H6.2M9.5 19.5h.01M16.5 19.5h.01',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  heart: 'M12 20S4 15.2 4 9.4A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.4C20 15.2 12 20 12 20Z',
  plus: 'M12 5v14M5 12h14',
  left: 'M14.5 6l-6 6 6 6',
  right: 'M9.5 6l6 6-6 6',
  check: 'M6 12.5l4 4 8-9',
  clock: 'M12 7.5V12l3 2M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  star: 'M12 4.5l2.3 4.7 5.2.7-3.8 3.6.9 5.1-4.6-2.4-4.6 2.4.9-5.1L4.5 9.9l5.2-.7L12 4.5Z',
  bill: 'M7 3.5h10v17l-2.5-1.5-2.5 1.5-2.5-1.5L7 20.5v-17ZM10 8.5h4M10 12.5h4',
  more: 'M6 12h.01M12 12h.01M18 12h.01',
};
export const Icon = ({ name, size = 24 }) => html`<svg class=${cx('icon', name === 'more' && 'heavy')} width=${size} height=${size} viewBox="0 0 24 24" aria-hidden="true"><path d=${PATHS[name]} /></svg>`;

/** The signature: one dot per person, overlapped when it belongs to both. */
export const Who = ({ who, label = true }) => html`<span class=${`who who-${who}`} role=${label ? 'img' : null} aria-label=${label ? nameOf(who) : null} aria-hidden=${label ? null : 'true'}><i /><i /></span>`;

// ---------- Layout

export const Header = ({ title, children }) => html`<header class="page-head"><h1>${title}</h1><div class="head-actions">${children}</div></header>`;
export const Group = ({ title, action, children, class: name }) => html`
  <section class=${cx('group', name)}>
    ${title && html`<div class="group-head"><h2>${title}</h2>${action}</div>`}
    <div class="group-body">${children}</div>
  </section>`;
export const Empty = ({ title, children }) => html`<div class="empty"><p class="empty-title">${title}</p>${children}</div>`;

/** A line of a list. With onClick the whole line is one button; `opens` adds the arrow of a line that leads to another screen. */
export function Row({ lead, title, sub, value, valueSub, onClick, tone, strong, opens }) {
  const inner = html`${lead}<span class="row-main"><span class="row-title">${title}</span>${sub && html`<span class=${cx('row-sub', tone && `tone-${tone}`)}>${sub}</span>`}</span>
    ${value != null && html`<span class="row-value"><span class="num">${value}</span>${valueSub && html`<span class="row-sub">${valueSub}</span>`}</span>`}${opens && html`<span class="chevron"><${Icon} name="right" size=${18} /></span>`}`;
  const name = cx('row', strong && 'strong');
  return onClick ? html`<button type="button" class=${name} onClick=${onClick}>${inner}</button>` : html`<div class=${name}>${inner}</div>`;
}
export const Check = ({ checked, onChange, label }) => html`<button type="button" class="check" role="checkbox" aria-checked=${checked ? 'true' : 'false'} aria-label=${label} onClick=${() => onChange(!checked)}><span><${Icon} name="check" size=${16} /></span></button>`;

export function Segmented({ label, options, value, onChange }) {
  return html`<div class="segmented" role="radiogroup" aria-label=${label} style=${`--n:${options.length};--i:${Math.max(0, options.findIndex((o) => o.value === value))}`}>
    ${options.map((o) => html`<label key=${o.value}><input type="radio" name=${label} checked=${o.value === value} onChange=${() => onChange(o.value)} /><span>${o.who && html`<${Who} who=${o.who} label=${false} />`}${o.label}</span></label>`)}
  </div>`;
}

// ---------- Forms

export const Field = ({ label, hint, children }) => html`<label class="field"><span class="field-label">${label}</span>${children}${hint && html`<span class="field-hint">${hint}</span>`}</label>`;
export const Text = ({ value, onInput, ...rest }) => html`<input type="text" autocomplete="off" ...${rest} value=${value} onInput=${(e) => onInput(e.currentTarget.value)} />`;
export const DateInput = ({ value, onInput, ...rest }) => html`<input type="date" ...${rest} value=${value} onInput=${(e) => onInput(e.currentTarget.value)} />`;
export const Select = ({ value, onChange, options }) => html`<select value=${value} onChange=${(e) => onChange(e.currentTarget.value)}>${options.map(([v, l]) => html`<option key=${v} value=${v} selected=${v === value}>${l}</option>`)}</select>`;
export const Switch = ({ label, hint, checked, onChange }) => html`<label class="field switch"><span><span class="field-label">${label}</span>${hint && html`<span class="field-hint">${hint}</span>`}</span><input type="checkbox" role="switch" checked=${checked} onChange=${(e) => onChange(e.currentTarget.checked)} /></label>`;
export const WhoField = ({ value, onChange, label = 'De quién' }) => html`<div class="field"><span class="field-label">${label}</span><${Segmented} label=${label} value=${value} onChange=${onChange} options=${['both', 'a', 'b'].map((w) => ({ value: w, label: nameOf(w), who: w }))} /></div>`;

/** Keeps the typed text; reports cents, or null while it is not an amount. */
export function MoneyInput({ value, onInput, big, ...rest }) {
  const [text, setText] = useState(plain(value));
  return html`<span class=${cx('money-input', big && 'big')}><input type="text" inputmode="decimal" autocomplete="off" placeholder="0" ...${rest} value=${text} style=${big ? `width:${Math.max(1, text.length) + 0.6}ch` : null}
    onInput=${(e) => { setText(e.currentTarget.value); onInput(parseMoney(e.currentTarget.value)); }} /><span aria-hidden="true">€</span></span>`;
}

// ---------- Sheet (one at a time) and toast

let sheet = null;
let toast = null;
let toastTimer;
const hosts = new Set();
const refresh = () => hosts.forEach((fn) => fn());

export function openSheet(component, props = {}) { sheet = { component, props, key: Math.random() }; refresh(); }
export function closeSheet() { sheet = null; refresh(); }
export function notify(text, undo) {
  clearTimeout(toastTimer);
  toast = { text, undo, key: Math.random() };
  toastTimer = setTimeout(() => { toast = null; refresh(); }, undo ? 6000 : 3000);
  refresh();
}

export function Overlays() {
  const [, force] = useReducer((n) => n + 1, 0);
  useLayoutEffect(() => { hosts.add(force); return () => hosts.delete(force); }, []);
  return html`
    ${sheet && html`<${sheet.component} key=${sheet.key} ...${sheet.props} />`}
    <div class="toast-area" aria-live="polite">${toast && html`<div class="toast" key=${toast.key}><span>${toast.text}</span>${toast.undo && html`<button type="button" onClick=${() => { toast.undo(); toast = null; refresh(); }}>Deshacer</button>`}</div>`}</div>`;
}

/** Form in a sheet: full height on phones, centred window on computers. */
export function Sheet({ title, submit = 'Guardar', onSubmit, children, cancel = 'Cancelar' }) {
  const ref = useRef();
  const dirty = useRef(false);
  const [error, setError] = useState('');
  const close = () => { if (!onSubmit || !dirty.current || confirm('¿Descartar los cambios?')) closeSheet(); };
  useEffect(() => {
    const node = ref.current;
    const before = document.activeElement;
    node.showModal();
    node.querySelector('[data-autofocus]')?.focus();
    return () => { if (node.open) node.close(); before?.focus?.(); };
  }, []);
  const send = async (e) => {
    e.preventDefault();
    const problem = await onSubmit();
    if (typeof problem === 'string') { setError(problem); ref.current?.querySelector('.sheet-body')?.scrollTo({ top: 0 }); } else if (problem !== false) closeSheet();
  };
  return html`<dialog class="sheet" ref=${ref} aria-label=${title} onCancel=${(e) => { e.preventDefault(); close(); }} onMouseDown=${(e) => { if (e.target === ref.current) close(); }}>
    <form onSubmit=${send} onInput=${() => { dirty.current = true; }} novalidate>
      <div class="sheet-head"><button type="button" class="text-button" onClick=${close}>${cancel}</button><h2>${title}</h2>${onSubmit ? html`<button type="submit" class="text-button bold">${submit}</button>` : html`<span />`}</div>
      <div class="sheet-body">${error && html`<p class="form-error" role="alert">${error}</p>`}${children}</div>
    </form>
  </dialog>`;
}
export const FieldGroup = ({ children }) => html`<div class="field-group">${children}</div>`;
export const DangerButton = ({ onClick, children }) => html`<button type="button" class="danger" onClick=${onClick}>${children}</button>`;

/** Percentage box. Keeps the typed text so '7,5' can be written; NaN while it is not a number. */
export function RateInput({ value, onInput }) {
  const [text, setText] = useState(String(value).replace('.', ','));
  return html`<span class="money-input"><input type="text" inputmode="decimal" autocomplete="off" value=${text} onInput=${(e) => { setText(e.currentTarget.value); onInput(e.currentTarget.value.trim() ? Number(e.currentTarget.value.replace(',', '.')) : 0); }} /><span aria-hidden="true">%</span></span>`;
}
