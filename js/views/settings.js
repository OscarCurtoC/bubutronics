import { html, useEffect, useState } from '../../vendor/preact-htm.js';
import * as store from '../store.js';
import { VAPID_PUBLIC_KEY } from '../../config.js';
import { today } from '../dates.js';
import { isConfigured, session, setLocalPerson, signIn, signOut, sync } from '../sync.js';
import { Field, FieldGroup, Group, Header, nameOf, notify, openSheet, RateInput, Row, Segmented, Select, Sheet, Text, Who } from '../ui.js';
import { PlanSheet } from './money.js';
import { BillsSheet } from './bills.js';

const COLORS = { a: 'Azul', b: 'Coral' };
const DEFAULT_RATES = { vat: 21, irpf: 15 };

export function SettingsView() {
  const config = store.settings() ?? {};
  const waiting = store.pendingCount();
  const leave = () => {
    if (waiting && !confirm(`Hay ${waiting} cambios sin enviar y se perderán. ¿Salir igualmente?`)) return;
    signOut();
  };
  const state = !session.online ? ['Sin conexión', 'Lo que cambies se enviará al volver la conexión.'] : session.error ? ['Sin sincronizar', session.error] : [waiting ? 'Sincronizando…' : 'Todo sincronizado', `${nameOf('a')} y ${nameOf('b')} veis lo mismo.`];
  return html`<${Header} title="Ajustes" />
    <div class="settings">
      <${Group} title="Vosotros">
        ${['a', 'b'].map((p) => html`<${Row} key=${p} lead=${html`<${Who} who=${p} label=${false} />`} title=${nameOf(p)} sub=${[session.person === p && 'Este dispositivo', config.freelancer === p && 'Trabaja por cuenta propia'].filter(Boolean).join(', ')} opens onClick=${() => openSheet(PeopleSheet)} />`)}
        ${!isConfigured && html`<div class="field stacked"><span class="field-label">Quién usa este dispositivo</span><${Segmented} label="Quién usa este dispositivo" value=${session.person} onChange=${setLocalPerson} options=${['a', 'b'].map((p) => ({ value: p, label: nameOf(p), who: p }))} /></div>`}
      <//>
      <${Group} title="Dinero">
        <${Row} title="Reparto y aportaciones" opens onClick=${() => openSheet(PlanSheet)} />
        <${Row} title="Gastos pendientes" opens onClick=${() => openSheet(BillsSheet)} />
      <//>
      ${isConfigured && VAPID_PUBLIC_KEY && html`<${Notifications} />`}
      ${isConfigured && html`<${Group} title="iPhone"><${Row} title="Poner el widget" sub="Vuestro plan de la semana y cómo estáis hoy, sin abrir la app." opens onClick=${() => openSheet(WidgetSheet)} /><//>`}
      <${Group} title="Vuestros datos">
        ${isConfigured ? html`<${Row} title=${state[0]} sub=${state[1]} onClick=${sync} />` : html`<${Row} title="Solo en este dispositivo" sub="Todavía no hay una cuenta conectada." />`}
        <${Row} title="Exportar una copia" sub="Se guarda sin cifrar. Déjala en un sitio seguro." onClick=${exportFile} />
        <${ImportRow} />
      <//>
      ${isConfigured && html`<button class="button plain wide" onClick=${leave}>Cerrar sesión</button><p class="note">Al salir se borran los datos de este dispositivo.</p>`}
    </div>`;
}

function exportFile() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(store.exportData(), null, 1)], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: `bubutronics-${today()}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function importFile(e) {
  const input = e.currentTarget;
  const file = input.files[0];
  if (!file) return;
  try {
    notify(`${store.importData(JSON.parse(await file.text()))} elementos importados`);
  } catch (error) {
    notify(error instanceof SyntaxError ? 'El archivo no se puede leer.' : error.message);
  }
  input.value = '';
}
const ImportRow = () => html`<label class="row import"><span class="row-main"><span class="row-title">Importar una copia</span><span class="row-sub">Añade y actualiza. No borra lo que ya tenéis.</span></span><input type="file" accept="application/json,.json" onChange=${importFile} /></label>`;

function PeopleSheet() {
  const config = store.settings() ?? {};
  const [names, setNames] = useState({ a: '', b: '', ...config.names });
  const [freelancer, setFreelancer] = useState(config.freelancer ?? '');
  const [rates, setRates] = useState({ ...DEFAULT_RATES, ...config.rates });
  const setRate = (key) => (n) => setRates((r) => ({ ...r, [key]: n }));
  const save = () => {
    if (!names.a.trim() || !names.b.trim()) return 'Escribe los dos nombres.';
    store.put('settings', { ...config, names: { a: names.a.trim(), b: names.b.trim() }, freelancer, rates }, 'settings');
  };
  return html`<${Sheet} title="Vosotros" onSubmit=${save}>
    <${NameFields} names=${names} setNames=${setNames} />
    <${FieldGroup}>
      <${Field} label="Trabaja por cuenta propia"><${Select} value=${freelancer} onChange=${setFreelancer} options=${[['', 'Nadie'], ['a', names.a || COLORS.a], ['b', names.b || COLORS.b]]} /><//>
      ${freelancer && html`<${Field} label="IVA habitual"><${RateInput} value=${rates.vat} onInput=${setRate('vat')} /><//>
        <${Field} label="Retención habitual de IRPF" hint="Confirmadlo con la gestoría."><${RateInput} value=${rates.irpf} onInput=${setRate('irpf')} /><//>`}
    <//>
  <//>`;
}

const NameFields = ({ names, setNames }) => html`<${FieldGroup}>${['a', 'b'].map((p) => html`<label class="field" key=${p}><span class="field-label with-who"><${Who} who=${p} label=${false} />${COLORS[p]}</span><${Text} value=${names[p]} onInput=${(x) => setNames((n) => ({ ...n, [p]: x }))} placeholder="Nombre…" /></label>`)}<//>`;

// ---------- Notifications

const PUSH_ID = 'b:push';
const pushReady = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function Notifications() {
  const [busy, setBusy] = useState(false);
  const [on, setOn] = useState(pushReady && localStorage.getItem(PUSH_ID) !== null && Notification.permission === 'granted');
  const enable = async () => {
    if (await Notification.requestPermission() !== 'granted') { notify('Los avisos están bloqueados. Actívalos en los ajustes del móvil.'); return; }
    const registration = await navigator.serviceWorker.ready;
    const key = Uint8Array.from(atob(VAPID_PUBLIC_KEY.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const id = localStorage.getItem(PUSH_ID) ?? `push-${store.newId()}`;
    store.put('push', { person: session.person, subscription: subscription.toJSON() }, id);
    localStorage.setItem(PUSH_ID, id);
    setOn(true);
    registration.showNotification('Avisos activados', { body: 'Cada mañana verás lo de hoy y lo de mañana.', icon: 'icons/icon-192.png' });
  };
  const disable = async () => {
    const registration = await navigator.serviceWorker.ready;
    await (await registration.pushManager.getSubscription())?.unsubscribe();
    store.remove(localStorage.getItem(PUSH_ID));
    localStorage.removeItem(PUSH_ID);
    setOn(false);
  };
  const toggle = async () => {
    setBusy(true);
    try { await (on ? disable() : enable()); } catch { notify('No se han podido cambiar los avisos. Prueba otra vez.'); }
    setBusy(false);
  };
  return html`<${Group} title="Avisos">
    ${pushReady
      ? html`<label class="field switch"><span><span class="field-label">Resumen cada mañana</span><span class="field-hint">Eventos y pagos de hoy y de mañana.</span></span><input type="checkbox" role="switch" checked=${on} disabled=${busy} onChange=${toggle} /></label>`
      : html`<${Row} title="Avisos no disponibles aquí" sub=${installed ? 'Este dispositivo no los admite.' : 'En el iPhone, añade primero Bubutronics a la pantalla de inicio y ábrela desde allí.'} />`}
  <//>`;
}

// ---------- iPhone widget

const SCRIPTABLE = 'https://apps.apple.com/es/app/scriptable/id1405459188';

function WidgetSheet() {
  // Loaded beforehand: Safari only lets a page copy in the same instant as the tap.
  const [code, setCode] = useState('');
  const [state, setState] = useState('');
  useEffect(() => {
    fetch('widget/bubutronics.js').then((r) => (r.ok ? r.text() : Promise.reject())).then(setCode).catch(() => setState('No se ha podido cargar el widget. Revisa la conexión y vuelve a abrir esta pantalla.'));
  }, []);
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setState('Copiado. Ahora pégalo en Scriptable.'); } catch { setState('No se ha podido copiar. Prueba otra vez.'); }
  };
  return html`<${Sheet} title="Widget" cancel="Cerrar">
    <ol class="steps">
      <li>Instala <a href=${SCRIPTABLE} target="_blank" rel="noopener">Scriptable</a>, una app gratuita del App Store.</li>
      <li>Copia el código.<button type="button" class="button wide" disabled=${!code} onClick=${copy}>Copiar el código</button><p class="note" role="status">${state}</p></li>
      <li>En Scriptable, toca + arriba a la derecha y pégalo.</li>
      <li>Toca el botón ▶ y entra con tu correo y contraseña de siempre.</li>
      <li>En la pantalla de inicio, mantén pulsado un hueco, añade un widget de Scriptable y elige el tamaño.</li>
      <li>Mantén pulsado el widget, toca «Editar widget» y en «Script» elige el tuyo.</li>
    </ol>
    <p class="note">La sesión queda guardada en Scriptable. No instales allí scripts de desconocidos.</p>
  <//>`;
}

// ---------- First steps

const Logo = () => html`<img src="icons/icon.svg" alt="" width="72" height="72" />`;

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(session.error);
  const submit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) { setError('Escribe el correo y la contraseña.'); return; }
    setBusy(true);
    setError('');
    try { await signIn(email.trim(), password); } catch (problem) { setError(problem.message); setBusy(false); }
  };
  return html`<main class="gate"><${Logo} /><h1 translate="no">Bubutronics</h1>
    <form onSubmit=${submit} novalidate>
      ${error && html`<p class="form-error" role="alert">${error}</p>`}
      <${FieldGroup}>
        <${Field} label="Correo"><input type="email" name="email" autocomplete="username" spellcheck="false" autocapitalize="none" value=${email} onInput=${(e) => setEmail(e.currentTarget.value)} /><//>
        <${Field} label="Contraseña"><input type="password" name="password" autocomplete="current-password" value=${password} onInput=${(e) => setPassword(e.currentTarget.value)} /><//>
      <//>
      <button class="button wide" disabled=${busy}>${busy ? 'Entrando…' : 'Entrar'}</button>
    </form></main>`;
}

export function Welcome() {
  const [names, setNames] = useState({ a: '', b: '' });
  const [error, setError] = useState('');
  const submit = (e) => {
    e.preventDefault();
    if (!names.a.trim() || !names.b.trim()) { setError('Escribe los dos nombres.'); return; }
    store.put('list', { name: 'Donde sea', any: true, order: 0 }, 'list-any');
    store.put('settings', { names: { a: names.a.trim(), b: names.b.trim() }, plans: [], freelancer: '', rates: DEFAULT_RATES }, 'settings');
  };
  return html`<main class="gate"><${Logo} /><h1>¿Quiénes sois?</h1>
    <form onSubmit=${submit} novalidate>
      ${error && html`<p class="form-error" role="alert">${error}</p>`}
      <${NameFields} names=${names} setNames=${setNames} />
      <button class="button wide">Empezar</button>
    </form>
    <div class="field-group"><${ImportRow} /></div></main>`;
}
