import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { geraetName, jetztCode, pruefePasswort, totp } from '../webapp/anmeldung.ts';
import { ANFRAGEN } from '../webapp/server.ts';
import { aufbau, hindernis, type Aufbau } from './webapp-hilfe.ts';

it('rechnet Codes wie in RFC 6238 vorgegeben', () => {
  const geheim = Buffer.from('12345678901234567890');
  for (const [sekunde, soll] of [[59, '287082'], [1111111109, '081804'], [1234567890, '005924'], [20000000000, '353130']] as const) assert.equal(totp(geheim, Math.floor(sekunde / 30)), soll);
});

it('lehnt Passwörter ab, mit denen Angreifer anfangen', () => {
  const nein = (neu: string) => assert.ok(pruefePasswort(neu, 'altes-altes-alt', 'kim', 'Kim Beispiel'), neu);
  ['kurz', 'Passwort1234567', 'kimkimkimkim99', 'aaaaaaaaaaaaaaaa', 'beispiel-qwertz-1', 'altes-altes-alt', 'x'.repeat(201)].forEach(nein);
  assert.equal(pruefePasswort('Ampel Kürbis Zelt Nordsee', 'altes-altes-alt', 'kim', 'Kim Beispiel'), undefined);
  assert.equal(geraetName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36'), 'Chrome auf einem Windows-Rechner');
});

describe('Anmeldung, Sitzung und Angriffe', { skip: hindernis ?? false }, () => {
  let a: Aufbau;
  before(async () => { a = await aufbau(); });
  after(async () => { await a.stoppe(); });

  /* ---------- Rechte der Datenbank ---------- */
  it('verbietet den Server-Rollen alles, was sie nicht brauchen [30]', async () => {
    const nein = (p: PromiseLike<unknown>) => assert.rejects(Promise.resolve(p), (f: { code?: string }) => f.code === '42501' || f.code === '25006');
    await nein(a.db.app`select * from konten`); await nein(a.db.app`select * from sitzungen`); await nein(a.db.app`select * from protokoll`); await nein(a.db.app`select * from urne`);
    await nein(a.db.app`delete from vorgaenge`); await nein(a.db.app`update vorgaenge set inhaber = 'p1'`); await nein(a.db.app`update urne set anzahl = 9`);
    await nein(a.db.tor`select * from vorgaenge`); await nein(a.db.tor`update konten set passwort = 'x'`); await nein(a.db.tor`update konten set rolle = 'kasse'`);
    for (const sql of [a.db.tor, a.db.app]) { await nein(sql`delete from protokoll`); await nein(sql`update protokoll set was = 'x'`); await nein(sql`create table x (a int)`); await nein(sql`select pg_read_file('postgresql.conf')`); }
  });

  /* ---------- Anmeldung und Sitzung ---------- */
  it('beendet Sitzungen auch gegen eine kopierte [22]', async () => {
    const b = await a.browser('kim');
    assert.equal((await b.roh({ wo: 'start' })).status, 200);
    await a.formular('/abmelden', {}, { cookie: b.keks() });
    assert.equal((await b.roh({ wo: 'start' })).status, 401);
    const [x, y] = [await a.browser('kim'), await a.browser('kim')];
    await a.formular('/ueberall-abmelden', {}, { cookie: x.keks() });
    assert.equal((await y.roh({ wo: 'start' })).status, 401);
  });
  it('beendet Sitzungen ohne Zutun, eine stille Nachfrage verlängert nicht [33]', async () => {
    const b = await a.browser('buero');
    await a.besitzer`update sitzungen set zuletzt = now() - interval '14 minutes'`;
    assert.equal((await b.roh({ wo: 'start', still: true })).status, 200);
    await a.besitzer`update sitzungen set zuletzt = zuletzt - interval '2 minutes'`;
    assert.equal((await b.roh({ wo: 'start' })).status, 401);
    const c = await a.browser('buero');
    await a.besitzer`update sitzungen set erstellt = now() - interval '9 hours'`;
    assert.equal((await c.roh({ wo: 'start' })).status, 401);
  });
  it('lässt Ämter nur mit Code hinein und jeden Code nur einmal gelten [22]', async () => {
    const erste = a.keks(await a.formular('/anmelden', { kennung: 'steuer', passwort: a.passwort('steuer') }));
    assert.equal((await a.rufe('POST', '/app', { cookie: erste, 'content-type': 'application/json' }, '{"wo":"start","felder":{},"anlagen":[]}')).status, 401);
    const [{ totp: geheim }] = await a.besitzer<{ totp: Buffer }[]>`update konten set totp_zuletzt = 0 where kennung = 'steuer' returning totp` as unknown as [{ totp: Buffer }];
    const code = jetztCode(geheim);
    const gut = await a.formular('/code', { code }, { cookie: erste });
    assert.equal(gut.status, 303); assert.notEqual(a.keks(gut), erste);
    const zweite = a.keks(await a.formular('/anmelden', { kennung: 'steuer', passwort: a.passwort('steuer') }));
    assert.equal((await a.formular('/code', { code }, { cookie: zweite })).status, 401);
  });
  it('sperrt nach zehn falschen Passwörtern, meldet es und verrät keine Konten [31]', async () => {
    const texte = new Set<string>();
    for (const kennung of ['toni', 'gibtesnicht']) for (let i = 0; i < 10; i++) { const r = await a.formular('/anmelden', { kennung, passwort: 'falsch' }); assert.equal(r.status, 401); texte.add(r.text); }
    assert.equal(texte.size, 1);
    assert.equal((await a.formular('/anmelden', { kennung: 'toni', passwort: a.passwort('toni') })).status, 429);
    assert.ok(a.alarme.some((x) => x.includes('Konto'))); assert.ok(!a.alarme.join().includes('toni'));
    await a.besitzer`delete from versuche`;
    assert.ok((await (await a.browser('toni')).app('konto')).inhalt.includes('10 falsche Eingaben'));
  });
  it('warnt auf den eigenen Geräten, wenn sich ein neues anmeldet [22]', async () => {
    const melde = async (geraet = '') => {
      const r = await a.formular('/anmelden', { kennung: 'sascha', passwort: a.passwort('sascha') }, { 'user-agent': 'X Windows Firefox/1', ...(geraet ? { cookie: geraet } : {}) });
      const [sitzung, g] = (r.kopf['set-cookie'] as string[]).map((x) => x.split(';')[0]!);
      const app = async () => JSON.parse((await a.rufe('POST', '/app', { cookie: sitzung!, 'content-type': 'application/json' }, '{"wo":"konto","felder":{},"anlagen":[]}')).text) as { warnung: string; inhalt: string };
      return { sitzung: sitzung!, geraet: g!, app, status: async () => (await a.rufe('POST', '/app', { cookie: sitzung!, 'content-type': 'application/json' }, '{"wo":"konto","felder":{},"anlagen":[]}')).status };
    };
    await a.besitzer`delete from geraete where konto = (select id from konten where kennung = 'sascha')`;
    const eigenes = await melde();
    assert.equal((await eigenes.app()).warnung, '');
    assert.equal((await melde(eigenes.geraet)).geraet, eigenes.geraet);
    assert.equal((await eigenes.app()).warnung, '', 'dasselbe Gerät ist nicht neu');

    const fremd = await melde();
    const w = (await eigenes.app()).warnung;
    assert.match(w, /Firefox auf einem Windows-Rechner/);
    assert.equal((await fremd.app()).warnung, '');
    const id = /name="id" value="(\d+)"/.exec(w)![1]!;
    await a.formular('/geraet', { id, antwort: 'ja' }, { cookie: fremd.sitzung }); // sich selbst bestätigen geht nicht
    const mina = await a.browser('mina');
    await a.formular('/geraet', { id, antwort: 'nein' }, { cookie: mina.keks() });
    assert.match((await eigenes.app()).warnung, /Firefox/);
    const nein = await a.formular('/geraet', { id, antwort: 'nein' }, { cookie: eigenes.sitzung });
    assert.equal(nein.kopf['location'], '/passwort');
    assert.equal(await fremd.status(), 401); assert.equal(await eigenes.status(), 200);
    assert.equal((await eigenes.app()).warnung, '');
    // Viele Anmeldungen verdrängen das eigene Gerät nicht.
    const k = (await a.besitzer`select id from konten where kennung = 'sascha'`)[0]!['id'] as number;
    await a.besitzer`insert into geraete (konto, hash, name, eigenes) select ${k}, decode(md5(n::text), 'hex'), 'x', false from generate_series(1, 40) n`;
    await melde();
    assert.equal(await eigenes.status(), 200);
    assert.equal((await a.besitzer`select id from geraete where konto = ${k}`).length, 20);
  });
  it('ändert das Passwort nur mit dem alten und meldet alle anderen ab [22]', async () => {
    const [x, y] = [await a.browser('mina'), await a.browser('mina')];
    const neu = 'Ampel Kürbis Zelt Nordsee';
    const aendere = (alt: string, n = neu, n2 = n) => a.formular('/passwort', { alt, neu: n, neu2: n2 }, { cookie: x.keks() });
    assert.equal((await aendere('falsch')).status, 422); assert.equal((await aendere(a.passwort('mina'), neu, 'anders')).status, 422); assert.equal((await aendere(a.passwort('mina'), 'kurz')).status, 422);
    assert.equal((await a.formular('/passwort', { alt: a.passwort('mina'), neu, neu2: neu })).kopf['location'], '/'); // ohne Sitzung
    assert.equal((await x.roh({ wo: 'start' })).status, 200);
    const r = await aendere(a.passwort('mina'));
    assert.equal(r.status, 200);
    for (const b of [x, y]) assert.equal((await b.roh({ wo: 'start' })).status, 401);
    assert.equal((await a.rufe('GET', '/passwort', { cookie: a.keks(r) })).status, 200);
    assert.equal((await a.formular('/anmelden', { kennung: 'mina', passwort: a.passwort('mina') })).status, 401);
    assert.equal((await a.formular('/anmelden', { kennung: 'mina', passwort: neu })).status, 303);
    const c = a.keks(r);
    for (let i = 0; i < 10; i++) await a.formular('/passwort', { alt: 'falsch', neu, neu2: neu }, { cookie: c });
    assert.match((await a.formular('/passwort', { alt: neu, neu: 'Birne Tisch Wolke Garten', neu2: 'Birne Tisch Wolke Garten' }, { cookie: c })).text, /Zu viele Versuche/);
  });
  it('speichert weder Passwörter noch Sitzungsschlüssel lesbar [22]', async () => {
    const b = await a.browser('kim');
    const alles = JSON.stringify([await a.besitzer`select * from konten`, await a.besitzer`select encode(hash, 'base64') as h, konto from sitzungen`, await a.besitzer`select * from protokoll`]);
    assert.ok(!alles.includes(a.passwort('kim'))); assert.ok(!alles.includes(b.keks().split('=')[1]!));
  });

  /* ---------- Angriffe auf den Server ---------- */
  it('nimmt nur Aufrufe der eigenen Seite an', async () => {
    const b = await a.browser('kim');
    const koerper = JSON.stringify({ wo: 'start', fuer: 'ich', felder: {}, anlagen: [], tun: { was: 'suchezu' } });
    const mit = (kopf: Record<string, string>) => a.rufe('POST', '/app', { cookie: b.keks(), 'content-type': 'application/json', ...kopf }, koerper);
    assert.equal((await mit({})).status, 200);
    for (const origin of ['https://boese.test', 'null', `http://localhost:${a.port + 1}`, `http://localhost:${a.port}.boese.test`, '', `http://127.0.0.1:${a.port}`]) assert.equal((await mit({ origin })).status, 403, origin);
    assert.equal((await mit({ 'sec-fetch-site': 'cross-site' })).status, 403);
    assert.equal((await mit({ host: 'boese.test' })).status, 421);
    assert.equal((await mit({ 'content-type': 'text/plain' })).status, 415);
    const [k] = (await a.formular('/anmelden', { kennung: 'kim', passwort: a.passwort('kim') })).kopf['set-cookie'] as string[];
    assert.match(k!, /; HttpOnly; SameSite=Strict$/);
  });
  it('weist kaputte und zu große Eingaben ab', async () => {
    const b = await a.browser('kim');
    for (const o of [{ wo: 5 }, { wo: 'x'.repeat(81) }, { wo: 'start', felder: { __proto__: 1, 'A B': 'x' } }, { wo: 'start', felder: { a: 5 } }, { wo: 'start', felder: { a: 'x'.repeat(5_001) } }, { wo: 'start', anlagen: 'x' }, { wo: 'start', tun: 'x' }, { wo: 'start', tun: { was: {} } }, { wo: 'start', felder: null }]) assert.equal((await b.roh(o)).status, 400, JSON.stringify(o).slice(0, 60));
    assert.equal((await b.roh({ wo: 'start', felder: { a: 'x'.repeat(120_000) } })).status, 413);
    assert.equal((await b.roh({ wo: 'frage', tun: { formular: 'frage' }, felder: { thema: 'Umzug', nachricht: 'a\0b\ud800' } })).status, 200);
    for (const pfad of ['/../package.json', '/daten/zugaenge.txt', '/webapp/server.ts', '/%2e%2e/daten/schluessel.json', '/app']) assert.equal((await a.rufe('GET', pfad)).status, 404, pfad);
  });
  it('bremst zu viele Aufrufe', async () => {
    const b = await a.browser('kim');
    const vorher = ANFRAGEN.sitzung; ANFRAGEN.sitzung = 3;
    try { const r = []; for (let i = 0; i < 5; i++) r.push((await b.roh({ wo: 'start' })).status); assert.deepEqual(r, [200, 200, 200, 429, 429]); } finally { ANFRAGEN.sitzung = vorher; }
  });
  it('meldet, wenn ein Konto fremde Aktenzeichen durchprobiert, und protokolliert das Lesen der Ämter [30]', async () => {
    const b = await a.browser('steuer');
    for (let i = 500; i < 521; i++) await b.app(`fr-${i}`);
    assert.ok(a.alarme.some((x) => x.includes('die ihm nicht gehören')));
    await b.app('an-013'); await b.app('an-013');
    assert.equal((await a.besitzer`select * from protokoll p join konten k on k.id = p.konto where k.kennung = 'steuer' and was = 'Gelesen' and vorgang = 'an-013'`).length >= 1, true);
  });
});
