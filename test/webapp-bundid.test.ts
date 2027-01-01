// Anmeldung und Nachweis über die nachgestellte BundID, und Versuche, daran vorbeizukommen.
import assert from 'node:assert/strict';
import { X509Certificate, createPrivateKey } from 'node:crypto';
import { after, before, test } from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { Bundid, angaben } from '../webapp/bundid.ts';
import { TESTPERSONEN, bundidAntwort, liesAnfrage, unterschreibe, type Anfrage } from '../webapp/testdienste.ts';
import { stelleAus } from '../webapp/zertifikat.ts';
import { aufbau, hindernis, type Aufbau } from './webapp-hilfe.ts';

const hier = 'http://localhost:1';
const idp = stelleAus('Prüfstelle');
const zugang = { art: 'test' as const, anmeldung: 'http://127.0.0.1:2/bundid', gegenueber: 'http://127.0.0.1:2/idp', zertifikat: idp.zertifikat, kennung: 'http://localhost:1/bundid/metadaten', name: 'Müller & Söhne', dienst: 'x', schluessel: stelleAus('Webapp') };
const [kim, , sascha, toni] = TESTPERSONEN as [typeof TESTPERSONEN[0], typeof TESTPERSONEN[0], typeof TESTPERSONEN[0], typeof TESTPERSONEN[0]];
const neu = async (zweck = 'anmelden'): Promise<{ b: Bundid; a: Anfrage }> => { const b = new Bundid(zugang); return { b, a: liesAnfrage(await b.beginne(hier, 'browser', { zweck, wo: 'start' }), zugang) }; };

test('Das selbst ausgestellte Zertifikat ist gültig und passt zum Schlüssel', () => {
  const c = new X509Certificate(idp.zertifikat);
  assert.ok(c.verify(c.publicKey) && c.checkPrivateKey(createPrivateKey(idp.privat)));
  assert.ok(Date.parse(c.validFrom) < Date.now() && Date.parse(c.validTo) > Date.now() + 2 * 365 * 864e5);
});

test('Die Anfrage ist unterschrieben, enthält die Erweiterung der BundID und fragt nur nach dem Nötigen', async () => {
  const url = await new Bundid(zugang).beginne(hier, 'b', { zweck: 'bf-003', wo: 'bf-003' });
  const a = liesAnfrage(url, zugang);
  assert.deepEqual([a.stufe, a.empfaenger, a.kennung], [4, `${hier}/bundid/antwort`, zugang.kennung]);
  assert.equal(a.namen.length, 3); assert.ok(!angaben('bf-003').includes('name') && !angaben('bf-003').includes('strasse'));
  const xml = inflateRawSync(Buffer.from(new URL(url).searchParams.get('SAMLRequest')!, 'base64')).toString();
  for (const x of ['xmlns:akdb="https://www.akdb.de/request/2018/09"', '<akdb:eID><akdb:Enabled>true</akdb:Enabled></akdb:eID>', 'RequiredAttribute="true"', 'Müller &amp; Söhne', 'ForceAuthn="true"', 'Comparison="minimum"']) assert.ok(xml.includes(x), x);
  assert.ok(!xml.includes('Elster'));
  assert.throws(() => liesAnfrage(url.replace(/SAMLRequest=.{6}/, 'SAMLRequest=AAAAAA'), zugang));
  assert.match(new Bundid(zugang).metadaten(hier), /AssertionConsumerService[^>]+Location="http:\/\/localhost:1\/bundid\/antwort"/);
  assert.ok(!new Bundid(zugang).metadaten(hier).includes('PRIVATE'));
});

test('[21] Nur eine richtig unterschriebene Antwort auf eine eigene, offene Anfrage zählt', async () => {
  const { b, a } = await neu();
  const fremd = stelleAus('Angreifer');
  const gut = bundidAntwort(a, kim, zugang, idp.privat);
  const roh = Buffer.from(bundidAntwort(a, kim, zugang, idp.privat, { offen: true }), 'base64').toString();
  const als64 = (t: string) => Buffer.from(t).toString('base64');
  const ohne = roh.replace(/<ds:Signature .*?<\/ds:Signature>/s, '');
  const boese = ohne.replace('>KIM<', '>EVA<').replace(/ID="_\w+" InResponseTo/, 'ID="_boese" InResponseTo');
  const falsche: Record<string, string> = {
    'andere Unterschrift': bundidAntwort(a, kim, zugang, fremd.privat),
    'gar keine': als64(ohne),
    'geänderter Inhalt': als64(roh.replace('TEST-kim', 'TEST-eva')),
    'höhere Stufe eingetragen': als64(roh.replace('Level-4', 'Level-9')),
    'echte Antwort in falsche eingepackt': als64(boese.replace('</samlp:Response>', `<samlp:Extensions>${roh}</samlp:Extensions></samlp:Response>`)),
    'fremde Angaben davor geschoben': als64(roh.replace('<saml:Assertion ', `${/<saml:Assertion .*<\/saml:Assertion>/s.exec(boese)![0]}<saml:Assertion `)),
    'andere Anfrage': bundidAntwort({ ...a, id: '_gibtesnicht' }, kim, zugang, idp.privat),
    'für eine andere Webapp': bundidAntwort({ ...a, kennung: 'http://anderswo' }, kim, zugang, idp.privat),
    'von einer anderen Stelle': bundidAntwort(a, kim, { ...zugang, gegenueber: 'http://anderswo' }, idp.privat),
    'abgelaufen': bundidAntwort(a, kim, { ...zugang }, idp.privat, { aendern: () => unterschreibe(ohne.replace(/NotOnOrAfter="[^"]+"/g, 'NotOnOrAfter="2020-01-01T00:00:00.000Z"'), / ID="(_\w+)"/.exec(ohne)![1]!, idp.privat) }),
    'mit SHA-1 unterschrieben': als64(unterschreibe(ohne, / ID="(_\w+)"/.exec(ohne)![1]!, idp.privat, 'sha1').replace('xmldsig-more#rsa-sha1', 'xmldsig-more#rsa-sha256')),
    'Entität im XML': als64(roh.replace('<samlp:Response', '<!DOCTYPE x [<!ENTITY a SYSTEM "file:///etc/passwd">]><samlp:Response')),
    'Kommentar im Kennzeichen': als64(roh.replace('TEST-kim', 'TEST<!-- -->-kim')),
    'leer': '', 'Unsinn': 'AAAA',
  };
  for (const [was, x] of Object.entries(falsche)) {
    const r = await b.pruefe(hier, x);
    // Ein Kommentar ändert an der Unterschrift nichts. Dann muss aber das ganze Kennzeichen ankommen, nicht nur der Teil davor.
    if (was === 'Kommentar im Kennzeichen' && 'marke' in r) { assert.fail('hätte die offene Anfrage verbraucht'); }
    assert.deepEqual(r, { fehler: 'ungueltig' }, was);
  }
  const r = await b.pruefe(hier, gut);
  assert.ok('marke' in r, 'die echte Antwort gilt danach immer noch');
  assert.deepEqual(await b.pruefe(hier, gut), { fehler: 'ungueltig' }, 'aber nur einmal');
  assert.equal(b.hole(r.marke, 'anderer Browser'), undefined);
  assert.equal(b.hole(r.marke, 'browser')!.wer.name, 'BEISPIEL');
  assert.equal(b.hole(r.marke, 'browser'), undefined, 'das Ergebnis gibt es nur einmal');
});

test('Auch eine Antwort zählt, in der nur die Angaben unterschrieben sind', async () => {
  const { b, a } = await neu();
  assert.ok('marke' in await b.pruefe(hier, bundidAntwort(a, kim, zugang, idp.privat, { nurAngaben: true })));
});

test('[21] Zu schwache Anmeldung und fehlende Angaben reichen nicht', async () => {
  for (const [zweck, p, soll] of [['anmelden', toni, 'stufe'], ['urkunde', sascha, 'stufe'], ['anmelden', { ...kim, kennzeichen: '' }, 'angaben'], ['anmelden', { ...kim, geboren: '1960' }, 'angaben']] as const) {
    const { b, a } = await neu(zweck);
    assert.deepEqual(await b.pruefe(hier, bundidAntwort(a, p, zugang, idp.privat)), { fehler: soll }, `${zweck} ${p.vorname}`);
  }
  const { b, a } = await neu();
  assert.ok('marke' in await b.pruefe(hier, bundidAntwort(a, sascha, zugang, idp.privat)), 'zum Anmelden reicht ELSTER');
});

test('BundID in der Webapp', { skip: hindernis }, async (t) => {
  let a!: Aufbau;
  before(async () => { a = await aufbau(); });
  after(async () => { await a.stoppe(); });
  const sitzung = (x: { kopf: Record<string, string | string[] | undefined> }) => [x.kopf['set-cookie'] ?? []].flat().find((c) => /^sitzung=[\w-]/.test(c))?.split(';')[0];
  const start = (c: string) => a.rufe('POST', '/app', { cookie: c, 'content-type': 'application/json' }, JSON.stringify({ wo: 'start', fuer: 'ich', felder: {}, sichtbar: true }));

  await t.test('Ein verbundenes Konto öffnet sich ohne Passwort', async () => {
    const { letzte } = await a.bundidWeg('', 'anmelden', 'start', 'Mina');
    assert.equal(letzte.kopf['location'], '/');
    assert.equal((await a.besitzer<{ kennung: string }[]>`select k.kennung from sitzungen s join konten k on k.id = s.konto`)[0]!.kennung, 'mina');
    assert.equal((await start(sitzung(letzte)!)).status, 200);
  });

  await t.test('[21] Die eigene Anmeldung lässt sich niemandem unterschieben', async () => {
    const angreifer = await a.bundidWeg('', 'anmelden', 'start', 'Abbrechen');
    assert.match(angreifer.letzte.text, /Abgebrochen/);
    const s = await a.formular('/bundid', { zweck: 'anmelden', wo: 'start' });
    const anfrage = liesAnfrage(a.ziel(s), a.dienste.bundid);
    assert.ok(anfrage.id);
    const { rein, letzte } = await a.bundidWeg('', 'anmelden', 'start', 'Kim');
    assert.equal(letzte.status, 303);
    for (const cookie of ['', 'bundid=AAAA', String(s.kopf['set-cookie']).split(';')[0]!]) { const r = await a.rufe('GET', a.ziel(rein), cookie ? { cookie } : {}); assert.equal(r.status, 400); assert.equal(sitzung(r), undefined); }
    assert.equal((await a.formular('/bundid', { zweck: 'anmelden', wo: 'start' }, { origin: 'https://boese.example' })).status, 403, 'auch anfangen kann nur die eigene Seite');
  });

  await t.test('Wer neu ist, bekommt ein Konto, und beim nächsten Mal dasselbe', async () => {
    const c = sitzung((await a.bundidWeg('', 'anmelden', 'start', 'Robin')).letzte)!;
    assert.match((await start(c)).text, /Robin/);
    assert.match((await a.rufe('GET', '/', { cookie: c })).text, /Angemeldet als Robin Neuland/);
    await a.bundidWeg('', 'anmelden', 'start', 'Robin');
    const k = await a.besitzer<{ id: number; passwort: string | null; rolle: string | null; geboren: string; anschrift: string }[]>`select k.id, k.passwort, k.rolle, i.geboren, i.anschrift from konten k join inhaber i on i.id = k.inhaber where k.name = 'Robin Neuland'`;
    assert.deepEqual([k.length, k[0]!.passwort, k[0]!.rolle, k[0]!.geboren, k[0]!.anschrift], [1, null, null, '2. November 1999', 'Seeweg 1, 12399 Nachbarstadt']);
    assert.equal((await a.rufe('GET', '/passwort', { cookie: c })).kopf['location'], '/#konto');
    assert.equal((await a.formular('/passwort', { alt: '', neu: 'vier lange bunte Woerter', neu2: 'vier lange bunte Woerter' }, { cookie: c })).status, 422, 'ohne Passwort lässt sich auch keins setzen');
    const [x] = await a.besitzer<{ kennung: string }[]>`select kennung from konten where id = ${k[0]!.id}`;
    assert.equal((await a.formular('/anmelden', { kennung: x!.kennung, passwort: '' })).status, 401);
  });

  await t.test('[21] Ein vorhandenes Konto wird nicht übernommen, es muss zuerst verbunden werden', async () => {
    await a.besitzer`delete from bundid_konten where konto = (select id from konten where kennung = 'mina')`;
    const r = (await a.bundidWeg('', 'anmelden', 'start', 'Mina')).letzte;
    assert.equal(r.status, 403); assert.match(r.text, /gibt es hier schon ein Konto/); assert.equal(sitzung(r), undefined);
    const mina = await a.browser('mina');
    assert.match((await mina.weiseAus('verbinden', 'konto', 'Sascha')).letzte.text, /gehört nicht zu diesem Konto/);
    assert.match((await mina.weiseAus('bf-003', 'bf-003', 'Mina')).letzte.text, /noch nicht mit der BundID verbunden/);
    assert.equal((await mina.weiseAus('verbinden', 'konto', 'Mina')).letzte.kopf['location'], '/#konto');
    assert.equal((await a.bundidWeg('', 'anmelden', 'start', 'Mina')).letzte.status, 303);
  });

  await t.test('[21] Für die Urkunde zählt nur der eigene Ausweis, und nur für diesen Zweck', async () => {
    const mina = await a.browser('mina');
    const form = async () => /id="leistung"/.test((await mina.app('antrag-urkunde-0')).inhalt);
    await mina.app('antrag-urkunde-0', { was: 'a-start', wert: 'urkunde' }); await mina.app('antrag-urkunde-0', { was: 'a-ja' }, { ausweis: 'urkunde' });
    assert.ok(!await form(), 'den nachgestellten Klick aus dem Beispiel gibt es hier nicht');
    assert.match((await mina.weiseAus('urkunde', 'antrag-urkunde-0', 'Kim')).letzte.text, /gehört nicht zu diesem Konto/);
    await mina.weiseAus('bf-003', 'bf-003', 'Mina');
    assert.ok(!await form());
    assert.equal((await mina.weiseAus('urkunde', 'antrag-urkunde-0', 'Mina')).letzte.kopf['location'], '/#antrag-urkunde-0');
    assert.ok(await form());
  });

  await t.test('Bei einer Befragung der Stadt machen nur Menschen von dort mit', async () => {
    const c = sitzung((await a.bundidWeg('', 'anmelden', 'start', 'Robin')).letzte)!;
    const [b] = await a.besitzer<{ id: string }[]>`select id from befragungen where ebene = 'stadt' limit 1`;
    assert.match((await a.bundidWeg(c, b!.id, b!.id, 'Robin')).letzte.text, /im Gebiet der Befragung wohnen/);
  });

  await t.test('[21] Die Verwaltung kommt so nicht hinein, und der Server legt sie so auch nicht an', async () => {
    const buero = await a.browser('buero');
    assert.equal((await buero.weiseAus('verbinden', 'konto', 'Kim').catch(() => undefined))?.letzte.status ?? 303, 303);
    assert.equal((await a.besitzer`select from bundid_konten b join konten k on k.id = b.konto where k.rolle is not null`).length, 0);
    await assert.rejects(a.db.tor`insert into bundid_konten values (${Buffer.alloc(32)}, 1)`, { code: '42501' });
    await assert.rejects(a.db.tor`insert into konten (kennung, name, rolle) values ('x1', 'x', 'buero')`, { code: '42501' });
    await assert.rejects(a.db.app`select from bundid_konten`, { code: '42501' });
    await assert.rejects(a.db.tor`select bundid_verbinden(${Buffer.alloc(32)}, ${Buffer.alloc(32)})`);
  });

  await t.test('Unbrauchbares wird abgelehnt', async () => {
    for (const f of [{ zweck: 'x', wo: 'start' }, { zweck: 'anmelden', wo: '//boese.example' }, { zweck: 'anmelden', wo: '"><script>' }]) assert.equal((await a.formular('/bundid', f)).status, 400);
    assert.equal((await a.formular('/bundid', { zweck: 'urkunde', wo: 'start' })).kopf['location'], '/');
    assert.equal((await a.formular('/bundid/antwort', { SAMLResponse: 'A'.repeat(250_000) })).status, 413);
    assert.equal((await a.formular('/bundid/antwort', { SAMLResponse: 'AAAA' })).status, 403);
    assert.equal((await a.rufe('GET', '/bundid/metadaten')).status, 200);
  });
});
