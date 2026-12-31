import test from 'node:test';
import assert from 'node:assert/strict';
import { MINDESTENS, anzahl, beende, beispielBefragungen, beispielStimmen, ergebnis, hatTeilgenommen, neueBefragung, offen, pruefeBefragung, stimmeAb, type Stimmen } from '../beispiel/src/befragung.ts';

const H = '2027-01-08';
const [markt, land, , alt] = beispielBefragungen(H) as [ReturnType<typeof beende>, ReturnType<typeof beende>, unknown, ReturnType<typeof beende>];
const leer: Stimmen = { teilnahme: {}, urne: {} };

test('Jede Person stimmt einmal ab, nur mit Bestätigung und nur während der Laufzeit', () => {
  const s = stimmeAb(markt, beispielStimmen(), 'Kim', 1, true, H);
  assert.deepEqual(s.urne[markt.id], [203, 122, 88]); assert.ok(hatTeilgenommen(s, markt.id, 'Kim'));
  assert.throws(() => stimmeAb(markt, s, 'Kim', 0, true, H), 'zweite Stimme');
  assert.throws(() => stimmeAb(markt, leer, 'Kim', 0, false, H), 'ohne Ausweis');
  for (const w of [-1, 3, 0.5, NaN]) assert.throws(() => stimmeAb(markt, leer, 'Kim', w, true, H), String(w));
  assert.throws(() => stimmeAb(alt, leer, 'Kim', 0, true, H)); assert.throws(() => stimmeAb(markt, leer, 'Kim', 0, true, '2027-03-01'));
});
test('Wer teilgenommen hat, verrät nichts über die Antwort', () => {
  let s = leer;
  for (const [wer, wahl] of [['Zoe', 0], ['Ben', 2], ['Kim', 0]] as const) s = stimmeAb(markt, s, wer, wahl, true, H);
  assert.deepEqual(s.teilnahme[markt.id], ['Ben', 'Kim', 'Zoe'], 'sortiert, nicht in der Reihenfolge der Abgabe');
  assert.deepEqual(s.urne[markt.id], [2, 0, 1]); assert.doesNotMatch(JSON.stringify(s.urne), /Kim|Zoe|Ben/);
});
test('Kein Zwischenergebnis, und wenige Stimmen werden nicht aufgeschlüsselt', () => {
  assert.equal(ergebnis(markt, beispielStimmen(), H), null);
  const e = ergebnis(alt, beispielStimmen(), H)!;
  assert.equal(e.gesamt, 565); assert.equal(Math.round(e.antworten!.reduce((n, a) => n + a.anteil, 0)), 100);
  const zu = beende(markt);
  assert.equal(offen(zu, H), false); assert.equal(ergebnis(zu, { teilnahme: {}, urne: { [markt.id]: [MINDESTENS - 1, 0, 0] } }, H)!.antworten, null);
  assert.equal(anzahl(leer, 'bf-999'), 0);
});
test('Die Stadt beendet nur eigene Befragungen und startet nur vollständige', () => {
  assert.throws(() => beende(land)); assert.throws(() => beende(alt));
  const e = { frage: 'Wohin mit dem Brunnen?', text: 'Es geht um den Platz.', folge: 'Der Stadtrat berät.', optionen: 'Links\n\n Rechts ', bis: '2027-01-20' };
  const n = neueBefragung(e, beispielBefragungen(H), H);
  assert.deepEqual([n.id, n.ebene, n.optionen], ['bf-005', 'stadt', ['Links', 'Rechts']]);
  assert.deepEqual(pruefeBefragung({ frage: '', text: '', folge: '', optionen: 'Ja\nja', bis: '2027-01-09' }, H).map((x) => x.feld), ['frage', 'text', 'optionen', 'folge', 'bis']);
});
