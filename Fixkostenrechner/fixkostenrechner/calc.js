// Rechenkern: keine Oberfläche, kein Speicher. Alle Beträge sind ganze Cent.

export const MAX_CENTS = 999999999; // 9.999.999,99 €
export const RHYTHMS = { 1: 'monatlich', 3: 'vierteljährlich', 6: 'halbjährlich', 12: 'jährlich' };
export const COLORS = 12;
export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const REMIND_DAYS = 30;

/* ---------- Monate und Tage ---------- */
const pad = (n, l = 2) => String(n).padStart(l, '0');
export const toIdx = ym => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;
export const fromIdx = i => `${pad(Math.floor(i / 12), 4)}-${pad(i % 12 + 1)}`;
export const addMonths = (ym, n) => fromIdx(toIdx(ym) + n);
export const monthName = ym => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
export const daysIn = ym => new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0).getDate();
export const isoDate = d => `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const deDate = iso => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
export const validMonth = s => typeof s === 'string' && /^(19|20|21)\d\d-(0[1-9]|1[0-2])$/.test(s);
export const validDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && validMonth(s.slice(0, 7)) &&
  Number(s.slice(8)) >= 1 && Number(s.slice(8)) <= daysIn(s.slice(0, 7));

/* ---------- Beträge ---------- */
const group = n => String(n).replace(/\B(?=(\d{3})+$)/g, '.');
export function plainAmount(c) { // 1234,56 (für Eingabefelder und CSV)
  const a = Math.abs(c);
  return `${c < 0 ? '-' : ''}${Math.floor(a / 100)},${pad(a % 100)}`;
}
export function fmt(c) { // 1.234,56 €
  const a = Math.abs(c);
  return `${c < 0 ? '\u2212' : ''}${group(Math.floor(a / 100))},${pad(a % 100)}\u00a0€`;
}
// Akzeptiert 12 / 12,5 / 12.50 / 1.234,56 / 1,234.56 / 1.234. Gibt Cent oder null zurück.
export function parseAmount(text) {
  let s = String(text).replace(/[\s\u00a0\u202f€]/g, '');
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const comma = s.lastIndexOf(','), dot = s.lastIndexOf('.');
  let dec = -1;
  if (comma >= 0 && dot >= 0) dec = Math.max(comma, dot);
  else if (comma >= 0) dec = comma;
  // Ein einzelner Punkt vor genau drei Ziffern ist ein Tausenderpunkt (1.234), sonst das Komma.
  else if (dot >= 0 && !/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) dec = dot;
  let whole = dec >= 0 ? s.slice(0, dec) : s;
  const frac = dec >= 0 ? s.slice(dec + 1) : '';
  if (!/^\d{0,2}$/.test(frac)) return null;
  if (/[.,]/.test(whole)) {
    const sep = dec >= 0 && s[dec] === '.' ? ',' : '.';
    if (!(sep === '.' ? /^\d{1,3}(\.\d{3})+$/ : /^\d{1,3}(,\d{3})+$/).test(whole)) return null;
    whole = whole.replace(/[.,]/g, '');
  }
  if (whole.length > 9) return null;
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0') || 0);
  return cents <= MAX_CENTS ? cents : null;
}

/* ---------- Fixkosten ---------- */
// Monatsanteil in ganzen Cent. Restcent werden auf die Monate verteilt, damit
// die Summe über einen vollen Zeitraum (z. B. 12 Monate) exakt dem Betrag entspricht.
export function monthlyShare(cents, every, ym) {
  const i = toIdx(ym);
  return Math.floor((i + 1) * cents / every) - Math.floor(i * cents / every);
}
export const activeIn = (item, ym) => item.start <= ym && (!item.end || ym <= item.end);
export function versionAt(item, ym) {
  if (!activeIn(item, ym)) return null;
  let hit = null;
  for (const v of item.versions) if (v.from <= ym) hit = v;
  return hit;
}
export function dueIn(v, ym) {
  return v.every === 1 || (((toIdx(ym) % 12) + 1 - v.dueMonth) % v.every + v.every) % v.every === 0;
}
export function dueDate(v, ym) { return `${ym}-${pad(Math.min(v.day, daysIn(ym)))}`; }
export function nextDue(item, v, ym) {
  for (let i = 0; i < 12; i++) {
    const m = addMonths(ym, i);
    if (item.end && m > item.end) return null;
    if (dueIn(v, m)) return dueDate(v, m);
  }
  return null;
}
// Änderung gilt ab dem Monat `ym`; frühere Versionen bleiben unangetastet.
export function changeFrom(item, ym, version) {
  const from = ym > item.start ? ym : item.start;
  item.versions = item.versions.filter(v => v.from < from);
  item.versions.push({ ...version, from });
}

/* ---------- Einkommen ---------- */
export function incomeAt(item, ym) {
  const v = versionAt(item, ym);
  if (!v) return null;
  if (Object.hasOwn(item.overrides, ym)) {
    const o = item.overrides[ym];
    return o === null ? null : { name: v.name, cents: o, changed: true };
  }
  return { name: v.name, cents: v.cents, changed: false };
}

/* ---------- Monatsübersicht ---------- */
export function summary(state, ym) {
  let income = 0, fixed = 0, other = 0;
  const byCat = new Map(state.categories.map(c => [c.id, 0]));
  const add = (cat, c) => byCat.set(cat, (byCat.get(cat) || 0) + c);
  for (const i of state.incomes) income += incomeAt(i, ym)?.cents ?? 0;
  for (const f of state.fixed) {
    const v = versionAt(f, ym);
    if (!v) continue;
    const share = monthlyShare(v.cents, v.every, ym);
    fixed += share; add(v.cat, share);
  }
  for (const e of state.expenses) if (e.date.startsWith(ym)) { other += e.cents; add(e.cat, e.cents); }
  const available = income - fixed;
  return { income, fixed, other, available, rest: available - other, quota: income > 0 ? fixed / income * 100 : null, byCat };
}
export const fmtQuota = q => q === null ? '–' : `${(Math.round(q * 10) / 10).toFixed(1).replace('.', ',')}\u00a0%`;
export const limitLevel = (used, limit) => used >= limit ? 'over' : used * 100 >= limit * 80 ? 'near' : 'ok';

/* ---------- Kategorien ---------- */
export function categoryUse(state, id) {
  const refs = [];
  for (const f of state.fixed) for (const v of f.versions) if (v.cat === id) refs.push(v);
  for (const e of state.expenses) if (e.cat === id) refs.push(e);
  return refs;
}

/* ---------- Datenbestand ---------- */
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
export function emptyState(today) {
  const names = ['Miete/Wohnen', 'Haus', 'Lebensmittel', 'Freizeit', 'Auto', 'Versicherungen', 'Abos', 'Sonstiges'];
  return {
    v: 1,
    categories: names.map((name, i) => ({ id: newId(), name, color: i + 1, limit: null })),
    incomes: [], fixed: [], expenses: [],
    settings: { created: today, lastBackup: null, hide: false, lastCat: null },
  };
}

// Baut importierte Daten Feld für Feld neu auf. Unbekanntes fällt weg, Ungültiges bricht ab.
export function normalize(raw, today) {
  const bad = what => { throw new Error('Ungültige Daten: ' + what); };
  const arr = x => Array.isArray(x) ? x : bad('Liste');
  const str = (x, max) => typeof x === 'string' ? x.slice(0, max) : bad('Text');
  const id = x => typeof x === 'string' && /^[0-9a-f]{24}$/.test(x) ? x : bad('Kennung');
  const int = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi ? x : bad('Zahl');
  const cents = x => int(x, 0, MAX_CENTS);
  const month = x => validMonth(x) ? x : bad('Monat');
  const date = x => validDate(x) ? x : bad('Datum');
  if (!raw || typeof raw !== 'object' || raw.v !== 1) bad('Version');
  const categories = arr(raw.categories).map(c => ({
    id: id(c.id), name: str(c.name, 40), color: int(c.color, 1, COLORS), limit: c.limit === null ? null : cents(c.limit),
  }));
  if (!categories.length) bad('Kategorien');
  const known = new Set(categories.map(c => c.id));
  const cat = x => known.has(x) ? x : bad('Kategorie');
  const span = (x, version) => {
    const o = { id: id(x.id), start: month(x.start), end: x.end === null ? null : month(x.end) };
    o.versions = arr(x.versions).map(v => ({ from: month(v.from), name: str(v.name, 60), cents: cents(v.cents), ...version(v) }))
      .sort((a, b) => a.from < b.from ? -1 : 1);
    if (!o.versions.length || o.versions[0].from !== o.start || (o.end && o.end < o.start)) bad('Zeitraum');
    return o;
  };
  const st = raw.settings || {};
  return {
    v: 1, categories,
    incomes: arr(raw.incomes).map(x => {
      const o = span(x, () => ({}));
      o.overrides = {};
      for (const [m, c] of Object.entries(x.overrides || {})) o.overrides[month(m)] = c === null ? null : cents(c);
      return o;
    }),
    fixed: arr(raw.fixed).map(x => span(x, v => ({
      cat: cat(v.cat), every: Object.hasOwn(RHYTHMS, v.every) ? Number(v.every) : bad('Rhythmus'), day: int(v.day, 1, 31), dueMonth: int(v.dueMonth, 1, 12),
    }))),
    expenses: arr(raw.expenses).map(e => ({ id: id(e.id), cents: cents(e.cents), cat: cat(e.cat), date: date(e.date), note: str(e.note, 200) })),
    settings: {
      created: validDate(st.created) ? st.created : today,
      lastBackup: validDate(st.lastBackup) ? st.lastBackup : null,
      hide: st.hide === true, lastCat: known.has(st.lastCat) ? st.lastCat : null,
    },
  };
}
export const backupDue = (state, today) => daysBetween(state.settings.lastBackup || state.settings.created, today) >= REMIND_DAYS;

/* ---------- CSV für Excel ---------- */
function csvCell(s) {
  s = String(s).replace(/[\r\n\t]+/g, ' ');
  if (/^\s*[=+\-@]/.test(s)) s = "'" + s; // sonst liest Excel den Text als Formel
  return /[;"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCsv(state, thisMonth) {
  const starts = [...state.incomes, ...state.fixed].map(x => x.start).concat(state.expenses.map(e => e.date.slice(0, 7)));
  const lines = ['Monat;Art;Name;Kategorie;Datum;Rhythmus;Betrag in Euro;Anteil im Monat in Euro'];
  const cat = new Map(state.categories.map(c => [c.id, c.name]));
  if (starts.length) {
    const first = starts.reduce((a, b) => a < b ? a : b);
    const last = starts.reduce((a, b) => a > b ? a : b, thisMonth);
    for (let m = first; m <= last; m = addMonths(m, 1)) {
      const row = (...c) => lines.push([m, ...c].join(';'));
      for (const i of state.incomes) {
        const v = incomeAt(i, m);
        if (v) row('Einkommen', csvCell(v.name), '', '', i.start === i.end ? 'einmalig' : 'monatlich', plainAmount(v.cents), plainAmount(v.cents));
      }
      for (const f of state.fixed) {
        const v = versionAt(f, m);
        if (v) row('Fixkosten', csvCell(v.name), csvCell(cat.get(v.cat)), dueIn(v, m) ? deDate(dueDate(v, m)) : '', RHYTHMS[v.every], plainAmount(v.cents), plainAmount(monthlyShare(v.cents, v.every, m)));
      }
      for (const e of state.expenses.filter(e => e.date.startsWith(m)).sort((a, b) => a.date < b.date ? -1 : 1))
        row('Ausgabe', csvCell(e.note), csvCell(cat.get(e.cat)), deDate(e.date), '', plainAmount(e.cents), plainAmount(e.cents));
    }
  }
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}
