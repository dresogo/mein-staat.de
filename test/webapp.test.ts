import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { ROLLEN, type Amtsrolle } from '../beispiel/src/konten.ts';
import { als } from '../webapp/datenbank.ts';
import { ANLAGEN } from '../beispiel/src/zuschuss.ts';
import { NICHT_GEFUNDEN, PDF, aufbau, hindernis, type Aufbau } from './webapp-hilfe.ts';

describe('Webapp mit Datenbank', { skip: hindernis ?? false }, () => {
  let a: Aufbau;
  before(async () => { a = await aufbau(); });
  after(async () => { await a.stoppe(); });

  /* ---------- Rechte ---------- */
  // Wem gehört was? Jeder andere bekommt dieselbe Meldung wie bei einem Vorgang, den es nicht gibt.
  const SEHEN: Record<string, string[]> = {
    kim: ['fr-040', 'fr-041', 'mm-017'], mina: ['fr-043', 'mm-016', 'mm-019', 'an-012', 'an-013'], sascha: ['fr-042', 'mm-018', 'mm-020', 'an-011', 'an-015'], toni: ['an-014'],
    buero: ['fr-040', 'fr-041', 'fr-042', 'fr-043', 'an-011', 'an-015'], foerderung: ['vf-011', 'vf-012', 'vf-013', 'vf-014'], leitung: ['vf-011', 'vf-012', 'vf-013', 'vf-014'], kasse: ['vf-011', 'vf-014'],
    tiefbau: ['mm-018', 'mm-019'], bauhof: ['mm-020', 'an-012'], gruen: ['mm-016'], stadtwerke: ['mm-017'], steuer: ['an-013'], standesamt: ['an-014'], beteiligung: [], betreuung: [],
  };
  const OEFFENTLICH = ['mm-016', 'mm-017', 'mm-018']; // davon sehen alle Bürger die geprüfte Fassung
  it('zeigt jedem Konto genau seine Vorgänge, in Seite, Datenbank und Menü [19]', async () => {
    const alle = (await a.besitzer<{ id: string }[]>`select id from vorgaenge order by id`).map((x) => x.id);
    assert.deepEqual([...new Set(Object.values(SEHEN).flat())].sort(), alle);
    const nichts = (await (await a.browser('kim')).app('fr-999')).inhalt;
    assert.ok(nichts.includes(NICHT_GEFUNDEN));
    for (const [kennung, eigene] of Object.entries(SEHEN)) {
      const b = await a.browser(kennung);
      const buerger = !(kennung in ROLLEN);
      for (const id of alle) {
        const { inhalt } = await b.app(id, undefined, {}, { sichtbar: false });
        if (eigene.includes(id)) assert.ok(!inhalt.includes(NICHT_GEFUNDEN), `${kennung} sieht ${id} nicht`);
        else if (buerger && OEFFENTLICH.includes(id)) { assert.ok(!/Musterkind|Umzugskiste|Kim Beispiel(?! )/.test(inhalt.replaceAll(kennung === 'kim' ? 'Kim Beispiel' : '', '')), `${kennung} sieht Namen in ${id}`); }
        else assert.equal(inhalt, nichts, `${kennung} erfährt etwas über ${id}`);
      }
      // Dasselbe ohne jede Bedingung in der Abfrage: Die Datenbank selbst gibt nicht mehr heraus.
      const [k] = await a.besitzer<{ inhaber: string | null; rolle: Amtsrolle | null }[]>`select inhaber, rolle from konten where kennung = ${kennung}`;
      const zeilen = await als(a.db.app, k!.rolle ? { inhaber: [], rolle: k!.rolle } : { inhaber: [k!.inhaber!] }, false, (sql) => sql<{ id: string }[]>`select id from vorgaenge order by id`);
      assert.deepEqual(zeilen.map((x) => x.id), [...eigene].sort(), kennung);
    }
    assert.equal((await a.db.app`select * from vorgaenge`).length, 0, 'ohne Konto gibt es keine Zeile');
  });
  it('lässt niemanden an fremden Vorgängen handeln [20]', async () => {
    const stand = () => a.besitzer`select id, stand, daten from vorgaenge order by id`;
    const vorher = JSON.stringify(await stand());
    const TATEN = ['schreiben', 'auskunft', 'buchen', 'absagen', 'erledigen', 'notieren', 'warten', 'hereinlassen', 'festhalten', 'fragen', 'antworten', 'vorschlagen', 'zurueckgeben', 'freigeben', 'auszahlen', 'nachweisen', 'abschliessen',
      'm-freigeben', 'm-fragen', 'm-antworten', 'm-berichten', 'm-beheben', 'm-weitergeben', 'm-ablehnen', 'm-widersprechen', 'm-zusammenlegen', 'l-fragen', 'l-antworten', 'l-ablehnen', 'l-annehmen', 'l-zahlen', 'l-erledigen', 'l-zurueckziehen'];
    const felder = Object.fromEntries(['nachricht', 'auskunft', 'notiz', 'ergebnis', 'absage', 'frage', 'antwort', 'hinweis', 'begruendung', 'bericht', 'm-frei-ort', 'm-frei-text', 'm-frage', 'm-nachricht', 'm-bericht', 'm-grund', 'k-frage', 'k-grund', 'k-was', 'k-ort', 'l-antwort'].map((x) => [x, 'Angriff']).concat([['bewilligt', '1,00'], ['ausgaben', '1,00'], ['m-stelle', 'Bauhof'], ['m-original', 'mm-018']]));
    const fremd: Record<string, string[]> = { mina: ['fr-041', 'mm-018', 'an-011', 'vf-012'], buero: ['vf-012', 'mm-019', 'an-013'], kasse: ['vf-012', 'vf-013', 'fr-042'], tiefbau: ['mm-020', 'mm-017', 'an-012'], betreuung: ['fr-041', 'vf-014', 'mm-019'], beteiligung: ['fr-041', 'an-014'], steuer: ['an-014'], bauhof: ['an-013', 'mm-019'] };
    for (const [kennung, ziele] of Object.entries(fremd)) {
      const b = await a.browser(kennung);
      for (const id of ziele) for (const was of TATEN) assert.equal((await b.app(id, { was }, felder)).melde, undefined, `${kennung} ${was} ${id}`);
    }
    assert.equal(JSON.stringify(await stand()), vorher);
  });
  it('nimmt fremde Vereine nicht an [20]', async () => {
    const mina = await a.browser('mina');
    const antrag = { zweck: 'Fest', beschreibung: 'x', beginn: '2099-06-01', ende: '2099-06-02', kosten: '100', betrag: '50' };
    const r = await mina.app('neu', { formular: 'antrag' }, antrag, { fuer: 'verein' });
    assert.equal((await mina.haenge('neu', 'Kostenplan', 'x.pdf', PDF, 'verein')).status, 403);
    assert.equal(r.fuer, 'ich'); assert.equal(r.gehe, undefined);
    assert.ok((await mina.app('als-verein/vf-011')).inhalt.includes(NICHT_GEFUNDEN));
    const kim = await a.browser('kim');
    assert.ok(!(await kim.app('als-verein/vf-011')).inhalt.includes(NICHT_GEFUNDEN));
    assert.ok((await kim.app('vf-011')).inhalt.includes(NICHT_GEFUNDEN)); // als Privatperson nicht
  });
  it('lässt ein Amt nicht in eine andere Rolle wechseln [20]', async () => {
    const b = await a.browser('buero');
    const r = await b.app('als-kasse/vf-014');
    assert.ok(r.inhalt.includes(NICHT_GEFUNDEN)); assert.equal(r.schalter, '');
    for (const t of ['tiefbau', 'bauhof', 'gruen', 'stadtwerke']) for (const id of SEHEN[t]!) assert.ok(!/Musterkind|Umzugskiste|Kim Beispiel/.test((await (await a.browser(t)).app(id)).inhalt), `${t} sieht einen Namen in ${id}`);
    const kasse = await (await a.browser('kasse')).app('vf-014');
    assert.ok(!kasse.inhalt.includes('Bühnenbild')); assert.ok(!kasse.inhalt.includes('Luca Bühne'));
  });
  it('zeigt Bürgern keine internen Notizen und kein geheimes Merkmal einer Fundsache [19]', async () => {
    const sascha = await a.browser('sascha');
    const buero = await a.browser('buero');
    assert.ok((await buero.app('fr-042')).inhalt.includes('mehr Zeit einplanen'));
    assert.ok(!(await sascha.app('fr-042')).inhalt.includes('mehr Zeit einplanen'));
    for (const wo of ['antrag-anspruch-fs-001', 'an-015', 'start', 'vorgaenge']) assert.ok(!(await sascha.app(wo)).inhalt.includes('Anhänger mit rotem Leuchtturm'), wo);
  });

  /* ---------- Abläufe über beide Seiten ---------- */
  it('führt eine Frage von der Bürgerin zum Amt und zurück, mit Termin', async () => {
    const toni = await a.browser('toni');
    const buero = await a.browser('buero');
    const { gehe: id } = await toni.app('frage', { formular: 'frage' }, { thema: 'Umzug', nachricht: '<img src=x onerror=alert(1)> \'; drop table vorgaenge; --' });
    assert.match(id!, /^fr-\d{3}$/);
    const beim = await buero.app(id!);
    assert.ok(beim.inhalt.includes('&lt;img src=x')); assert.ok(!beim.inhalt.includes('<img src=x')); assert.ok(beim.inhalt.includes('Toni Beispiel'));
    assert.equal((await buero.app(id!, { was: 'auskunft' }, { auskunft: 'Kommen Sie gern vorbei.' })).melde, 'Antwort gesendet');
    const da = await toni.app(id!);
    assert.ok(da.inhalt.includes('Kommen Sie gern vorbei.')); assert.ok(!da.inhalt.includes('Alex Muster'));
    const termin = /data-tun="buchen" data-wert="([^"]+)"/.exec(da.inhalt)![1]!;
    assert.equal((await toni.app(id!, { was: 'buchen', wert: termin })).melde, 'Termin gebucht');
    // Dieselbe Zeit bekommt niemand sonst, auch nicht mit von Hand geschickter Anfrage.
    const kim = await a.browser('kim');
    assert.notEqual((await kim.app('fr-041', { was: 'buchen', wert: termin })).melde, 'Termin gebucht');
  });
  it('vergibt denselben Termin bei gleichzeitigen Anfragen nur einmal [26]', async () => {
    const leute = await Promise.all(['mina', 'sascha', 'toni', 'kim'].map((k) => a.browser(k)));
    const seite = (await leute[0]!.app('termin-ausweis')).inhalt;
    const wert = /data-tun="termin" data-wert="([^"]+)"/.exec(seite)?.[1] ?? assert.fail('keine Termine auf der Seite');
    const r = await Promise.all(leute.map((b) => b.app('termin-ausweis', { was: 'termin', wert })));
    assert.equal(r.filter((x) => x.melde === 'Termin gebucht').length, 1);
  });
  it('lässt Änderungen aufeinander warten, statt einen veralteten Stand zu überschreiben [26]', async () => {
    const kim = await a.browser('kim');
    let fertig = false;
    const spaeter = await als(a.db.app, { inhaber: ['p1'] }, true, async () => {
      const p = kim.app('fr-041', { was: 'schreiben' }, { nachricht: 'Danke' }).then((r) => { fertig = true; return r; });
      await new Promise((r) => setTimeout(r, 400));
      assert.equal(fertig, false);
      return { p };
    });
    assert.equal((await spaeter.p).melde, 'Nachricht gesendet');
  });
  it('führt einen Zuschuss durch alle vier Rollen [20]', async () => {
    const kim = await a.browser('kim');
    const v = { fuer: 'verein' };
    const voll = { zweck: 'Bälle für die Jugend', beschreibung: 'Zehn neue Bälle für das Training.', beginn: '2099-06-01', ende: '2099-06-20', kosten: '400,00', betrag: '200,00' };
    for (const art of ANLAGEN) assert.equal((await kim.haenge('neu', art, `${art}.pdf`, PDF, 'verein')).status, 204);
    const id = (await kim.app('neu', { formular: 'antrag' }, voll, v)).gehe!;
    assert.deepEqual((await a.besitzer`select art from anhaenge where vorgang = ${id} order by id`).map((x) => x['art']), ANLAGEN);
    const [amt, leitung, kasse] = await Promise.all(['foerderung', 'leitung', 'kasse'].map((k) => a.browser(k)));
    assert.ok((await kasse!.app(id)).inhalt.includes(NICHT_GEFUNDEN)); // erst nach der Freigabe
    assert.ok((await amt!.app(id, { was: 'vorschlagen' }, { art: 'bewilligen', bewilligt: '200,00', begruendung: 'Passt.' })).melde);
    assert.equal((await amt!.app(id, { was: 'freigeben' })).melde, 'Das geht gerade nicht. Kürzen Sie den Text oder laden Sie die Seite neu.'); // vier Augen
    assert.match((await leitung!.app(id, { was: 'freigeben' })).melde!, /Bescheid/);
    assert.match((await kasse!.app(id, { was: 'auszahlen' })).melde!, /ausgezahlt/);
    assert.equal((await a.besitzer`select stand from vorgaenge where id = ${id}`)[0]!['stand'], 'ausgezahlt');
  });
  it('lässt mitmelden, weitergeben und zusammenlegen', async () => {
    const toni = await a.browser('toni');
    const tiefbau = await a.browser('tiefbau');
    const bauhof = await a.browser('bauhof');
    assert.equal((await toni.app('mm-017', { was: 'm-mitmelden' })).melde, 'Gespeichert');
    assert.equal((await a.besitzer`select * from mitgemeldet where mangel = 'mm-017' and inhaber = 'p4'`).length, 1);
    assert.equal((await tiefbau.app('mm-019', { was: 'm-zusammenlegen' }, { 'm-original': 'mm-018' })).melde, 'Meldungen zusammengelegt');
    const id = (await toni.app('mangel', { formular: 'mangel' }, { 'm-art': 'strasse', 'm-ort': 'Ring 1', 'm-text': 'Loch' })).gehe!;
    assert.equal((await tiefbau.app(id, { was: 'm-weitergeben' }, { 'm-stelle': 'Bauhof' })).melde, 'Weitergegeben');
    assert.ok((await tiefbau.app(id)).inhalt.includes(NICHT_GEFUNDEN));
    assert.ok(!(await bauhof.app(id)).inhalt.includes(NICHT_GEFUNDEN));
  });
  it('zählt jede Stimme einmal, getrennt vom Namen und ohne Spur im Protokoll [27]', async () => {
    const mina = await a.browser('mina');
    const stimme = () => mina.app('bf-003', { formular: 'stimme' }, { 'b-wahl': '1' });
    assert.notEqual((await stimme()).melde, 'Antwort gezählt'); // ohne Bestätigung mit dem Ausweis nicht
    await mina.app('bf-003', { was: 'a-ja' }, { ausweis: 'bf-003' });
    assert.notEqual((await stimme()).melde, 'Antwort gezählt'); // den Klick aus dem Beispiel gibt es hier nicht
    assert.equal((await mina.weiseAus('bf-003', 'bf-003', 'Mina')).letzte.kopf['location'], '/#bf-003');
    const zugleich = await Promise.all([stimme(), stimme(), stimme()]);
    assert.equal(zugleich.filter((x) => x.melde === 'Antwort gezählt').length, 1);
    assert.equal((await a.besitzer`select anzahl from urne where befragung = 'bf-003' and nr = 1`)[0]!['anzahl'], 122);
    const spalten = await a.besitzer<{ column_name: string }[]>`select column_name from information_schema.columns where table_name in ('teilnahme', 'urne') order by 1`;
    assert.deepEqual([...new Set(spalten.map((x) => x.column_name))], ['anzahl', 'befragung', 'inhaber', 'nr']);
    assert.equal((await a.besitzer`select * from protokoll where was ilike '%stimme%' or was ilike '%ausweis%' or vorgang like 'bf-%'`).length, 0);
    // Ein Zwischenstand kommt nicht einmal bis zum Server.
    const zwischen = await als(a.db.app, { inhaber: [], rolle: 'beteiligung' }, false, (sql) => sql<{ anzahl: number }[]>`select anzahl from auszaehlung where befragung = 'bf-003' and nr > 0`);
    assert.deepEqual(zwischen.map((x) => x.anzahl), [0, 0]);
  });
  it('pflegt Seiten, Zeiten und Suchwörter nur als Betreuung', async () => {
    const [betreuung, buero, kim] = await Promise.all(['betreuung', 'buero', 'kim'].map((k) => a.browser(k)));
    assert.equal((await betreuung!.app('termine', { formular: 'zeiten', tage: ['1', '2'], uhr: ['09:20'] })).fehler, undefined);
    assert.deepEqual((await a.besitzer`select daten from plattform`)[0]!['daten'], { tage: [1, 2], uhr: ['09:20'] });
    await buero!.app('termine', { formular: 'zeiten', tage: ['1'], uhr: ['11:00'] });
    assert.deepEqual((await a.besitzer`select daten from plattform`)[0]!['daten'], { tage: [1, 2], uhr: ['09:20'] });
    await kim!.app('anliegen', { formular: 'suche' }, { suchwort: 'schwimmbad' });
    assert.ok((await a.besitzer`select wort from suchwoerter where wort = 'schwimmbad'`).length);
  });
  it('lässt niemanden Termine horten [26]', async () => {
    const mina = await a.browser('mina');
    const antworten: (string | undefined)[] = [];
    for (let i = 0; i < 5; i++) {
      const wert = /data-tun="termin" data-wert="([^"]+)"/.exec((await mina.app('termin-ausweis')).inhalt)?.[1] ?? assert.fail('keine Termine frei');
      antworten.push((await mina.app('termin-ausweis', { was: 'termin', wert })).melde);
    }
    assert.match(antworten.at(-1)!, /gleichzeitig gehen nicht/);
    assert.ok((await a.besitzer<{ n: number }[]>`select count(*)::int as n from vorgaenge where inhaber = 'p2' and daten ? 'termin'`)[0]!.n <= 3);
  });
  it('übersteht Sonderzeichen in jedem Feld jedes Formulars [24]', async () => {
    const boese = `'; drop table vorgaenge; -- " \\ $1 \${1} %s <script>alert(1)</script> \u202e {{7*7}}`;
    const namen = ['thema', 'nachricht', 'm-art', 'm-ort', 'm-text', 'zweck', 'beschreibung', 'beginn', 'ende', 'kosten', 'betrag', 'b-wahl', 'b-frage', 'b-text', 'b-folge', 'b-optionen', 'b-bis', 'suchwort', 'w-was', 'w-kurz', 'w-unterlagen', 'w-gut', 'w-stelle', 'w-adresse', 'w-worte', 'w-lage', 'auskunft', 'notiz', 'gesucht', 'l-sperrmuell-was', 'l-sperrmuell-anschrift'];
    const felder = Object.fromEntries(namen.map((n) => [n, boese]));
    const wege: Record<string, [string, string][]> = {
      kim: [['frage', 'frage'], ['mangel', 'mangel'], ['zuschuss', 'antrag'], ['bf-002', 'stimme'], ['anliegen', 'suche'], ['antrag-sperrmuell', 'leistung'], [boese.slice(0, 80), 'frage']],
      buero: [['fr-043', '']], beteiligung: [['befragung-neu', 'befragung']], betreuung: [['seite-neu', 'seite'], ['termine', 'zeiten'], ['einstellungen', 'zuordnen']],
    };
    const vorher = (await a.besitzer`select id from vorgaenge`).length;
    for (const [kennung, ziele] of Object.entries(wege)) {
      const b = await a.browser(kennung);
      for (const [wo, formular] of ziele) {
        for (const extra of [{}, { thema: 'Umzug', 'm-art': 'licht' }] as Record<string, string>[]) {
          const r = await b.app(wo, formular ? { formular, was: boese, wert: boese, tage: ['1 or 1=1'], uhr: ["'"] } : { was: 'notieren' }, { ...felder, ...extra }, { fuer: 'verein' });
          assert.ok(!(r.inhalt + r.menue + r.schalter).includes('<script>alert'), `${kennung} ${wo}`);
        }
      }
    }
    assert.ok((await a.besitzer`select id from vorgaenge`).length >= vorher);
  });
  it('begrenzt neue Vorgänge', async () => {
    const b = await a.browser('sascha');
    let letzte = '';
    for (let i = 0; i < 21; i++) letzte = (await b.app('frage', { formular: 'frage' }, { thema: 'Umzug', nachricht: `Frage ${i}` })).melde!;
    assert.match(letzte, /morgen weiter/);
  });
});
