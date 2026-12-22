// iPhone widget, to run inside the Scriptable app. Edit this file, then `npm run widget`.
// Money never leaves the database. The only thing it writes is the card of the week, when it is the first to draw it.
import { SUPABASE_KEY, SUPABASE_URL } from '../config.js';
import { addDays, capital, longDate, pad, today } from '../js/dates.js';
import { eventEmoji } from '../js/emoji.js';
import { other, upcoming } from '../js/finance.js';
import { front, moodOf, nextDraw } from '../js/plans.js';
import { dayAndTime, dayLabel } from '../js/event-text.js';

const APP = 'https://oscarcurtoc.github.io/bubutronics/#/';
const SESSION = 'bubutronics.session';
const AHEAD_DAYS = 60;
const REFRESH_MIN = 15; // The least iOS is asked to wait. It decides the real moment.
const STALE_MS = 2 * 3600 * 1000;
const PAGE = 1000;

// ---------- Session: the tokens live in the iPhone keychain; the password is never stored

const readSession = () => (Keychain.contains(SESSION) ? JSON.parse(Keychain.get(SESSION)) : null);

async function call(path, { token, body, prefer } = {}) {
  const request = new Request(SUPABASE_URL + path);
  request.timeoutInterval = 15;
  request.headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...(prefer && { Prefer: prefer }) };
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
  const records = '/rest/v1/records';
  const [[member], [settings]] = await Promise.all([
    call('/rest/v1/members?select=person', { token }),
    call(`${records}?select=names:data->names&id=eq.settings&deleted=is.false`, { token }),
  ]);
  const rows = [];
  for (let page; !page || page.length === PAGE;) {
    page = await call(`${records}?select=id,kind,data&deleted=is.false&kind=in.(event,item,plan,draw,mood)&order=id&limit=${PAGE}&offset=${rows.length}`, { token });
    rows.push(...page);
  }
  const all = (kind) => rows.filter((r) => r.kind === kind).map((r) => ({ ...r.data, id: r.id }));
  const copy = {
    at: Date.now(),
    me: member.person,
    names: settings?.names ?? {},
    events: all('event'),
    toBuy: all('item').filter((i) => !i.done).length,
    plans: all('plan'),
    draws: all('draw'),
    moods: all('mood'),
  };
  await saveDraw(copy, token);
  files.writeString(copyPath, JSON.stringify(copy));
  return copy;
}

const drawOf = (copy) => nextDraw({ plans: copy.plans, draws: copy.draws, to: copy.me, day: today() });

/** The first device to draw fixes the card; if another one was faster, its card is the good one. */
async function saveDraw(copy, token) {
  const draw = drawOf(copy);
  if (!draw) return;
  const { id, ...data } = draw;
  try {
    const [saved] = await call('/rest/v1/records', { token, body: [{ id, kind: 'draw', data }], prefer: 'resolution=ignore-duplicates,return=representation' });
    const [row] = saved ? [saved] : await call(`/rest/v1/records?select=id,data&id=eq.${id}&deleted=is.false`, { token });
    if (row) copy.draws.push({ ...row.data, id });
  } catch { /* Shown anyway, and saved the next time. */ }
}

/** What download() returns, or null when the person has to sign in. */
async function load() {
  try { return await download(); } catch (error) {
    // Without a refused session this is only a lack of signal, or a locked keychain.
    const copy = readCopy();
    if (copy?.me) return copy;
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

const SPAN = { week: 'Tu plan de la semana', month: 'Tu plan del mes' };

/** The card on the table, or why there is none. */
function planOf(copy) {
  const draw = drawOf(copy);
  const { span, card } = front(draw ? [...copy.draws, draw] : copy.draws, copy.me, today());
  const from = other(copy.me);
  if (card) return { label: SPAN[span], emoji: card.emoji, title: card.title, who: from };
  if (span) return { label: SPAN[span], emoji: '🤫', title: `${copy.names[from] ?? 'Tu pareja'} aún prepara tus tarjetas`, who: 'both' };
  return { label: 'Planes', emoji: '🎉', title: '¡Todo cumplido!', who: 'both' };
}

/** Yours last: what you open the phone for is to see how the other one is. */
const moodsOf = (copy) => [other(copy.me), copy.me].map((who) => ({ who, name: who === copy.me ? 'Tú' : copy.names[who] ?? '', emoji: moodOf(copy.moods, who, today()) ?? (who === copy.me ? '➕' : '💭') }));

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

function drawMood(box, { who, name, emoji }, size) {
  const mood = box.addStack();
  mood.layoutVertically();
  mood.backgroundColor = tintOf(who).soft;
  mood.cornerRadius = 12;
  mood.setPadding(5, 0, 5, 0);
  mood.size = new Size(size, 0);
  const center = (text, font, color) => {
    const line = mood.addStack();
    line.addSpacer();
    write(line, text, font, color);
    line.addSpacer();
  };
  center(emoji, Font.systemFont(26));
  center(name, Font.semiboldSystemFont(10), tintOf(who).ink);
}

function drawPlan(box, plan, titleSize) {
  const tint = tintOf(plan.who);
  write(box, plan.label, Font.semiboldSystemFont(11), tint.ink);
  box.addSpacer(3);
  const row = box.addStack();
  row.centerAlignContent();
  row.spacing = 8;
  write(row, plan.emoji, Font.systemFont(titleSize * 1.7));
  write(row, plan.title, Font.boldSystemFont(titleSize), tint.ink, 3);
}

function drawSmall(w, copy) {
  const plan = planOf(copy);
  const tint = tintOf(plan.who);
  w.backgroundColor = tint.soft;
  w.setPadding(12, 14, 12, 14);
  const moods = w.addStack();
  moods.centerAlignContent();
  const [theirs, mine] = moodsOf(copy);
  write(moods, theirs.emoji, Font.systemFont(24));
  moods.addSpacer(6);
  write(moods, mine.emoji, Font.systemFont(24));
  moods.addSpacer();
  write(moods, plan.emoji, Font.systemFont(30));
  w.addSpacer();
  write(w, plan.label, Font.semiboldSystemFont(11), tint.ink);
  write(w, plan.title, Font.boldSystemFont(17), tint.ink, 3);
}

/** Moods on the left; the card on the right, and under it what comes next when the list of events is not there. */
function drawMain(w, copy, withNext) {
  w.backgroundColor = GROUND;
  w.setPadding(12, 12, 12, 12);
  const body = w.addStack();
  body.spacing = 10;
  const left = body.addStack();
  left.layoutVertically();
  left.size = new Size(62, 0);
  const [theirs, mine] = moodsOf(copy);
  drawMood(left, theirs, 62);
  left.addSpacer(8);
  drawMood(left, mine, 62);

  const right = body.addStack();
  right.layoutVertically();
  const plan = planOf(copy);
  const card = right.addStack();
  card.layoutVertically();
  card.backgroundColor = tintOf(plan.who).soft;
  card.cornerRadius = 12;
  card.setPadding(9, 11, 9, 11);
  drawPlan(card, plan, 17);
  const wide = card.addStack(); // Makes the card take the whole width.
  wide.addSpacer();
  if (!withNext) return;
  right.addSpacer(8);
  const foot = right.addStack();
  const [next] = agendaOf(copy);
  write(foot, next ? `${next.emoji} ${next.short} ${next.title}`.replace('  ', ' ') : 'Nada en el calendario', Font.mediumSystemFont(12), INK_2);
  foot.addSpacer();
  const cart = foot.addStack();
  cart.url = `${APP}compra`;
  write(cart, `🛒 ${copy.toBuy}`, Font.mediumSystemFont(12), INK_2);
}

function drawList(w, data, room) {
  const list = agendaOf(data);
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

function drawLockScreen(w, data, family) {
  const [next] = agendaOf(data);
  if (family === 'accessoryInline') { w.addText(next ? `${next.short} ${next.title}`.trim() : toBuyText(data.toBuy)); return; }
  if (family === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = true;
    write(w, String(data.toBuy), Font.boldSystemFont(22)).centerAlignText();
    write(w, 'compra', Font.systemFont(10)).centerAlignText();
    return;
  }
  const plan = planOf(data);
  write(w, `${plan.emoji} ${plan.title}`, Font.semiboldSystemFont(14), null, 2);
  write(w, moodsOf(data).map((m) => `${m.emoji} ${m.name}`).join('  '), Font.systemFont(12));
}

function message(w, text) {
  w.backgroundColor = TINT.both.soft;
  write(w, 'Bubutronics', Font.boldSystemFont(15), TINT.both.ink);
  w.addSpacer(4);
  write(w, text, Font.systemFont(13), TINT.both.ink, 4);
}

async function build(family) {
  const w = new ListWidget();
  w.url = `${APP}planes`;
  w.refreshAfterDate = new Date(Date.now() + REFRESH_MIN * 60000);
  try {
    const data = await load();
    if (!data) { message(w, 'Abre Scriptable y toca este widget para entrar.'); return w; }
    if (family.startsWith('accessory')) drawLockScreen(w, data, family);
    else if (family === 'small') drawSmall(w, data);
    else if (args.widgetParameter?.trim().toLowerCase() === 'calendario') drawList(w, data, family === 'medium' ? 3 : 8);
    else {
      drawMain(w, data, family === 'medium');
      if (family !== 'medium') { w.addSpacer(12); drawList(w, data, 5); }
    }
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
