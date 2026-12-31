// Bausteine der Oberfläche. Texte landen ausschließlich über textContent im Dokument, nie als HTML.
import { MONTHS } from './calc.js';

const SVG = 'http://www.w3.org/2000/svg';
function fill(el, props, kids) {
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'css') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k === 'value' || k === 'checked' || k === 'selected') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}
export const h = (tag, props, ...kids) => fill(document.createElement(tag), props, kids);
export const s = (tag, props, ...kids) => fill(document.createElementNS(SVG, tag), props, kids);

const PATHS = {
  home: ['M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z'],
  fixed: ['M7 7h11l-3-3', 'M17 17H6l3 3', 'M12 10v4'],
  spend: ['M5 4h14v16l-2.3-1.6L14.3 20 12 18.4 9.7 20l-2.4-1.6L5 20z', 'M9 9h6', 'M9 13h6'],
  gear: ['M5 7h8', 'M17 7h2', 'M5 12h2', 'M11 12h8', 'M5 17h8', 'M17 17h2', 'M15 5v4', 'M9 10v4', 'M15 15v4'],
  eye: ['M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z', 'M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z'],
  eyeOff: ['M4 4l16 16', 'M9.6 5.8A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.7', 'M6.3 7.6A16 16 0 0 0 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.3-1.1', 'M10 10a2.8 2.8 0 0 0 4 4'],
  left: ['M14.5 5.5 8 12l6.5 6.5'], right: ['M9.5 5.5 16 12l-6.5 6.5'],
  up: ['M6 14.5 12 8.5l6 6'], down: ['M6 9.5l6 6 6-6'],
  plus: ['M12 5v14', 'M5 12h14'], close: ['M6 6l12 12', 'M18 6 6 18'],
};
export const icon = name => s('svg', { viewBox: '0 0 24 24', class: 'ico', 'aria-hidden': 'true' }, PATHS[name].map(d => s('path', { d })));

/* ---------- Dialog von unten ---------- */
const openSheets = new Set();
export function sheet(title, content, { save, saveLabel = 'Speichern', extra, onclose } = {}) {
  const err = h('p', { class: 'error', role: 'alert' });
  const close = () => { if (dlg.open) dlg.close(); };
  const fail = (msg, field) => { err.textContent = msg; field?.focus(); return false; };
  const form = h('form', {
    novalidate: true, onsubmit: async e => {
      e.preventDefault();
      if (form.dataset.busy) return;
      form.dataset.busy = '1'; err.textContent = '';
      try { if (await save(fail) !== false) close(); } finally { delete form.dataset.busy; }
    },
  },
    h('header', null, h('h2', null, title), h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Schließen', onclick: () => close() }, icon('close'))),
    h('div', { class: 'body' }, content, err),
    (save || extra) && h('footer', null, extra, save && h('button', { class: 'btn main', type: 'submit' }, saveLabel)));
  const dlg = h('dialog', { class: 'sheet', 'aria-label': title }, form);
  dlg.addEventListener('close', () => { openSheets.delete(dlg); dlg.remove(); onclose?.(); });
  // Tippen neben den Dialog schließt ihn
  dlg.addEventListener('pointerdown', e => { if (e.target === dlg) { e.preventDefault(); close(); } });
  document.body.append(dlg);
  openSheets.add(dlg);
  dlg.showModal();
  return { dlg, close, fail };
}
export function closeSheets() { for (const d of [...openSheets]) d.close(); }

// Auswahl zwischen mehreren Aktionen; liefert den Wert des Knopfs oder null
export const choose = (title, text, options) => new Promise(done => {
  let result = null;
  const box = sheet(title, [
    [].concat(text).map(t => h('p', null, t)),
    h('div', { class: 'stack' }, options.map(o => h('button', { type: 'button', class: 'btn ' + (o.kind || ''), onclick: () => { result = o.value; box.close(); } }, o.label)),
      h('button', { type: 'button', class: 'btn', onclick: () => box.close() }, 'Abbrechen')),
  ], { onclose: () => done(result) });
});

/* ---------- Hinweis mit „Rückgängig“ ---------- */
let timer;
export function toast(text, undo) {
  clearTimeout(timer);
  const el = document.getElementById('toast');
  if (!text) { el.replaceChildren(); return; }
  el.replaceChildren(h('div', { class: 'toastbox' }, h('span', null, text),
    undo && h('button', { type: 'button', onclick: () => { toast(''); undo(); } }, 'Rückgängig')));
  timer = setTimeout(() => el.replaceChildren(), undo ? 5000 : 2800);
}

/* ---------- Formularteile ---------- */
export const field = (label, input, hint) => h('label', { class: 'field' }, h('span', null, label), input, hint && h('small', null, hint));
export function select(options, value, props) {
  return h('select', props, options.map(([v, t]) => h('option', { value: v, selected: String(v) === String(value) }, t)));
}
export function segmented(name, options, value, onchange) {
  return h('div', { class: 'seg', role: 'radiogroup' }, options.map(([v, t]) => h('label', null,
    h('input', { type: 'radio', name, value: v, checked: v === value, onchange: () => onchange?.(v) }), h('span', null, t))));
}
// Monat und Jahr als zwei Auswahlfelder; mit `none` auch „kein Ende“
export function monthPicker(value, { none, disabled, now, label }) {
  const year = Number(now.slice(0, 4)), vy = value ? Number(value.slice(0, 4)) : year;
  const years = [];
  for (let y = Math.min(year - 10, vy); y <= Math.max(year + 20, vy); y++) years.push([y, y]);
  const m = select([...(none ? [['', none]] : []), ...MONTHS.map((n, i) => [String(i + 1).padStart(2, '0'), n])], value ? value.slice(5) : '', { disabled, 'aria-label': label + ' Monat', onchange: () => sync() });
  const y = select(years, vy, { disabled, 'aria-label': label + ' Jahr' });
  const sync = () => { y.hidden = !m.value; };
  sync();
  return { el: h('div', { class: 'pair' }, m, y), get value() { return m.value ? `${y.value}-${m.value}` : null; } };
}

/* ---------- Diagramme ---------- */
export function donut(parts, { center, onpick }) {
  const R = 80, W = 26, C = 2 * Math.PI * R, total = parts.reduce((a, p) => a + p.cents, 0);
  const gap = parts.length > 1 ? 2.5 : 0;
  const main = s('text', { x: 100, y: 99, class: 'd-main' }), sub = s('text', { x: 100, y: 118, class: 'd-sub' });
  let at = 0, picked = null;
  const arcs = parts.map(p => {
    const len = p.cents / total * C, seen = Math.max(len - gap, 1);
    const el = s('circle', {
      cx: 100, cy: 100, r: R, 'stroke-width': W, 'stroke-dasharray': `${seen} ${C - seen}`, 'stroke-dashoffset': -at,
      transform: 'rotate(-90 100 100)', css: { stroke: `var(--c${p.color})` }, class: 'arc', onclick: () => pick(p.id),
    });
    at += len;
    return el;
  });
  function pick(id) {
    picked = picked === id ? null : id;
    const p = parts.find(x => x.id === picked);
    arcs.forEach((a, i) => a.classList.toggle('dim', !!p && parts[i] !== p));
    [main.textContent, sub.textContent] = center(p, total);
    onpick?.(picked);
  }
  [main.textContent, sub.textContent] = center(null, total);
  return { el: s('svg', { viewBox: '0 0 200 200', class: 'donut', role: 'img', 'aria-label': 'Ringdiagramm der Ausgaben nach Kategorien, Werte stehen in der Liste' }, arcs, main, sub), pick };
}

function niceMax(v) { // in Cent
  if (v <= 0) return 10000;
  const e = 10 ** Math.floor(Math.log10(v));
  for (const f of [1, 2, 3, 4, 5, 6, 8, 10]) if (f * e >= v) return f * e;
}
export function columns(months, { hide, selected, onpick, describe }) {
  const X0 = hide ? 4 : 40, W = 340, H = 150, TOP = 12, slot = (W - X0) / months.length, B = 15;
  const max = niceMax(Math.max(...months.map(m => Math.max(m.income, m.fixed + m.other))));
  const y = c => TOP + (H - TOP) * (1 - c / max);
  // oben abgerundet, unten gerade
  const bar = (x, from, to, cls, round) => {
    const a = y(from), b = y(to), r = round ? Math.min(4, a - b) : 0;
    return a - b < .3 ? null : s('path', { class: cls, d: `M${x} ${a}V${b + r}Q${x} ${b} ${x + r} ${b}H${x + B - r}Q${x + B} ${b} ${x + B} ${b + r}V${a}Z` });
  };
  const groups = [];
  const svg = s('svg', { viewBox: `0 0 ${W} 176`, class: 'cols' },
    [0, .5, 1].map(f => [
      s('line', { x1: X0, x2: W, y1: y(max * f), y2: y(max * f), class: f ? 'grid' : 'base' }),
      !hide && s('text', { x: X0 - 6, y: y(max * f) + 4, class: 'tick end' }, (max * f / 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })),
    ]),
    months.map((m, i) => {
      const x = X0 + slot * i + slot / 2;
      const gap = m.fixed && m.other ? max * 2 / (H - TOP) : 0;
      const g = s('g', {
        class: 'col', tabindex: 0, role: 'button', 'aria-label': describe(m), onclick: () => pick(i),
        onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(i); } },
      },
        s('rect', { x: X0 + slot * i + 1, y: 2, width: slot - 2, height: 172, rx: 8, class: 'hit' }),
        bar(x - B - 1, 0, m.income, 'b-inc', true),
        bar(x + 1, 0, m.fixed, 'b-fix', !m.other),
        bar(x + 1, m.fixed + gap, m.fixed + Math.max(m.other, gap * 1.5), 'b-oth', true),
        s('text', { x, y: 168, class: 'tick mid' }, MONTHS[Number(m.ym.slice(5)) - 1].slice(0, 3)));
      groups.push(g);
      return g;
    }));
  function pick(i) { groups.forEach((g, j) => g.classList.toggle('on', i === j)); onpick(months[i]); }
  pick(selected);
  return svg;
}
