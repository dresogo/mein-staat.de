import test from 'node:test';
import assert from 'node:assert/strict';
import { BEZUG, LEISTUNGEN, NUTZER, abholtage, beispielAuftraege, beispielFunde, ergebnis, fehlend, fundeNach, gesperrt, gueltigBis, neuerAuftrag, pruefe, pruefpunkte, steuer, tu, type Auftrag, type LeistungId } from '../beispiel/src/leistung.ts';
import { alsDatum, istFeiertag, plusTage } from '../beispiel/src/zuschuss.ts';

const H = '2027-01-08';
const ICH = 'Kim Beispiel';
const GUT: Record<LeistungId, Record<string, string>> = {
  parken: { anschrift: 'Weg 1', kennzeichen: 'mu-st 123', halter: NUTZER[0]!, beginn: H },
  sperrmuell: { was: 'Sofa', anschrift: 'Weg 1', tag: abholtage(H)[0]! },
  hundan: { hund: 'Rex', rasse: 'Mischling', geboren: '2026-05-01', seit: '2026-12-20' },
  hundab: { hund: 'Rex', marke: 'HM-014', grund: 'Wir ziehen weg', bis: H },
  urkunde: { art: 'Eheurkunde', person: 'A und B', tag: '2015-06-01', bezug: BEZUG[0]!, anzahl: '3' },
  fund: { was: 'Uhr', ort: 'Park', am: H, merkmal: 'Gravur' },
  anspruch: { merkmal: 'Roter Leuchtturm', verloren: '2026-12-30' },
};
const neu = (id: LeistungId, alle: Auftrag[] = [], ein = GUT[id], anlagen: string[] = []) => neuerAuftrag(id, ein, anlagen, alle, H, ICH, { fund: id === 'anspruch' ? 'fs-001' : undefined as never, bestaetigt: true });

test('Jede Leistung läuft vom Antrag bis zum Ende, jede Seite nur mit ihren Schritten', () => {
  for (const id of Object.keys(LEISTUNGEN) as LeistungId[]) {
    let a = neu(id);
    for (const art of ['annehmen', 'fragen', 'ablehnen'] as const) assert.throws(() => tu(a, 'buerger', ICH, { art, text: 'x' }, H), id);
    assert.throws(() => tu(a, 'buerger', 'Fremd', { art: 'zurueckziehen' }, H), id);
    assert.throws(() => tu(a, 'kommune', '', { art: 'zahlen' }, H), id);
    a = tu(a, 'kommune', '', { art: 'fragen', text: 'Wie genau?' }, H);
    assert.throws(() => tu(a, 'kommune', '', { art: 'annehmen' }, H), 'erst antworten');
    a = tu(a, 'buerger', ICH, { art: 'antworten', text: 'So.', anlagen: ['Fremdes', ...LEISTUNGEN[id].unterlagen] }, H);
    assert.deepEqual(a.anlagen, LEISTUNGEN[id].unterlagen);
    a = tu(a, 'kommune', '', { art: 'annehmen' }, H);
    if (a.stand === 'zahlung') { assert.ok(a.gebuehr > 0); assert.throws(() => tu(a, 'kommune', '', { art: 'erledigen' }, H)); a = tu(a, 'buerger', ICH, { art: 'zahlen' }, H); }
    if (a.stand === 'arbeit') a = tu(a, 'kommune', '', { art: 'erledigen' }, H);
    assert.equal(a.stand, 'fertig', id); assert.ok(ergebnis(a).saetze.length);
    assert.throws(() => tu(a, 'buerger', ICH, { art: 'zurueckziehen' }, H));
    const nein = tu(neu(id), 'kommune', '', { art: 'ablehnen', text: 'Leider nicht.' }, H);
    assert.deepEqual([nein.stand, ergebnis(nein).saetze], ['abgelehnt', ['Leider nicht.']]);
  }
});
test('Unvollständige und falsche Angaben werden benannt', () => {
  for (const id of Object.keys(LEISTUNGEN) as LeistungId[]) {
    assert.deepEqual(pruefe(id, GUT[id], H), [], id);
    assert.deepEqual(pruefe(id, {}, H).map((x) => x.feld), LEISTUNGEN[id].fragen.filter((q) => !q.leerErlaubt).map((q) => q.id), id);
    assert.throws(() => neu(id, [], {}));
  }
  const fehler = (id: LeistungId, x: Record<string, string>) => pruefe(id, { ...GUT[id], ...x }, H).map((f) => f.feld);
  assert.deepEqual(fehler('parken', { kennzeichen: '<b>', beginn: '2027-01-07', halter: 'Niemand' }), ['kennzeichen', 'halter', 'beginn']);
  assert.deepEqual(fehler('sperrmuell', { tag: '2027-01-14', was: 'x'.repeat(1001) }), ['was', 'tag']);
  assert.deepEqual(fehler('hundan', { geboren: '2027-02-31', seit: '2027-01-09' }), ['geboren', 'seit']);
  assert.deepEqual(fehler('hundan', { geboren: '2026-12-25' }), ['seit'], 'vor der Geburt');
  assert.deepEqual(fehler('urkunde', { bezug: BEZUG[4]! }), ['zweck']);
  assert.deepEqual(fehler('urkunde', { anzahl: '99', art: 'Abitur' }), ['art', 'anzahl']);
});
test('Urkunden gibt es nur nach der Bestätigung mit dem Ausweis', () => {
  assert.throws(() => neuerAuftrag('urkunde', GUT.urkunde, [], [], H, ICH));
  assert.equal(neu('urkunde').gebuehr, 3600);
});
test('Ein Parkausweis je Person, zwei Abholungen im Jahr, ein Anspruch je Fundsache', () => {
  const p = neu('parken');
  assert.equal(p.angaben['kennzeichen'], 'MU-ST 123'); assert.equal(gueltigBis(p), '2028-01-07');
  assert.throws(() => neu('parken', [p])); assert.equal(gesperrt('parken', 'Andere', [p], H), undefined);
  assert.equal(gesperrt('parken', ICH, [{ ...p, stand: 'zurueckgezogen' }], H), undefined);
  assert.equal(gesperrt('parken', ICH, [{ ...p, stand: 'fertig' }], '2028-01-08'), undefined, 'abgelaufen');
  const s = neu('sperrmuell'); assert.equal(gesperrt('sperrmuell', ICH, [s], H), undefined); assert.ok(gesperrt('sperrmuell', ICH, [s, s], H));
  assert.throws(() => neu('anspruch', [neu('anspruch')])); assert.throws(() => neuerAuftrag('anspruch', GUT.anspruch, [], [], H, ICH));
});
test('Abholtage sind Mittwoche ohne Feiertage, die Steuer zählt volle Monate', () => {
  for (const h of [H, '2026-12-22', '2024-12-10']) { const t = abholtage(h); assert.equal(t.length, 4); for (const x of t) { assert.equal(alsDatum(x).getDay(), 3); assert.ok(!istFeiertag(x) && x >= plusTage(h, 7)); } }
  assert.ok(!abholtage('2024-12-10').includes('2024-12-25'));
  assert.equal(steuer('2027-01-05', H), 8800); assert.equal(steuer('2026-12-20', H), 9600); assert.equal(steuer('2027-12-01', '2027-12-05'), 0); assert.equal(steuer('', H), 0);
  const a = tu(neuerAuftrag('hundan', { ...GUT.hundan, seit: '2027-12-01' }, [], [], '2027-12-05', ICH), 'kommune', '', { art: 'annehmen' }, '2027-12-05');
  assert.equal(a.stand, 'fertig', 'ohne Steuer keine Zahlung');
});
test('Fundsachen: geprüft veröffentlichen, einmal vergeben, danach nicht mehr', () => {
  const funde = beispielFunde(H);
  const f = neu('fund');
  const n = fundeNach(f, 'annehmen', funde, { was: 'Armbanduhr', ort: 'Musterpark' });
  assert.deepEqual([n.length, n.at(-1)!.id, n.at(-1)!.was, n.at(-1)!.merkmal], [4, 'fs-004', 'Armbanduhr', 'Gravur']);
  assert.throws(() => fundeNach(f, 'annehmen', funde, { was: '', ort: 'x' }));
  const a = neu('anspruch');
  const reserviert = fundeNach(a, 'annehmen', funde, { was: '', ort: '' });
  assert.equal(reserviert[0]!.stand, 'reserviert');
  assert.throws(() => fundeNach(a, 'annehmen', reserviert, { was: '', ort: '' }), 'ein zweiter Anspruch auf dieselbe Sache');
  assert.equal(fundeNach(a, 'erledigen', reserviert, { was: '', ort: '' })[0]!.stand, 'abgeholt');
  assert.equal(fundeNach(a, 'ablehnen', funde, { was: '', ort: '' }), funde);
});
test('Die Vorprüfung findet, was fehlt', () => {
  const alle = beispielAuftraege(H); const funde = beispielFunde(H);
  assert.deepEqual(alle.map((a) => pruefpunkte(a, alle, funde, H).every((p) => p.ok)), [false, false, true, true, true]);
  assert.deepEqual(fehlend(alle[0]!, alle, funde, H), ['Bestätigung der dauerhaften Nutzung']);
  for (const a of alle) if (a.leistung !== 'parken') assert.deepEqual(pruefe(a.leistung, a.angaben, H), [], a.id);
});
