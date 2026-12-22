import { html, render, useEffect } from '../vendor/preact-htm.js';
import * as store from './store.js';
import { isConfigured, start, useSession } from './sync.js';
import { link, useRoute } from './router.js';
import { Icon, notify, Overlays } from './ui.js';
import { PlansView } from './views/plans.js';
import { CalendarView } from './views/calendar.js';
import { MoneyView } from './views/money.js';
import { ShopView } from './views/shop.js';
import { Login, SettingsView, Welcome } from './views/settings.js';

const NAV = [
  { id: 'planes', label: 'Planes', icon: 'heart', view: PlansView },
  { id: 'calendario', label: 'Calendario', icon: 'calendar', view: CalendarView },
  { id: 'finanzas', label: 'Finanzas', icon: 'money', view: MoneyView },
  { id: 'compra', label: 'Compra', icon: 'cart', view: ShopView },
  { id: 'ajustes', label: 'Ajustes', icon: 'gear', view: SettingsView },
];

function App() {
  store.useStore();
  const session = useSession();
  const { tab, rest } = useRoute();
  const current = NAV.find((n) => n.id === tab);
  useEffect(() => {
    document.title = `${current.label} – Bubutronics`;
    window.scrollTo(0, 0);
  }, [tab]);

  if (session.status === 'out') return html`<${Login} />`;
  if (!store.settings()) {
    // Never offer a fresh start before knowing whether the server already has data.
    if (session.status === 'loading' || !session.ready) return html`<main class="gate" aria-busy="true"><img src="icons/icon.svg" alt="" width="72" height="72" /><p role="status">${session.error || (session.online ? 'Abriendo…' : 'La primera vez hace falta conexión.')}</p></main>`;
    return html`<${Welcome} /><${Overlays} />`;
  }

  return html`
    <a class="skip" href="#main" onClick=${(e) => { e.preventDefault(); document.getElementById('main').focus(); }}>Ir al contenido</a>
    <nav class="nav" aria-label="Principal">
      <div class="brand"><img src="icons/icon.svg" alt="" width="28" height="28" /><span translate="no">Bubutronics</span></div>
      ${NAV.map(({ id, label, icon }) => html`<a key=${id} href=${link(id)} class=${`nav-${id}`} aria-current=${tab === id ? 'page' : null}><${Icon} name=${icon} /><span>${label}</span></a>`)}
    </nav>
    <main id="main" tabindex="-1" class=${`page page-${tab}`} key=${tab}>
      ${isConfigured && (session.error || !session.online) && html`<p class="offline" role="status">${!session.online ? 'Sin conexión. Todo se guarda aquí y se enviará después.' : session.error}</p>`}
      <${current.view} route=${rest} />
    </main>
    <${Overlays} />`;
}

render(html`<${App} />`, document.getElementById('app'));
start();

window.addEventListener('b:storage-full', () => notify('No queda espacio en este dispositivo.'));

// On localhost the cache only gets in the way; add ?sw to the address to test it there.
if ('serviceWorker' in navigator && (location.hostname !== 'localhost' || location.search.includes('sw'))) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* The app still works, only without offline start. */ });
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'updated') notify('Hay una versión nueva. Se verá al volver a abrir.'); });
}
