import { html, useState } from '../../vendor/preact-htm.js';
import * as store from '../store.js';
import { today } from '../dates.js';
import { guessSection, normalize, parseItem, productId, SECTIONS } from '../groceries.js';
import { Check, closeSheet, cx, DangerButton, Empty, Field, FieldGroup, Group, Header, Icon, MoneyInput, nameOf, notify, openSheet, Select, Sheet, Text } from '../ui.js';
import { SECTION_LOOK } from '../emoji.js';
import { session } from '../sync.js';
import { go } from '../router.js';

const lists = () => [...store.all('list')].sort((a, b) => Boolean(a.any) - Boolean(b.any) || a.order - b.order || a.name.localeCompare(b.name));
const FREQUENT = 8;

export function ShopView({ route }) {
  const every = lists();
  const current = every.find((l) => l.id === route[0]) ?? every[0];
  const items = store.all('item');
  const count = (id) => items.filter((i) => i.list === id && !i.done).length;

  if (!current) return html`<${Header} title="Compra" /><${Empty} title="Crea vuestra primera lista"><p>Una por cada súper, por ejemplo.</p><button class="button" onClick=${() => openSheet(ListSheet)}>Crear lista</button><//>`;

  const any = every.find((l) => l.any && l.id !== current.id);
  const shown = items.filter((i) => i.list === current.id || (any && i.list === any.id));
  const open = shown.filter((i) => !i.done);
  const done = shown.filter((i) => i.done).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));
  const own = open.filter((i) => i.list === current.id);
  const shared = any ? open.filter((i) => i.list === any.id) : [];

  return html`
    <${Header} title="Compra"><button class="icon-button" aria-label=${`Opciones de ${current.name}`} onClick=${() => openSheet(ListSheet, { list: current })}><${Icon} name="more" /></button><//>
    <nav class="list-tabs" aria-label="Listas">
      ${every.map((l) => html`<a key=${l.id} href=${`#/compra/${l.id}`} class="pill" aria-current=${l.id === current.id ? 'page' : null}>${l.name}${count(l.id) > 0 && html` <span class="count num">${count(l.id)}</span>`}</a>`)}
      <button class="pill add" aria-label="Nueva lista" onClick=${() => openSheet(ListSheet)}><${Icon} name="plus" size=${18} /></button>
    </nav>
    <div class="shop">
      <${AddItem} key=${current.id} list=${current} shown=${shown} />
      <div class="shop-main">
      ${open.length === 0 && done.length === 0 && html`<${Empty} title="Nada que comprar"><p>Escribe arriba lo que haga falta. Puedes poner la cantidad delante: «2 leche».</p><//>`}
      ${open.length === 0 && done.length > 0 && html`<p class="all-done"><span aria-hidden="true">🎉 </span>Todo en el carro</p>`}
      <${Sections} items=${own} />
      </div>
      ${(shared.length > 0 || done.length > 0) && html`<div class="shop-side">
      ${shared.length > 0 && html`<${Group} title=${`📍 ${any.name}`}>${shared.map((i) => html`<${Item} key=${i.id} item=${i} />`)}<//>`}
      ${done.length > 0 && html`
        <${Group} title="Comprado" class="done-group">${done.map((i) => html`<${Item} key=${i.id} item=${i} />`)}<//>
        <button class="button wide" onClick=${() => openSheet(FinishSheet, { list: current, done })}>Terminar compra</button>`}
      </div>`}
    </div>`;
}

/** One card in the order of the aisles, with a small label before each section. */
const Sections = ({ items }) => items.length > 0 && html`<div class="group"><div class="group-body">${SECTIONS.map((section) => {
  const inside = items.filter((i) => (i.section || 'Otros') === section).sort((a, b) => a.name.localeCompare(b.name));
  return inside.length > 0 && html`<section key=${section} class="aisle" style=${`--h:${SECTION_LOOK[section][1]}`}><h2><span aria-hidden="true">${SECTION_LOOK[section][0]}</span>${section}</h2>${inside.map((i) => html`<${Item} key=${i.id} item=${i} />`)}</section>`;
})}</div></div>`;

const Item = ({ item }) => html`<div class=${cx('row item', item.done && 'is-done')}>
  <${Check} checked=${item.done} label=${`${item.name}, comprado`} onChange=${(done) => store.patch(item.id, { done, doneAt: done ? Date.now() : null })} />
  <button class="row-open" onClick=${() => openSheet(ItemSheet, { item })} aria-label=${`Editar ${item.name}`}><span class="row-title">${item.name}</span>${item.qty && html`<span class="qty num">${item.qty}</span>`}</button>
</div>`;

function AddItem({ list, shown }) {
  const [text, setText] = useState('');
  const add = (raw) => {
    const { name, qty } = parseItem(raw);
    if (!name) return;
    const known = store.get(productId(name));
    const repeated = shown.find((i) => productId(i.name) === productId(name));
    if (repeated) {
      // Already bought and needed again: it goes back to the list.
      store.patch(repeated.id, { done: false, doneAt: null, ...(qty && { qty }) });
      if (!repeated.done) notify(qty ? `${repeated.name}: cantidad cambiada a ${qty}` : `${repeated.name} ya está en la lista`);
    } else {
      const section = known?.section ?? guessSection(name);
      store.put('item', { list: list.id, name, qty, section, done: false, by: session.person });
      store.put('prod', { name, section, count: (known?.count ?? 0) + 1 }, productId(name));
    }
    setText('');
  };
  const typed = normalize(parseItem(text).name);
  const onList = new Set(shown.map((i) => productId(i.name)));
  const ideas = store.all('prod')
    .filter((p) => !onList.has(p.id) && (typed ? normalize(p.name).includes(typed) && normalize(p.name) !== typed : p.count > 1))
    .sort((a, b) => b.count - a.count).slice(0, FREQUENT);
  return html`<form class="add-item" onSubmit=${(e) => { e.preventDefault(); add(text); }}>
    <div class="add-line"><${Icon} name="plus" size=${20} /><${Text} value=${text} onInput=${setText} name="item" aria-label=${`Añadir a ${list.name}`} placeholder=${`Añadir a ${list.name}…`} enterkeyhint="done" autocapitalize="sentences" />${text.trim() && html`<button class="button small">Añadir</button>`}</div>
    ${ideas.length > 0 && html`<div class="ideas" aria-label="Sugerencias" role="group">${ideas.map((p) => html`<button type="button" class="pill" key=${p.id} onClick=${() => add([parseItem(text).qty, p.name].filter(Boolean).join(' '))}><span aria-hidden="true">${(SECTION_LOOK[p.section] ?? SECTION_LOOK.Otros)[0]}</span>${p.name}</button>`)}</div>`}
  </form>`;
}

function ItemSheet({ item }) {
  const [v, set] = useState(item);
  const change = (key) => (value) => set((x) => ({ ...x, [key]: value }));
  const save = () => {
    if (!v.name.trim()) return 'Escribe el nombre del producto.';
    store.put('item', { ...v, name: v.name.trim() }, item.id);
    // The product remembers its section for next time.
    const known = store.get(productId(v.name));
    store.put('prod', { name: v.name.trim(), section: v.section, count: known?.count ?? 1 }, productId(v.name));
  };
  return html`<${Sheet} title="Producto" onSubmit=${save}>
    <${FieldGroup}>
      <${Field} label="Nombre"><${Text} value=${v.name} onInput=${change('name')} /><//>
      <${Field} label="Cantidad"><${Text} value=${v.qty} onInput=${change('qty')} placeholder="2, 500 g…" /><//>
      <${Field} label="Sección"><${Select} value=${v.section} onChange=${change('section')} options=${SECTIONS.map((s) => [s, `${SECTION_LOOK[s][0]} ${s}`])} /><//>
      <${Field} label="Lista"><${Select} value=${v.list} onChange=${change('list')} options=${lists().map((l) => [l.id, l.name])} /><//>
    <//>
    <p class="note">Lo añadió ${nameOf(item.by ?? 'both')}.</p>
    <${DangerButton} onClick=${() => { const undo = store.remove(item.id); notify(`${item.name} eliminado`, undo); closeSheet(); }}>Quitar de la lista<//>
  <//>`;
}

function ListSheet({ list }) {
  const [name, setName] = useState(list?.name ?? '');
  const save = () => {
    if (!name.trim()) return 'Escribe el nombre de la lista.';
    if (list) store.patch(list.id, { name: name.trim() });
    else go('compra', store.put('list', { name: name.trim(), order: Date.now() }));
  };
  const erase = () => {
    const inside = store.all('item').filter((i) => i.list === list.id);
    notify(`Lista ${list.name} eliminada`, store.remove(list.id, ...inside.map((i) => i.id)));
    go('compra');
    closeSheet();
  };
  return html`<${Sheet} title=${list ? 'Lista' : 'Nueva lista'} onSubmit=${save}>
    <${FieldGroup}><${Field} label="Nombre"><${Text} value=${name} onInput=${setName} placeholder="Mercadona, farmacia…" data-autofocus=${!list} /><//><//>
    ${list?.any && html`<p class="note">Lo que pongáis aquí aparece también al final de las demás listas.</p>`}
    ${list && !list.any && html`<${DangerButton} onClick=${erase}>Eliminar lista<//>`}
  <//>`;
}

function FinishSheet({ list, done }) {
  const [amount, setAmount] = useState(null);
  const finish = () => {
    if (amount === null || amount <= 0) return 'Escribe el total del tique, o toca «Solo vaciar lo comprado».';
    const move = store.put('move', { type: 'expense', account: 'common', amount, category: 'Supermercado', title: list.any ? 'Compra' : list.name, date: today(), by: session.person, at: Date.now() });
    const undoItems = store.remove(...done.map((i) => i.id));
    notify('Compra apuntada en la cuenta común', () => { undoItems(); store.remove(move); });
  };
  return html`<${Sheet} title="Terminar compra" submit="Apuntar" onSubmit=${finish}>
    <div class="amount-field"><${MoneyInput} big value=${amount} onInput=${setAmount} aria-label="Total del tique" data-autofocus /><p class="note">Total del tique. Se apunta como gasto de la cuenta común y se vacía lo comprado.</p></div>
    <button type="button" class="button plain wide" onClick=${() => { notify('Lista vaciada', store.remove(...done.map((i) => i.id))); closeSheet(); }}>Solo vaciar lo comprado</button>
  <//>`;
}
