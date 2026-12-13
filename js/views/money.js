import { html, useState } from '../../vendor/preact-htm.js';
import * as store from '../store.js';
import { capital, monthEnd, monthName, monthOf, monthShort, monthTitle, relativeDay, shiftMonth, today } from '../dates.js';
import * as F from '../finance.js';
import { Check, closeSheet, cx, DangerButton, DateInput, Empty, Field, FieldGroup, Group, Header, Icon, money, MoneyInput, nameOf, notify, openSheet, percent, RateInput, Row, Segmented, Select, Sheet, Switch, Text, Who } from '../ui.js';
import { CATEGORY_LOOK, moveLook, Tile, WORK_LOOK } from '../emoji.js';
import { session } from '../sync.js';
import { replace } from '../router.js';
import { accountOptions, BillSheet, BillsSheet, categoryOptions, PendingRow } from './bills.js';

const ACCOUNTS = { comun: 'common', a: 'a', b: 'b' };
const SHORT_LIST = 8;

export function MoneyView({ route }) {
  const now = today();
  const tab = ACCOUNTS[route[0]] ? route[0] : 'comun';
  const ym = /^\d{4}-\d{2}$/.test(route[1] ?? '') ? route[1] : monthOf(now);
  const account = ACCOUNTS[tab];
  const data = { now, ym, moves: store.all('move'), jobs: store.all('job'), bills: store.all('bill'), plan: F.planFor(store.settings()?.plans, ym) };
  const show = (t, m) => replace('finanzas', t, m);
  return html`
    <${Header} title="Finanzas">
      <button class="icon-button" aria-label="Mes anterior" onClick=${() => show(tab, shiftMonth(ym, -1))}><${Icon} name="left" /></button>
      <span class="month-label" aria-live="polite">${monthShort(ym)}</span>
      <button class="icon-button" aria-label="Mes siguiente" onClick=${() => show(tab, shiftMonth(ym, 1))}><${Icon} name="right" /></button>
    <//>
    <${Segmented} label="Cuenta" value=${tab} onChange=${(t) => show(t, ym)} options=${[{ value: 'comun', label: 'Común', who: 'both' }, { value: 'a', label: nameOf('a'), who: 'a' }, { value: 'b', label: nameOf('b'), who: 'b' }]} />
    ${account === 'common' ? html`<${Common} ...${data} />` : html`<${Person} key=${account} ...${data} person=${account} />`}`;
}

/** The current month also carries what was left unpaid before. */
const pendingFor = (bills, moves, account, ym, now) => F.pendingBills(bills, moves, monthEnd(ym))
  .filter((p) => p.bill.account === account && (ym === monthOf(now) || monthOf(p.due) === ym));

// ---------- Shared account

function Common({ now, ym, moves, bills, plan }) {
  const [category, setCategory] = useState(null);
  const isNow = ym === monthOf(now);
  const balance = F.commonBalance(moves, now);
  const started = moves.some((m) => m.account === 'common');
  const pending = pendingFor(bills, moves, 'common', ym, now);
  const due = pending.reduce((t, p) => t + p.bill.amount, 0);
  const split = plan && F.contributions(plan);
  const groups = F.byCategory(moves, ym);
  const spent = groups.reduce((t, g) => t + g.amount, 0);
  const after = !started ? 'Empieza poniendo el saldo que tiene ahora el banco.'
    : !isNow ? `Es el saldo de hoy. Estás viendo ${monthName(ym)}.`
      : due > 0 ? html`Quedarán <strong class="num">${money(balance - due)}</strong> al pagar lo pendiente de ${monthName(ym)}.` : 'Sin pagos pendientes este mes.';

  return html`<div class="money">
    <div class="col">
      <section class="balance tint-both">
        <h2>En la cuenta común</h2>
        <p class=${cx('figure num', balance < 0 && 'tone-warn')}>${money(balance)}</p>
        <p class="balance-after">${after}</p>
        <div class="actions">
          <button class="button" onClick=${() => openSheet(MoveSheet, { account: 'common' })}><${Icon} name="plus" size=${18} />Apuntar gasto</button>
          <button class="button plain" onClick=${() => openSheet(AdjustSheet, { balance })}>Ajustar saldo</button>
        </div>
      </section>

      ${split
        ? html`<${Group} title="Aportaciones" action=${html`<button class="text-button" onClick=${() => openSheet(SplitSheet, { plan })}>Cómo se calcula</button>`}>
            ${['a', 'b'].map((p) => html`<${Contribution} key=${p} person=${p} ym=${ym} amount=${split.pays[p]} now=${now} />`)}
            ${split.direct > 0 && html`<p class="group-note">Además, ${nameOf(split.rentPayer)} le pasa ${money(split.direct)} a ${nameOf(split.receiver)} por el alquiler.</p>`}
          <//>`
        : html`<${Group} title="Aportaciones"><${Empty} title="Falta vuestro reparto"><p>Di cuánto ponéis al mes y en qué proporción.</p><button class="button small" onClick=${() => openSheet(PlanSheet)}>Configurar</button><//><//>`}
      <${ShareNotice} now=${now} moves=${moves} plan=${plan} />

      ${groups.length > 0 && html`<${Group} title="En qué se ha ido" action=${html`<span class="group-total num">${money(spent)}</span>`}>
        <div class="bars">${groups.map((g) => html`<button type="button" key=${g.category} class="bar" style=${`--h:${(CATEGORY_LOOK[g.category] ?? CATEGORY_LOOK.Otros)[1]}`} aria-pressed=${category === g.category ? 'true' : 'false'} onClick=${() => setCategory(category === g.category ? null : g.category)} title=${`${percent(g.share)} del total`}>
          <span class="bar-label"><span aria-hidden="true">${(CATEGORY_LOOK[g.category] ?? CATEGORY_LOOK.Otros)[0]}</span>${g.category}</span><span class="bar-value num">${money(g.amount)}</span>
          <span class="bar-track"><i style=${`width:${Math.max(1, (g.amount / groups[0].amount) * 100)}%`} /></span>
        </button>`)}</div>
      <//>`}
    </div>
    <div class="col">
      <${Pending} pending=${pending} now=${now} account="common" />
      <${Moves} moves=${moves.filter((m) => m.account === 'common')} ym=${ym} now=${now} category=${category} onClear=${() => setCategory(null)} />
    </div>
  </div>`;
}

function Contribution({ person, ym, amount, now }) {
  const id = F.contributionId(ym, person);
  const done = store.get(id);
  const toggle = (value) => {
    if (!value) { notify('Aportación desmarcada', store.remove(id)); return; }
    const date = ym === monthOf(now) ? now : `${ym}-01`;
    store.put('move', { type: 'contribution', account: 'common', person, amount, date, title: `Aportación de ${nameOf(person)}`, by: session.person, at: Date.now() }, id);
  };
  return html`<div class="row">
    <${Check} checked=${Boolean(done)} label=${`Aportación de ${nameOf(person)} hecha`} onChange=${toggle} />
    <span class="row-main"><span class="row-title">${nameOf(person)}</span><span class="row-sub">${done ? 'Ya está en la cuenta' : 'Por ingresar'}</span></span>
    <${Who} who=${person} label=${false} /><span class="row-value num">${money(done?.amount ?? amount)}</span>
  </div>`;
}

function ShareNotice({ now, moves, plan }) {
  const real = F.yearShare(moves, store.all('job'), now);
  if (!plan || !real || real.months < F.SHARE_MIN_MONTHS || Math.abs(real.shareA - plan.shareA) < F.SHARE_ALERT) return null;
  return html`<div class="notice">
    <p><strong>Vuestros ingresos han cambiado.</strong> Este año: ${nameOf('a')} ${percent(real.shareA)}, ${nameOf('b')} ${percent(1 - real.shareA)}. Ahora aportáis según ${percent(plan.shareA)} y ${percent(1 - plan.shareA)}.</p>
    <button class="button small" onClick=${() => openSheet(PlanSheet, { suggested: real.shareA })}>Revisar el reparto</button>
  </div>`;
}

const Pending = ({ pending, now, account }) => html`<${Group} title="Pendiente de pagar" action=${html`<button class="text-button" onClick=${() => openSheet(BillsSheet)}>Ver todos</button>`}>
  ${pending.map((p) => html`<${PendingRow} key=${p.id} item=${p} now=${now} />`)}
  ${pending.length === 0 && html`<${Empty} title="Todo pagado"><button class="button small" onClick=${() => openSheet(BillSheet, { account })}>Añadir un gasto pendiente</button><//>`}
<//>`;

const KIND = { contribution: 'Aportación', adjust: 'Ajuste de saldo', tax: 'Pago a Hacienda', income: 'Ingreso' };
const kindOf = (m) => (m.type === 'expense' ? (m.work ? 'Del trabajo' : m.category) : KIND[m.type]);

function Moves({ moves, ym, now, category, onClear }) {
  const [full, setFull] = useState(false);
  const list = moves
    .filter((m) => m.type !== 'skip' && monthOf(m.date) === ym && (!category || (m.type === 'expense' && (m.category || 'Otros') === category)))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.at ?? 0) - (a.at ?? 0));
  return html`<${Group} title=${category ?? 'Movimientos'} action=${category && html`<button class="text-button" onClick=${onClear}>Ver todo</button>`}>
    ${(full ? list : list.slice(0, SHORT_LIST)).map((m) => {
      const value = m.type === 'expense' || m.type === 'tax' ? -m.amount : m.amount;
      const kind = kindOf(m);
      const title = m.title || kind;
      const repeated = title === kind || m.type === 'contribution';
      return html`<${Row} key=${m.id} lead=${html`<${Tile} look=${moveLook(m)} />`} title=${title} sub=${repeated ? relativeDay(m.date, now) : `${relativeDay(m.date, now)}, ${kind.toLowerCase()}`} value=${value > 0 ? `+${money(value)}` : money(value)} onClick=${() => openSheet(MoveSheet, { move: m })} />`;
    })}
    ${list.length === 0 && html`<${Empty} title=${`Sin movimientos en ${monthName(ym)}`} />`}
    ${list.length > SHORT_LIST && html`<button class="row more-row" onClick=${() => setFull(!full)}>${full ? 'Ver menos' : `Ver los ${list.length}`}</button>`}
  <//>`;
}

// ---------- Each person

function Person({ person, now, ym, moves, jobs, bills, plan }) {
  const m = F.personMonth(person, ym, { moves, jobs, plan, now });
  const freelance = store.settings()?.freelancer === person;
  const pending = pendingFor(bills, moves, person, ym, now);
  const due = pending.reduce((t, p) => t + p.bill.amount, 0);
  return html`<div class="money">
    <div class="col">
      <section class=${`balance tint-${person}`}>
        <h2>${ym === monthOf(now) ? 'Queda este mes' : `${capital(monthName(ym))}`}</h2>
        <p class=${cx('figure num', m.left < 0 && 'tone-warn')}>${money(m.left)}</p>
        ${due > 0 && html`<p class="balance-after">Quedarán <strong class="num">${money(m.left - due)}</strong> al pagar lo pendiente.</p>`}
        <div class="actions">
          ${freelance
            ? html`<button class="button" onClick=${() => openSheet(JobSheet, { account: person })}><${Icon} name="plus" size=${18} />Apuntar cobro</button>`
            : html`<button class="button" onClick=${() => openSheet(MoveSheet, { account: person, type: 'income' })}><${Icon} name="plus" size=${18} />Apuntar ingreso</button>`}
          <button class="button plain" onClick=${() => openSheet(MoveSheet, { account: person })}>Apuntar gasto</button>
        </div>
      </section>
      ${freelance && html`<${Mine} m=${m} ym=${ym} person=${person} moves=${moves} jobs=${jobs} />`}
      <${Group} title="Lo que queda">
        <${Sum} rows=${[
          [freelance ? `Lo que es tuyo de ${monthName(ym)}` : 'Ganado', m.net],
          ['A la cuenta común', -m.contribution, m.contribution > 0 && !m.contributionDone ? 'Por ingresar' : null],
          ['Gastos personales', -m.personal],
        ]} total=${['Queda', m.left]} />
      <//>
    </div>
    <div class="col">
      ${freelance && html`<${Jobs} person=${person} ym=${ym} jobs=${jobs} now=${now} />`}
      ${(pending.length > 0 || freelance) && html`<${Pending} pending=${pending} now=${now} account=${person} />`}
      <${Moves} moves=${moves.filter((x) => x.account === person)} ym=${ym} now=${now} />
    </div>
  </div>`;
}

/** A column sum, written the way you would do it on paper. */
const Sum = ({ rows, total }) => html`<dl class="sum">
  ${rows.map(([label, value, hint]) => html`<div key=${label}><dt>${label}${hint && html`<span class="row-sub">${hint}</span>`}</dt><dd class="num">${money(value)}</dd></div>`)}
  <div class="total"><dt>${total[0]}</dt><dd class="num">${money(total[1])}</dd></div>
</dl>`;

function Mine({ m, ym, person, moves, jobs }) {
  const pot = F.taxPot(person, moves, jobs);
  return html`
    <${Group} title="¿Cuánto es mío?">
      <${Sum} rows=${[
        ['Te ha llegado al banco', m.received, m.jobCount === 1 ? '1 cobro' : `${m.jobCount} cobros`],
        ['El IVA, que es de Hacienda', -m.vat, 'Déjalo en la hucha'],
        ...(m.income ? [['Otros ingresos', m.income]] : []),
        ['Gastos del trabajo', -m.work, 'Cuota, gestoría, material'],
      ]} total=${['Es tuyo', m.net]} />
      <details class="explain"><summary>Explícamelo fácil</summary>
        <p><strong>El IVA nunca fue tuyo.</strong> El cliente te lo da para que se lo pases a Hacienda. Por eso va a la hucha y no se toca.</p>
        <p><strong>El IRPF ya está pagado.</strong> El cliente te lo descuenta y lo paga a Hacienda en tu nombre. Por eso te llega menos de lo que esperabas.</p>
        <p><strong>Solo cuenta lo cobrado.</strong> Una factura enviada no suma hasta que llega el dinero.</p>
        <p>Es una estimación para organizaros. La gestoría confirma los porcentajes y cuánto toca pagar, y la declaración de la renta puede cambiar el resultado.</p>
      </details>
    <//>
    <${Group} title="Hucha de Hacienda">
      <${Row} lead=${html`<${Tile} look=${['🐷', 350]} />`} title="No tocar" sub="IVA cobrado y todavía sin pagar" value=${money(pot)} strong />
      <button class="row more-row" onClick=${() => openSheet(MoveSheet, { account: person, type: 'tax', amount: pot > 0 ? pot : null })}>He pagado a Hacienda</button>
    <//>`;
}

function Jobs({ person, ym, jobs, now }) {
  const own = jobs.filter((j) => j.account === person);
  const waiting = own.filter((j) => !j.paidDate).sort((a, b) => a.date.localeCompare(b.date));
  const paid = own.filter((j) => j.paidDate && monthOf(j.paidDate) === ym).sort((a, b) => b.paidDate.localeCompare(a.paidDate));
  const open = (job) => () => openSheet(JobSheet, { job });
  return html`
    ${waiting.length > 0 && html`<${Group} title="Pendiente de cobrar">${waiting.map((j) => html`<${Row} key=${j.id} lead=${html`<${Tile} look=${WORK_LOOK} />`} title=${j.title} sub=${`Factura: ${relativeDay(j.date, now).toLowerCase()}`} value=${money(F.jobSplit(j).received)} valueSub="llegará" onClick=${open(j)} />`)}<//>`}
    <${Group} title=${`Cobrado en ${monthName(ym)}`}>
      ${paid.map((j) => html`<${Row} key=${j.id} lead=${html`<${Tile} look=${WORK_LOOK} />`} title=${j.title} sub=${relativeDay(j.paidDate, now)} value=${money(F.jobSplit(j).received)} valueSub=${`${money(F.jobSplit(j).mine)} sin IVA`} onClick=${open(j)} />`)}
      ${paid.length === 0 && html`<${Empty} title="Nada cobrado todavía" />`}
    <//>`;
}

// ---------- Sheets

export function MoveSheet({ move, account = 'common', type = 'expense', amount = null }) {
  const [v, set] = useState(move ?? { type, account, amount, title: '', category: account === 'common' ? 'Supermercado' : 'Otros', date: today(), work: false });
  const change = (key) => (value) => set((x) => ({ ...x, [key]: value }));
  const freelancer = store.settings()?.freelancer;
  const simple = v.type === 'expense' || v.type === 'income';
  const canWork = v.type === 'expense' && v.account === freelancer;
  const save = () => {
    if (v.amount === null || (v.type !== 'adjust' && v.amount <= 0)) return 'Escribe el importe.';
    if (!v.date) return 'Elige el día.';
    store.put('move', { at: Date.now(), by: session.person, ...v, title: v.title.trim(), work: canWork && Boolean(v.work) }, move?.id);
    if (!move) notify(v.type === 'expense' ? 'Gasto apuntado' : v.type === 'tax' ? 'Pago a Hacienda apuntado' : 'Ingreso apuntado');
  };
  const title = move ? 'Movimiento' : v.type === 'tax' ? 'Pago a Hacienda' : v.type === 'income' ? 'Nuevo ingreso' : 'Nuevo gasto';
  return html`<${Sheet} title=${title} onSubmit=${save}>
    ${simple && !move?.bill && html`<${Segmented} label="Tipo" value=${v.type} onChange=${change('type')} options=${[{ value: 'expense', label: 'Gasto' }, { value: 'income', label: 'Ingreso' }]} />`}
    <div class="amount-field">
      <${MoneyInput} big value=${v.amount} onInput=${change('amount')} aria-label="Importe" data-autofocus=${!move} />
      ${v.type === 'income' && v.account !== 'common' && html`<p class="note">El neto, lo que llega de verdad al banco.</p>`}
      ${v.type === 'tax' && html`<p class="note">Sale de la hucha, así que no resta de lo que es tuyo.</p>`}
    </div>
    <${FieldGroup}>
      <${Field} label="Concepto"><${Text} value=${v.title} onInput=${change('title')} placeholder="Opcional" /><//>
      ${v.type === 'expense' && html`<${Field} label="Categoría"><${Select} value=${v.category} onChange=${change('category')} options=${categoryOptions} /><//>`}
      ${simple && html`<${Field} label="Cuenta"><${Select} value=${v.account} onChange=${change('account')} options=${accountOptions()} /><//>`}
      <${Field} label="Día"><${DateInput} value=${v.date} onInput=${change('date')} /><//>
      ${canWork && html`<${Switch} label="Es del trabajo" hint="Cuota de autónomos, gestoría, material…" checked=${v.work} onChange=${change('work')} />`}
    <//>
    ${move && html`${move.by && html`<p class="note">Lo apuntó ${nameOf(move.by)}.</p>`}
      <${DangerButton} onClick=${() => { notify('Movimiento eliminado', store.remove(move.id)); closeSheet(); }}>Eliminar<//>`}
  <//>`;
}

function AdjustSheet({ balance }) {
  const [amount, setAmount] = useState(balance || null);
  const save = () => {
    if (amount === null) return 'Escribe el saldo que ves en el banco.';
    if (amount === balance) return undefined;
    store.put('move', { type: 'adjust', account: 'common', amount: amount - balance, title: 'Ajuste de saldo', date: today(), by: session.person, at: Date.now() });
    notify('Saldo ajustado');
    return undefined;
  };
  return html`<${Sheet} title="Ajustar saldo" onSubmit=${save}>
    <div class="amount-field"><${MoneyInput} big value=${amount} onInput=${setAmount} aria-label="Saldo real" data-autofocus /><p class="note">Mira el saldo en la app del banco y escríbelo aquí. La diferencia queda apuntada como un movimiento.</p></div>
  <//>`;
}

function JobSheet({ job, account }) {
  const rates = store.settings()?.rates ?? { vat: 21, irpf: 15 };
  const [v, set] = useState(job ?? { title: '', base: null, vat: rates.vat, irpf: rates.irpf, date: today(), paidDate: today(), account });
  const change = (key) => (value) => set((x) => ({ ...x, [key]: value }));
  const s = F.jobSplit({ ...v, base: v.base ?? 0 });
  const save = () => {
    if (!v.title.trim()) return 'Escribe el cliente o el trabajo.';
    if (v.base === null || v.base <= 0) return 'Escribe el precio del trabajo, sin IVA.';
    if (![v.vat, v.irpf].every((r) => r >= 0 && r <= 100)) return 'Los porcentajes van de 0 a 100.';
    store.put('job', { ...v, title: v.title.trim(), date: v.date || today() }, job?.id);
  };
  return html`<${Sheet} title=${job ? 'Cobro' : 'Nuevo cobro'} onSubmit=${save}>
    <${FieldGroup}>
      <${Field} label="Cliente o trabajo"><${Text} value=${v.title} onInput=${change('title')} placeholder="Sesión de fotos…" data-autofocus=${!job} /><//>
      <${Field} label="Precio sin IVA" hint="En la factura suele poner «base imponible»."><${MoneyInput} value=${v.base} onInput=${change('base')} /><//>
      <${Field} label="IVA"><${RateInput} value=${v.vat} onInput=${change('vat')} /><//>
      <${Field} label="Retención de IRPF"><${RateInput} value=${v.irpf} onInput=${change('irpf')} /><//>
    <//>
    <${FieldGroup}>
      <${Field} label="Fecha de la factura"><${DateInput} value=${v.date} onInput=${change('date')} /><//>
      <${Switch} label="Ya me han pagado" checked=${Boolean(v.paidDate)} onChange=${(on) => change('paidDate')(on ? today() : '')} />
      ${v.paidDate && html`<${Field} label="Cobrado el"><${DateInput} value=${v.paidDate} onInput=${change('paidDate')} /><//>`}
    <//>
    ${v.base > 0 && html`<${Group} title="Cómo se reparte">
      <${Sum} rows=${[['Precio de tu trabajo', s.base], ['IVA que te dan', s.vatAmount], ['IRPF que ya pagan por ti', -s.irpfAmount]]} total=${['Te llega al banco', s.received]} />
      <${Sum} rows=${[['A la hucha de Hacienda', -s.vatAmount]]} total=${['Es tuyo', s.mine]} />
    <//>`}
    ${job && html`<${DangerButton} onClick=${() => { notify(`${job.title} eliminado`, store.remove(job.id)); closeSheet(); }}>Eliminar<//>`}
  <//>`;
}

function SplitSheet({ plan }) {
  const c = F.contributions(plan);
  const part = (p) => {
    const gives = p === c.rentPayer;
    const rent = c.rent ? [[gives ? `Alquiler para ${nameOf(c.receiver)}` : `Alquiler que le paga ${nameOf(c.rentPayer)}`, gives ? c.rent : -c.rent]] : [];
    return html`<${Group} title=${nameOf(p)}><${Sum} rows=${[[`Su parte: ${percent(p === 'a' ? plan.shareA : 1 - plan.shareA, 2)} de ${money(c.total)}`, c.own[p]], ...rent]} total=${['Ingresa', c.pays[p]]} /><//>`;
  };
  return html`<${Sheet} title="Cómo se calcula" cancel="Cerrar">
    <p class="prose">Cada uno paga una parte de los ${money(c.total)} según lo que gana.${c.rent ? ` El alquiler se paga aquí mismo: ${nameOf(c.rentPayer)} pone ${money(c.rent)} de más y ${nameOf(c.receiver)} los pone de menos. Así no hace falta otra transferencia.` : ''}</p>
    ${part('a')}${part('b')}
    <p class="note">Lo que se ingresa va redondeado a euros.</p>
    <button type="button" class="button plain wide" onClick=${() => openSheet(PlanSheet)}>Cambiar el reparto</button>
  <//>`;
}

export function PlanSheet({ suggested }) {
  const config = store.settings() ?? {};
  const nowMonth = monthOf(today());
  const base = F.planFor(config.plans, nowMonth);
  const [v, set] = useState({ total: null, rent: 0, rentPayer: 'b', shareA: 0.5, ...base, ...(suggested && { shareA: suggested }), from: base ? shiftMonth(nowMonth, 1) : nowMonth });
  const [share, setShare] = useState(String(Math.round(v.shareA * 10000) / 100).replace('.', ','));
  const [touched, setTouched] = useState(false);
  const change = (key) => (value) => set((x) => ({ ...x, [key]: value }));
  // Untouched, it keeps every decimal of the original estimate.
  const shareA = touched ? Number(share.replace(',', '.')) / 100 : v.shareA;
  const validShare = shareA >= 0 && shareA <= 1;
  const result = { total: v.total, rent: v.rent ?? 0, rentPayer: v.rentPayer, shareA, from: v.from };
  const preview = v.total > 0 && validShare && F.contributions(result);
  const save = () => {
    if (!(v.total > 0)) return 'Escribe cuánto ponéis en total cada mes.';
    if (!validShare) return 'El porcentaje va de 0 a 100.';
    store.put('settings', { ...config, plans: [...(config.plans ?? []).filter((p) => p.from !== v.from), result] }, 'settings');
    notify('Reparto guardado');
  };
  const months = [0, 1, 2].map((n) => shiftMonth(nowMonth, n));
  return html`<${Sheet} title="Reparto" onSubmit=${save}>
    <${FieldGroup}>
      <${Field} label="Entre los dos, al mes"><${MoneyInput} value=${v.total} onInput=${change('total')} /><//>
      <${Field} label=${`Parte de ${nameOf('a')}`} hint=${validShare && `${nameOf('b')}: ${percent(1 - shareA, 2)}`}><span class="money-input"><input type="text" inputmode="decimal" autocomplete="off" value=${share} onInput=${(e) => { setTouched(true); setShare(e.currentTarget.value); }} /><span aria-hidden="true">%</span></span><//>
    <//>
    <${FieldGroup}>
      <${Field} label="Alquiler entre vosotros" hint="Pon 0 si no hay."><${MoneyInput} value=${v.rent} onInput=${change('rent')} /><//>
      ${v.rent > 0 && html`<${Field} label="Lo paga"><${Select} value=${v.rentPayer} onChange=${change('rentPayer')} options=${[['a', nameOf('a')], ['b', nameOf('b')]]} /><//>`}
      <${Field} label="A partir de" hint="Los meses anteriores no cambian."><${Select} value=${v.from} onChange=${change('from')} options=${months.map((m) => [m, monthTitle(m)])} /><//>
    <//>
    ${preview && html`<${Group} title="Quedaría así">${['a', 'b'].map((p) => html`<${Row} key=${p} lead=${html`<${Who} who=${p} label=${false} />`} title=${nameOf(p)} value=${money(preview.pays[p])} />`)}<//>`}
  <//>`;
}
