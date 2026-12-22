// icon-color: purple; icon-glyph: heart;
// Bubutronics. Made by widget/build.mjs: do not edit by hand.

const $config = (() => {
// Public values only: the database rejects anyone who is not one of the two members.
// Leave them empty to use the app on this device only, without an account.
const SUPABASE_URL = 'https://fyninedbjwcqonfakuyt.supabase.co';
const SUPABASE_KEY = 'sb_publishable_YQQcV-uUu_j_r0AJEQda-w_76HRtMKN'; // "Publishable key" (sb_publishable_...). NEVER the secret key.
const VAPID_PUBLIC_KEY = 'BIBLYPJz19E7gqo0g23jDuPGxkMKcoL9LI32N0wbDsmOaQoh1kR2wvtCHVN2bdg3Qoz-EvO1CIEmdo5A-IJosYc'; // For phone notifications.

return { SUPABASE_URL, SUPABASE_KEY, VAPID_PUBLIC_KEY };
})();

const $dates = (() => {
// Dates are plain 'YYYY-MM-DD' strings, so they never shift with time zones.

const pad = (n) => String(n).padStart(2, '0');
const makeDate = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const parts = (s) => s.split('-').map(Number);
const monthOf = (s) => s.slice(0, 7);

const DAY_MS = 86400000;
const toUtc = (s) => { const [y, m, d] = parts(s); return Date.UTC(y, m - 1, d); };
const fromUtc = (ms) => { const d = new Date(ms); return makeDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); };

function today(timeZone) {
  if (timeZone) return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const d = new Date();
  return makeDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

const addDays = (s, n) => fromUtc(toUtc(s) + n * DAY_MS);
const daysBetween = (a, b) => Math.round((toUtc(b) - toUtc(a)) / DAY_MS);
/** 0 = Monday. */
const weekday = (s) => (new Date(toUtc(s)).getUTCDay() + 6) % 7;
const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Adds months keeping the day of `s`; clamps to the last day (31 Jan → 28 Feb). */
function addMonths(s, n) {
  const [y, m, d] = parts(s);
  const index = y * 12 + (m - 1) + n;
  const ny = Math.floor(index / 12);
  const nm = index - ny * 12 + 1;
  return makeDate(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}

const shiftMonth = (ym, n) => monthOf(addMonths(`${ym}-01`, n));
const monthStart = (ym) => `${ym}-01`;
function monthEnd(ym) { const [y, m] = parts(ym); return makeDate(y, m, daysInMonth(y, m)); }

/** Full weeks (Monday first) that cover the month. */
function monthGrid(ym) {
  let day = addDays(monthStart(ym), -weekday(monthStart(ym)));
  const end = monthEnd(ym);
  const weeks = [];
  while (day <= end) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(day, i)));
    day = addDays(day, 7);
  }
  return weeks;
}

const REPEATS = {
  none: null,
  week: { days: 7 },
  '2weeks': { days: 14 },
  month: { months: 1 },
  '2months': { months: 2 },
  '3months': { months: 3 },
  year: { months: 12 },
};

/** Start dates of a repeating thing inside [from, to], both included. */
function occurrences({ date, repeat = 'none', until, except = [] }, from, to) {
  const rule = REPEATS[repeat];
  const last = until && until < to ? until : to;
  const keep = (d) => d >= from && d <= last && d >= date && !except.includes(d);
  if (!rule) return keep(date) ? [date] : [];

  const out = [];
  if (rule.days) {
    let k = Math.max(0, Math.ceil(daysBetween(date, from) / rule.days));
    for (let d = addDays(date, k * rule.days); d <= last; d = addDays(date, ++k * rule.days)) if (keep(d)) out.push(d);
  } else {
    const [y0, m0] = parts(date);
    const [y1, m1] = parts(from);
    let k = Math.max(0, Math.floor(((y1 - y0) * 12 + (m1 - m0)) / rule.months));
    // Always offset from the original date, so a 31st does not decay to a 28th forever.
    for (let d = addMonths(date, k * rule.months); d <= last; d = addMonths(date, ++k * rule.months)) if (keep(d)) out.push(d);
  }
  return out;
}

const fmt = (options) => { const f = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', ...options }); return (s) => f.format(new Date(toUtc(s))); };
const longDate = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const shortDate = fmt({ day: 'numeric', month: 'short' });
const weekdayShort = fmt({ weekday: 'short' });
const monthYear = fmt({ month: 'long', year: 'numeric' });
const monthOnly = fmt({ month: 'long' });
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const monthTitle = (ym) => capital(monthYear(`${ym}-01`).replace(' de ', ' '));
/** 'Diciembre', or 'Enero 2027' when it is not this year. */
const monthShort = (ym, now = today()) => (ym.slice(0, 4) === now.slice(0, 4) ? capital(monthOnly(`${ym}-01`)) : monthTitle(ym));
const monthName = (ym) => monthOnly(`${ym}-01`);

function relativeDay(s, now = today()) {
  const diff = daysBetween(now, s);
  if (diff === 0) return 'Hoy';
  if (diff === 1) return 'Mañana';
  if (diff === -1) return 'Ayer';
  return capital(shortDate(s));
}

return { pad, makeDate, parts, monthOf, today, addDays, daysBetween, weekday, daysInMonth, addMonths, shiftMonth, monthStart, monthEnd, monthGrid, REPEATS, occurrences, longDate, shortDate, weekdayShort, capital, monthTitle, monthShort, monthName, relativeDay };
})();

const $finance = (() => {
// Every amount is an integer number of cents.
const { addDays, monthEnd, monthOf, monthStart, occurrences } = $dates;

const sum = (list, pick) => list.reduce((total, item) => total + pick(item), 0);
const other = (person) => (person === 'a' ? 'b' : 'a');

/** Accepts '12,50', '12.50', '1.250', '1.250,50 €'. Returns cents, or null when it is not an amount. */
function parseMoney(text) {
  let t = String(text ?? '').replace(/[€\s]/g, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}

/** The split in force in a month: the latest one that had already started. */
function planFor(plans = [], ym) {
  const sorted = [...plans].sort((x, y) => x.from.localeCompare(y.from));
  return sorted.filter((p) => p.from <= ym).pop() ?? sorted[0] ?? null;
}

/**
 * Who puts how much in the shared account.
 * The rent one person owes the other is paid through the pot: the payer puts
 * that much more and the receiver that much less, so nobody makes a second transfer.
 */
function contributions({ total, rent = 0, rentPayer = 'b', shareA }) {
  const ownA = Math.round(total * shareA);
  const own = { a: ownA, b: total - ownA };
  const receiver = other(rentPayer);
  let received = Math.round((own[receiver] - rent) / 100) * 100;
  let direct = 0;
  if (received < 0) { direct = -received; received = 0; }
  return { own, pays: { [receiver]: received, [rentPayer]: total - received }, direct, receiver, rentPayer, rent, total };
}

/** Splits one freelance payment into "mine" and "not mine". */
function jobSplit({ base = 0, vat = 0, irpf = 0 }) {
  const vatAmount = Math.round((base * vat) / 100);
  const irpfAmount = Math.round((base * irpf) / 100);
  return { base, vatAmount, irpfAmount, received: base + vatAmount - irpfAmount, mine: base - irpfAmount };
}

// ---------- Bills (fixed and one-off pending expenses)

/** Identifies an occurrence by its period, so moving the due day does not create a duplicate. */
function billPeriod(bill, due) {
  if (bill.repeat === 'none' || !bill.repeat) return 'once';
  if (bill.repeat === 'week' || bill.repeat === '2weeks') return due;
  if (bill.repeat === 'year') return due.slice(0, 4);
  return monthOf(due);
}
const billPaymentId = (bill, due) => `pay-${bill.id}-${billPeriod(bill, due)}`;

/** Unpaid occurrences from the start of each bill up to `to`. */
function pendingBills(bills, moves, to) {
  const settled = new Set(moves.filter((m) => m.bill).map((m) => m.id));
  return bills
    .flatMap((bill) => occurrences(bill, bill.date, to)
      .filter((due) => !settled.has(billPaymentId(bill, due)))
      .map((due) => ({ bill, due, id: billPaymentId(bill, due) })))
    .sort((x, y) => x.due.localeCompare(y.due) || x.bill.title.localeCompare(y.bill.title));
}

// ---------- Shared account

function commonEffect(move) {
  if (move.account !== 'common') return 0;
  if (move.type === 'expense') return -move.amount;
  if (move.type === 'income' || move.type === 'contribution' || move.type === 'adjust') return move.amount;
  return 0;
}
const commonBalance = (moves, now) => sum(moves.filter((m) => m.date <= now), commonEffect);
const contributionId = (ym, person) => `contrib-${ym}-${person}`;

/** Spending by category, biggest first. */
function byCategory(moves, ym, account = 'common') {
  const totals = new Map();
  for (const m of moves) {
    if (m.type !== 'expense' || m.account !== account || monthOf(m.date) !== ym) continue;
    totals.set(m.category || 'Otros', (totals.get(m.category || 'Otros') ?? 0) + m.amount);
  }
  const all = sum([...totals], ([, amount]) => amount);
  return [...totals].map(([category, amount]) => ({ category, amount, share: all ? amount / all : 0 })).sort((x, y) => y.amount - x.amount);
}

// ---------- Each person

const inRange = (date, from, to) => Boolean(date) && date >= from && date <= to;

/** What a person really earned: income + own part of paid jobs − work expenses. */
function earned(person, moves, jobs, from, to) {
  const own = moves.filter((m) => m.account === person && inRange(m.date, from, to));
  const paid = jobs.filter((j) => j.account === person && j.paidDate && inRange(j.paidDate, from, to)).map(jobSplit);
  const income = sum(own.filter((m) => m.type === 'income'), (m) => m.amount);
  const work = sum(own.filter((m) => m.type === 'expense' && m.work), (m) => m.amount);
  const received = sum(paid, (j) => j.received);
  const vat = sum(paid, (j) => j.vatAmount);
  const jobsMine = sum(paid, (j) => j.mine);
  return { income, work, received, vat, jobsMine, jobCount: paid.length, net: income + jobsMine - work };
}

function personMonth(person, ym, { moves, jobs, plan, now }) {
  const from = monthStart(ym);
  const to = monthEnd(ym);
  const e = earned(person, moves, jobs, from, to);
  const done = moves.find((m) => m.id === contributionId(ym, person));
  // A month that is over only counts what was really put in.
  const planned = plan && ym >= monthOf(now) ? contributions(plan).pays[person] : 0;
  const contribution = done ? done.amount : planned;
  const personal = sum(moves.filter((m) => m.account === person && m.type === 'expense' && !m.work && inRange(m.date, from, to)), (m) => m.amount);
  return { ...e, contribution, contributionDone: Boolean(done), personal, left: e.net - contribution - personal };
}

/** VAT collected and not yet handed over to the tax office. */
function taxPot(person, moves, jobs) {
  const collected = sum(jobs.filter((j) => j.account === person && j.paidDate), (j) => jobSplit(j).vatAmount);
  return collected - sum(moves.filter((m) => m.type === 'tax' && m.account === person), (m) => m.amount);
}

/** Real split of what both have earned since January, or null while there is too little data. */
function yearShare(moves, jobs, now) {
  const from = `${now.slice(0, 4)}-01-01`;
  const net = { a: earned('a', moves, jobs, from, now).net, b: earned('b', moves, jobs, from, now).net };
  const months = { a: new Set(), b: new Set() };
  for (const m of moves) if (m.type === 'income' && months[m.account] && inRange(m.date, from, now)) months[m.account].add(monthOf(m.date));
  for (const j of jobs) if (inRange(j.paidDate, from, now)) months[j.account]?.add(monthOf(j.paidDate));
  if (!months.a.size || !months.b.size || net.a <= 0 || net.b <= 0) return null;
  return { shareA: net.a / (net.a + net.b), net, months: Math.min(months.a.size, months.b.size) };
}
const SHARE_ALERT = 0.05;
const SHARE_MIN_MONTHS = 3;

// ---------- Calendar (shared with the daily notification script)

/** Map of day → entries, for events and unpaid bills. */
function agenda({ events, bills, moves }, from, to) {
  const days = new Map();
  const add = (day, entry) => { if (day >= from && day <= to) (days.get(day) ?? days.set(day, []).get(day)).push(entry); };
  for (const event of events) {
    const length = event.end && event.end > event.date ? Math.min(366, Math.round((Date.parse(event.end) - Date.parse(event.date)) / 86400000)) : 0;
    for (const start of occurrences(event, addDays(from, -length), to)) {
      for (let i = 0; i <= length; i++) add(addDays(start, i), { kind: 'event', event, start, done: Boolean(event.done?.includes(start)) });
    }
  }
  for (const p of pendingBills(bills, moves, to)) add(p.due, { kind: 'bill', ...p });
  const rank = (x) => (x.kind === 'bill' ? '2' : x.event.time ? `1${x.event.time}` : '0');
  for (const list of days.values()) list.sort((x, y) => rank(x).localeCompare(rank(y)));
  return days;
}

/** Without an end time, an event counts as one hour long. One of several days is never over by the clock. */
function isOver({ date, end, time, endTime }, clock) {
  if (!time || end > date) return false;
  const [h, m] = time.split(':');
  return clock >= (endTime || `${String(Number(h) + 1).padStart(2, '0')}:${m}`);
}

/** What comes next, once per event: a weekly one shows only its next day. `skipDay` is the day already on screen; `clock` ('HH:MM') leaves out what is already over today. */
function upcoming(events, from, to, skipDay, clock) {
  const days = agenda({ events, bills: [], moves: [] }, from, to);
  const shown = new Set((days.get(skipDay) ?? []).map((x) => x.event.id + x.start));
  const seen = new Set();
  return [...days.keys()].sort().flatMap((day) => days.get(day)
    .filter((x) => !x.done && !(clock && day === from && isOver(x.event, clock)) && !shown.has(x.event.id + x.start) && !seen.has(x.event.id) && seen.add(x.event.id))
    .map((x) => ({ ...x, day })));
}

return { other, parseMoney, planFor, contributions, jobSplit, billPeriod, billPaymentId, pendingBills, commonEffect, commonBalance, contributionId, byCategory, earned, personMonth, taxPot, yearShare, SHARE_ALERT, SHARE_MIN_MONTHS, agenda, upcoming };
})();

const $groceries = (() => {
const SECTIONS = ['Fruta y verdura', 'Carne y pescado', 'Lácteos y huevos', 'Panadería', 'Despensa', 'Congelados', 'Bebidas', 'Limpieza', 'Higiene', 'Otros'];

const WORDS = {
  'Fruta y verdura': 'manzana,pera,platano,banana,naranja,mandarina,limon,lima,fresa,freson,arandano,frambuesa,uva,melon,sandia,kiwi,pina,mango,aguacate,melocoton,nectarina,ciruela,cereza,granada,higo,caqui,papaya,tomate,lechuga,espinaca,rucula,canonigo,cebolla,cebolleta,ajo,patata,boniato,zanahoria,pepino,pimiento,calabacin,calabaza,berenjena,brocoli,coliflor,col,kale,judia verde,esparrago,alcachofa,seta,champinon,puerro,apio,remolacha,rabano,jengibre,perejil,cilantro,albahaca,menta,fruta,verdura,ensalada,hierbas',
  'Carne y pescado': 'pollo,pavo,ternera,cerdo,cordero,conejo,carne,carne picada,hamburguesa,salchicha,chorizo,jamon,lomo,bacon,beicon,fuet,embutido,butifarra,filete,pechuga,costilla,salmon,merluza,bacalao,atun fresco,dorada,lubina,gamba,langostino,mejillon,calamar,sepia,pulpo,pescado,marisco',
  'Lácteos y huevos': 'leche,yogur,kefir,queso,mantequilla,margarina,nata,huevo,mozzarella,parmesano,requeson,cuajada,natilla,flan,leche de avena,leche de soja,leche de almendra,bebida de avena,bebida de soja,bebida de almendra,tofu,hummus',
  'Panadería': 'pan,barra de pan,pan de molde,baguette,croissant,bolleria,magdalena,tortita,tortilla de trigo,pan rallado,bizcocho,pita,bagel',
  Despensa: 'arroz,pasta,macarron,espagueti,fideo,lenteja,garbanzo,alubia,quinoa,cuscus,avena,harina,azucar,sal,pimienta,especia,aceite,vinagre,tomate frito,tomate triturado,atun,conserva,caldo,sopa,cereal,galleta,chocolate,cacao,cafe,te,infusion,miel,mermelada,crema de cacahuete,mantequilla de cacahuete,fruto seco,nuez,nuece,almendra,cacahuete,patatas fritas,aceituna,mayonesa,ketchup,mostaza,salsa,salsa de soja,levadura,leche de coco,snack,tortilla de maiz,nacho',
  Congelados: 'congelado,helado,pizza,croqueta,guisante,hielo,verdura congelada,lasana',
  Bebidas: 'agua,agua con gas,cerveza,vino,cava,zumo,refresco,coca cola,tonica,ginebra,kombucha,vermut,bebida isotonica',
  Limpieza: 'detergente,suavizante,lavavajillas,lejia,friegasuelos,limpiacristales,estropajo,bayeta,bolsa de basura,papel de cocina,papel de aluminio,film,servilleta,fregona,quitagrasas,pastilla lavavajillas,amoniaco,papel de horno',
  Higiene: 'papel higienico,champu,acondicionador,gel,jabon,desodorante,pasta de dientes,cepillo de dientes,hilo dental,compresa,tampon,crema,crema solar,maquinilla,cuchilla,algodon,panuelo,bastoncillo,mascarilla',
};

const normalize = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
// Drops plural endings and the final 'e', so tomate/tomates and limon/limones meet at the same root.
const singular = (w) => (w.length > 3 ? w.replace(/e?s$/, '').replace(/e$/, '') : w);
const stem = (s) => normalize(s).split(' ').map(singular).join(' ');

// Longest phrase first, so "tomate frito" wins over "tomate".
const INDEX = Object.entries(WORDS)
  .flatMap(([section, words]) => words.split(',').map((w) => [stem(w), section]))
  .sort((a, b) => b[0].length - a[0].length);

function guessSection(name) {
  const text = ` ${stem(name)} `;
  return INDEX.find(([word]) => text.includes(` ${word} `))?.[1] ?? 'Otros';
}

const UNITS = 'kg|g|gr|l|ml|cl|ud|uds|paquetes?|botes?|latas?|botellas?|bolsas?|docenas?|cajas?|bandejas?|packs?';
/** '2 leche', 'leche x2', '500 g arroz' → { name, qty }. */
function parseItem(text) {
  const t = text.trim().replace(/\s+/g, ' ');
  let m = t.match(new RegExp(`^(\\d+(?:[.,/]\\d+)?)\\s*(${UNITS})\\s+(?:de\\s+)?(.+)$`, 'i'));
  if (m) return { qty: `${m[1]} ${m[2]}`, name: tidy(m[3]) };
  m = t.match(/^(\d+(?:[.,/]\d+)?)\s*x?\s+(.+)$/i);
  if (m) return { qty: m[1], name: tidy(m[2]) };
  m = t.match(/^(.+?)\s+x\s*(\d+)$/i);
  if (m) return { qty: m[2], name: tidy(m[1]) };
  return { qty: '', name: tidy(t) };
}
const tidy = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const productId = (name) => `prod-${stem(name).replace(/ /g, '-')}`;

return { SECTIONS, normalize, guessSection, parseItem, productId };
})();

const $emoji = (() => {
// Emoji and hue (0-360) of each section, category and card. CSS turns the hue into readable tints.
const { html } = {};
const { normalize } = $groceries;

const SECTION_LOOK = {
  'Fruta y verdura': ['🥦', 145],
  'Carne y pescado': ['🥩', 20],
  'Lácteos y huevos': ['🥚', 90],
  'Panadería': ['🥖', 65],
  Despensa: ['🥫', 45],
  Congelados: ['🧊', 220],
  Bebidas: ['🥤', 350],
  Limpieza: ['🧽', 190],
  Higiene: ['🧴', 305],
  Otros: ['🛒', 270],
};

const CATEGORY_LOOK = {
  Supermercado: ['🛒', 145],
  Casa: ['🏠', 45],
  Suministros: ['💡', 90],
  Restaurantes: ['🍽️', 20],
  Ocio: ['🍿', 350],
  Transporte: ['🚗', 250],
  Salud: ['💊', 190],
  Ropa: ['👕', 220],
  Suscripciones: ['📺', 290],
  Viajes: ['✈️', 205],
  Regalos: ['🎁', 325],
  Otros: ['📦', 65],
};

const MOVE_LOOK = { contribution: ['🤝', 290], adjust: ['⚖️', 250], tax: ['🏛️', 65], income: ['💰', 145] };
const WORK_LOOK = ['💼', 45];
const moveLook = (m) => (m.type === 'expense' ? (m.work ? WORK_LOOK : CATEGORY_LOOK[m.category]) : MOVE_LOOK[m.type]) ?? CATEGORY_LOOK.Otros;
const billLook = (b) => (b.work ? WORK_LOOK : CATEGORY_LOOK[b.category]) ?? CATEGORY_LOOK.Otros;

/** Rounded tile with the emoji on its own tint. Decorative: the text beside it says the same. */
const Tile = ({ look: [emoji, hue] }) => html`<span class="tile" style=${`--h:${hue}`} aria-hidden="true">${emoji}</span>`;

// The first match wins, so the specific ones go before the general ones.
const EVENT_WORDS = [
  ['🎂', 'cumple cumpleanos'],
  ['💍', 'boda bodas pedida'],
  ['❤️', 'aniversario valentin romantica romantico'],
  ['🦷', 'dentista ortodoncia'],
  ['🩺', 'medico doctor doctora hospital analisis revision vacuna fisio psicologo ginecologo dermatologo'],
  ['🐾', 'veterinario perro gato'],
  ['📸', 'sesion fotos shooting casting estudio desfile pasarela campana'],
  ['✈️', 'vuelo avion viaje escapada vacaciones aeropuerto'],
  ['🚆', 'tren ave renfe'],
  ['🏨', 'hotel'],
  ['🍽️', 'cena comida restaurante almuerzo brunch barbacoa'],
  ['☕', 'cafe desayuno merienda'],
  ['🍻', 'cervezas copas vermut fiesta'],
  ['🎬', 'cine pelicula'],
  ['🎵', 'concierto festival musica'],
  ['🎭', 'teatro museo exposicion'],
  ['🏋️', 'gym gimnasio entreno entrenar pilates yoga crossfit'],
  ['⚽', 'partido futbol padel tenis'],
  ['🏖️', 'playa piscina'],
  ['⛰️', 'montana excursion senderismo'],
  ['💇', 'peluqueria barbero depilacion manicura pedicura'],
  ['🎁', 'regalo regalos navidad reyes'],
  ['♻️', 'reciclaje basura'],
  ['🧹', 'limpiar limpieza lavadora'],
  ['🚗', 'coche taller itv gasolina'],
  ['📦', 'paquete pedido recoger mudanza'],
  ['📞', 'llamar llamada'],
  ['💶', 'pagar factura banco gestoria hacienda impuestos iva'],
  ['🛒', 'comprar compra super mercadona ametller'],
  ['📚', 'examen clase curso estudiar'],
  ['💼', 'reunion trabajo oficina entrevista'],
].map(([emoji, words]) => [emoji, ` ${words} `]);

const BY_TYPE = { event: '📅', reminder: '🔔', special: '🎉' };

/** The chosen emoji, or the one its title suggests. */
function eventEmoji({ emoji, title = '', type }) {
  if (emoji) return emoji;
  const words = normalize(title).split(' ').filter((w) => w.length > 2);
  return EVENT_WORDS.find(([, list]) => words.some((w) => list.includes(` ${w} `)))?.[0] ?? BY_TYPE[type] ?? BY_TYPE.event;
}
const EVENT_CHOICES = ['❤️', '🎂', '🎉', '🍽️', '🍻', '✈️', '🏖️', '🎬', '🎵', '🩺', '🦷', '🏋️', '💇', '📸', '💼', '📚', '🏠', '🚗', '🐾', '🎁', '📞', '💶'];

return { SECTION_LOOK, CATEGORY_LOOK, WORK_LOOK, moveLook, billLook, Tile, eventEmoji, EVENT_CHOICES };
})();

const $event_text = (() => {
// How the day and time of an event are written. Shared by the calendar and the iPhone widget.
const { addDays, capital, daysBetween, parts, relativeDay, shortDate, weekdayShort } = $dates;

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

return { dayLabel, dayAndTime, whenOf };
})();

const $plans = (() => {
// The game of plans, without interface: each one fills two decks for the other, and a card is drawn from them
// every week. Completing it opens the one of the month. Shared by the web and the iPhone widget.
const { addDays, monthOf, monthStart, weekday } = $dates;
const { other } = $finance;

/** With fewer cards it would be easy to guess which one came out. */
const MIN_CARDS = 10;

/** [key, emoji, title]. The key is part of the saved id: titles can change, keys cannot. */
const SUGGESTIONS = {
  week: [
    ['cena', '🕯️', 'Cena romántica en casa'],
    ['masaje', '💆', 'Un masaje de los buenos'],
    ['cine', '🎬', 'Ir al cine'],
    ['desayuno', '🥐', 'Desayuno en la cama'],
    ['receta', '👩‍🍳', 'Cocinar juntos una receta nueva'],
    ['atardecer', '🌅', 'Paseo para ver el atardecer'],
    ['juegos', '🎲', 'Noche de juegos de mesa'],
    ['peli', '🍿', 'Peli, manta y palomitas'],
    ['picnic', '🧺', 'Pícnic improvisado'],
    ['cafe', '☕', 'Probar una cafetería nueva'],
    ['bano', '🛁', 'Baño relajante con velas'],
    ['bailar', '💃', 'Bailar en el salón'],
    ['carta', '💌', 'Escribir una carta de amor'],
    ['sinmovil', '📵', 'Una tarde entera sin móviles'],
    ['helado', '🍦', 'Salir a por un helado'],
    ['museo', '🖼️', 'Visitar un museo o una exposición'],
    ['deporte', '🏃', 'Hacer deporte juntos'],
    ['karaoke', '🎤', 'Karaoke en casa'],
    ['tapas', '🍢', 'Ruta de tapas por el barrio'],
    ['postre', '🍰', 'Postre sorpresa'],
  ],
  month: [
    ['montana', '⛰️', 'Excursión a la montaña'],
    ['escapada', '🧳', 'Escapada de fin de semana'],
    ['spa', '🧖', 'Tarde de spa'],
    ['concierto', '🎶', 'Ir a un concierto'],
    ['teatro', '🎭', 'Noche de teatro'],
    ['restaurante', '🍽️', 'Cenar en un restaurante especial'],
    ['pueblo', '🏘️', 'Descubrir un pueblo nuevo'],
    ['bici', '🚲', 'Ruta en bici'],
    ['atracciones', '🎢', 'Día en un parque de atracciones'],
    ['ceramica', '🏺', 'Taller de cerámica'],
    ['cocina', '🍣', 'Clase de cocina'],
    ['cata', '🍷', 'Cata de vinos o de quesos'],
    ['playa', '🏖️', 'Día de playa o de cala escondida'],
    ['fotos', '📸', 'Sesión de fotos juntos'],
    ['escape', '🗝️', 'Escape room'],
    ['hotel', '🏨', 'Una noche de hotel'],
    ['estrellas', '🌌', 'Ver las estrellas lejos de la ciudad'],
    ['kayak', '🛶', 'Kayak o pádel surf'],
    ['caballo', '🐴', 'Paseo a caballo'],
    ['sorpresa', '🎁', 'Un día sorpresa de principio a fin'],
  ],
};

const periodStart = (span, day) => (span === 'week' ? addDays(day, -weekday(day)) : monthStart(monthOf(day)));
const suggestionId = (by, span, key) => `plan-${by}-${span}-${key}`;
/** One draw per person and period, so two devices can never keep two different cards. */
const drawId = (span, to, day) => `draw-${span}-${periodStart(span, day)}-${to}`;
const deck = (plans, by, span) => plans.filter((p) => p.by === by && p.span === span);

// The same data gives the same card on every device, yet it cannot be guessed by looking.
function hash(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

function pick({ plans, draws, to, span, day }) {
  const cards = deck(plans, other(to), span);
  if (cards.length < MIN_CARDS) return null;
  // Only the last half is kept out: with no repeats at all, the author could work out the last ones.
  const recent = draws.filter((d) => d.to === to && d.span === span)
    .sort((x, y) => y.period.localeCompare(x.period)).slice(0, Math.floor(cards.length / 2)).map((d) => d.card);
  const id = drawId(span, to, day);
  const rank = (c) => hash(`${id}|${c.id}`);
  const [card] = cards.filter((c) => !recent.includes(c.id)).sort((x, y) => rank(x) - rank(y) || x.id.localeCompare(y.id));
  return { id, to, span, period: periodStart(span, day), card: card.id, emoji: card.emoji, title: card.title, done: false };
}

/** The card that has to be drawn now for this person, or null. */
function nextDraw({ plans, draws, to, day }) {
  const drawn = (span) => draws.find((d) => d.id === drawId(span, to, day));
  if (!drawn('week')) return pick({ plans, draws, to, span: 'week', day });
  return drawn('week').done && !drawn('month') ? pick({ plans, draws, to, span: 'month', day }) : null;
}

/** What is on the table: { span, card }. Without a card, that deck is not ready; without a span, everything is done. */
function front(draws, to, day) {
  for (const span of ['week', 'month']) {
    const card = draws.find((d) => d.id === drawId(span, to, day));
    if (!card?.done) return { span, card };
  }
  return {};
}

// ---------- How each one is today

const MOODS = [
  ['😊', 'Feliz'], ['🥰', 'Con amor'], ['🤩', 'Con ilusión'], ['😎', 'A tope'], ['😌', 'En calma'],
  ['🥳', 'De fiesta'], ['🤪', 'Con ganas de tonterías'], ['😏', 'Con ganas de mimos'], ['💪', 'Con energía'], ['🤓', 'En modo trabajo'],
  ['😴', 'Con sueño'], ['🫠', 'Sin pilas'], ['😵‍💫', 'Con mil cosas'], ['😰', 'Con agobio'], ['😤', 'De mal humor'],
  ['😢', 'Triste'], ['🥺', 'Necesito un abrazo'], ['🤒', 'Con malestar'], ['🤯', 'Flipando'], ['🐻', 'Mejor no molestar'],
];
const moodId = (person) => `mood-${person}`;
/** Only today's counts: yesterday's says nothing about now. */
const moodOf = (moods, person, day) => moods.find((m) => m.id === moodId(person) && m.date === day)?.emoji ?? null;

/** The emoji a text starts with, whole (families, flags and skin tones are several characters), or ''. */
function leadingEmoji(text) {
  const [first] = new Intl.Segmenter('es', { granularity: 'grapheme' }).segment(text.trim());
  return first && /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(first.segment) ? first.segment : '';
}

return { MIN_CARDS, SUGGESTIONS, periodStart, suggestionId, drawId, deck, nextDraw, front, MOODS, moodId, moodOf, leadingEmoji };
})();

// iPhone widget, to run inside the Scriptable app. Edit this file, then `npm run widget`.
// Money never leaves the database. The only thing it writes is the card of the week, when it is the first to draw it.
const { SUPABASE_KEY, SUPABASE_URL } = $config;
const { addDays, capital, longDate, pad, today } = $dates;
const { eventEmoji } = $emoji;
const { other, upcoming } = $finance;
const { front, moodOf, nextDraw } = $plans;
const { dayAndTime, dayLabel } = $event_text;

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
