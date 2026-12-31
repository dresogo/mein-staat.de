import test from 'node:test';
import assert from 'node:assert/strict';
import { schritt, neuerAntrag, beispiele, leseEuro, hoechstens, plusMonate, pruefeEingabe, pruefpunkte, topf, zuViel, REGEL, ANLAGEN } from '../beispiel/src/zuschuss.ts';
import type { Angaben } from '../beispiel/src/zuschuss.ts';

const H = '2027-01-10';
const an: Angaben = { zweck: 'Trikots', beschreibung: 'Neue Trikots für die Mädchenmannschaft.', beginn: '2027-03-01', ende: '2027-04-01', kosten: 300_000, betrag: 150_000, anlagen: [...ANLAGEN] };
const ja = { art: 'vorschlagen', vorschlag: { art: 'bewilligen', betrag: 150_000, begruendung: 'ok' } } as const;

test('ganzer Weg vom Antrag bis zum Abschluss, mit Rückzahlung', () => {
  let a = neuerAntrag(an, beispiele(H), H);
  assert.equal(a.id, 'vf-015');
  a = schritt(a, 'amt', { art: 'fragen', frage: 'Wie viele?' }, H);
  a = schritt(a, 'verein', { art: 'antworten', antwort: '20', anlagen: [] }, H);
  a = schritt(a, 'amt', ja, H);
  a = schritt(a, 'freigabe', { art: 'freigeben' }, H);
  a = schritt(a, 'kasse', { art: 'auszahlen' }, H);
  a = schritt(a, 'verein', { art: 'nachweisen', nachweis: { ausgaben: 260_000, bericht: 'fertig', belege: true } }, H);
  assert.equal(zuViel(a), 20_000);
  a = schritt(a, 'amt', { art: 'abschliessen' }, H);
  assert.equal(a.status, 'abgeschlossen');
  assert.equal(a.rueckzahlung, 20_000);
  assert.equal(a.verlauf.length, 8);
});
test('Vier Augen: das Amt kann nicht selbst freigeben, der Verein nichts bewilligen', () => {
  const a = neuerAntrag(an, [], H);
  assert.throws(() => schritt(a, 'verein', ja, H));
  const b = schritt(a, 'amt', ja, H);
  assert.throws(() => schritt(b, 'amt', { art: 'freigeben' }, H));
  assert.throws(() => schritt(a, 'freigabe', { art: 'freigeben' }, H));
});
test('Ablehnung kostet nichts und wird nicht ausgezahlt', () => {
  let a = schritt(neuerAntrag(an, [], H), 'amt', { art: 'vorschlagen', vorschlag: { art: 'ablehnen', betrag: 150_000, begruendung: 'x' } }, H);
  a = schritt(a, 'freigabe', { art: 'freigeben' }, H);
  assert.equal(a.status, 'abgelehnt');
  assert.equal(topf([a]).frei, REGEL.topf);
  assert.throws(() => schritt(a, 'kasse', { art: 'auszahlen' }, H));
});
test('Betrag über der Richtlinie wird abgewiesen', () => {
  const a = neuerAntrag(an, [], H);
  assert.throws(() => schritt(a, 'amt', { art: 'vorschlagen', vorschlag: { art: 'bewilligen', betrag: 150_001, begruendung: 'x' } }, H));
  assert.equal(hoechstens(900_000), 250_000);
  assert.deepEqual(pruefeEingabe({ ...an, betrag: 200_000 }, H).map((f) => f.feld), ['betrag']);
  assert.deepEqual(pruefeEingabe(an, H), []);
  assert.deepEqual(pruefeEingabe({ ...an, beginn: H }, H).map((f) => f.feld), ['beginn']);
});
test('Beträge und Daten', () => {
  assert.equal(leseEuro('1.250,50'), 125_050);
  assert.equal(leseEuro('1250'), 125_000);
  assert.equal(leseEuro('12.50'), null);
  assert.equal(leseEuro('-5'), null);
  assert.equal(plusMonate('2026-12-31', 2), '2027-02-28');
});
test('Beispiele: fehlende Unterlage wird erkannt, Topf stimmt', () => {
  const b = beispiele(H);
  assert.equal(pruefpunkte(b[1]!)[2]!.ok, false);
  assert.deepEqual(topf(b), { ausgezahlt: 120_000, bewilligt: 210_000, beantragt: 270_000, frei: 3_670_000 });
});
