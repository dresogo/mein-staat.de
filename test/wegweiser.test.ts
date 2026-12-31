import test from 'node:test';
import assert from 'node:assert/strict';
import { EINTRAEGE, LAGEN, alleEintraege, amtlicheAdresse, ausEntwurf, alsEntwurf, beispielSuchen, ohneTreffer, pruefeEntwurf, suche, veraltet, zaehle } from '../beispiel/src/wegweiser.ts';
import { freieTage, neuerTermin, standardZeiten } from '../beispiel/src/termine.ts';
import { THEMEN, anfrageSchritt, beispielAnfragen } from '../beispiel/src/anfrage.ts';
import { seite, type Zustand } from '../beispiel/src/seiten.ts';

const H = '2027-01-08'; // ein Freitag
const ids = (t: string) => suche(EINTRAEGE, t).map((e) => e.id);
const zustand = (o: Pick<Zustand, 'geaendert'>): Zustand => ({ antraege: [], maengel: [], anfragen: beispielAnfragen(H), felder: {}, anlagen: [], suchen: beispielSuchen(), fuer: 'ich', rolle: 'buero', ausgeblendet: [], zeiten: standardZeiten(), ...o });

test('Alltagssprache führt zum richtigen Anliegen', () => {
  for (const [wort, id] of [['Auto ummelden', 'kfz'], ['neuer Personalausweis', 'ausweis'], ['Perso verloren', 'ausweis'], ['FÜHRUNGSZEUGNIS', 'fuehrungszeugnis'], ['fuehrerschein', 'fuehrerschein'], ['Wohnung anmelden', 'umzug'], ['Ich möchte eine Geburtsurkunde beantragen', 'urkunde'], ['Rentenantrag', 'rente'], ['Steuererklärung', 'steuer'], ['Hund gestorben', 'hund-ab'], ['Straßenfest', 'veranstaltung'], ['Anwohnerparken', 'parken']]) assert.equal(ids(wort!)[0], id, wort);
  assert.deepEqual(ids('Sperrmüll'), []);
  assert.deepEqual(ids('beantragen'), [], 'reine Füllwörter finden nichts');
  assert.deepEqual(ids('<b>'), []);
});
test('Jeder Eintrag hat höchstens eine geprüfte Adresse, ein bekanntes Thema und eine Lebenslage', () => {
  for (const e of EINTRAEGE) {
    if (e.adresse) assert.ok(amtlicheAdresse(e.adresse), e.id);
    assert.ok(Object.hasOwn(LAGEN, e.lage), e.id);
    if (e.thema) assert.ok(THEMEN.includes(e.thema), e.thema);
  }
});
test('Fremde und getarnte Adressen kommen nicht durch', () => {
  for (const t of ['http://www.bund.de/', 'javascript:alert(1)', 'https://bund.de.boese.example/', 'https://boesebund.de/', 'https://bund.de@boese.example/', 'https://bund.de:8443/', 'data:text/html,x', 'bund.de', '']) assert.equal(amtlicheAdresse(t), null, t);
  assert.equal(amtlicheAdresse(' https://www.bund.de/x '), 'https://www.bund.de/x');
  // Auch ein manipulierter Speicher zeigt den Link nicht an.
  const boese = { ...EINTRAEGE[0]!, adresse: 'javascript:alert(1)', was: '<img src=x>' };
  const text = seite(zustand({ geaendert: [boese] }), 'buerger', 'a-kfz', [], H).text;
  assert.doesNotMatch(text, /javascript:|<img/);
});
test('Gezählt werden Wörter, keine persönlichen Angaben', () => {
  let s = zaehle([], 'Sperrmüll ');
  s = zaehle(s, 'sperrmüll');
  assert.deepEqual(s, [{ wort: 'sperrmüll', anzahl: 2 }]);
  for (const t of ['kim@beispiel.test', 'Ausweis L01X00T47', 'Mein Nachbar Kim Beispiel parkt falsch', '  ', 'x'.repeat(41)]) assert.equal(zaehle(s, t), s, t);
});
test('Zugeordnete Wörter und neue Seiten finden Bürger sofort', () => {
  assert.deepEqual(ohneTreffer(EINTRAEGE, beispielSuchen()).map((x) => x.wort), ['sperrmüll', 'nummernschild']);
  const neu = ausEntwurf({ was: 'Sperrmüll', kurz: 'Zweimal im Jahr.', unterlagen: 'Adresse\n\n Liste ', gut: '', stelle: 'Bürgerbüro', adresse: '', worte: 'sofa, schrank', lage: 'wohnen' }, undefined, EINTRAEGE, H);
  assert.deepEqual([neu.id, neu.unterlagen, neu.worte, neu.thema], ['sperrmuell', ['Adresse', 'Liste'], ['sofa', 'schrank'], 'Etwas anderes']);
  const alle = alleEintraege([neu, { ...EINTRAEGE[0]!, worte: [...EINTRAEGE[0]!.worte, 'nummernschild'] }]);
  assert.equal(alle.length, EINTRAEGE.length + 1);
  assert.equal(ohneTreffer(alle, beispielSuchen()).length, 0);
  assert.equal(ausEntwurf({ ...alsEntwurf(neu) }, undefined, alle, H).id, 'sperrmuell-2');
});
test('Bearbeiten behält Kennung und Zuständigkeit, Fehler werden benannt', () => {
  const kfz = EINTRAEGE[0]!;
  const n = ausEntwurf({ ...alsEntwurf(kfz), kurz: 'Neu' }, kfz, EINTRAEGE, H);
  assert.deepEqual([n.id, n.thema, n.kurz, n.geprueft, n.unterlagen], ['kfz', undefined, 'Neu', H, kfz.unterlagen]);
  assert.deepEqual(pruefeEntwurf({ ...alsEntwurf(kfz), was: '', adresse: 'https://boese.example' }).map((x) => x.feld), ['was', 'adresse']);
  assert.equal(veraltet(n, '2027-07-01'), false); assert.equal(veraltet(n, '2027-08-01'), true);
});
test('Termine richten sich nach den Zeiten der Stadt und werden nie doppelt vergeben', () => {
  const zeiten = { tage: [2], uhr: ['14:00', '08:30'] };
  const tage = freieTage([], H, zeiten, 2);
  assert.deepEqual(tage, [{ tag: '2027-01-12', frei: ['2027-01-12 08:30', '2027-01-12 14:00'] }, { tag: '2027-01-19', frei: ['2027-01-19 08:30', '2027-01-19 14:00'] }]);
  const a = neuerTermin('Umzug', 'Umziehen', '2027-01-12 08:30', [], H, zeiten);
  assert.equal(a.termin, '2027-01-12 08:30');
  assert.throws(() => neuerTermin('Umzug', 'Umziehen', '2027-01-12 08:30', [a], H, zeiten));
  assert.throws(() => neuerTermin('Umzug', 'Umziehen', '2027-01-13 03:00', [], H, zeiten));
  assert.deepEqual(freieTage([], H, { tage: [], uhr: [] }, 3), [], 'ohne Zeiten endet die Suche');
});
test('Beide Seiten können einen Termin absagen, danach stehen neue zur Wahl', () => {
  const a = neuerTermin('Umzug', 'Umziehen', '2027-01-12 09:20', [], H, standardZeiten());
  for (const wer of ['buerger', 'kommune'] as const) {
    const n = anfrageSchritt(a, wer, { art: 'absagen', grund: 'Krank.', angebot: ['2027-01-13 09:20'] }, H);
    assert.equal(n.termin, undefined); assert.deepEqual(n.angebot, ['2027-01-13 09:20']);
    assert.match(n.nachrichten.at(-1)!.text, /12\. Januar, 09:20 Uhr abgesagt\. Krank\.$/);
    assert.throws(() => anfrageSchritt(n, wer, { art: 'absagen', grund: '', angebot: [] }, H));
  }
});
