// Start: node --test tests/rechnen.test.mjs     (nur erfundene Beispieldaten)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../calc.js';
import * as V from '../vault.js';
const eq = assert.equal, T = '2026-12-31';
const base = () => { const s = C.emptyState(T); const id = n => s.categories.find(c => c.name === n).id; return { s, id }; };
const fix = (cat, name, cents, every, start = '2026-01', end = null, day = 1, dueMonth = 1) => ({ id: C.newId(), start, end, versions: [{ from: start, name, cents, cat, every, day, dueMonth }] });
const inc = (name, cents, start = '2026-01', end = null) => ({ id: C.newId(), start, end, versions: [{ from: start, name, cents }], overrides: {} });

test('Betrag lesen', () => {
  for (const [t, c] of [['12', 1200], ['12,5', 1250], ['12.50', 1250], ['1.234,56', 123456], ['1,234.56', 123456], ['1.234', 123400], ['1.234.567,89', 123456789], ['0,07', 7], [' 9,99 € ', 999], ['5,', 500], ['0', 0], ['9999999,99', 999999999]]) eq(C.parseAmount(t), c, t);
  for (const t of ['', 'abc', '-5', '1,234', '1,2,3', '12,345', '1.23.4', '12.34,5', ',5', '0.500', '10000000', '1e5', '<b>']) eq(C.parseAmount(t), null, t);
});
test('Betrag anzeigen', () => { eq(C.fmt(123456), '1.234,56\u00a0€'); eq(C.fmt(-5), '\u22120,05\u00a0€'); eq(C.fmt(123456789), '1.234.567,89\u00a0€'); eq(C.fmt(0), '0,00\u00a0€'); });
test('240 € im Jahr sind 20 € im Monat', () => { for (let i = 0; i < 24; i++) eq(C.monthlyShare(24000, 12, C.addMonths('2026-01', i)), 2000); });
test('Restcent gehen nie verloren', () => {
  for (const every of [1, 3, 6, 12]) for (const c of [1, 7, 9999, 10000, 12345, 99999999]) for (let s = 0; s < 12; s++) {
    let sum = 0; for (let i = 0; i < every; i++) sum += C.monthlyShare(c, every, C.addMonths('2026-01', s + i));
    eq(sum, c);
  }
});
test('Monatsübersicht und Quote', () => {
  const { s, id } = base();
  s.incomes.push(inc('Gehalt', 300000), inc('Nebenverdienst', 20000, '2026-06', '2026-06'));
  s.fixed.push(fix(id('Miete/Wohnen'), 'Miete', 90000, 1), fix(id('Versicherungen'), 'Haftpflicht', 24000, 12), fix(id('Auto'), 'Steuer', 6000, 3));
  s.expenses.push({ id: C.newId(), cents: 5049, cat: id('Lebensmittel'), date: '2026-06-03', note: '' }, { id: C.newId(), cents: 1, cat: id('Freizeit'), date: '2026-07-01', note: '' });
  const m = C.summary(s, '2026-06');
  assert.deepEqual([m.income, m.fixed, m.available, m.other, m.rest], [320000, 94000, 226000, 5049, 220951]);
  eq(C.fmtQuota(m.quota), '29,4\u00a0%'); eq([...m.byCat.values()].reduce((a, b) => a + b), 99049);
  eq(C.summary(s, '2026-07').income, 300000); eq(C.fmtQuota(C.summary(s, '2025-12').quota), '–');
});
test('Änderung gilt ab Monat, Vergangenheit bleibt', () => {
  const { s, id } = base(), f = fix(id('Abos'), 'Musik', 1099, 1); s.fixed.push(f);
  const v = { ...f.versions[0], cents: 1299 };
  C.changeFrom(f, '2026-05', v);
  eq(C.summary(s, '2026-04').fixed, 1099); eq(C.summary(s, '2026-05').fixed, 1299); eq(C.summary(s, '2027-01').fixed, 1299);
  C.changeFrom(f, '2026-03', { ...v, cents: 999 });
  eq(C.summary(s, '2026-02').fixed, 1099); eq(C.summary(s, '2026-06').fixed, 999); eq(f.versions.length, 2);
});
test('Start- und Endmonat', () => {
  const { s, id } = base(); s.fixed.push(fix(id('Auto'), 'Rate', 10000, 1, '2026-03', '2026-05'));
  assert.deepEqual(['2026-02', '2026-03', '2026-05', '2026-06'].map(m => C.summary(s, m).fixed), [0, 10000, 10000, 0]);
});
test('Einkommen nur für einen Monat anpassen', () => {
  const i = inc('Gehalt', 300000); i.overrides['2026-11'] = 450000; i.overrides['2026-08'] = null;
  eq(C.incomeAt(i, '2026-10').cents, 300000); eq(C.incomeAt(i, '2026-11').cents, 450000); eq(C.incomeAt(i, '2026-12').cents, 300000); eq(C.incomeAt(i, '2026-08'), null);
});
test('Fälligkeit', () => {
  const f = fix('x', 'x', 1, 3, '2026-01', null, 31, 11), v = f.versions[0];
  assert.deepEqual(Array.from({ length: 12 }, (_, i) => i + 1).filter(m => C.dueIn(v, `2026-${String(m).padStart(2, '0')}`)), [2, 5, 8, 11]);
  eq(C.nextDue(f, v, '2027-01'), '2027-02-28'); eq(C.nextDue(f, v, '2028-02'), '2028-02-29');
});
test('Budgetstufen', () => { eq(C.limitLevel(7999, 10000), 'ok'); eq(C.limitLevel(8000, 10000), 'near'); eq(C.limitLevel(9999, 10000), 'near'); eq(C.limitLevel(10000, 10000), 'over'); });
test('Backup-Erinnerung nach 30 Tagen', () => { const { s } = base(); eq(C.backupDue(s, '2027-01-29'), false); eq(C.backupDue(s, '2027-01-30'), true); s.settings.lastBackup = '2027-01-30'; eq(C.backupDue(s, '2027-02-28'), false); });
test('CSV: Zahlenformat, Anführungszeichen, keine Formeln', () => {
  const { s, id } = base();
  s.expenses.push({ id: C.newId(), cents: 123456, cat: id('Auto'), date: '2026-12-05', note: '=1+1;"x"' });
  const csv = C.toCsv(s, '2026-12'); assert.ok(csv.startsWith('\ufeffMonat;')); assert.ok(csv.includes(`2026-12;Ausgabe;"'=1+1;""x""";Auto;05.12.2026;;1234,56;1234,56\r\n`), csv);
});
test('Import prüft die Daten', () => {
  const { s, id } = base(); s.fixed.push(fix(id('Auto'), 'x', 100, 1)); s.incomes.push(inc('a', 1));
  assert.deepEqual(C.normalize(JSON.parse(JSON.stringify(s)), T), s);
  for (const kaputt of [x => { x.v = 2; }, x => { x.fixed[0].versions[0].cents = 1.5; }, x => { x.fixed[0].versions[0].cat = 'weg'; }, x => { x.categories = []; }, x => { x.fixed[0].versions[0].every = 5; }, x => { x.fixed[0].versions[0].every = 'constructor'; }, x => { x.incomes[0].start = '2026-13'; }]) {
    const x = JSON.parse(JSON.stringify(s)); kaputt(x); assert.throws(() => C.normalize(x, T));
  }
});
test('Verschlüsselung', async () => {
  const l = await V.deriveLock('Beispiel-Passwort'), a = await V.seal(l, 'geheim äöü €'), b = await V.seal(l, 'geheim äöü €');
  assert.ok(V.ITERATIONS >= 600000); eq(l.key.extractable, false); eq(l.salt.length, 16);
  assert.notDeepEqual(a.iv, b.iv); assert.notDeepEqual(a.data, b.data); eq(await V.open(l, a), 'geheim äöü €');
  await assert.rejects(V.deriveLock('Falsches-Passwort', l.salt).then(x => V.open(x, a)));
  a.data[3] ^= 1; await assert.rejects(V.open(l, a));
  const text = V.packBackup(b, T); assert.ok(!text.includes('geheim'));
  const p = V.unpackBackup(text); eq(await V.open(await V.deriveLock('Beispiel-Passwort', p.rec.salt), p.rec), 'geheim äöü €');
  assert.throws(() => V.unpackBackup(text.replace('600000', '1000')));
});
