// Sicherungen und Protokoll: lässt sich wirklich etwas zurückholen, und fällt Manipulation auf?
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { leseEinstellungen } from '../webapp/einstellungen.ts';
import { Protokoll, pruefeKette } from '../webapp/protokoll.ts';
import { PRIVAT, behalte, entschluessle, privaterSchluessel, schluessel, sichere, sichereTaeglich, sicherungen, verschluessle } from '../webapp/sicherung.ts';
import { stelleAus } from '../webapp/zertifikat.ts';
import { stelleWiederHer } from '../webapp/wiederherstellen.ts';
import { aufbau, hindernis, type Aufbau } from './webapp-hilfe.ts';

const ordner = mkdtempSync(join(tmpdir(), 'mein-staat-sicherung-'));
after(() => rmSync(ordner, { recursive: true, force: true }));

test('[28] Eine Sicherung öffnet nur der private Schlüssel, und jede Änderung daran fällt auf', async () => {
  const [o, fremd] = ['eigen', 'fremd'].map((x) => { const d = join(ordner, x); mkdirSync(d); return d; }) as [string, string];
  const inhalt = 'Geheimer Antrag von Kim Beispiel '.repeat(9_000); // mehr als ein Block beim Lesen
  const [klar, zu, auf] = ['klar', 'zu', 'auf'].map((x) => join(o, x)) as [string, string, string];
  writeFileSync(klar, inhalt);
  await verschluessle(klar, zu, schluessel(o)); schluessel(fremd);
  assert.ok(!readFileSync(zu).includes('Geheimer'));
  await entschluessle(zu, auf, privaterSchluessel(join(o, PRIVAT)));
  assert.equal(readFileSync(auf, 'utf8'), inhalt);
  await assert.rejects(entschluessle(zu, auf, privaterSchluessel(join(fremd, PRIVAT))), /lässt sich nicht öffnen/);
  assert.ok(!existsSync(auf), 'von einer falschen Datei bleibt nichts liegen');
  const roh = readFileSync(zu);
  for (const stelle of [30, 60, 5_000, roh.length - 1]) { const x = Buffer.from(roh); x[stelle]! ^= 1; writeFileSync(zu, x); await assert.rejects(entschluessle(zu, auf, privaterSchluessel(join(o, PRIVAT))), /lässt sich nicht öffnen/, `Stelle ${stelle}`); }
  writeFileSync(zu, roh.subarray(0, 40)); await assert.rejects(entschluessle(zu, auf, privaterSchluessel(join(o, PRIVAT))), /keine Sicherung/);
});

test('Aufgehoben werden sieben Tage, vier Wochen und zwölf Monate', () => {
  const namen = Array.from({ length: 800 }, (_, i) => `mein-staat-${new Date(Date.UTC(2027, 0, 1 + i, 3)).toISOString().slice(0, 19).replaceAll(':', '-')}.sicherung`);
  let da: string[] = [];
  for (const n of namen) { const b = behalte([...da, n]); da = [...da, n].filter((x) => b.has(x)); } // wie im Betrieb: jeden Tag eine neue, dann aufräumen
  assert.deepEqual(da.slice(-7), namen.slice(-7));
  assert.equal(new Set(da.map((x) => x.slice(11, 18))).size, 12, 'aus zwölf Monaten ist etwas da');
  assert.ok(da.length >= 18 && da.length <= 23, String(da.length));
});

test('Einstellungen: Tippfehler und falsche Pfade fallen beim Start auf', () => {
  const d = join(ordner, 'einst'); mkdirSync(d);
  const schreibe = (t: string) => writeFileSync(join(d, 'einstellungen.json'), t);
  assert.deepEqual(leseEinstellungen(d).sicherungen, []);
  schreibe('{"sicherung": ["/x"]}'); assert.throws(() => leseEinstellungen(d), /„sicherung“/);
  schreibe('{"sicherungen": ["x/y"]}'); assert.throws(() => leseEinstellungen(d), /„sicherungen“/);
  schreibe('{"protokoll": "E:\\x"}'); assert.throws(() => leseEinstellungen(d), /Backslash/);
  schreibe(`\uFEFF${JSON.stringify({ protokoll: d })}`); assert.equal(leseEinstellungen(d).protokoll, d); // der Editor von Windows setzt ein BOM davor
});

test('Die Vorlage für echte Anbieter ist gültig, unverschlüsselte Adressen sind es nicht', () => {
  const d = join(ordner, 'anbieter'); mkdirSync(d);
  const vorlage = JSON.parse(readFileSync(join(import.meta.dirname, '../betrieb/einstellungen.beispiel.json'), 'utf8')) as Record<string, Record<string, unknown>>;
  const mit = (x: Record<string, unknown>) => { writeFileSync(join(d, 'einstellungen.json'), JSON.stringify(x)); return leseEinstellungen(d); };
  const zertifikat = join(d, 'bundid.txt'); writeFileSync(zertifikat, stelleAus('Prüfstelle').zertifikat);
  const bundid = { ...vorlage['bundid'], zertifikat }; const { zahlung, video } = vorlage as { zahlung: Record<string, unknown>; video: Record<string, unknown> };
  const e = mit({ bundid, zahlung, video });
  assert.deepEqual([e.bundid?.art, e.zahlung?.art, e.video?.art], ['echt', 'echt', 'echt']);
  assert.equal(e.bundid!.schluessel.zertifikat, mit({ bundid }).bundid!.schluessel.zertifikat); // der eigene Schlüssel bleibt derselbe
  for (const [name, x] of Object.entries({
    'bundid.anmeldung': { bundid: { ...bundid, anmeldung: 'http://a.example' } }, 'bundid.zertifikat': { bundid: { ...bundid, zertifikat: join(d, 'einstellungen.json') } },
    'zahlung.adresse': { zahlung: { ...zahlung, adresse: 'http://a.example' } }, 'zahlung.seiten': { zahlung: { ...zahlung, seiten: [] } }, 'zahlung.iban': { zahlung: { ...zahlung, iban: 'x' } },
    'video.token': { video: { ...video, token: 'https://a:b@c.example' } }, 'video.passwort': { video: { ...video, passwort: '' } },
  })) assert.throws(() => mit(x), new RegExp(`„${name}“`), name);
});

test('Sicherungen und Protokoll mit echter Datenbank', { skip: hindernis }, async (t) => {
  let a!: Aufbau;
  before(async () => { a = await aufbau(); });
  after(async () => { await a.stoppe(); });
  const protokolle = (): string => join(a.ordner, 'protokoll');
  const starteProtokoll = async (): Promise<{ p: Protokoll; alarme: string[] }> => { const alarme: string[] = []; const p = new Protokoll(protokolle(), a.db.waechter, (x) => alarme.push(x)); await p.starte(); return { p, alarme }; };

  await t.test('[31] Das Protokoll liegt auch außerhalb der Datenbank, und jede Änderung daran löst Alarm aus', async () => {
    let { p, alarme } = await starteProtokoll();
    await a.browser('mina'); await a.browser('buero');
    await p.hole();
    p.alarm('Probealarm'); await p.stoppe();
    const { eintraege, bruch } = pruefeKette(protokolle());
    assert.equal(bruch, undefined);
    assert.ok(eintraege.some((e) => e.konto && e.nr) && eintraege.some((e) => e.was === 'ALARM: Probealarm'));
    assert.deepEqual(alarme, ['Probealarm']);
    ({ p, alarme } = await starteProtokoll()); await p.stoppe();
    assert.deepEqual(alarme, [], 'unverändert gibt es keinen Alarm');

    const datei = join(protokolle(), readdirSync(protokolle())[0]!);
    const gut = readFileSync(datei, 'utf8');
    // Nach einem Stromausfall ist die letzte Zeile halb: kein Alarm, und sie kommt aus der Datenbank zurück.
    await a.db.app`insert into protokoll (was) values ('Probe')`;
    ({ p } = await starteProtokoll()); await p.stoppe();
    writeFileSync(datei, readFileSync(datei, 'utf8').slice(0, -9));
    ({ p, alarme } = await starteProtokoll()); await p.stoppe();
    assert.deepEqual(alarme, []); assert.equal(pruefeKette(protokolle()).eintraege.at(-1)!.was, 'Probe');

    const zeilen = gut.split('\n');
    for (const schlecht of [gut.replace(/"konto":\d+/, '"konto":99'), [...zeilen.slice(0, 1), ...zeilen.slice(2)].join('\n')]) {
      writeFileSync(datei, schlecht);
      ({ p, alarme } = await starteProtokoll()); await p.stoppe();
      assert.match(alarme.join(), /Protokoll wurde verändert/);
    }
    rmSync(protokolle(), { recursive: true });
    ({ p } = await starteProtokoll()); await p.stoppe();
    await a.besitzer`update protokoll set konto = 99 where nr = (select min(nr) from protokoll where konto is not null)`;
    ({ p, alarme } = await starteProtokoll()); await p.stoppe();
    assert.match(alarme.join(), /fehlen 1 Einträge/);
  });

  await t.test('[31] Zählt die Datenbank von vorn, gibt es Alarm, und Neues wird trotzdem mitgeschrieben', async () => {
    await a.besitzer`truncate protokoll restart identity`;
    await a.db.app`insert into protokoll (was) values ('Nach dem Löschen')`;
    let { p, alarme } = await starteProtokoll(); await p.stoppe();
    assert.match(alarme.join(), /fehlen/);
    assert.equal(pruefeKette(protokolle()).eintraege.at(-1)!.was, 'Nach dem Löschen');
    ({ p, alarme } = await starteProtokoll()); await p.stoppe();
    assert.deepEqual(alarme, []);
  });

  await t.test('[31] Ist der Ort nicht erreichbar, gibt es Alarm, und später fehlt nichts', async () => {
    const weg = join(a.ordner, 'weg'); writeFileSync(weg, ''); // eine Datei, wo ein Ordner sein soll
    const alarme: string[] = [];
    const p = new Protokoll(join(weg, 'x'), a.db.waechter, (x) => alarme.push(x));
    await p.starte(); await p.hole();
    assert.equal(alarme.length, 1);
    rmSync(weg); await p.stoppe();
    assert.deepEqual(pruefeKette(join(weg, 'x')).eintraege.map((e) => e.was.slice(0, 20)), ['ALARM: Das Protokoll', 'Nach dem Löschen']);
  });

  await t.test('[31] Der Wächter darf nur das Protokoll lesen', async () => {
    for (const q of ['select from konten', 'select from vorgaenge', 'select from sitzungen', "insert into protokoll (was) values ('x')", 'delete from protokoll']) await assert.rejects(a.db.waechter.unsafe(q), { code: '42501' }, q);
  });

  await t.test('[28] Gesichert, verschlüsselt, zurückgeholt: Die Daten sind wieder da, alte Anmeldungen nicht', async () => {
    const kim = await a.browser('kim');
    const [{ n: vorher } = { n: 0 }] = await a.besitzer<{ n: number }[]>`select count(*)::int as n from vorgaenge`;
    const zweiter = join(a.ordner, 'zweiter ort ü');
    const gestoert = join(a.ordner, 'gestoert'); writeFileSync(gestoert, '');
    const { datei, fehlt } = await sichere(a.zugang, a.ordner, [join(a.ordner, 'sicherungen'), gestoert, zweiter], schluessel(a.ordner));
    assert.deepEqual(fehlt, [gestoert], 'ein gestörter Ort hält die anderen nicht auf');
    assert.deepEqual([sicherungen(zweiter), sicherungen(join(a.ordner, 'sicherungen'))], [[datei], [datei]]);
    for (const x of readdirSync(a.ordner)) assert.ok(!/\.(tmp|neu|teil)$/.test(x), `liegen geblieben: ${x}`);
    assert.equal((await a.besitzer`select from pg_database where datname = 'mein_staat_probe'`).length, 0);

    const { p } = await starteProtokoll(); await p.stoppe();
    // Der Ernstfall: Alle Vorgänge sind weg. Mit dem Umbenennen enden auch die Verbindungen des Servers.
    await a.besitzer`truncate vorgaenge cascade`;
    await a.db.schliesse(); await a.besitzer.end();
    await stelleWiederHer(a.zugang, a.ordner, protokolle(), join(zweiter, datei), join(a.ordner, PRIVAT));
    const { oeffne, verbinde } = await import('../webapp/datenbank.ts');
    const b = verbinde(a.zugang, 'besitzer', 'mein_staat', 1);
    a.db = await oeffne(a.zugang); a.besitzer = b;
    assert.equal((await b<{ n: number }[]>`select count(*)::int as n from vorgaenge`)[0]!.n, vorher);
    assert.equal((await b`select from sitzungen`).length, 0, 'niemand bleibt aus der Zeit der Sicherung angemeldet');
    assert.ok(kim.keks());
    await assert.rejects(a.db.app`select from konten`, { code: '42501' }, 'die Rechte gelten auch danach');
    assert.equal((await a.db.app`select from vorgaenge`).length, 0, 'und die Zugriffsregeln');
    await a.db.app`insert into protokoll (was) values ('Danach')`;
    const { p: q, alarme } = await starteProtokoll(); await q.stoppe();
    assert.deepEqual(alarme, [], 'eine Wiederherstellung ist kein Angriff');
    const was = pruefeKette(protokolle()).eintraege.map((e) => e.was);
    assert.equal(was.at(-1), 'Danach'); assert.match(was.at(-3)!, /^Sicherung mein-staat-/);
  });

  await t.test('Täglich heißt: höchstens eine am Tag, und ein Fehler löst Alarm aus', async () => {
    const gemeldet: string[] = []; const alarme: string[] = [];
    rmSync(join(a.ordner, 'sicherungen'), { recursive: true });
    for (let i = 0; i < 2; i++) { const s = sichereTaeglich(a.zugang, a.ordner, [], (x) => gemeldet.push(x), (x) => alarme.push(x)); await s.jetzt; s.stoppe(); }
    assert.equal(gemeldet.length, 1); assert.equal(alarme.length, 0);
    rmSync(join(a.ordner, 'sicherungen'), { recursive: true });
    const s = sichereTaeglich({ ...a.zugang, besitzer: 'falsch' }, a.ordner, [], () => {}, (x) => alarme.push(x)); await s.jetzt; s.stoppe();
    assert.match(alarme.join(), /gescheitert/);
  });
});
