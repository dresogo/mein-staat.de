import test from 'node:test';
import assert from 'node:assert/strict';
import { INHABER } from '../beispiel/src/konten.ts';
import { PERSON } from '../beispiel/src/ausweis.ts';
import { seite } from '../beispiel/src/seiten.ts';
import { anfrageSchritt, antwortBis, beispielAnfragen, freieTermine, gelesen, neueAnfrage, ungelesen, type Anfrage, type Schritt, BAUSTEINE, THEMEN } from '../beispiel/src/anfrage.ts';
import { beispielSuchen } from '../beispiel/src/wegweiser.ts';
import { standardZeiten } from '../beispiel/src/termine.ts';

const H = '2027-01-08'; // ein Freitag

test('Frage, Antwort mit Terminen, Buchung, Abschluss', () => {
  const alle = beispielAnfragen(H);
  let a = neueAnfrage('Umzug', 'Was brauche ich?', [], alle, H);
  assert.equal(a.id, 'fr-044');
  const angebot = freieTermine(alle, H);
  a = anfrageSchritt(a, 'kommune', { art: 'antworten', text: 'Den Ausweis.', dateien: [], angebot, video: false }, H);
  assert.equal(a.status, 'beantwortet');
  a = anfrageSchritt(a, 'buerger', { art: 'buchen', termin: angebot[1]!, video: false }, H);
  assert.equal(a.termin, angebot[1]);
  assert.deepEqual(a.angebot, []);
  a = anfrageSchritt(a, 'buerger', { art: 'schreiben', text: 'Noch etwas?', dateien: [] }, H);
  assert.equal(a.status, 'offen');
  a = anfrageSchritt(a, 'kommune', { art: 'antworten', text: 'Nein.', dateien: [], angebot: freieTermine(alle, H), video: false }, H);
  assert.deepEqual(a.angebot, [], 'mit gebuchtem Termin gibt es kein neues Angebot');
  a = anfrageSchritt(a, 'buerger', { art: 'erledigen' }, H);
  assert.throws(() => anfrageSchritt(a, 'buerger', { art: 'schreiben', text: 'x', dateien: [] }, H));
});
test('Keine Seite macht die Schritte der anderen, fremde Termine gehen nicht', () => {
  const [mit, ohne] = beispielAnfragen(H);
  assert.throws(() => anfrageSchritt(ohne!, 'buerger', { art: 'antworten', text: 'x', dateien: [], angebot: [], video: false }, H));
  assert.throws(() => anfrageSchritt(mit!, 'kommune', { art: 'buchen', termin: mit!.angebot[0]!, video: false }, H));
  assert.throws(() => anfrageSchritt(mit!, 'buerger', { art: 'buchen', termin: '2027-01-09 03:00', video: false }, H));
});
test('Termine liegen an Werktagen und werden nicht doppelt angeboten', () => {
  const alle = beispielAnfragen(H);
  const neu = freieTermine(alle, H);
  for (const t of [...neu, ...alle[0]!.angebot]) assert.ok(![0, 6].includes(new Date(`${t.slice(0, 10)}T12:00`).getDay()), t);
  assert.equal(neu.filter((t) => alle[0]!.angebot.includes(t)).length, 0);
});
test('Textbausteine gehören zu einem Thema', () => { for (const t of Object.keys(BAUSTEINE)) assert.ok(THEMEN.includes(t)); });

const spiele = (a: Anfrage, ...s: ['buerger' | 'kommune', Schritt][]) => s.reduce((x, [wer, tun]) => anfrageSchritt(x, wer, tun, H), a);
const ansicht = (anfragen: Anfrage[], s: 'buerger' | 'kommune', wo: string) => seite({ anfragen, antraege: [], maengel: [], auftraege: [], funde: [], befragungen: [], stimmen: { teilnahme: {}, urne: {} }, nachweis: [], felder: {}, anlagen: [], geaendert: [], suchen: beispielSuchen(), zeiten: standardZeiten(), fuer: 'ich', rolle: 'buero', ausgeblendet: [], inhaber: INHABER, person: PERSON }, s, wo, [], H).text;

test('Interne Notizen und fremde Fragen erreichen Bürger in keiner Ansicht', () => {
  const alle = beispielAnfragen(H);
  alle[0] = spiele(alle[0]!, ['kommune', { art: 'notieren', text: 'GEHEIM' }]);
  assert.match(ansicht(alle, 'kommune', 'fr-041'), /GEHEIM/);
  for (const wo of ['fr-041', 'fr-042', 'start', 'vorgaenge']) assert.doesNotMatch(ansicht(alle, 'buerger', wo), /GEHEIM|mehr Zeit einplanen|Interne Notizen/, wo);
  assert.throws(() => spiele(alle[0]!, ['buerger', { art: 'notieren', text: 'x' }]));
});
test('Eingaben, auch in Notizen, werden maskiert', () => {
  const alle = beispielAnfragen(H);
  const boese = '<img src=x onerror=alert(1)>';
  alle[0] = spiele(alle[0]!, ['buerger', { art: 'schreiben', text: boese, dateien: [] }], ['kommune', { art: 'notieren', text: boese }]);
  for (const s of ['buerger', 'kommune'] as const) assert.doesNotMatch(ansicht(alle, s, 'fr-041'), /<img/);
});
test('Nur vorbereitete Dateien der eigenen Seite gehen durch, leere Nachrichten nicht', () => {
  const a = beispielAnfragen(H)[0]!;
  assert.deepEqual(spiele(a, ['buerger', { art: 'schreiben', text: 'Hier.', dateien: ['Gebührenbescheid.pdf'] }]).nachrichten.at(-1)!.dateien, ['Gebührenbescheid.pdf']);
  for (const dateien of [['virus.exe'], ['Merkblatt Umzug.pdf'], ['Gebührenbescheid.pdf', 'Gebührenbescheid.pdf']]) assert.throws(() => spiele(a, ['buerger', { art: 'schreiben', text: 'x', dateien }]));
  assert.throws(() => spiele(a, ['buerger', { art: 'schreiben', text: '  ', dateien: [] }]));
  assert.deepEqual(neueAnfrage('Umzug', 'x', ['virus.exe'], [], H).nachrichten[0]!.dateien, []);
});
test('Lesestatus gilt nur für Nachrichten der anderen Seite und bleibt beim ersten Mal', () => {
  const a = beispielAnfragen(H)[0]!;
  assert.equal(ungelesen(a, 'buerger'), 1);
  const b = gelesen(gelesen(a, 'buerger', H), 'buerger', '2027-01-20');
  assert.equal(ungelesen(b, 'buerger'), 0);
  assert.equal(b.nachrichten[1]!.gelesen, H);
  assert.equal(b.nachrichten[0]!.gelesen, a.nachrichten[0]!.gelesen);
});
test('Antwortfrist zählt Werktage und startet nicht neu, wenn jemand nachhakt', () => {
  const a = neueAnfrage('Umzug', 'x', [], [], H); // Freitag
  assert.equal(antwortBis(a), '2027-01-13'); // Mittwoch
  const b = anfrageSchritt(a, 'buerger', { art: 'schreiben', text: 'Hallo?', dateien: [] }, '2027-01-12');
  assert.equal(antwortBis(b), '2027-01-13');
  assert.equal(antwortBis(beispielAnfragen(H)[0]!), undefined);
});
test('Videogespräch: freiwillig, nur über den Warteraum, Ergebnis für beide', () => {
  const offen = neueAnfrage('Umzug', 'x', [], [], H);
  const antwort = (video: boolean): Schritt => ({ art: 'antworten', text: 'Ja.', dateien: [], angebot: ['2027-01-12 09:20'], video });
  const buche = (video: boolean): Schritt => ({ art: 'buchen', termin: '2027-01-12 09:20', video });
  assert.throws(() => spiele(offen, ['kommune', antwort(false)], ['buerger', buche(true)]), 'ohne Angebot kein Video');
  assert.equal(spiele(offen, ['kommune', antwort(true)], ['buerger', buche(false)]).video, undefined);
  const geplant = spiele(offen, ['kommune', antwort(true)], ['buerger', buche(true)]);
  assert.throws(() => spiele(geplant, ['kommune', { art: 'hereinlassen' }]), 'niemand wartet');
  const wartet = spiele(geplant, ['buerger', { art: 'warten' }]);
  assert.throws(() => spiele(wartet, ['buerger', { art: 'hereinlassen' }]), 'niemand lässt sich selbst herein');
  assert.throws(() => spiele(wartet, ['buerger', { art: 'erledigen' }]));
  assert.equal(spiele(wartet, ['buerger', { art: 'verlassen' }]).video, 'geplant');
  const beendet = spiele(wartet, ['kommune', { art: 'hereinlassen' }], ['buerger', { art: 'auflegen' }]);
  const fertig = spiele(beendet, ['kommune', { art: 'festhalten', text: 'Alles geklärt.' }]);
  assert.equal(fertig.video, 'fertig');
  assert.equal(fertig.nachrichten.at(-1)!.text, 'Alles geklärt.');
  assert.throws(() => spiele(fertig, ['kommune', { art: 'festhalten', text: 'noch mal' }]));
  assert.equal(spiele(fertig, ['buerger', { art: 'erledigen' }]).status, 'erledigt');
});
test('Abgesagter Videotermin: Warteraum zu, nicht mitten im Gespräch, Frist bleibt berechenbar', () => {
  const absagen: Schritt = { art: 'absagen', grund: 'Krank.', angebot: ['2027-01-13 09:20'] };
  const geplant = spiele(neueAnfrage('Umzug', 'x', [], [], H), ['kommune', { art: 'antworten', text: 'Ja.', dateien: [], angebot: ['2027-01-12 09:20'], video: true }],
    ['buerger', { art: 'buchen', termin: '2027-01-12 09:20', video: true }]);
  const weg = spiele(geplant, ['kommune', absagen]);
  assert.equal(weg.video, undefined);
  assert.throws(() => spiele(weg, ['buerger', { art: 'warten' }]));
  assert.throws(() => spiele(geplant, ['buerger', { art: 'warten' }], ['kommune', absagen]));
  assert.ok(antwortBis(spiele(geplant, ['buerger', { art: 'schreiben', text: 'Noch da?', dateien: [] }], ['kommune', absagen])));
});
