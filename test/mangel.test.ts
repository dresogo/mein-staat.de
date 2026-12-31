import test from 'node:test';
import assert from 'node:assert/strict';
import { GRENZE, amtDran, aehnliche, beispielMaengel, faellig, handle, neuerMangel, oeffentlich, pruefeMangel, zusammenlegen, type Handlung, type Mangel } from '../beispiel/src/mangel.ts';
import { ICH } from '../beispiel/src/anfrage.ts';

const H = '2027-01-08'; // ein Freitag
const eingabe = { art: 'strasse', ort: 'Musterweg 3', text: 'Loch vor dem Haus von Frau Beispiel', foto: true };
const neu = () => neuerMangel(eingabe, [], H);
const amt = (m: Mangel, h: Handlung, am = H) => handle(m, 'kommune', '', h, am);
const ich = (m: Mangel, h: Handlung) => handle(m, 'buerger', ICH, h, H);
const frei = (m = neu()) => amt(m, { art: 'freigeben', ort: 'Musterweg', text: 'Loch in der Straße', foto: false });

test('Eine Meldung braucht Art, Ort und Text und hat Grenzen', () => {
  assert.deepEqual(pruefeMangel({ art: 'x', ort: ' ', text: '', foto: false }).map((f) => f.feld), ['art', 'ort', 'text']);
  assert.deepEqual(pruefeMangel({ ...eingabe, ort: 'x'.repeat(GRENZE.ort + 1), text: 'x'.repeat(GRENZE.text + 1) }).map((f) => f.feld), ['ort', 'text']);
  assert.throws(() => neuerMangel({ ...eingabe, ort: '' }, [], H));
  assert.equal(neuerMangel(eingabe, beispielMaengel(H), H).id, 'mm-021');
  assert.equal(neu().stelle, 'Tiefbauamt', 'die Art bestimmt, wer zuerst zuständig ist');
});
test('Ungeprüftes ist nie öffentlich, Geprüftes nur in der freigegebenen Fassung', () => {
  assert.equal(oeffentlich(neu()), null);
  assert.equal(oeffentlich(amt(neu(), { art: 'ablehnen', text: 'Privatgrund.' })), null);
  const m = ich(amt(frei(), { art: 'beheben', text: 'Repariert.' }), { art: 'widersprechen', text: 'Frau Beispiel sieht es noch.' });
  const o = oeffentlich(m)!;
  assert.doesNotMatch(JSON.stringify(o), /Kim|Frau|weg 3/);
  assert.deepEqual([o.description, o.address, o.agency_responsible, o.status, o.status_notes, o.extended_attributes.photo], ['Loch in der Straße', 'Musterweg', 'Tiefbauamt', 'open', null, false]);
});
test('Rückfrage, Weitergabe, Zwischenstand und Ergebnis', () => {
  let m = amt(neu(), { art: 'fragen', text: 'Welche Seite?' });
  assert.equal(m.stand, 'rueckfrage'); assert.throws(() => frei(m));
  m = frei(amt(ich(m, { art: 'antworten', text: 'Rechts.' }), { art: 'weitergeben', stelle: 'Bauhof' }));
  assert.throws(() => amt(m, { art: 'weitergeben', stelle: 'Bauhof' }));
  assert.throws(() => amt(m, { art: 'weitergeben', stelle: 'Bundesamt' }));
  m = amt(m, { art: 'weitergeben', stelle: 'Tiefbauamt' });
  m = amt(m, { art: 'berichten', text: 'Asphalt ist bestellt.' });
  assert.equal(oeffentlich(m)!.status_notes, 'Asphalt ist bestellt.');
  m = amt(m, { art: 'beheben', text: 'Repariert.' });
  assert.deepEqual([oeffentlich(m)!.status, oeffentlich(m)!.extended_attributes.detailed_status], ['closed', 'PROCESSED']);
  assert.deepEqual(m.verlauf.map((v) => v.was), ['Gemeldet', 'Rückfrage', 'Antwort', 'Weitergegeben an Bauhof', 'Geprüft, Bauhof kümmert sich', 'Weitergegeben an Tiefbauamt', 'Zwischenstand', 'Behoben']);
});
test('Bürger dürfen nichts, was dem Amt gehört, und Fremde nichts an der Meldung', () => {
  for (const h of [{ art: 'freigeben', ort: 'a', text: 'b', foto: false }, { art: 'fragen', text: 'a' }, { art: 'ablehnen', text: 'a' }] as Handlung[]) assert.throws(() => ich(neu(), h), h.art);
  for (const h of [{ art: 'beheben', text: 'a' }, { art: 'berichten', text: 'a' }, { art: 'weitergeben', stelle: 'Tiefbauamt' }] as Handlung[]) assert.throws(() => ich(frei(), h), h.art);
  const zu = amt(frei(), { art: 'beheben', text: 'Fertig.' });
  assert.throws(() => handle(zu, 'buerger', 'Mina Musterkind', { art: 'widersprechen', text: 'Nein' }, H));
  assert.throws(() => handle(amt(neu(), { art: 'fragen', text: 'Wo?' }), 'buerger', 'Mina Musterkind', { art: 'antworten', text: 'Da' }, H));
  assert.throws(() => amt(neu(), { art: 'ablehnen', text: '  ' }), 'eine Ablehnung braucht einen Grund');
});
test('Mitmelden zählt jede Person einmal, nicht die eigene Meldung und nichts Ungeprüftes', () => {
  const fremd = { ...frei(), wer: 'Mina Musterkind' };
  const m = ich(fremd, { art: 'mitmelden' });
  assert.equal(oeffentlich(m)!.extended_attributes.votes, 1);
  assert.equal(ich(m, { art: 'mitmelden' }).auch.length, 0);
  assert.throws(() => ich(frei(), { art: 'mitmelden' }));
  assert.throws(() => ich({ ...neu(), wer: 'Mina Musterkind' }, { art: 'mitmelden' }));
});
test('Doppelte Meldungen laufen als eine weiter', () => {
  const alle = beispielMaengel(H);
  const neue = alle.find((m) => m.id === 'mm-019')!;
  assert.deepEqual(aehnliche(alle, neue).map((m) => m.id), ['mm-018']);
  const n = zusammenlegen(alle, 'mm-019', 'mm-018', H);
  assert.deepEqual([n[3]!.stand, n[3]!.gehoertZu, oeffentlich(n[3]!)], ['doppelt', 'mm-018', null]);
  assert.equal(n[2]!.auch.length, 2, 'wer schon mitgemeldet hat, zählt nicht doppelt');
  assert.throws(() => zusammenlegen(alle, 'mm-019', 'mm-017', H), 'andere Art');
  assert.throws(() => zusammenlegen(n, 'mm-019', 'mm-018', H));
});
test('Fristen: drei Werktage zum Prüfen, alle drei Wochen ein Zwischenstand', () => {
  assert.equal(faellig(neu()), '2027-01-13'); // über das Wochenende
  const m = frei();
  assert.equal(faellig(m), '2027-01-29');
  assert.deepEqual([amtDran(m, '2027-01-28'), amtDran(m, '2027-01-29'), amtDran(neu(), H)], [false, true, true]);
  assert.equal(faellig(amt(m, { art: 'beheben', text: 'Fertig.' })), undefined);
  assert.deepEqual(beispielMaengel(H).filter((x) => amtDran(x, H)).map((x) => x.id), ['mm-018', 'mm-019', 'mm-020']);
});
