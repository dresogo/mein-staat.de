import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { FOTOS } from '../beispiel/src/mangel.ts';
import { als } from '../webapp/datenbank.ts';
import { PDF, aufbau, hindernis, type Aufbau } from './webapp-hilfe.ts';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
describe('Dateien an Vorgängen', { skip: hindernis ?? false }, () => {
  let a: Aufbau;
  before(async () => { a = await aufbau(); });
  after(async () => { await a.stoppe(); });
  const lade = (keks: string, id: string) => a.rufe('GET', `/anhang/${id}`, { cookie: keks });
  const ids = (inhalt: string) => [...inhalt.matchAll(/href="\/anhang\/(\d+)"/g)].map((m) => m[1]!);

  it('bringt eine Datei von der Bürgerin zum Amt und zurück, und zu niemandem sonst [19]', async () => {
    const [mina, buero] = [await a.browser('mina'), await a.browser('buero')];
    assert.equal((await mina.haenge('frage', '', '../Mietvertrag.PDF')).status, 204);
    const offen = await mina.app('frage');
    assert.ok(offen.inhalt.includes('Mietvertrag.pdf'));
    const [id] = ids(offen.inhalt);
    assert.equal((await lade(buero.keks(), id!)).status, 404, 'vor dem Absenden sieht das Amt nichts');
    const nr = (await mina.app('frage', { formular: 'frage' }, { thema: 'Umzug', nachricht: 'Reicht das?' })).gehe!;
    assert.ok(!(await mina.app('frage')).inhalt.includes('Mietvertrag'), 'das nächste Formular ist leer');
    assert.deepEqual(ids((await buero.app(nr)).inhalt), [id]);
    const d = await lade(buero.keks(), id!);
    assert.equal(d.status, 200); assert.ok(d.roh.equals(PDF));
    assert.equal(d.kopf['content-disposition'], "attachment; filename*=UTF-8''Mietvertrag.pdf"); assert.equal(d.kopf['content-type'], 'application/octet-stream'); assert.match(String(d.kopf['content-security-policy']), /sandbox/);
    assert.equal((await a.besitzer`select * from protokoll where was = 'Datei geladen' and vorgang = ${nr}`).length, 1);
    for (const k of ['kim', 'toni', 'kasse', 'foerderung', 'tiefbau', 'betreuung']) assert.equal((await lade((await a.browser(k)).keks(), id!)).status, 404, k);
    assert.equal((await lade('', id!)).status, 303);
    for (const x of ['0', '-1', '1 or 1=1', '999999999999999999999', '%27']) assert.equal((await lade(mina.keks(), encodeURIComponent(x))).status, 404);
    // Gleicher Name von der anderen Seite: beide bleiben unterscheidbar.
    await buero.haenge(nr, '', 'Mietvertrag.pdf');
    assert.equal((await buero.app(nr, { was: 'auskunft' }, { auskunft: 'Ja.' })).melde, 'Antwort gesendet');
    const beide = await mina.app(nr);
    assert.ok(beide.inhalt.includes('Mietvertrag (2).pdf')); assert.equal(ids(beide.inhalt).length, 2);
  });
  it('lässt nur anhängen, wo das Formular es verlangt [20]', async () => {
    const [kim, toni, kasse] = [await a.browser('kim'), await a.browser('toni'), await a.browser('kasse')];
    for (const [b, platz, art] of [[toni, 'fr-041', ''], [toni, 'neu', 'Kostenplan'], [toni, 'frage', 'Kostenplan'], [toni, 'mangel', 'Kostenplan'], [toni, 'antrag-parken', 'Kostenplan'], [toni, 'antrag-gibtesnicht', ''], [kim, 'fr-040', ''], [kim, 'fr-999', ''], [kim, 'vf-011', 'Kostenplan'], [kim, '', ''], [kasse, 'vf-014', 'Kostenplan'], [kasse, 'frage', '']] as const) assert.equal((await b.haenge(platz, art)).status, 403, `${platz} ${art}`);
    assert.equal((await toni.haenge('mangel', FOTOS[0]!)).status, 422); // ein Foto, kein PDF
    assert.equal((await toni.haenge('mangel', FOTOS[0]!, 'x.jpg', PNG)).status, 204);
    const mm = (await toni.app('mangel', { formular: 'mangel' }, { 'm-art': 'strasse', 'm-ort': 'Ring 2', 'm-text': 'Loch' })).gehe!;
    const tiefbau = await a.browser('tiefbau');
    const [id] = ids((await tiefbau.app(mm)).inhalt);
    assert.equal((await lade(tiefbau.keks(), id!)).status, 200);
    await tiefbau.app(mm, { was: 'm-freigeben' }, { 'm-frei-ort': 'Ring 2', 'm-frei-text': 'Loch', 'm-foto': 'ja' });
    assert.equal(ids((await kim.app(mm)).inhalt).length, 0); assert.equal((await lade(kim.keks(), id!)).status, 404, 'das Foto sehen andere Bürger nicht');
  });
  it('hält Dateien für den Verein und für sich selbst auseinander', async () => {
    const kim = await a.browser('kim');
    await kim.haenge('frage', '', 'privat.pdf');
    assert.ok(!(await kim.app('frage', undefined, {}, { fuer: 'verein' })).inhalt.includes('privat.pdf'));
    await kim.app('frage', { formular: 'frage' }, { thema: 'Umzug', nachricht: 'Vom Verein' }, { fuer: 'verein' });
    assert.equal((await a.besitzer`select vorgang from anhaenge where name = 'privat.pdf'`)[0]!['vorgang'], null);
  });
  it('entfernt nur eigene Dateien, die noch nicht abgeschickt sind [20]', async () => {
    const [kim, toni] = [await a.browser('kim'), await a.browser('toni')];
    const [x] = await a.besitzer<{ id: string }[]>`select id from anhaenge where name = 'privat.pdf'`;
    const da = async () => (await a.besitzer`select id from anhaenge where id = ${x!.id}`).length;
    await toni.app('frage', { was: 'anhang-weg', wert: x!.id }); assert.equal(await da(), 1);
    await a.besitzer`update anhaenge set vorgang = 'fr-041' where id = ${x!.id}`;
    await kim.app('fr-041', { was: 'anhang-weg', wert: x!.id }); assert.equal(await da(), 1);
    await a.besitzer`update anhaenge set vorgang = null where id = ${x!.id}`;
    assert.equal((await kim.app('frage', { was: 'anhang-weg', wert: x!.id })).melde, 'Datei entfernt'); assert.equal(await da(), 0);
    // Auch ohne jede Bedingung in der Abfrage gibt die Datenbank nichts Fremdes her.
    await kim.haenge('frage', '', 'meins.pdf');
    const fremd = await als(a.db.app, { inhaber: ['p4'], konto: 4 }, false, (sql) => sql<{ name: string }[]>`select name from anhaenge`);
    assert.ok(!fremd.some((d) => d.name === 'meins.pdf'));
    await assert.rejects(als(a.db.app, { inhaber: ['p1'], konto: 1 }, true, (sql) => sql`update anhaenge set vorgang = 'fr-043' where name = 'meins.pdf'`));
    await kim.app('frage', { was: 'anhang-weg', wert: (await a.besitzer<{ id: string }[]>`select id from anhaenge where name = 'meins.pdf'`)[0]!.id });
  });
  it('weist Schadcode, Gefälschtes und Übergroßes ab [23]', async () => {
    const sascha = await a.browser('sascha');
    for (const [name, inhalt] of [['x.pdf', Buffer.from('MZ kein PDF')], ['x.pdf', Buffer.from('%PDF-1.4 /S/JavaScript/JS(x)')], ['x.svg', Buffer.from('<svg/>')]] as const) assert.equal((await sascha.haenge('frage', '', name, inhalt)).status, 422);
    assert.equal((await sascha.haenge('frage', '', 'x.pdf', Buffer.concat([PDF, Buffer.alloc(11 * 1024 * 1024)]))).status, 413);
    a.scanner.befund = 'schadcode';
    try { assert.match((await sascha.haenge('frage', '')).text, /Virenscanner/); } finally { a.scanner.befund = 'sauber'; }
    assert.ok(a.alarme.some((x) => x.includes('Schadcode')));
    a.scanner.befund = 'unbekannt';
    try { assert.equal((await sascha.haenge('frage', '', 'u.pdf')).status, 204); } finally { a.scanner.befund = 'sauber'; }
    assert.ok((await sascha.app('frage')).inhalt.includes('nicht auf Viren geprüft'));
    // Ohne Anmeldung, von fremden Seiten und im falschen Format liest der Server die Datei gar nicht.
    const gesehen = a.scanner.gesehen;
    const kopf = { 'content-type': 'application/octet-stream', 'x-anhang': Buffer.from('{"platz":"frage","art":"","name":"x"}').toString('base64url') };
    assert.equal((await a.rufe('POST', '/anhang', kopf, PDF)).status, 401);
    assert.equal((await a.rufe('POST', '/anhang', { ...kopf, cookie: sascha.keks(), origin: 'https://boese.test' }, PDF)).status, 403);
    assert.equal((await a.rufe('POST', '/anhang', { ...kopf, cookie: sascha.keks(), 'content-type': 'multipart/form-data' }, PDF)).status, 415);
    assert.equal((await a.rufe('POST', '/anhang', { ...kopf, cookie: sascha.keks(), 'x-anhang': '!!' }, PDF)).status, 400);
    assert.equal(a.scanner.gesehen, gesehen);
  });
  it('begrenzt Anzahl und Menge und räumt Liegengebliebenes weg', async () => {
    const mina = await a.browser('mina');
    const r = await Promise.all(Array.from({ length: 4 }, () => mina.haenge('frage', '')));
    assert.ok(r.every((x) => x.status === 204 || x.status === 503));
    let letzte = ''; for (let i = 0; i < 6; i++) letzte = (await mina.haenge('frage', '')).text;
    assert.match(letzte, /Mehr als 5/);
    assert.equal((await a.besitzer`select id from anhaenge where vorgang is null and konto = 2`).length, 5);
    await a.besitzer`update anhaenge set erstellt = now() - interval '25 hours' where konto = 2`;
    await a.db.tor`select anhaenge_aufraeumen()`;
    assert.equal((await a.besitzer`select id from anhaenge where vorgang is null and konto = 2`).length, 0);
    assert.ok((await a.besitzer`select id from anhaenge where vorgang is not null and konto = 2`).length > 0, 'Abgeschicktes bleibt');
  });
});
