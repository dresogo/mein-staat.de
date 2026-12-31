import test from 'node:test';
import assert from 'node:assert/strict';
import { anfrageSchritt, beispielAnfragen, freieTermine, neueAnfrage, BAUSTEINE, THEMEN } from '../beispiel/src/anfrage.ts';

const H = '2027-01-08'; // ein Freitag

test('Frage, Antwort mit Terminen, Buchung, Abschluss', () => {
  const alle = beispielAnfragen(H);
  let a = neueAnfrage('Umzug', 'Was brauche ich?', alle, H);
  assert.equal(a.id, 'fr-044');
  const angebot = freieTermine(alle, H);
  a = anfrageSchritt(a, 'kommune', { art: 'antworten', text: 'Den Ausweis.', angebot }, H);
  assert.equal(a.status, 'beantwortet');
  a = anfrageSchritt(a, 'buerger', { art: 'buchen', termin: angebot[1]! }, H);
  assert.equal(a.termin, angebot[1]);
  assert.deepEqual(a.angebot, []);
  a = anfrageSchritt(a, 'buerger', { art: 'schreiben', text: 'Noch etwas?' }, H);
  assert.equal(a.status, 'offen');
  a = anfrageSchritt(a, 'kommune', { art: 'antworten', text: 'Nein.', angebot: freieTermine(alle, H) }, H);
  assert.deepEqual(a.angebot, [], 'mit gebuchtem Termin gibt es kein neues Angebot');
  a = anfrageSchritt(a, 'buerger', { art: 'erledigen' }, H);
  assert.throws(() => anfrageSchritt(a, 'buerger', { art: 'schreiben', text: 'x' }, H));
});
test('Keine Seite macht die Schritte der anderen, fremde Termine gehen nicht', () => {
  const [mit, ohne] = beispielAnfragen(H);
  assert.throws(() => anfrageSchritt(ohne!, 'buerger', { art: 'antworten', text: 'x', angebot: [] }, H));
  assert.throws(() => anfrageSchritt(mit!, 'kommune', { art: 'buchen', termin: mit!.angebot[0]! }, H));
  assert.throws(() => anfrageSchritt(mit!, 'buerger', { art: 'buchen', termin: '2027-01-09 03:00' }, H));
});
test('Termine liegen an Werktagen und werden nicht doppelt angeboten', () => {
  const alle = beispielAnfragen(H);
  const neu = freieTermine(alle, H);
  for (const t of [...neu, ...alle[0]!.angebot]) assert.ok(![0, 6].includes(new Date(`${t.slice(0, 10)}T12:00`).getDay()), t);
  assert.equal(neu.filter((t) => alle[0]!.angebot.includes(t)).length, 0);
});
test('Textbausteine gehören zu einem Thema', () => { for (const t of Object.keys(BAUSTEINE)) assert.ok(THEMEN.includes(t)); });
