import * as C from './calc.js';
import * as V from './vault.js';
import { h, icon, sheet, closeSheets, choose, toast, field, select, segmented, monthPicker, donut, columns } from './ui.js';

const VERSION = '1.1';
const LOCK_MS = 2 * 60 * 1000;
const root = document.getElementById('root');
const html = document.documentElement;
const today = () => C.isoDate(new Date());
const thisMonth = () => today().slice(0, 7);

// Nur im Arbeitsspeicher und nur solange entsperrt:
let state = null, lock = null, rev = 0;
let view = 'home', month = thisMonth(), snoozed = false, lastInput = Date.now();
let writing = Promise.resolve();

/* ================= Speichern ================= */
function save() {
  const key = lock, text = JSON.stringify(state);
  writing = writing.then(async () => { rev = await V.store(await V.seal(key, text), rev); })
    .catch(e => {
      if (e.conflict) { lockApp('Die Daten wurden in einem anderen Fenster geändert. Bitte neu entsperren.'); return; }
      toast('Speichern fehlgeschlagen. Ist der Speicher voll?');
    });
  return writing;
}
function commit() { render(); return save(); }

/* ================= Sperre und Abdeckung ================= */
function lockApp(message) {
  state = null; lock = null; snoozed = false;
  html.classList.remove('hide');
  closeSheets(); toast('');
  if (root.dataset.gate !== '1') writing.then(() => gate(message));
  root.dataset.gate = '1';
  root.replaceChildren();
}
const expired = () => state && Date.now() - lastInput >= LOCK_MS;
const touch = () => { if (expired()) lockApp('Nach 2 Minuten ohne Eingabe gesperrt.'); else lastInput = Date.now(); };
for (const ev of ['pointerdown', 'keydown', 'input', 'wheel', 'touchmove']) addEventListener(ev, touch, { capture: true, passive: true });
setInterval(() => { if (expired()) lockApp('Nach 2 Minuten ohne Eingabe gesperrt.'); }, 1000);

const cover = () => html.classList.add('covered');
function uncover() {
  if (document.visibilityState !== 'visible') return;
  if (expired()) lockApp('Nach 2 Minuten ohne Eingabe gesperrt.');
  html.classList.remove('covered');
}
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' ? uncover() : cover());
addEventListener('pagehide', cover);
addEventListener('blur', cover);
addEventListener('focus', uncover);
addEventListener('pageshow', uncover);
document.getElementById('cover').addEventListener('click', uncover);

/* ================= Anmeldung ================= */
const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const pwInput = (id, props) => h('input', { type: 'password', id, autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', ...props });
const showPw = (...inputs) => h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: e => inputs.forEach(i => { i.type = e.target.checked ? 'text' : 'password'; }) }), h('span', null, 'Passwort anzeigen'));
const pwLong = p => [...p].length >= V.MIN_PASSWORD;

async function gate(message) {
  let rec;
  root.dataset.gate = '1';
  try { rec = await V.load(); } catch {
    root.replaceChildren(h('div', { class: 'gate' }, h('h1', null, 'Kein Speicher'), h('p', null, 'Der Browser erlaubt der App keinen Speicher. Im privaten Modus funktioniert sie nicht.')));
    return;
  }
  rev = rec?.rev || 0;
  rec ? unlockScreen(rec, message) : setupScreen(message);
}
function enter(newLock, newState) {
  lock = newLock; state = newState; view = 'home'; month = thisMonth(); lastInput = Date.now();
  delete root.dataset.gate;
  render(); scrollTo(0, 0);
  navigator.storage?.persist?.().catch(() => {});
}
function gateScreen(title, ...content) {
  toast('');
  root.replaceChildren(h('div', { class: 'gate' }, h('img', { src: 'icon-192.png', width: 72, height: 72, alt: '' }), h('h1', null, title), content));
  scrollTo(0, 0);
}
const busy = async (btn, label, fn) => {
  const old = btn.textContent; btn.disabled = true; btn.textContent = label;
  try { return await fn(); } finally { btn.disabled = false; btn.textContent = old; }
};

function setupScreen(message) {
  const a = pwInput('pw1'), b = pwInput('pw2'), ok = h('input', { type: 'checkbox', id: 'ack' });
  const err = h('p', { class: 'error', role: 'alert' }, message);
  const btn = h('button', { class: 'btn main', type: 'submit' }, 'Passwort festlegen');
  gateScreen('Passwort festlegen',
    !standalone() && h('div', { class: 'card notice' }, h('b', null, 'Erst zum Home-Bildschirm hinzufügen'),
      h('p', null, isIos ? 'In Safari auf Teilen tippen, dann „Zum Home-Bildschirm“. Öffne die App danach über ihr Symbol und lege dort das Passwort fest. Das iPhone speichert die Daten von Safari und Home-Bildschirm-App getrennt.'
        : 'Im Browser-Menü „App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen und die App danach über ihr Symbol öffnen.')),
    h('p', null, `Mit diesem Passwort werden alle Daten auf deinem Handy verschlüsselt. Es braucht mindestens ${V.MIN_PASSWORD} Zeichen.`),
    h('form', {
      novalidate: true, onsubmit: async e => {
        e.preventDefault();
        if (btn.disabled) return;
        if (!pwLong(a.value)) { err.textContent = `Das Passwort braucht mindestens ${V.MIN_PASSWORD} Zeichen.`; a.focus(); return; }
        if (a.value !== b.value) { err.textContent = 'Die beiden Passwörter sind verschieden.'; b.focus(); return; }
        if (!ok.checked) { err.textContent = 'Bitte bestätige zuerst den Warnhinweis.'; return; }
        err.textContent = '';
        try {
          await busy(btn, 'Schlüssel wird berechnet …', async () => {
            const l = await V.deriveLock(a.value), st = C.emptyState(today());
            rev = await V.store(await V.seal(l, JSON.stringify(st)), rev);
            a.value = b.value = '';
            enter(l, st);
          });
        } catch { err.textContent = 'Einrichtung fehlgeschlagen. Bitte die App neu öffnen.'; }
      },
    },
      field('Passwort', a), field('Passwort wiederholen', b), showPw(a, b),
      h('div', { class: 'warnbox' }, h('b', null, 'Passwort vergessen heißt: Daten weg.'),
        h('p', null, 'Niemand kann das Passwort zurücksetzen, auch kein Entwickler. Ohne Passwort lassen sich weder die Daten auf dem Handy noch deine Backups öffnen.'),
        h('label', { class: 'check' }, ok, h('span', null, 'Ich habe das verstanden und merke mir das Passwort.'))),
      err, btn),
    h('button', { class: 'link', onclick: importBackup }, 'Backup wiederherstellen'));
}

function unlockScreen(rec, message) {
  const pw = pwInput('pw'), err = h('p', { class: 'error', role: 'alert' });
  const btn = h('button', { class: 'btn main', type: 'submit' }, 'Entsperren');
  gateScreen('Fixkostenrechner', message && h('p', { class: 'muted' }, message),
    h('form', {
      novalidate: true, onsubmit: async e => {
        e.preventDefault();
        if (btn.disabled) return;
        err.textContent = '';
        await busy(btn, 'Wird entsperrt …', async () => {
          let l, text;
          try { l = await V.deriveLock(pw.value, rec.salt, rec.iterations); text = await V.open(l, rec); }
          catch { err.textContent = 'Das Passwort stimmt nicht.'; pw.select(); return; }
          try { const st = C.normalize(JSON.parse(text), today()); pw.value = ''; enter(l, st); }
          catch { err.textContent = 'Die Daten sind beschädigt. Stelle ein Backup wieder her.'; }
        });
      },
    }, field('Passwort', pw), showPw(pw), err, btn),
    h('button', { class: 'link', onclick: forgot }, 'Passwort vergessen?'));
  pw.focus();
}
async function forgot() {
  const r = await choose('Passwort vergessen', ['Das Passwort lässt sich nicht zurücksetzen. Du kannst ein Backup einspielen, wenn du dessen Passwort kennst, oder leer neu anfangen.'],
    [{ label: 'Backup wiederherstellen', value: 'import' }, { label: 'Alles löschen und neu anfangen', value: 'wipe', kind: 'bad' }]);
  if (r === 'import') importBackup();
  if (r === 'wipe') wipeAll();
}
function wipeAll() {
  const inp = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'characters' });
  sheet('Alles löschen', [h('p', null, 'Alle Einträge auf diesem Handy werden endgültig gelöscht. Backup-Dateien, die du woanders gespeichert hast, bleiben erhalten.'), field('Zum Bestätigen LÖSCHEN eintippen', inp)], {
    saveLabel: 'Endgültig löschen',
    save: async fail => {
      if (inp.value.trim().toUpperCase() !== 'LÖSCHEN') return fail('Bitte LÖSCHEN eintippen.', inp);
      await writing; await V.wipe();
      delete root.dataset.gate;
      lockApp('Alle Daten sind gelöscht.');
    },
  });
  inp.focus();
}

/* ================= Rahmen ================= */
const money = c => state.settings.hide ? '••••\u00a0€' : C.fmt(c);
const num = (c, cls = '') => h('span', { class: 'num ' + cls }, money(c));
const catOf = id => state.categories.find(c => c.id === id);
const dot = c => h('span', { class: 'dot', css: { background: `var(--c${c.color})`, color: `var(--c${c.color})` } });
const TABS = [['home', 'Übersicht', 'home'], ['fixed', 'Fixkosten', 'fixed'], ['spend', 'Ausgaben', 'spend'], ['settings', 'Einstellungen', 'gear']];
const PARENT = { income: 'home', cats: 'settings' };

function go(v) { view = v; render(); scrollTo(0, 0); }
function render() {
  if (!state) return;
  html.classList.toggle('hide', state.settings.hide);
  const y = scrollY, monthly = view !== 'settings' && view !== 'cats';
  const step = n => () => { const m = C.addMonths(month, n); if (C.validMonth(m)) { month = m; render(); } };
  const eye = h('button', { class: 'iconbtn', id: 'eye', 'aria-label': state.settings.hide ? 'Beträge einblenden' : 'Beträge ausblenden', 'aria-pressed': String(state.settings.hide), onclick: () => { state.settings.hide = !state.settings.hide; commit(); } }, icon(state.settings.hide ? 'eyeOff' : 'eye'));
  const back = PARENT[view] && h('button', { class: 'iconbtn', 'aria-label': 'Zurück', onclick: () => go(PARENT[view]) }, icon('left'));
  root.replaceChildren(
    h('div', { class: 'top' }, view === 'cats' && back,
      monthly ? h('div', { class: 'monthnav' },
        h('button', { class: 'iconbtn', 'aria-label': 'Voriger Monat', onclick: step(-1) }, icon('left')),
        h('button', { class: 'now', onclick: () => { month = thisMonth(); render(); } }, C.monthName(month), month !== thisMonth() && h('small', null, 'zurück zu heute')),
        h('button', { class: 'iconbtn', 'aria-label': 'Nächster Monat', onclick: step(1) }, icon('right')))
        : h('h1', { class: 'title' }, view === 'cats' ? 'Kategorien und Budget' : 'Einstellungen'),
      eye),
    h('main', null, { home, fixed: fixedView, spend: spendView, income: incomeView, settings: settingsView, cats: catsView }[view]()),
    ['home', 'fixed', 'spend'].includes(view) && h('button', { class: 'fab', 'aria-label': 'Neue Ausgabe', onclick: () => expenseSheet() }, icon('plus')) || '',
    h('nav', { class: 'tabs', 'aria-label': 'Bereiche' }, h('div', null, TABS.map(([id, label, ic]) =>
      h('button', { 'aria-current': (PARENT[view] || view) === id && 'page', onclick: () => go(id) }, icon(ic), label)))));
  scrollTo(0, y);
}

/* ================= Übersicht ================= */
function home() {
  const s = C.summary(state, month), used = s.fixed + s.other;
  const line = (key, label, value, target, cls) => h(target ? 'button' : 'div', { onclick: target && (() => go(target)) },
    key ? h('span', { class: 'key ' + key }) : null, h('span', { class: 'lab ' + (cls || '') }, label), h('span', { class: `num ${cls || ''} ${target ? '' : 'noarrow'}` }, value), target && icon('right'));
  const minus = c => state.settings.hide ? money(c) : (c ? '\u2212\u00a0' : '') + C.fmt(c);
  const text = money(s.rest);
  return [
    C.backupDue(state, today()) && !snoozed && h('section', { class: 'card notice', id: 'remind' }, h('b', null, 'Zeit für ein Backup'),
      h('p', null, state.settings.lastBackup ? `Das letzte ist vom ${C.deDate(state.settings.lastBackup)}.` : 'Du hast noch keins. Geht das Handy verloren, sind die Daten sonst weg.'),
      h('div', { class: 'btns' }, h('button', { class: 'btn main', onclick: exportBackup }, 'Jetzt sichern'), h('button', { class: 'btn', onclick: () => { snoozed = true; render(); } }, 'Später'))),
    wageMissing() && h('section', { class: 'card notice', id: 'wage' }, h('b', null, `Lohn für ${C.monthName(month)} fehlt noch`), h('button', { class: 'btn main', onclick: () => incomeSheet() }, 'Lohn eintragen')),
    h('section', { class: 'hero' }, h('p', { class: 'muted' }, s.rest < 0 ? 'Restbetrag (im Minus)' : 'Restbetrag'),
      h('p', { id: 'rest', class: `big num ${text.length > 11 ? 'long' : ''} ${s.rest < 0 ? 'neg' : ''}` }, text)),
    h('section', { class: 'card ledger' },
      line('k-inc', 'Einkommen', money(s.income), 'income'),
      line('k-fix', 'Fixkosten', minus(s.fixed), 'fixed'),
      line(null, 'Verfügbar nach Fixkosten', money(s.available), null, 'sum'),
      line('k-oth', 'Sonstige Ausgaben', minus(s.other), 'spend'),
      line(null, 'Fixkostenquote', C.fmtQuota(s.quota))),
    h('section', { class: 'card' }, h('h2', null, 'Ausgaben nach Kategorien'), used ? ring(s) : h('p', { class: 'muted' }, 'In diesem Monat gibt es noch keine Fixkosten oder Ausgaben.')),
    budgets(s),
    h('section', { class: 'card' }, h('h2', null, 'Letzte 6 Monate'), history()),
  ];
}
// Der Lohn wird pro Monat eingetragen. Fehlt er im gewählten Monat, erinnert die Übersicht daran.
const isOnce = i => i.start === i.end;
function wageMissing() {
  const now = state.incomes.filter(i => C.incomeAt(i, month));
  return !now.some(isOnce) && (!now.length || state.incomes.some(isOnce));
}
function ring(s) {
  const parts = state.categories.map(c => ({ ...c, cents: s.byCat.get(c.id) || 0 })).filter(p => p.cents > 0);
  const pct = p => C.fmtQuota(p.cents / (s.fixed + s.other) * 100);
  const rows = parts.map(p => h('button', { 'aria-pressed': 'false', onclick: () => d.pick(p.id) }, dot(p), h('span', { class: 'lab' }, p.name), num(p.cents), h('span', { class: 'num pct' }, pct(p))));
  const d = donut(parts, {
    center: (p, total) => [money(p ? p.cents : total), p ? (p.name.length > 20 ? p.name.slice(0, 19) + '…' : p.name) : 'gesamt'],
    onpick: id => rows.forEach((r, i) => r.setAttribute('aria-pressed', String(parts[i].id === id))),
  });
  return [d.el, h('div', { class: 'legend' }, rows)];
}
function budgets(s) {
  const list = state.categories.filter(c => c.limit);
  return list.length > 0 && h('section', { class: 'card' }, h('h2', null, 'Budget'), list.map(c => {
    const used = s.byCat.get(c.id) || 0, level = C.limitLevel(used, c.limit), left = c.limit - used;
    return h('div', { class: 'budget' }, h('span', null, c.name), h('span', { class: 'num' }, `${money(used)} von ${money(c.limit)}`),
      h('div', { class: 'bar ' + level }, h('i', { css: { width: Math.min(100, used / c.limit * 100) + '%' } })),
      h('small', { class: level }, level === 'over' ? (left < 0 ? `Limit um ${money(-left)} überschritten` : 'Limit erreicht') : `${level === 'near' ? 'Fast aufgebraucht, noch' : 'Noch'} ${money(left)}`));
  }));
}
function history() {
  const months = [-5, -4, -3, -2, -1, 0].map(n => { const ym = C.addMonths(month, n); return { ym, ...C.summary(state, ym) }; });
  const detail = h('div', { class: 'detail' });
  const chart = columns(months, {
    hide: state.settings.hide, selected: 5,
    describe: m => `${C.monthName(m.ym)}: Einkommen ${money(m.income)}, Fixkosten ${money(m.fixed)}, sonstige Ausgaben ${money(m.other)}`,
    onpick: m => detail.replaceChildren(h('b', null, C.monthName(m.ym)), ...[['Einkommen', m.income], ['Fixkosten', m.fixed], ['Sonstige Ausgaben', m.other], ['Restbetrag', m.rest]].flatMap(([l, c]) => [h('span', null, l), num(c)])),
  });
  return [h('div', { class: 'keys' }, [['k-inc', 'Einkommen'], ['k-fix', 'Fixkosten'], ['k-oth', 'Sonstige']].map(([k, l]) => h('span', null, h('i', { class: 'key ' + k }), l))), chart, detail];
}

/* ================= Einkommen ================= */
function incomeView() {
  const list = state.incomes.map(i => ({ i, v: C.incomeAt(i, month) })).filter(x => x.v);
  return [
    h('button', { class: 'link backlink', onclick: () => go('home') }, '‹ Übersicht'),
    h('div', { class: 'total' }, h('span', null, 'Einkommen'), h('b', { class: 'num' }, money(C.summary(state, month).income))),
    h('button', { class: 'btn main', onclick: () => incomeSheet() }, wageMissing() ? `Lohn für ${C.monthName(month)} eintragen` : 'Einkommen hinzufügen'),
    list.length ? h('section', { class: 'card list' }, list.map(({ i, v }) => h('button', { class: 'row', onclick: () => incomeSheet(i) },
      h('span', { class: 'lab' }, v.name, h('small', null, i.start === i.end ? 'einmalig' : v.changed ? 'nur diesen Monat angepasst' : 'jeden Monat')), num(v.cents))))
      : h('section', { class: 'card empty' }, h('p', { class: 'muted' }, 'Für diesen Monat ist kein Einkommen eingetragen.')),
  ];
}
function amountField(cents) {
  const input = h('input', { class: 'amt', type: 'text', inputmode: 'decimal', enterkeyhint: 'done', autocomplete: 'off', placeholder: '0,00', value: cents === undefined ? '' : C.plainAmount(cents), oninput: () => show() });
  const hint = h('small');
  const show = () => { const c = C.parseAmount(input.value); hint.textContent = !input.value.trim() ? 'Betrag in Euro' : c === null ? 'Bitte einen Betrag wie 12,50 eingeben' : state?.settings.hide ? 'Betrag in Euro' : '= ' + C.fmt(c); };
  show();
  return { input, el: h('label', { class: 'field' }, h('span', null, 'Betrag'), input, hint), read: () => C.parseAmount(input.value) };
}
const nameField = value => h('input', { type: 'text', maxlength: 60, autocomplete: 'off', enterkeyhint: 'done', value: value || '' });

function incomeSheet(item) {
  const m = month, cur = item && C.incomeAt(item, m), once = item && item.start === item.end;
  const name = nameField(item ? cur?.name : wageMissing() ? 'Lohn' : ''), amt = amountField(cur?.cents);
  let mode = !item || cur.changed ? 'one' : 'all'; // neues Einkommen gilt nur für den gewählten Monat
  const nameHint = h('small', null, '');
  const sync = () => { if (item && !once) { name.disabled = mode === 'one'; } };
  sync();
  sheet(item ? 'Einkommen bearbeiten' : 'Einkommen hinzufügen', [
    amt.el, h('label', { class: 'field' }, h('span', null, 'Name'), name, nameHint),
    !once && h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'Gilt'),
      segmented('mode', [['one', `nur ${C.monthName(m)}`], ['all', item ? `ab ${C.monthName(m)}` : 'jeden Monat gleich']], mode, v => { mode = v; sync(); })),
  ], {
    extra: item && h('button', { type: 'button', class: 'btn bad', onclick: () => deleteIncome(item, m) }, 'Löschen'),
    save: fail => {
      const cents = amt.read(), n = name.value.trim();
      if (cents === null || (cents === 0 && !(item && mode === 'one'))) return fail('Bitte einen gültigen Betrag eingeben.', amt.input);
      if (!n) return fail('Bitte einen Namen eingeben, z. B. Gehalt.', name);
      if (!item) state.incomes.push({ id: C.newId(), start: m, end: mode === 'one' ? m : null, versions: [{ from: m, name: n, cents }], overrides: {} });
      else if (mode === 'one' && !once) item.overrides[m] = cents;
      else { delete item.overrides[m]; C.changeFrom(item, m, { name: n, cents }); }
      commit(); toast('Gespeichert');
    },
  });
  if (!item) amt.input.focus();
}
// Löscht aus `list` und bietet „Rückgängig“ an. `change` darf das Element auch nur verändern.
function removeWithUndo(list, item, text, change) {
  const at = list.indexOf(item), before = structuredClone(item);
  if (change) change(item); else list.splice(at, 1);
  closeSheets(); commit();
  toast(text, () => {
    if (!state) return;
    const now = list.findIndex(x => x.id === before.id);
    if (now >= 0) list[now] = before; else list.splice(Math.min(at, list.length), 0, before);
    commit();
  });
}
async function deleteIncome(item, m) {
  const v = C.incomeAt(item, m);
  if (item.start === item.end) return removeWithUndo(state.incomes, item, `„${v.name}“ gelöscht`);
  const past = item.start < m;
  const r = await choose(`„${v.name}“ löschen`, 'Was soll gelöscht werden?', [
    { label: `Nur ${C.monthName(m)}`, value: 'one' },
    past ? { label: `Ab ${C.monthName(m)}`, value: 'from' } : null,
    { label: past ? 'Komplett, auch vergangene Monate' : 'Komplett', value: 'all', kind: 'bad' }].filter(Boolean));
  if (!r || !state) return;
  removeWithUndo(state.incomes, item, `„${v.name}“ gelöscht`, r === 'one' ? i => { i.overrides[m] = null; } : r === 'from' ? i => endBefore(i, m) : null);
}
function endBefore(item, m) {
  item.end = C.addMonths(m, -1);
  item.versions = item.versions.filter(v => v.from <= item.end);
}

/* ================= Fixkosten ================= */
function fixedView() {
  const s = C.summary(state, month);
  const active = state.fixed.map(f => ({ f, v: C.versionAt(f, month) })).filter(x => x.v);
  const planned = state.fixed.filter(f => f.start > month).sort((a, b) => a.start < b.start ? -1 : 1);
  const row = (f, v) => {
    const next = C.nextDue(f, v, month > f.start ? month : f.start), now = next?.startsWith(month);
    return h('button', { class: 'row', onclick: () => fixedSheet(f) },
      h('span', { class: 'lab' }, v.name,
        h('small', null, v.every === 1 ? 'monatlich' : [C.RHYTHMS[v.every], ' ', num(v.cents)], f.end ? ` · bis ${C.monthName(f.end)}` : ''),
        next && h('small', { class: now && v.every > 1 ? 'due' : '' }, `fällig ${C.deDate(next)}`)),
      num(C.monthlyShare(v.cents, v.every, month)));
  };
  return [
    h('div', { class: 'total' }, h('span', null, 'Fixkosten im Monat'), h('b', { class: 'num' }, money(s.fixed))),
    h('button', { class: 'btn main', onclick: () => fixedSheet() }, 'Fixkosten hinzufügen'),
    !active.length && h('section', { class: 'card empty' }, h('p', { class: 'muted' }, 'Für diesen Monat sind keine Fixkosten eingetragen.')),
    state.categories.map(c => {
      const list = active.filter(x => x.v.cat === c.id);
      return list.length > 0 && h('section', { class: 'card list' },
        h('h3', null, h('span', { class: 'lab' }, dot(c), c.name), num(list.reduce((a, x) => a + C.monthlyShare(x.v.cents, x.v.every, month), 0))),
        list.map(x => row(x.f, x.v)));
    }),
    planned.length > 0 && h('section', { class: 'card list' }, h('h3', null, 'Beginnt später'), planned.map(f => {
      const v = f.versions[0];
      return h('button', { class: 'row', onclick: () => fixedSheet(f) }, h('span', { class: 'lab' }, v.name, h('small', null, `ab ${C.monthName(f.start)} · ${C.RHYTHMS[v.every]}`)), num(v.cents));
    })),
  ];
}
function fixedSheet(item) {
  const m = item && item.start > month ? item.start : month; // geplante Position: gilt ab ihrem Start
  const v = item && C.versionAt(item, m), atStart = !item || m === item.start;
  const name = nameField(v?.name), amt = amountField(v?.cents);
  const cat = select(state.categories.map(c => [c.id, c.name]), v?.cat || state.categories[0].id);
  const every = select(Object.entries(C.RHYTHMS), v?.every || 1, { onchange: () => sync() });
  const day = select(Array.from({ length: 31 }, (_, i) => [i + 1, i === 30 ? 'Monatsende' : `${i + 1}.`]), v?.day || 1, { 'aria-label': 'Fällig am Tag' });
  const due = select(C.MONTHS.map((n, i) => [i + 1, n]), v?.dueMonth || Number(m.slice(5)), { 'aria-label': 'Fällig im Monat', onchange: () => sync() });
  const dueHint = h('small'), now = thisMonth();
  const start = monthPicker(item ? item.start : m, { disabled: !atStart, now, label: 'Startmonat' });
  const end = monthPicker(item?.end || null, { none: 'kein Ende', now, label: 'Endmonat' });
  const sync = () => {
    const n = Number(every.value);
    due.hidden = n === 1;
    dueHint.textContent = n === 1 || n === 12 ? '' : 'Fällig in: ' + C.MONTHS.filter((_, i) => (i + 1 - due.value + 12) % n === 0).join(', ');
  };
  sync();
  const later = item?.versions.find(x => x.from > m);
  sheet(item ? 'Fixkosten bearbeiten' : 'Fixkosten hinzufügen', [
    item && h('p', { class: 'muted' }, atStart ? `Die Änderung gilt ab dem Startmonat ${C.monthName(item.start)}.` : `Die Änderung gilt ab ${C.monthName(m)}. Frühere Monate bleiben, wie sie sind.`, later ? ` Die spätere Änderung ab ${C.monthName(later.from)} wird dabei ersetzt.` : ''),
    amt.el, field('Name', name), field('Kategorie', cat), field('Rhythmus', every),
    h('div', { class: 'field' }, h('span', null, 'Fällig am'), h('div', { class: 'pair' }, day, due), dueHint),
    h('div', { class: 'field' }, h('span', null, 'Startmonat'), start.el, !atStart && h('small', null, `Zum Ändern in den ${C.monthName(item.start)} blättern.`)),
    h('div', { class: 'field' }, h('span', null, 'Endmonat'), end.el),
  ], {
    extra: item && h('button', { type: 'button', class: 'btn bad', onclick: () => deleteFixed(item, m, v.name) }, 'Löschen'),
    save: fail => {
      const cents = amt.read(), n = name.value.trim(), from = start.value, to = end.value;
      if (!cents) return fail('Bitte einen gültigen Betrag eingeben.', amt.input);
      if (!n) return fail('Bitte einen Namen eingeben.', name);
      if (to && to < (atStart ? from : m)) return fail(`Der Endmonat darf nicht vor ${C.monthName(atStart ? from : m)} liegen.`);
      const ver = { name: n, cents, cat: cat.value, every: Number(every.value), day: Number(day.value), dueMonth: Number(due.value) };
      if (!item) state.fixed.push({ id: C.newId(), start: from, end: to, versions: [{ from, ...ver }] });
      else {
        if (atStart) { item.start = from; item.versions = []; }
        C.changeFrom(item, atStart ? from : m, ver);
        item.end = to;
      }
      commit(); toast(!item && from > month ? `Gespeichert, beginnt ${C.monthName(from)}` : 'Gespeichert');
    },
  });
  if (!item) amt.input.focus();
}
async function deleteFixed(item, m, name) {
  let r = 'all';
  if (item.start < m) r = await choose(`„${name}“ löschen`, 'Was soll gelöscht werden?', [
    { label: `Ab ${C.monthName(m)}`, value: 'from' }, { label: 'Komplett, auch vergangene Monate', value: 'all', kind: 'bad' }]);
  if (!r || !state) return;
  removeWithUndo(state.fixed, item, `„${name}“ gelöscht`, r === 'from' ? i => endBefore(i, m) : null);
}

/* ================= Sonstige Ausgaben ================= */
const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
function spendView() {
  const list = state.expenses.filter(e => e.date.startsWith(month));
  const days = [...new Set(list.map(e => e.date))].sort().reverse();
  return [
    h('div', { class: 'total' }, h('span', null, 'Sonstige Ausgaben'), h('b', { class: 'num' }, money(C.summary(state, month).other))),
    !list.length && h('section', { class: 'card empty' }, h('p', { class: 'muted' }, 'In diesem Monat gibt es noch keine Ausgaben. Mit dem Plus unten rechts trägst du eine ein.')),
    days.map(d => {
      const items = list.filter(e => e.date === d).reverse();
      return h('section', { class: 'card list' },
        h('h3', null, d === today() ? 'Heute' : `${WEEKDAYS[new Date(d + 'T12:00').getDay()]}, ${C.deDate(d)}`, num(items.reduce((a, e) => a + e.cents, 0))),
        items.map(e => { const c = catOf(e.cat); return h('button', { class: 'row', onclick: () => expenseSheet(e) }, dot(c), h('span', { class: 'lab' }, c.name, e.note && h('small', null, e.note)), num(e.cents)); }));
    }),
  ];
}
function expenseSheet(item) {
  const amt = amountField(item?.cents);
  const def = month === thisMonth() ? today() : C.dueDate({ day: Number(today().slice(8)) }, month);
  let cat = item?.cat || (catOf(state.settings.lastCat) || catOf(state.categories.find(c => c.name === 'Lebensmittel')?.id) || state.categories[0]).id;
  const date = h('input', { type: 'date', value: item?.date || def, min: '1900-01-01', max: '2199-12-31' });
  const note = h('input', { type: 'text', maxlength: 200, autocomplete: 'off', enterkeyhint: 'done', value: item?.note || '' });
  sheet(item ? 'Ausgabe bearbeiten' : 'Neue Ausgabe', [
    amt.el,
    h('div', { class: 'chips', role: 'radiogroup', 'aria-label': 'Kategorie' }, state.categories.map(c => h('label', null,
      h('input', { type: 'radio', name: 'cat', value: c.id, checked: c.id === cat, onchange: () => { cat = c.id; } }), h('span', null, dot(c), c.name)))),
    field('Datum', date), field('Notiz (optional)', note),
  ], {
    extra: item && h('button', { type: 'button', class: 'btn bad', onclick: () => removeWithUndo(state.expenses, item, 'Ausgabe gelöscht') }, 'Löschen'),
    save: fail => {
      const cents = amt.read();
      if (!cents) return fail('Bitte einen gültigen Betrag eingeben.', amt.input);
      if (!C.validDate(date.value)) return fail('Bitte ein gültiges Datum wählen.', date);
      const data = { cents, cat, date: date.value, note: note.value.trim() };
      if (item) Object.assign(item, data); else state.expenses.push({ id: C.newId(), ...data });
      state.settings.lastCat = cat;
      commit(); toast(date.value.startsWith(month) ? 'Gespeichert' : `Gespeichert im ${C.monthName(date.value.slice(0, 7))}`);
    },
  });
  if (!item) amt.input.focus(); // direkt im Tipp-Ereignis, damit auf dem iPhone die Zifferntastatur aufgeht
}

/* ================= Kategorien ================= */
function catsView() {
  const move = (i, n) => { const [c] = state.categories.splice(i, 1); state.categories.splice(i + n, 0, c); commit(); };
  return [
    h('p', { class: 'muted' }, 'Tippe eine Kategorie an, um Name, Farbe oder Monatslimit zu ändern. Zum Limit zählen Fixkosten (Monatsanteil) und sonstige Ausgaben.'),
    h('button', { class: 'btn main', onclick: () => catSheet() }, 'Kategorie hinzufügen'),
    h('section', { class: 'card list' }, state.categories.map((c, i, all) => h('div', { class: 'row' },
      h('button', { class: 'row', onclick: () => catSheet(c) }, dot(c), h('span', { class: 'lab' }, c.name, c.limit && h('small', null, 'Limit ', num(c.limit)))),
      h('button', { class: 'iconbtn', disabled: i === 0, 'aria-label': `${c.name} nach oben`, onclick: () => move(i, -1) }, icon('up')),
      h('button', { class: 'iconbtn', disabled: i === all.length - 1, 'aria-label': `${c.name} nach unten`, onclick: () => move(i, 1) }, icon('down'))))),
  ];
}
function catSheet(item) {
  const used = new Set(state.categories.map(c => c.color));
  let color = item?.color || Array.from({ length: C.COLORS }, (_, i) => i + 1).find(n => !used.has(n)) || 1;
  const name = nameField(item?.name); name.maxLength = 40;
  const limit = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: 'kein Limit', class: state.settings.hide ? 'amt' : '', value: item?.limit ? C.plainAmount(item.limit) : '' });
  sheet(item ? 'Kategorie bearbeiten' : 'Kategorie hinzufügen', [
    field('Name', name),
    h('div', { class: 'field' }, h('span', null, 'Farbe'), h('div', { class: 'swatches', role: 'radiogroup' }, Array.from({ length: C.COLORS }, (_, i) => h('label', null,
      h('input', { type: 'radio', name: 'color', checked: color === i + 1, 'aria-label': `Farbe ${i + 1}`, onchange: () => { color = i + 1; } }), h('span', { css: { background: `var(--c${i + 1})` } }))))),
    field('Monatslimit in Euro (optional)', limit, 'Der Balken wird ab 80 % gelb und ab 100 % rot.'),
  ], {
    extra: item && state.categories.length > 1 && h('button', { type: 'button', class: 'btn bad', onclick: () => deleteCat(item) }, 'Löschen'),
    save: fail => {
      const n = name.value.trim(), l = limit.value.trim() ? C.parseAmount(limit.value) : null;
      if (!n) return fail('Bitte einen Namen eingeben.', name);
      if (state.categories.some(c => c !== item && c.name.toLowerCase() === n.toLowerCase())) return fail('Diese Kategorie gibt es schon.', name);
      if (limit.value.trim() && l === null) return fail('Bitte ein gültiges Limit eingeben.', limit);
      const data = { name: n, color, limit: l || null };
      if (item) Object.assign(item, data); else state.categories.push({ id: C.newId(), ...data });
      commit(); toast('Gespeichert');
    },
  });
  if (!item) name.focus();
}
function deleteCat(item) {
  const refs = C.categoryUse(state, item.id);
  const finish = target => {
    for (const r of refs) r.cat = target;
    const at = state.categories.indexOf(item);
    state.categories.splice(at, 1);
    closeSheets(); commit();
    toast(`„${item.name}“ gelöscht`, () => {
      if (!state) return;
      state.categories.splice(Math.min(at, state.categories.length), 0, item);
      for (const r of refs) if (r.cat === target) r.cat = item.id;
      commit();
    });
  };
  if (!refs.length) return finish(null);
  const rest = state.categories.filter(c => c !== item);
  const to = select(rest.map(c => [c.id, c.name]), (rest.find(c => c.name === 'Sonstiges') || rest[0]).id);
  const nF = state.fixed.filter(f => f.versions.some(v => v.cat === item.id)).length, nE = state.expenses.filter(e => e.cat === item.id).length;
  const parts = [nF && `${nF} Fixkosten-Position${nF > 1 ? 'en' : ''}`, nE && `${nE} Ausgabe${nE > 1 ? 'n' : ''}`].filter(Boolean).join(' und ');
  sheet(`„${item.name}“ löschen`, [h('p', null, `Die Kategorie enthält noch ${parts}. Wohin damit?`), field('Verschieben nach', to)], { saveLabel: 'Verschieben und löschen', save: () => { finish(to.value); } });
}

/* ================= Einstellungen ================= */
function settingsView() {
  const row = (label, sub, fn, cls) => h('button', { class: 'row', onclick: fn }, h('span', { class: 'lab ' + (cls || '') }, label, sub && h('small', null, sub)), icon('right'));
  const persist = h('small', null, 'wird geprüft');
  navigator.storage?.persisted?.().then(p => { persist.textContent = p ? 'Das Handy räumt die Daten nicht von selbst weg.' : 'Bei Speichermangel könnte das Handy Daten löschen. Halte dein Backup aktuell.'; });
  const last = state.settings.lastBackup;
  return [
    h('section', { class: 'card list' }, row('Kategorien und Budget', `${state.categories.length} Kategorien`, () => go('cats')), row('Einkommen', C.monthName(month), () => go('income'))),
    h('section', { class: 'card list' }, h('h3', null, 'Backup'),
      row('Backup exportieren', last ? `Verschlüsselt. Letztes: ${C.deDate(last)}` : 'Verschlüsselt. Bisher keins erstellt.', exportBackup),
      row('Backup importieren', 'Ersetzt alle Daten in der App', importBackup),
      row('CSV für Excel exportieren', 'Unverschlüsselt', exportCsv)),
    h('section', { class: 'card list' }, h('h3', null, 'Sicherheit'),
      row('Jetzt sperren', 'Sperrt sonst nach 2 Minuten ohne Eingabe', () => lockApp()),
      row('Passwort ändern', null, changePassword),
      row('Alle Daten löschen', null, wipeAll, 'neg')),
    h('section', { class: 'card list' }, h('div', { class: 'row' }, h('span', { class: 'lab' }, 'Speicher', persist)), h('div', { class: 'row' }, h('span', { class: 'lab' }, 'Version'), VERSION)),
  ];
}
function changePassword() {
  const old = pwInput('old'), a = pwInput('new1'), b = pwInput('new2');
  sheet('Passwort ändern', [field('Aktuelles Passwort', old), field('Neues Passwort', a, `Mindestens ${V.MIN_PASSWORD} Zeichen`), field('Neues Passwort wiederholen', b), showPw(old, a, b),
    h('p', { class: 'muted' }, 'Ältere Backups lassen sich weiter nur mit dem alten Passwort öffnen. Mach danach ein neues Backup.')], {
    save: async fail => {
      if (!pwLong(a.value)) return fail(`Das neue Passwort braucht mindestens ${V.MIN_PASSWORD} Zeichen.`, a);
      if (a.value !== b.value) return fail('Die neuen Passwörter sind verschieden.', b);
      await writing;
      try { const rec = await V.load(); await V.open(await V.deriveLock(old.value, rec.salt, rec.iterations), rec); }
      catch { return fail('Das aktuelle Passwort stimmt nicht.', old); }
      const next = await V.deriveLock(a.value);
      if (!state) return;
      lock = next;
      await save(); toast('Passwort geändert');
    },
  });
}

/* ================= Backup und CSV ================= */
// true = übergeben, false = abgebrochen
async function deliver(name, type, content) {
  const file = new File([content], name, { type });
  if (isIos && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; }
    catch (e) { if (e.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(file), a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
async function exportBackup() {
  const rec = await V.seal(lock, JSON.stringify(state));
  if (!await deliver(`Fixkostenrechner-Backup-${today()}.json`, 'application/json', V.packBackup(rec, today()))) { toast('Backup abgebrochen'); return; }
  if (!state) return;
  state.settings.lastBackup = today();
  commit(); toast('Backup erstellt. Leg es außerhalb des Handys ab.');
}
async function exportCsv() {
  const r = await choose('CSV exportieren', ['Achtung: Diese Datei ist nicht verschlüsselt. Jeder, der sie öffnet, sieht deine Beträge, Namen und Notizen.', 'Lösche sie, sobald du sie nicht mehr brauchst.'],
    [{ label: 'Unverschlüsselt exportieren', value: 'yes', kind: 'main' }]);
  if (r && state) await deliver(`Fixkostenrechner-${today()}.csv`, 'text/csv', C.toCsv(state, thisMonth()));
}
function importBackup() {
  const inp = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const f = inp.files[0]; inp.remove();
    if (!f) return;
    let pack;
    try { if (f.size > 5e7) throw 0; pack = V.unpackBackup(await f.text()); } catch { choose('Import nicht möglich', 'Das ist keine gültige Backup-Datei des Fixkostenrechners.', []); return; }
    askBackupPassword(pack);
  } });
  document.body.append(inp); inp.click();
}
function askBackupPassword({ rec, created }) {
  const pw = pwInput('bpw'), ok = C.validDate(created) ? created : null, wasOpen = !!state;
  sheet('Backup importieren', [
    h('p', null, ok ? `Backup vom ${C.deDate(ok)}.` : 'Backup ohne Datum.'),
    (wasOpen || rev > 0) && h('div', { class: 'warnbox' }, h('b', null, 'Ersetzt alle Daten, die jetzt in der App sind.')),
    field('Passwort des Backups', pw, wasOpen ? 'Dein aktuelles App-Passwort bleibt gültig.' : 'Dieses Passwort gilt danach auch für die App.'), showPw(pw),
  ], {
    saveLabel: 'Importieren',
    save: async fail => {
      let l, text, st;
      try { l = await V.deriveLock(pw.value, rec.salt, rec.iterations); text = await V.open(l, rec); } catch { return fail('Das Passwort passt nicht zu diesem Backup, oder die Datei ist beschädigt.', pw); }
      try { st = C.normalize(JSON.parse(text), today()); } catch { return fail('Der Inhalt des Backups ist ungültig.'); }
      if (wasOpen && !state) return; // inzwischen gesperrt
      if (ok) st.settings.lastBackup = ok;
      enter(wasOpen ? lock : l, st);
      await save(); toast('Backup importiert');
    },
  });
  pw.focus();
}

/* ================= Start ================= */
// Dialoge über der Bildschirmtastatur halten (iPhone)
const vv = window.visualViewport;
if (vv) {
  const fit = () => {
    const kb = Math.max(0, innerHeight - vv.height - vv.offsetTop);
    html.style.setProperty('--kb', kb + 'px'); html.style.setProperty('--vh', vv.height + 'px');
    html.classList.toggle('kb', kb > 80);
  };
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
}
if (!window.isSecureContext || !crypto.subtle) {
  root.replaceChildren(h('div', { class: 'gate' }, h('h1', null, 'Nur über HTTPS'), h('p', null, 'Die Verschlüsselung funktioniert nur, wenn die Seite über https:// geöffnet wird.')));
} else {
  gate();
  if ('serviceWorker' in navigator) {
    const only = u => { if (u !== './sw.js') throw new TypeError('nicht erlaubt'); return u; };
    const policy = window.trustedTypes?.createPolicy('fkr-sw', { createScriptURL: only });
    navigator.serviceWorker.register(policy ? policy.createScriptURL('./sw.js') : './sw.js').catch(() => {});
  }
}
