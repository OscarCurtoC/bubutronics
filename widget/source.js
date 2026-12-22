// iPhone widget, to run inside the Scriptable app. Edit this file, then `npm run widget`.
// It only reads events and the shopping list: money never leaves the database.
import { SUPABASE_KEY, SUPABASE_URL } from '../config.js';
import { addDays, capital, longDate, pad, today } from '../js/dates.js';
import { upcoming } from '../js/finance.js';
import { eventEmoji } from '../js/emoji.js';
import { dayAndTime, dayLabel } from '../js/event-text.js';

const APP = 'https://oscarcurtoc.github.io/bubutronics/#/';
const SESSION = 'bubutronics.session';
const AHEAD_DAYS = 60;
const REFRESH_MIN = 15; // The least iOS is asked to wait. It decides the real moment.
const STALE_MS = 2 * 3600 * 1000;
const PAGE = 1000;

// ---------- Session: the tokens live in the iPhone keychain; the password is never stored

const readSession = () => (Keychain.contains(SESSION) ? JSON.parse(Keychain.get(SESSION)) : null);

async function call(path, { token, body } = {}) {
  const request = new Request(SUPABASE_URL + path);
  request.timeoutInterval = 15;
  request.headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) };
  if (body) { request.method = 'POST'; request.body = JSON.stringify(body); }
  const text = await request.loadString();
  const status = request.response.statusCode;
  if (status >= 400) throw Object.assign(new Error(`HTTP ${status}`), { status });
  return text ? JSON.parse(text) : null;
}

async function requestSession(grant, body) {
  const t = await call(`/auth/v1/token?grant_type=${grant}`, { body });
  Keychain.set(SESSION, JSON.stringify({ access: t.access_token, refresh: t.refresh_token, until: Date.now() + (t.expires_in - 60) * 1000 }));
  return t.access_token;
}

async function accessToken() {
  const saved = readSession();
  if (!saved) throw Object.assign(new Error('Signed out'), { status: 401 });
  if (saved.until > Date.now()) return saved.access;
  try {
    return await requestSession('refresh_token', { refresh_token: saved.refresh });
  } catch (error) {
    // Two widgets may refresh at once: the other one may have saved a new session already.
    const other = readSession();
    if (other && other.refresh !== saved.refresh) return other.access;
    throw error;
  }
}

// ---------- Data, with the last good copy on the phone for when there is no signal

const files = FileManager.local();
const copyPath = files.joinPath(files.libraryDirectory(), 'bubutronics.json');
const readCopy = () => { try { return JSON.parse(files.readString(copyPath)); } catch { return null; } };

async function download() {
  const token = await accessToken();
  const rows = [];
  for (let page; !page || page.length === PAGE;) {
    page = await call(`/rest/v1/records?select=id,kind,data&deleted=is.false&kind=in.(event,item)&order=id&limit=${PAGE}&offset=${rows.length}`, { token });
    rows.push(...page);
  }
  const copy = {
    at: Date.now(),
    events: rows.filter((r) => r.kind === 'event').map((r) => ({ ...r.data, id: r.id })),
    toBuy: rows.filter((r) => r.kind === 'item' && !r.data.done).length,
  };
  files.writeString(copyPath, JSON.stringify(copy));
  return copy;
}

/** { events, toBuy, at }, or null when the person has to sign in. */
async function load() {
  try { return await download(); } catch (error) {
    // Without a refused session this is only a lack of signal, or a locked keychain.
    const copy = readCopy();
    if (copy) return copy;
    if (error.status) return null;
    throw error;
  }
}

function agendaOf({ events }) {
  const clock = new Date();
  const now = today();
  return upcoming(events, now, addDays(now, AHEAD_DAYS), undefined, `${pad(clock.getHours())}:${pad(clock.getMinutes())}`)
    .map((x) => ({ emoji: eventEmoji(x.event), title: x.event.title, when: dayAndTime(x, now), short: [x.day === now ? '' : dayLabel(x.day, now), x.event.time].filter(Boolean).join(' '), who: x.event.who }));
}

// ---------- Drawing. Colours as in css/app.css: [light, dark]

const tone = (light, dark) => Color.dynamic(new Color(light), new Color(dark));
const GROUND = tone('#f2f2f7', '#1c1c1e');
const INK = tone('#1b1b1f', '#f4f4f6');
const INK_2 = tone('#63636a', '#a3a3ab');
const TINT = {
  a: { soft: tone('#cfe1ff', '#17376b'), ink: tone('#083f94', '#a9cdff') },
  b: { soft: tone('#ffd5ce', '#642a21'), ink: tone('#8f2114', '#ffb9af') },
  both: { soft: tone('#dfd7ff', '#392c75'), ink: tone('#4329a8', '#d6ccff') },
};
const tintOf = (who) => TINT[who] ?? TINT.both;

function write(box, text, font, color, lines = 1) {
  const t = box.addText(text);
  t.font = font;
  if (color) t.textColor = color;
  t.lineLimit = lines;
  t.minimumScaleFactor = 0.8;
  return t;
}
const toBuyText = (n) => (n === 0 ? 'Nada que comprar' : `${n} por comprar`);

function drawSmall(w, list, data) {
  const [next] = list;
  const tint = tintOf(next?.who);
  w.backgroundColor = tint.soft;
  w.setPadding(14, 14, 14, 14);
  write(w, next?.emoji ?? '🌿', Font.systemFont(26));
  w.addSpacer(6);
  write(w, next?.title ?? 'Nada a la vista', Font.boldSystemFont(16), tint.ink, 2);
  if (next) write(w, next.when, Font.mediumSystemFont(13), tint.ink, 2);
  w.addSpacer();
  write(w, `🛒 ${toBuyText(data.toBuy)}`, Font.mediumSystemFont(12), tint.ink);
}

function drawList(w, list, data, room) {
  w.backgroundColor = GROUND;
  w.setPadding(12, 12, 12, 12);
  const now = today();
  const head = w.addStack();
  head.centerAlignContent();
  write(head, capital(longDate(now)), Font.boldSystemFont(14), INK);
  head.addSpacer();
  const cart = head.addStack();
  cart.url = `${APP}compra`;
  const old = Date.now() - data.at > STALE_MS;
  write(cart, old ? 'Sin actualizar' : `🛒 ${toBuyText(data.toBuy)}`, Font.mediumSystemFont(12), INK_2);
  w.addSpacer(8);
  if (!list.length) write(w, 'Nada a la vista en los próximos 60 días', Font.systemFont(14), INK_2, 2);
  list.slice(0, room).forEach((x, i) => {
    if (i) w.addSpacer(5);
    const tint = tintOf(x.who);
    const row = w.addStack();
    row.backgroundColor = tint.soft;
    row.cornerRadius = 9;
    row.setPadding(5, 9, 5, 9);
    row.spacing = 7;
    row.centerAlignContent();
    write(row, x.emoji, Font.systemFont(14));
    write(row, x.title, Font.semiboldSystemFont(13), tint.ink);
    row.addSpacer();
    write(row, x.when, Font.systemFont(12), tint.ink);
  });
  w.addSpacer();
}

function drawLockScreen(w, list, data, family) {
  const [next] = list;
  if (family === 'accessoryInline') { w.addText(next ? `${next.short} ${next.title}`.trim() : toBuyText(data.toBuy)); return; }
  if (family === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = true;
    write(w, String(data.toBuy), Font.boldSystemFont(22)).centerAlignText();
    write(w, 'compra', Font.systemFont(10)).centerAlignText();
    return;
  }
  write(w, next ? `${next.emoji} ${next.title}` : 'Nada a la vista', Font.semiboldSystemFont(15));
  if (next) write(w, next.when, Font.systemFont(13));
  write(w, toBuyText(data.toBuy), Font.systemFont(13)).textOpacity = 0.75;
}

function message(w, text) {
  w.backgroundColor = TINT.both.soft;
  write(w, 'Bubutronics', Font.boldSystemFont(15), TINT.both.ink);
  w.addSpacer(4);
  write(w, text, Font.systemFont(13), TINT.both.ink, 4);
}

async function build(family) {
  const w = new ListWidget();
  w.url = `${APP}calendario`;
  w.refreshAfterDate = new Date(Date.now() + REFRESH_MIN * 60000);
  try {
    const data = await load();
    if (!data) { message(w, 'Abre Scriptable y toca este widget para entrar.'); return w; }
    const list = agendaOf(data);
    if (family.startsWith('accessory')) drawLockScreen(w, list, data, family);
    else if (family === 'small') drawSmall(w, list, data);
    else drawList(w, list, data, family === 'medium' ? 3 : 8);
  } catch { message(w, 'Sin conexión. Se actualizará solo.'); }
  return w;
}

// ---------- Inside Scriptable: sign in, look at it, sign out

async function tell(title, text) {
  const a = new Alert();
  a.title = title;
  a.message = text;
  a.addAction('Vale');
  await a.presentAlert();
}

async function signIn() {
  const a = new Alert();
  a.title = 'Entrar en Bubutronics';
  a.message = 'Con el mismo correo y contraseña que en la web. Solo hace falta una vez.';
  a.addTextField('Correo');
  a.addSecureTextField('Contraseña');
  a.addAction('Entrar');
  a.addCancelAction('Cancelar');
  if (await a.presentAlert() === -1) return false;
  try {
    await requestSession('password', { email: a.textFieldValue(0).trim(), password: a.textFieldValue(1) });
    await download();
    return true;
  } catch (error) {
    await tell('No se ha podido entrar', error.status === 400 ? 'El correo o la contraseña no son correctos.' : 'Revisa la conexión y vuelve a intentarlo.');
    return false;
  }
}

async function signOut() {
  try { await call('/auth/v1/logout?scope=local', { token: await accessToken(), body: {} }); } catch { /* Forgetting it on this phone is what matters. */ }
  if (Keychain.contains(SESSION)) Keychain.remove(SESSION);
  if (files.fileExists(copyPath)) files.remove(copyPath);
  await tell('Sesión cerrada', 'El widget ya no guarda nada en este iPhone.');
}

async function menu() {
  if (!readSession()) { if (!await signIn()) return; }
  else {
    // A session that was closed elsewhere is asked for again.
    try { await accessToken(); } catch (error) { if (error.status && !await signIn()) return; }
  }
  const views = [['Pequeño', 'small', 'presentSmall'], ['Mediano', 'medium', 'presentMedium'], ['Grande', 'large', 'presentLarge'], ['Pantalla de bloqueo', 'accessoryRectangular', 'presentAccessoryRectangular']];
  const a = new Alert();
  a.title = 'Bubutronics';
  a.message = 'El widget está listo. ¿Cómo quieres verlo?';
  views.forEach(([label]) => a.addAction(label));
  a.addDestructiveAction('Cerrar sesión');
  a.addCancelAction('Salir');
  const choice = await a.presentSheet();
  if (choice === views.length) await signOut();
  else if (choice >= 0) await (await build(views[choice][1]))[views[choice][2]]();
}

if (config.runsInWidget || config.runsInAccessoryWidget) Script.setWidget(await build(config.widgetFamily ?? 'small'));
else await menu();
Script.complete();
