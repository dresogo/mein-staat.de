// Zahlungen über den nachgestellten Bezahldienst, und Versuche, ohne Geld weiterzukommen.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { Dienstfehler, hole } from '../webapp/holen.ts';
import { Zahlungen } from '../webapp/zahlung.ts';
import { aufbau, hindernis, type Antwort, type Aufbau } from './webapp-hilfe.ts';

test('[25] Aufrufe an Dienste folgen keiner Umleitung und lesen nicht endlos', async () => {
  let innen = 0;
  const s = createServer((a, r) => {
    if (a.url === '/innen') { innen++; r.end('{}'); } else if (a.url === '/um') r.writeHead(302, { location: '/innen' }).end();
    else if (a.url === '/lang') r.end(`"${'x'.repeat(200_000)}"`); else if (a.url === '/html') r.end('<html>'); else if (a.url === '/503') r.writeHead(503).end(); else r.end('{"a":1}');
  });
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
  const wo = `http://127.0.0.1:${(s.address() as { port: number }).port}`;
  assert.deepEqual(await hole(`${wo}/gut`), { a: 1 });
  for (const x of ['/um', '/lang', '/html', '/503']) await assert.rejects(hole(wo + x), Dienstfehler, x);
  assert.equal(innen, 0);
  s.close(); s.closeAllConnections();
});

test('Bezahlen in der Webapp', { skip: hindernis }, async (t) => {
  let a!: Aufbau;
  before(async () => { a = await aufbau(); });
  after(async () => { await a.stoppe(); });
  const stand = async (v: string) => (await a.besitzer<{ stand: string }[]>`select stand from vorgaenge where id = ${v}`)[0]!.stand;
  const zahlungen = (v: string) => a.besitzer<{ stand: string; betrag: number; nummer: string; verbucht: boolean }[]>`select stand, betrag, nummer, verbucht from zahlungen where vorgang = ${v} order by id`;
  const geh = (c: string, v: string): Promise<Antwort> => a.formular('/bezahlen', { vorgang: v }, { cookie: c });
  /** Auf der Seite des Bezahldienstes einen Knopf drücken. */
  const druecke = (seite: string, ergebnis: string) => fetch(seite, { method: 'POST', redirect: 'manual', headers: { origin: new URL(seite).origin, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ergebnis }) });
  let toni!: Awaited<ReturnType<Aufbau['browser']>>; let seite = '';

  await t.test('Vor der Zustimmung des Amtes gibt es nichts zu bezahlen', async () => {
    toni = await a.browser('toni');
    const r = await geh(toni.keks(), 'an-014');
    assert.equal(r.status, 303); assert.equal((await zahlungen('an-014')).length, 0);
    await (await a.browser('standesamt')).app('an-014', { was: 'l-annehmen' });
    assert.equal(await stand('an-014'), 'zahlung');
    const s = (await toni.app('an-014')).inhalt;
    assert.ok(s.includes('action="/bezahlen"') && s.includes('Es fließt kein Geld') && !s.includes('l-zahlen'));
  });

  await t.test('[20] Niemand kann die eigene Zahlung selbst bestätigen', async () => {
    await toni.app('an-014', { was: 'l-zahlen' });
    assert.equal(await stand('an-014'), 'zahlung');
    await assert.rejects(a.db.app.begin(async (sql) => { await sql`select set_config('app.inhaber', 'p4', true)`; await sql`insert into zahlungen (vorgang, inhaber, betrag, anfrage) values ('an-014', 'p4', 1, 'x')`; }), /permission denied/);
    await assert.rejects(a.besitzer`update vorgaenge set stand = 'arbeit' where id = 'an-014'`, /nicht bezahlt/);
    await assert.rejects(a.besitzer`update vorgaenge set daten = jsonb_set(daten, '{gebuehr}', '1') where id = 'an-014'`, /nicht erlaubt/);
  });

  await t.test('[19] Fremde Zahlungen sieht und beginnt niemand', async () => {
    const mina = await a.browser('mina'); const amt = await a.browser('standesamt');
    for (const c of [mina.keks(), amt.keks(), '']) assert.equal((await geh(c, 'an-014')).status, 303);
    assert.equal((await a.rufe('POST', '/bezahlen', { cookie: toni.keks(), origin: 'http://boese.example', 'content-type': 'application/x-www-form-urlencoded' }, 'vorgang=an-014')).status, 403);
    for (const v of ['', "an-014' or 1=1", 'vf-012']) assert.equal((await geh(toni.keks(), v)).status, 400);
    assert.equal((await zahlungen('an-014')).length, 0);
  });

  await t.test('Der Weg zum Bezahldienst nennt weder Namen noch Leistung', async () => {
    const r = await geh(toni.keks(), 'an-014');
    assert.equal(r.status, 200); seite = a.ziel(r);
    assert.equal(new URL(seite).origin, new URL(a.dienste.zahlung.adresse).origin);
    const z = [...a.dienste.zahlungen.values()].at(-1)!;
    assert.ok(!/toni|beispiel|urkunde/i.test(JSON.stringify(z.anfrage)), JSON.stringify(z.anfrage));
    const html = await (await fetch(seite)).text();
    assert.ok(/nachgestellt/i.test(html) && !/<input(?![^>]*hidden)/.test(html));
    assert.equal(Math.round(z.betrag * 100), (await zahlungen('an-014'))[0]!.betrag);
  });

  await t.test('[20] Zurückkommen allein zählt nicht als Zahlung, und niemand zahlt doppelt', async () => {
    const r = await a.rufe('GET', '/zurueck?v=an-014&status=PAYED', { cookie: toni.keks(), 'sec-fetch-site': 'cross-site' });
    assert.equal(a.ziel(r), '/#an-014');
    assert.equal(a.ziel(await a.rufe('GET', '/zurueck?v=//boese.example')), '/');
    await a.besitzer`update zahlungen set geprueft = null`;
    const s = (await toni.app('an-014')).inhalt;
    assert.ok(s.includes('noch nicht bestätigt')); assert.equal(await stand('an-014'), 'zahlung');
    assert.ok((await Promise.all([1, 2, 3].map(() => geh(toni.keks(), 'an-014')))).every((x) => a.ziel(x) === seite));
    assert.equal((await zahlungen('an-014')).length, 1);
  });

  await t.test('Nach einem Abbruch beginnt eine neue Zahlung', async () => {
    await druecke(seite, 'abgebrochen'); await a.besitzer`update zahlungen set geprueft = null`;
    assert.ok((await toni.app('an-014')).inhalt.includes('Sie haben die Zahlung abgebrochen'));
    const neu = a.ziel(await geh(toni.keks(), 'an-014'));
    assert.notEqual(neu, seite); seite = neu;
    assert.deepEqual((await zahlungen('an-014')).map((x) => x.stand), ['abgebrochen', 'offen']);
  });

  await t.test('Ein ausgefallener Bezahldienst hält niemanden auf', async () => {
    const echt = a.dienste.zahlung.adresse; a.dienste.zahlung.adresse = 'http://127.0.0.1:9';
    await a.besitzer`update zahlungen set geprueft = null where stand = 'offen'`;
    assert.ok((await toni.app('an-014')).inhalt.includes('Weiter bezahlen'));
    await a.besitzer`update zahlungen set stand = 'gescheitert' where stand = 'offen'`;
    const r = await geh(toni.keks(), 'an-014');
    assert.equal(r.status, 502); assert.ok(r.text.includes('nichts abgebucht'));
    a.dienste.zahlung.adresse = echt;
    seite = a.ziel(await geh(toni.keks(), 'an-014')); assert.ok(seite);
  });

  await t.test('Wer das Fenster nach dem Bezahlen schließt, bekommt trotzdem die Urkunde', async () => {
    await druecke(seite, 'bezahlt'); await a.besitzer`update zahlungen set geprueft = null`;
    await new Zahlungen(a.dienste.zahlung, a.db, () => {}).alle();
    assert.equal(await stand('an-014'), 'arbeit');
    const z = (await zahlungen('an-014')).at(-1)!; assert.ok(z.verbucht && z.stand === 'bezahlt');
    assert.ok((await toni.app('an-014')).inhalt.includes('vom nachgestellten Bezahldienst bestätigt'));
    assert.equal((await a.besitzer`select * from protokoll where was = 'Zahlung bestätigt' and vorgang = 'an-014'`).length, 1);
    assert.equal((await geh(toni.keks(), 'an-014')).status, 303);
  });

  await t.test('[20] Eine zu kleine oder vertauschte Zahlung wird nicht verbucht und löst Alarm aus', async () => {
    const buero = await a.browser('buero'); const sascha = await a.browser('sascha');
    await buero.app('an-011', { was: 'l-annehmen' });
    assert.equal(await stand('an-011'), 'zahlung');
    await druecke(a.ziel(await geh(sascha.keks(), 'an-011')), 'bezahlt');
    const z = [...a.dienste.zahlungen.values()].at(-1)!; const gut = z.anfrage as Record<string, unknown>;
    for (const falsch of [{ ...gut, grossAmount: 0.01 }, { ...gut, requestId: 'andere' }]) {
      z.anfrage = falsch; await a.besitzer`update zahlungen set geprueft = null`; const vorher = a.alarme.length;
      await sascha.app('an-011');
      assert.equal(await stand('an-011'), 'zahlung'); assert.equal(a.alarme.length, vorher + 1);
    }
    z.anfrage = gut; await a.besitzer`update zahlungen set geprueft = null`; await sascha.app('an-011');
    assert.notEqual(await stand('an-011'), 'zahlung');
  });
});
