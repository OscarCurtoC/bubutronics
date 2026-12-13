import { html, useState } from '../../vendor/preact-htm.js';
import * as store from '../store.js';
import { longDate, relativeDay, today } from '../dates.js';
import { closeSheet, DangerButton, DateInput, Empty, Field, FieldGroup, Group, Icon, money, MoneyInput, nameOf, notify, openSheet, Row, Select, Sheet, Switch, Text, Who } from '../ui.js';
import { billLook, CATEGORY_LOOK, Tile } from '../emoji.js';
import { session } from '../sync.js';

export const CATEGORIES = ['Supermercado', 'Casa', 'Suministros', 'Restaurantes', 'Ocio', 'Transporte', 'Salud', 'Ropa', 'Suscripciones', 'Viajes', 'Regalos', 'Otros'];
export const categoryOptions = CATEGORIES.map((c) => [c, `${CATEGORY_LOOK[c][0]} ${c}`]);
export const accountOptions = () => [['common', 'Cuenta común'], ['a', nameOf('a')], ['b', nameOf('b')]];
const REPEAT = [['none', 'Solo una vez'], ['month', 'Cada mes'], ['2months', 'Cada 2 meses'], ['3months', 'Cada 3 meses'], ['year', 'Cada año'], ['week', 'Cada semana']];
const repeatLabel = (r) => REPEAT.find(([k]) => k === r)?.[1] ?? '';
const whoOf = (bill) => (bill.account === 'common' ? 'both' : bill.account);

export function PendingRow({ item, now }) {
  const late = item.due < now;
  return html`<${Row} lead=${html`<${Tile} look=${billLook(item.bill)} />`} title=${item.bill.title} sub=${late ? `Sin pagar desde el ${longDate(item.due).replace(/^\S+ /, '')}` : relativeDay(item.due, now)} tone=${late && 'warn'} value=${money(item.bill.amount)} onClick=${() => openSheet(PaySheet, { item })} />`;
}

export function PaySheet({ item }) {
  const { bill, due, id } = item;
  const [amount, setAmount] = useState(bill.amount);
  const [date, setDate] = useState(today());
  const base = { account: bill.account, category: bill.category, title: bill.title, work: Boolean(bill.work), bill: bill.id, due, by: session.person, at: Date.now() };
  const pay = () => {
    if (amount === null || amount <= 0) return 'Escribe el importe pagado.';
    if (!date) return 'Elige el día del pago.';
    store.put('move', { ...base, type: 'expense', amount, date }, id);
    notify(`${bill.title} pagado`, () => store.remove(id));
  };
  const skip = () => {
    store.put('move', { ...base, type: 'skip', amount: 0, date: due }, id);
    notify(`${bill.title}: este se omite`, () => store.remove(id));
    closeSheet();
  };
  return html`<${Sheet} title=${bill.title} submit="Pagado" onSubmit=${pay}>
    <div class="amount-field"><${MoneyInput} big value=${amount} onInput=${setAmount} aria-label="Importe pagado" /><p class="note">Vence el ${longDate(due)}. Corrige el importe si esta vez es distinto.</p></div>
    <${FieldGroup}><${Field} label="Pagado el"><${DateInput} value=${date} onInput=${setDate} /><//><//>
    <button type="button" class="button plain wide" onClick=${() => openSheet(BillSheet, { bill })}>Editar gasto pendiente</button>
    ${bill.repeat !== 'none' && html`<button type="button" class="button plain wide" onClick=${skip}>Omitir solo este</button>`}
  <//>`;
}

export function BillSheet({ bill, account = 'common' }) {
  const [v, set] = useState(bill ?? { title: '', amount: null, date: today(), repeat: 'month', until: '', category: 'Casa', account, work: false });
  const change = (key) => (value) => set((x) => ({ ...x, [key]: value }));
  const freelancer = store.settings()?.freelancer;
  const save = () => {
    if (!v.title.trim()) return 'Escribe qué hay que pagar.';
    if (v.amount === null || v.amount <= 0) return 'Escribe el importe. Si cambia cada vez, pon uno aproximado.';
    if (!v.date) return 'Elige la fecha del próximo pago.';
    store.put('bill', { ...v, title: v.title.trim(), work: v.account === freelancer && v.work }, bill?.id);
  };
  return html`<${Sheet} title=${bill ? 'Gasto pendiente' : 'Nuevo gasto pendiente'} onSubmit=${save}>
    <${FieldGroup}>
      <${Field} label="Qué es"><${Text} value=${v.title} onInput=${change('title')} placeholder="Luz, seguro del coche…" data-autofocus=${!bill} /><//>
      <${Field} label="Importe"><${MoneyInput} value=${v.amount} onInput=${change('amount')} /><//>
      <${Field} label=${v.repeat === 'none' ? 'Vence el' : 'Primer pago'}><${DateInput} value=${v.date} onInput=${change('date')} /><//>
      <${Field} label="Se repite"><${Select} value=${v.repeat} onChange=${change('repeat')} options=${REPEAT} /><//>
      ${v.repeat !== 'none' && html`<${Field} label="Hasta"><${DateInput} value=${v.until} min=${v.date} onInput=${change('until')} /><//>`}
    <//>
    <${FieldGroup}>
      <${Field} label="Se paga con"><${Select} value=${v.account} onChange=${change('account')} options=${accountOptions()} /><//>
      <${Field} label="Categoría"><${Select} value=${v.category} onChange=${change('category')} options=${categoryOptions} /><//>
      ${v.account === freelancer && html`<${Switch} label="Es del trabajo" hint="Cuota de autónomos, gestoría, material…" checked=${v.work} onChange=${change('work')} />`}
    <//>
    ${bill && html`<${DangerButton} onClick=${() => { notify(`${bill.title} eliminado`, store.remove(bill.id)); closeSheet(); }}>Eliminar<//><p class="note">Los pagos ya hechos se conservan.</p>`}
  <//>`;
}

export function BillsSheet() {
  const bills = [...store.all('bill')].sort((a, b) => a.title.localeCompare(b.title));
  return html`<${Sheet} title="Gastos pendientes" cancel="Cerrar">
    ${bills.length
      ? html`<${Group}>${bills.map((bill) => html`<${Row} key=${bill.id} lead=${html`<${Tile} look=${billLook(bill)} /><${Who} who=${whoOf(bill)} />`} title=${bill.title} sub=${repeatLabel(bill.repeat)} value=${money(bill.amount)} onClick=${() => openSheet(BillSheet, { bill })} />`)}<//>`
      : html`<${Empty} title="Sin gastos pendientes"><p>Apunta la luz, internet o un seguro y aparecerán aquí y en el calendario.</p><//>`}
    <button type="button" class="button wide" onClick=${() => openSheet(BillSheet)}><${Icon} name="plus" size=${18} />Añadir</button>
  <//>`;
}
