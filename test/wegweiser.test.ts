import test from 'node:test';
import assert from 'node:assert/strict';
import { EINTRAEGE, LAGEN, alleEintraege, amtlicheAdresse, ausEntwurf, alsEntwurf, artVon, beispielSuchen, ohneTreffer, pruefeEntwurf, suche, veraltet, zaehle } from '../beispiel/src/wegweiser.ts';
import { freieTage, neuerTermin, standardZeiten } from '../beispiel/src/termine.ts';
import { istFeiertag } from '../beispiel/src/zuschuss.ts';
import { THEMEN, anfrageSchritt, beispielAnfragen, plusWerktage } from '../beispiel/src/anfrage.ts';
import { INHABER } from '../beispiel/src/konten.ts';
import { PERSON } from '../beispiel/src/ausweis.ts';
import { seite, type Zustand } from '../beispiel/src/seiten.ts';

const H = '2027-01-08'; // ein Freitag
const ids = (t: string) => suche(EINTRAEGE, t).map((e) => e.id);
const zustand = (o: Pick<Zustand, 'geaendert'>): Zustand => ({ antraege: [], maengel: [], anfragen: beispielAnfragen(H), auftraege: [], funde: [], befragungen: [], stimmen: { teilnahme: {}, urne: {} }, nachweis: [], felder: {}, anlagen: [], suchen: beispielSuchen(), fuer: 'ich', rolle: 'buero', ausgeblendet: [], inhaber: INHABER, person: PERSON, zeiten: standardZeiten(), ...o });

test('Alltagssprache führt zum richtigen Anliegen', () => {
  for (const [wort, id] of [['Auto ummelden', 'kfz'], ['neuer Personalausweis', 'ausweis'], ['Perso verloren', 'ausweis'], ['FÜHRUNGSZEUGNIS', 'fuehrungszeugnis'], ['fuehrerschein', 'fuehrerschein'], ['Wohnung anmelden', 'umzug'], ['Ich möchte eine Geburtsurkunde beantragen', 'urkunde'], ['Rentenantrag', 'rente'], ['Steuererklärung', 'steuer'], ['Hund gestorben', 'hund-ab'], ['Straßenfest', 'veranstaltung'], ['Anwohnerparken', 'parken']]) assert.equal(ids(wort!)[0], id, wort);
  for (const [wort, id] of [['Sperrmüll', 'sperrmuell'], ['Schlüssel verloren', 'fund-verloren'], ['Handy gefunden', 'fund-gefunden'], ['Heiratsurkunde', 'urkunde-ehe'], ['Sterbeurkunde', 'urkunde-sterbe'], ['Abstimmung', 'befragung'], ['Hund gefunden', 'hund-fund']]) assert.equal(ids(wort!)[0], id, wort);
  assert.deepEqual(ids('Grünschnitt'), []);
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
  assert.deepEqual(ohneTreffer(EINTRAEGE, beispielSuchen()).map((x) => x.wort), ['grünschnitt', 'nummernschild']);
  const neu = ausEntwurf({ was: 'Grünschnitt', kurz: 'Zweimal im Jahr.', unterlagen: 'Adresse\n\n Liste ', gut: '', stelle: 'Bürgerbüro', adresse: '', worte: 'hecke, laub', lage: 'wohnen' }, undefined, EINTRAEGE, H);
  assert.deepEqual([neu.id, neu.unterlagen, neu.worte, neu.thema], ['gruenschnitt', ['Adresse', 'Liste'], ['hecke', 'laub'], 'Etwas anderes']);
  const alle = alleEintraege([neu, { ...EINTRAEGE[0]!, worte: [...EINTRAEGE[0]!.worte, 'nummernschild'] }]);
  assert.equal(alle.length, EINTRAEGE.length + 1);
  assert.equal(ohneTreffer(alle, beispielSuchen()).length, 0);
  assert.equal(ausEntwurf({ ...alsEntwurf(neu) }, undefined, alle, H).id, 'gruenschnitt-2');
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
test('An bundesweiten Feiertagen gibt es keine Termine und keine Fristen', () => {
  // Ostermontage, unabhängig nachgeschlagen
  for (const t of ['2024-04-01', '2025-04-21', '2026-04-06', '2027-03-29', '2028-04-17', '2038-04-26']) assert.ok(istFeiertag(t), t);
  for (const t of ['2027-01-01', '2027-03-26', '2027-05-06', '2027-05-17', '2027-10-03', '2027-12-25']) assert.ok(istFeiertag(t), t);
  for (const t of ['2027-03-28', '2027-01-06', '2027-03-30', '2027-10-31']) assert.ok(!istFeiertag(t), t);
  assert.equal(plusWerktage('2026-12-30', 3), '2027-01-05');
  assert.deepEqual(freieTage([], '2026-12-30', { tage: [5], uhr: ['09:20'] }, 1), [{ tag: '2027-01-08', frei: ['2027-01-08 09:20'] }]);
});
test('Die Angabe am Anliegen verspricht nicht mehr, als hier geht', () => {
  const art = (id: string) => artVon(EINTRAEGE.find((e) => e.id === id)!);
  assert.deepEqual(['zuschuss', 'mangel', 'parken', 'befragung', 'ausweis', 'kfz', 'hund-fund'].map(art), ['hier', 'hier', 'hier', 'hier', 'termin', 'amt', 'info']);
});
