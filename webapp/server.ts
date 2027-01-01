// Der Server der Webapp. Er prüft jeden Aufruf neu: Herkunft, Anmeldung, Form der Eingaben und danach in vorgaenge.ts die Rechte.
import { randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';
import { EIGENE, alsListe, type Eingang } from '../beispiel/src/ablauf.ts';
import { html, Html } from '../beispiel/src/html.ts';
import { BETRIEB, istFuer, kontoArt, leseWechsel } from '../beispiel/src/konten.ts';
import { bereich, menue, schalter, seite } from '../beispiel/src/seiten.ts';
import { tagText } from '../beispiel/src/zuschuss.ts';
import { IMMER, TYP, anschluss, bytes, netz, rumpf } from '../server.ts';
import type { Ansicht } from './ansicht.ts';
import { Anmeldung, geraetName, type Melder, type Wer } from './anmeldung.ts';
import type { Datenbank } from './datenbank.ts';
import { istZweck } from '../beispiel/src/ausweis.ts';
import { Dienstfehler } from './holen.ts';
import { Zahlungen, type ZahlungZugang } from './zahlung.ts';
import { Video, type VideoZugang } from './video.ts';
import { Bundid, type Ausgewiesen, type BundidZugang } from './bundid.ts';
import { anmeldeseite, codeseite, huelle, kontoseite, nachricht, passwortseite, warnung, weiterleiten } from './seiten.ts';
import { Abgelehnt } from './dateipruefung.ts';
import { HOECHSTENS as DATEI, darfAnhaengen, holeAnhang, nimmAnhang, type Ziel } from './anhaenge.ts';
import type { Pruefer } from './virenpruefung.ts';
import { VORGANG, bearbeite, darfMitmachen, type Eingabe } from './vorgaenge.ts';

BETRIEB.echt = true;
// Anders als die Webseite muss die Webapp ihren eigenen Server aufrufen dürfen, sonst niemanden.
const KOPF = { ...IMMER, 'content-security-policy': `${IMMER['content-security-policy']}; connect-src 'self'` };
const HOECHSTENS = { formular: 4_000, bundid: 200_000, app: 100_000, feld: 5_000, felder: 100 };
export const ANFRAGEN = { je: 60_000, sitzung: 240, anschluss: 1_200, dateien: 30, bundid: 30 };
const ZUGLEICH = 4; // so viele Dateien nimmt der Server gleichzeitig an, jede belegt bei der Prüfung Speicher
const VERGEBLICH = 20; // so viele fremde Aktenzeichen je Sitzung, dann gibt es einen Alarm
const GRUND = { falsch: 'Benutzername, Passwort oder Code stimmen nicht.', gesperrt: 'Zu viele Versuche oder zu lange gewartet. Bitte melden Sie sich in 15 Minuten noch einmal an.', voll: 'Gerade melden sich sehr viele an. Bitte versuchen Sie es gleich noch einmal.' };

/* ---------- Eingaben ---------- */
type Kopf = Record<string, string | string[]>;
class Ungueltig extends Error {}
const satz = (t: unknown, laenge: number): string => {
  if (typeof t !== 'string' || t.length > laenge) throw new Ungueltig();
  return t.replaceAll('\0', '').toWellFormed(); // beides nimmt die Datenbank nicht an
};
const liste = (x: unknown, anzahl: number, laenge: number): string[] => {
  if (!Array.isArray(x) || x.length > anzahl) throw new Ungueltig();
  return [...new Set(x.map((t) => satz(t, laenge)))];
};
/** Baut die Eingabe Feld für Feld neu auf. Unbekanntes fällt weg, Falsches führt zu einem Fehler. */
export function leseEingabe(roh: string): Eingabe & { still: boolean } {
  let d: Record<string, unknown>;
  try { d = JSON.parse(roh) as Record<string, unknown>; } catch { throw new Ungueltig(); }
  if (!d || typeof d !== 'object' || !d['felder'] || typeof d['felder'] !== 'object') throw new Ungueltig();
  const felder = Object.entries(d['felder']);
  if (felder.length > HOECHSTENS.felder || felder.some(([k]) => !/^[a-z][a-z0-9-]{0,60}$/.test(k))) throw new Ungueltig();
  const e: Eingabe & { still: boolean } = {
    wo: satz(d['wo'], 80), fuer: d['fuer'] === 'verein' ? 'verein' : 'ich', sichtbar: d['sichtbar'] === true, still: d['still'] === true,
    felder: Object.fromEntries(felder.map(([k, w]) => [k, satz(w, HOECHSTENS.feld)])),
  };
  const t = d['tun'] as Record<string, unknown> | undefined;
  if (t === undefined) return e;
  if (!t || typeof t !== 'object') throw new Ungueltig();
  const tun: Eingang = {};
  for (const k of ['was', 'wert', 'formular'] as const) if (t[k] !== undefined) tun[k] = satz(t[k], 200);
  for (const k of ['tage', 'uhr'] as const) if (t[k] !== undefined) tun[k] = liste(t[k], 20, 10);
  return { ...e, tun };
}

/* ---------- Bremse und Reihenfolge ---------- */
const bremse = (art: 'sitzung' | 'anschluss' | 'dateien' | 'bundid') => {
  let gezaehlt = new Map<string, number>(); let seit = 0;
  return (wer: string): boolean => {
    if (Date.now() - seit > ANFRAGEN.je || gezaehlt.size > 10_000) { gezaehlt = new Map(); seit = Date.now(); }
    const n = (gezaehlt.get(wer) ?? 0) + 1; gezaehlt.set(wer, n);
    return n > ANFRAGEN[art];
  };
};
/** Aufrufe derselben Sitzung laufen nacheinander. Sonst ließe sich eine Bestätigung mit dem Ausweis zweimal verbrauchen. */
function reihe() {
  const letzte = new Map<string, Promise<unknown>>();
  return async <T>(wer: string, tun: () => Promise<T>): Promise<T> => {
    const p = (letzte.get(wer) ?? Promise.resolve()).then(tun, tun);
    letzte.set(wer, p);
    try { return await p; } finally { if (letzte.get(wer) === p) letzte.delete(wer); }
  };
}

/** Alle Dateien, die der Browser holen darf. Nur sie werden einmal beim Start gelesen. */
export function dateien(wurzel: string): Map<string, Buffer> {
  const kern = join(wurzel, 'node_modules/@kern-ux/native/dist');
  const skripte = join(wurzel, 'webapp/dist');
  return new Map<string, Buffer>([
    ...['stil.css', 'symbol.svg', 'kern/fira-sans.css'].map((d): [string, Buffer] => [`/${d}`, readFileSync(join(wurzel, 'webseite', d))]),
    ['/konto.css', readFileSync(join(wurzel, 'beispiel/konto.css'))], ['/kern/kern.min.css', readFileSync(join(kern, 'kern.min.css'))],
    ...['Regular', 'Medium', 'SemiBold', 'Bold'].map((s): [string, Buffer] => [`/kern/FiraSans-${s}.woff2`, readFileSync(join(kern, `fonts/fira-sans/FiraSans-${s}.woff2`))]),
    ...readdirSync(skripte, { recursive: true, withFileTypes: true }).filter((d) => d.isFile() && d.name.endsWith('.js')).map((d): [string, Buffer] => { const p = join(d.parentPath, d.name); return [`/skript/${relative(skripte, p).split(sep).join('/')}`, readFileSync(p)]; }),
  ]);
}

/** `adressen`: unter welchen Adressen die Webapp erreichbar ist, etwa http://localhost:8090. Jede andere lehnt sie ab. */
export function webapp(o: { db: Datenbank; adressen: string[]; dateien: Map<string, Buffer>; melder: Melder; pruefer: Pruefer; bundid?: BundidZugang; zahlung?: ZahlungZugang; video?: VideoZugang }): Server {
  const bundid = o.bundid && new Bundid(o.bundid);
  BETRIEB.dienste = { ...(o.bundid ? { ausweis: o.bundid.art } : {}), ...(o.zahlung ? { zahlung: o.zahlung.art } : {}), ...(o.video ? { video: o.video.art } : {}) };
  const zahlungen = o.zahlung && new Zahlungen(o.zahlung, o.db, o.melder.alarm);
  const video = o.video && new Video(o.video, o.db);
  const nachsehen = setInterval(() => { zahlungen?.alle().catch(() => {}); video?.raeumeAuf().catch(() => {}); }, 60_000).unref();
  const anmeldung = new Anmeldung(o.db.tor, o.melder);
  setInterval(() => { anmeldung.aufraeumen().catch(() => {}); o.db.tor`select anhaenge_aufraeumen()`.catch(() => {}); }, 60_000).unref();
  const sicher = o.adressen.every((a) => a.startsWith('https:'));
  const hosts = new Set(o.adressen.map((a) => new URL(a).host));
  const COOKIE = sicher ? '__Host-sitzung' : 'sitzung';
  const cookie = (w: string) => `${COOKIE}=${w}; Path=/; HttpOnly; SameSite=Strict${sicher ? '; Secure' : ''}`;
  const lies = (a: IncomingMessage, name: string): string => a.headers.cookie?.split(/; */).find((x) => x.startsWith(`${name}=`))?.slice(name.length + 1) ?? '';
  const schluesselVon = (a: IncomingMessage): string => lies(a, COOKIE);
  // Daran erkennt die Webapp einen Browser wieder. Zum Anmelden reicht der Wert nicht.
  const GERAET = sicher ? '__Host-geraet' : 'geraet';
  const geraetVon = (a: IncomingMessage) => ({ schluessel: lies(a, GERAET), name: geraetName(a.headers['user-agent']) });
  const geraetCookie = (w: string) => `${GERAET}=${w}; Path=/; HttpOnly; SameSite=Strict; Max-Age=34560000${sicher ? '; Secure' : ''}`;
  // Damit holt nur der Browser das Ergebnis ab, der auch zur BundID gegangen ist.
  const WEG = sicher ? '__Host-bundid' : 'bundid';
  const wegCookie = (w: string) => `${WEG}=${w}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${w ? 600 : 0}${sicher ? '; Secure' : ''}`;
  // Ohne Proxy zählt nur die echte Verbindung, den Kopf X-Forwarded-For kann jeder erfinden.
  const woher = (a: IncomingMessage) => (sicher ? anschluss(a) : netz(a.socket.remoteAddress ?? ''));
  const [zuVieleSitzung, zuVieleAnschluss, zuVieleDateien, zuVieleBundid] = [bremse('sitzung'), bremse('anschluss'), bremse('dateien'), bremse('bundid')];
  let laden = 0;
  const nacheinander = reihe();

  /* Lesende Zugriffe der Ämter stehen im Protokoll, derselbe Vorgang höchstens alle zehn Minuten. */
  let gelesen = new Map<string, number>();
  let vergeblich = new Map<string, number>();
  setInterval(() => { gelesen = new Map(); vergeblich = new Map(); }, 10 * 60_000).unref();
  async function protokolliere(w: Wer, wo: string, vorgang: string | undefined): Promise<void> {
    if (!VORGANG.test(wo) || (vorgang && !w.rolle)) return;
    const wer = `${w.sitzung.toString('hex')} ${wo} ${!vorgang}`;
    if (gelesen.has(wer)) return;
    gelesen.set(wer, 1);
    await o.db.tor`insert into protokoll (konto, was, vorgang) values (${w.konto}, ${vorgang ? 'Gelesen' : 'Zugriff verweigert'}, ${wo})`;
    if (vorgang) return;
    const n = (vergeblich.get(String(w.konto)) ?? 0) + 1; vergeblich.set(String(w.konto), n);
    if (n === VERGEBLICH) o.melder.alarm(`Konto ${w.konto} hat ${n} Vorgänge aufgerufen, die ihm nicht gehören.`);
  }

  async function app(w: Wer, e: Eingabe & { still: boolean }): Promise<Ansicht> {
    const s = kontoArt(w.rolle);
    const { als, ziel } = leseWechsel(e.wo, s);
    e.wo = ziel;
    if (s === 'buerger' && als && istFuer(als) && als !== e.fuer) { // für wen: vorher angefangene Eingaben und Bestätigungen gelten nicht für den anderen
      e.fuer = als; for (const i of EIGENE[s]) delete e.felder[i];
      if (w.nachweis.length) await anmeldung.setzeNachweis(w, []);
      w.nachweis = [];
    }
    if (!e.tun && !w.rolle && /^an-\d{3,12}$/.test(e.wo)) await zahlungen?.pruefe(e.wo);
    const kopie = e.tun?.was === 'kopieren';
    if (kopie) delete e.tun;
    const { z, antwort, vorgang } = await bearbeite(o.db.app, w, e);
    if (JSON.stringify(z.nachweis) !== JSON.stringify(w.nachweis)) await anmeldung.setzeNachweis(w, z.nachweis);
    if (!antwort.gehe) await protokolliere(w, e.wo, vorgang);
    if (video && /^fr-\d{3,12}$/.test(e.wo)) { const raum = await video.link(w, e.wo); if (raum) z.raum = raum; }
    if (e.tun?.was === 'auflegen') video?.raeumeAuf().catch(() => {});
    const hier = bereich(e.wo, s);
    const { fehler, ...rest } = antwort;
    return {
      ...rest, wo: e.wo, fuer: z.fuer, felder: z.felder, ...(fehler ? { fehler: true } : {}), ...(kopie ? { kopie: alsListe(z), still: true } : {}),
      menue: html`${menue(z, s).map(([ziel, name]) => html`<a href="#${ziel}" ${(ziel === hier || (hier === 'start' && ziel === 'einstellungen')) && new Html('aria-current="page"')}>${name}</a>`)}`.text,
      schalter: schalter(z, s, e.wo).text, warnung: warnung(await anmeldung.neueGeraete(w), w.passwort).text,
      inhalt: (e.wo === 'konto' ? kontoseite(w, await anmeldung.uebersicht(w)) : seite(z, s, e.wo, fehler ?? [], tagText(new Date()))).text,
    };
  }

  /** Eine Datei kommt als reiner Inhalt an, alles andere steht im Kopf. Geprüft wird, bevor der Server das erste Byte der Datei liest. */
  async function nimm(anfrage: IncomingMessage, schluessel: string): Promise<[number, string]> {
    const w = await anmeldung.wer(schluessel);
    if (!(w instanceof Object)) return [401, 'Bitte melden Sie sich an.'];
    if (zuVieleDateien(String(w.konto))) return [429, 'Zu viele Dateien auf einmal. Bitte warten Sie eine Minute.'];
    let z: Ziel;
    try {
      const d = JSON.parse(Buffer.from(String(anfrage.headers['x-anhang']), 'base64url').toString('utf8')) as Record<string, unknown>;
      z = { platz: satz(d['platz'], 40), art: satz(d['art'], 80), name: satz(d['name'], 300), fuer: d['fuer'] === 'verein' ? 'verein' : 'ich' };
    } catch { return [400, 'Diese Datei lässt sich nicht annehmen.']; }
    if (Number(anfrage.headers['content-length']) > DATEI) return [413, 'Die Datei ist größer als 10 MB.'];
    if (!await darfAnhaengen(o.db.app, w, z)) return [403, 'Hier lässt sich gerade keine Datei anhängen.'];
    if (laden >= ZUGLEICH) return [503, 'Gerade kommen viele Dateien an. Bitte versuchen Sie es gleich noch einmal.'];
    laden++;
    try {
      const roh = await bytes(anfrage, DATEI);
      if (!roh) return [413, 'Die Datei ist größer als 10 MB.'];
      const a = await nimmAnhang(o.db.app, w, z, roh, o.pruefer, sicher);
      if ('ok' in a) return [204, ''];
      if (a.alarm) { o.melder.alarm(a.alarm); await o.db.tor`insert into protokoll (konto, was) values (${w.konto}, 'Datei abgelehnt')`; }
      return [422, a.grund];
    } catch (f) { if (f instanceof Abgelehnt) return [422, f.message]; throw f; } finally { laden--; }
  }

  /* ---------- BundID ---------- */
  const BUNDID = {
    abgebrochen: 'Sie haben bei der BundID abgebrochen. Es wurde nichts geändert.', ungueltig: 'Die Antwort der BundID war ungültig oder kam zu spät. Bitte versuchen Sie es noch einmal.',
    stufe: 'Dafür reicht diese Art der Anmeldung nicht. Bitte nehmen Sie bei der BundID den Online-Ausweis.', angaben: 'In der Antwort der BundID fehlen Angaben. Bitte kommen Sie mit Ihrem Ausweis ins Bürgerbüro.',
    verbinden: 'Mit Ihrem Namen und Geburtstag gibt es hier schon ein Konto. Melden Sie sich einmal mit dem Passwort an und verbinden Sie es unter „Mein Konto“ mit der BundID.',
    fremd: 'Der gezeigte Ausweis gehört nicht zu diesem Konto.', unverbunden: 'Ihr Konto ist noch nicht mit der BundID verbunden. Das geht unter „Mein Konto“.',
    darfnicht: 'Mitmachen können alle ab 16 Jahren, die im Gebiet der Befragung wohnen. Nach Ihrem Ausweis trifft das nicht zu.',
  };
  /** Was nach dem Ausweisen geschieht. Liefert den Grund, wenn es nicht geht. */
  async function weiseAus(w: Wer, zweck: string, p: Ausgewiesen): Promise<keyof typeof BUNDID | undefined> {
    if (zweck === 'verbinden') return await anmeldung.verbinde(w, p) ? undefined : 'fremd';
    const verbunden = (await anmeldung.uebersicht(w)).bundid;
    if (zweck.startsWith('bf-')) {
      if (!verbunden) return 'unverbunden'; // für Befragungen fragt die Webapp keinen Namen ab, also kann sie hier auch nichts verbinden
      if (!await anmeldung.istSelbst(w, p, true)) return 'fremd';
      if (!await darfMitmachen(o.db.app, w, zweck, p)) return 'darfnicht';
    } else if (!await anmeldung.verbinde(w, p)) return 'fremd';
    await anmeldung.setzeNachweis(w, [...new Set([...w.nachweis, zweck])]);
    return undefined;
  }

  const server = createServer({ headersTimeout: 10_000, requestTimeout: 60_000, keepAliveTimeout: 5_000, connectionsCheckingInterval: 5_000, maxHeaderSize: 16_384 }, (anfrage, antwort) => {
    const sende = (status: number, inhalt: string | Buffer, kopf: Kopf): void => { antwort.writeHead(status, { ...KOPF, 'cache-control': 'no-store', ...kopf }).end(anfrage.method === 'HEAD' ? undefined : inhalt); };
    const text = (status: number, t: string): void => sende(status, t, { 'content-type': 'text/plain; charset=utf-8', ...(status === 413 ? { connection: 'close' } : {}) });
    const zeige = (status: number, t: string, kopf: Kopf = {}): void => sende(status, t, { 'content-type': TYP['.html']!, ...kopf });
    const gehe = (location: string, kopf: Kopf = {}): void => sende(303, '', { location, ...kopf });
    const abgemeldet = { 'set-cookie': `${cookie('')}; Max-Age=0`, 'clear-site-data': '"cache", "storage"' };

    // Nur Dateien dürfen länger brauchen.
    const frist = setTimeout(() => anfrage.destroy(), 20_000);
    anfrage.once('close', () => clearTimeout(frist));

    (async () => {
      // Eine fremde Domain, die auf diesen Rechner zeigt, bekommt nichts (DNS-Rebinding).
      if (!hosts.has(anfrage.headers.host ?? '')) return text(421, 'Unbekannte Adresse');
      if (zuVieleAnschluss(woher(anfrage))) return text(429, 'Zu viele Aufrufe. Bitte warten Sie eine Minute.');
      const pfad = (anfrage.url ?? '').split('?')[0]!;
      const schluessel = schluesselVon(anfrage);
      const adresse = o.adressen.find((a) => new URL(a).host === anfrage.headers.host)!;

      if (anfrage.method === 'GET' || anfrage.method === 'HEAD') {
        const datei = o.dateien.get(pfad);
        if (datei) return sende(200, datei, { 'content-type': TYP[extname(pfad)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
        if (pfad === '/passwort') { const w = await anmeldung.wer(schluessel); return !(w instanceof Object) ? gehe('/') : w.passwort ? zeige(200, passwortseite()) : gehe('/#konto'); }
        if (pfad.startsWith('/anhang/')) {
          const w = await anmeldung.wer(schluessel);
          if (!(w instanceof Object)) return gehe('/');
          if (zuVieleSitzung(schluessel)) return text(429, 'Zu viele Aufrufe. Bitte warten Sie eine Minute.');
          const d = await holeAnhang(o.db.app, w, pfad.slice('/anhang/'.length));
          if (!d) return text(404, 'Diese Datei gibt es nicht, oder sie gehört nicht zu Ihrem Konto.');
          if (w.rolle && d.vorgang) await o.db.tor`insert into protokoll (konto, was, vorgang) values (${w.konto}, 'Datei geladen', ${d.vorgang})`;
          // Nie im Browser anzeigen, immer speichern: Eine Datei darf nicht als Teil dieser Seite laufen.
          return sende(200, d.inhalt, { 'content-type': 'application/octet-stream', 'content-security-policy': "default-src 'none'; sandbox", 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(d.name).replace(/['()*]/g, (x) => `%${x.charCodeAt(0).toString(16)}`)}` });
        }
        if (bundid && pfad === '/bundid/metadaten') return sende(200, bundid.metadaten(o.adressen[0]!), { 'content-type': 'application/samlmetadata+xml', 'content-disposition': 'attachment; filename="metadaten.xml"' });
        if (bundid && pfad === '/bundid/fertig') {
          if (anfrage.method === 'HEAD') return text(405, 'Nicht erlaubt');
          const f = bundid.hole(new URL(anfrage.url!, adresse).searchParams.get('t') ?? '', lies(anfrage, WEG));
          const aus = { 'set-cookie': wegCookie('') };
          if (!f) return zeige(400, nachricht('Das hat nicht geklappt', BUNDID.ungueltig), aus);
          if (f.zweck === 'anmelden') {
            const a = await anmeldung.perBundid(f.wer, geraetVon(anfrage));
            if ('grund' in a) return zeige(403, nachricht('Anmeldung nicht möglich', BUNDID.verbinden, '/', 'Zur Anmeldung'), aus);
            if (schluessel) await anmeldung.abmelden(schluessel);
            return gehe('/', { 'set-cookie': [wegCookie(''), cookie(a.schluessel), ...(a.geraet ? [geraetCookie(a.geraet)] : [])] });
          }
          return await nacheinander(schluessel, async () => {
            const w = await anmeldung.wer(schluessel);
            if (!(w instanceof Object) || !w.ich) return gehe('/', aus);
            const grund = await weiseAus(w, f.zweck, f.wer);
            return grund ? zeige(403, nachricht('Das hat nicht geklappt', BUNDID[grund], grund === 'unverbunden' ? '/#konto' : `/#${f.wo}`, 'Zurück'), aus) : gehe(`/#${f.wo}`, aus);
          });
        }
        if (pfad === '/zurueck') { // vom Bezahldienst. Die Adresse sagt nur, welcher Vorgang wieder aufgehen soll, nicht, ob bezahlt ist.
          const v = new URL(anfrage.url!, adresse).searchParams.get('v') ?? '';
          return zeige(200, weiterleiten('Zurück zu Ihrem Antrag', VORGANG.test(v) ? `/#${v}` : '/'));
        }
        if (pfad !== '/') return text(404, 'Nicht gefunden');
        const w = await anmeldung.wer(schluessel, true);
        return zeige(200, w === 'code' ? codeseite() : w ? huelle(w) : anmeldeseite());
      }
      if (anfrage.method !== 'POST') return text(405, 'Nicht erlaubt');
      // Die Antwort der BundID kommt von einer fremden Seite und ohne unsere Cookies. Sie zählt nur mit gültiger Unterschrift und löst noch nichts aus.
      if (bundid && pfad === '/bundid/antwort') {
        if (!(anfrage.headers['content-type'] ?? '').startsWith('application/x-www-form-urlencoded')) return text(415, 'Falsches Format');
        const roh = await rumpf(anfrage, HOECHSTENS.bundid);
        if (roh === undefined) return text(413, 'Die Eingabe ist zu lang.');
        const a = await bundid.pruefe(adresse, new URLSearchParams(roh).get('SAMLResponse') ?? '');
        if ('marke' in a) return zeige(200, weiterleiten('Angaben geprüft', `/bundid/fertig?t=${a.marke}`));
        if (a.fehler === 'ungueltig') await o.db.tor`insert into protokoll (was) values ('BundID-Antwort abgelehnt')`;
        return zeige(a.fehler === 'abgebrochen' ? 200 : 403, nachricht(a.fehler === 'abgebrochen' ? 'Abgebrochen' : 'Das hat nicht geklappt', BUNDID[a.fehler], '/', 'Zurück zu mein-staat.de'));
      }
      // Nur die eigene Seite darf etwas auslösen. Browser schicken Origin bei jedem POST mit.
      const site = anfrage.headers['sec-fetch-site'];
      if (!o.adressen.includes(anfrage.headers.origin ?? '') || (site !== undefined && site !== 'same-origin') || new URL(anfrage.headers.origin!).host !== anfrage.headers.host) return text(403, 'Bitte die Webapp selbst benutzen.');
      const typ = anfrage.headers['content-type'] ?? '';

      if (pfad === '/anhang') {
        if (typ !== 'application/octet-stream') return text(415, 'Falsches Format');
        clearTimeout(frist);
        const [status, t] = await nimm(anfrage, schluessel);
        if (status === 204) return sende(204, '', {});
        // Eine etwas zu große Datei erst zu Ende annehmen und verwerfen. Sonst bricht vor allem Windows die Verbindung ab, und niemand sieht, woran es lag.
        if (status === 413 && Number(anfrage.headers['content-length']) <= 5 * DATEI) await new Promise<void>((ok) => { const t = setTimeout(ok, 15_000); anfrage.once('close', ok).once('end', () => { clearTimeout(t); ok(); }).resume(); });
        antwort.setHeader('connection', 'close'); // der Rest der Datei interessiert nicht mehr
        return text(status, t);
      }
      if (pfad === '/app' || pfad === '/wach') {
        if (!/^application\/json\b/.test(typ)) return text(415, 'Falsches Format');
        const roh = await rumpf(anfrage, HOECHSTENS.app);
        if (roh === undefined) return text(413, 'Das ist zu viel Text auf einmal.');
        if (pfad === '/wach') return await anmeldung.wer(schluessel, !/^\{"still":false\}$/.test(roh)) instanceof Object ? sende(204, '', {}) : text(401, 'Bitte melden Sie sich an.');
        if (zuVieleSitzung(schluessel)) return text(429, 'Zu viele Aufrufe. Bitte warten Sie eine Minute.');
        let e: ReturnType<typeof leseEingabe>;
        try { e = leseEingabe(roh); } catch (f) { if (!(f instanceof Ungueltig)) throw f; return text(400, 'Eine Eingabe ist zu lang oder hat ein falsches Format.'); }
        const a = await nacheinander(schluessel, async () => { const w = await anmeldung.wer(schluessel, e.still); return w instanceof Object ? app(w, e) : undefined; });
        return a ? sende(200, JSON.stringify(a), { 'content-type': 'application/json' }) : text(401, 'Bitte melden Sie sich an.');
      }

      if (!['/anmelden', '/code', '/abmelden', '/ueberall-abmelden', '/passwort', '/geraet', ...(bundid ? ['/bundid'] : []), ...(zahlungen ? ['/bezahlen'] : [])].includes(pfad)) return text(404, 'Nicht gefunden');
      if (!typ.startsWith('application/x-www-form-urlencoded')) return text(415, 'Falsches Format');
      const roh = await rumpf(anfrage, HOECHSTENS.formular);
      if (roh === undefined) return text(413, 'Die Eingabe ist zu lang.');
      const daten = new URLSearchParams(roh);
      const feld = (n: string): string => daten.get(n) ?? '';
      if (pfad === '/abmelden' || pfad === '/ueberall-abmelden') {
        const w = pfad === '/ueberall-abmelden' ? await anmeldung.wer(schluessel) : undefined;
        if (w instanceof Object) await anmeldung.ueberallAbmelden(w); else await anmeldung.abmelden(schluessel);
        return gehe('/', abgemeldet);
      }
      if (bundid && pfad === '/bundid') {
        if (zuVieleBundid(woher(anfrage))) return text(429, 'Zu viele Aufrufe. Bitte warten Sie eine Minute.');
        const [zweck, wo] = [feld('zweck'), feld('wo')];
        if (zweck !== 'anmelden' && zweck !== 'verbinden' && !istZweck(zweck) || !/^[a-z0-9-]{1,80}$/.test(wo)) return text(400, 'Das geht so nicht.');
        if (zweck !== 'anmelden') { const w = await anmeldung.wer(schluessel); if (!(w instanceof Object) || !w.ich) return gehe('/'); }
        const weg = randomBytes(32).toString('base64url');
        return zeige(200, weiterleiten('Weiter zur BundID', await bundid.beginne(adresse, weg, { zweck, wo })), { 'set-cookie': wegCookie(weg) });
      }
      if (zahlungen && pfad === '/bezahlen') {
        if (zuVieleSitzung(schluessel)) return text(429, 'Zu viele Aufrufe. Bitte warten Sie eine Minute.');
        const v = feld('vorgang');
        if (!/^an-\d{3,12}$/.test(v)) return text(400, 'Das geht so nicht.');
        return await nacheinander(schluessel, async () => {
          const w = await anmeldung.wer(schluessel);
          if (!(w instanceof Object) || !w.ich) return gehe('/');
          try {
            const seite = await zahlungen.beginne(w, v, `${adresse}/zurueck?v=${v}`);
            return seite ? zeige(200, weiterleiten('Weiter zum Bezahldienst', seite)) : gehe(`/#${v}`);
          } catch (f) { if (!(f instanceof Dienstfehler)) throw f; return zeige(502, nachricht('Der Bezahldienst antwortet nicht', 'Es wurde nichts abgebucht. Bitte versuchen Sie es in ein paar Minuten noch einmal.', `/#${v}`, 'Zurück zum Antrag')); }
        });
      }
      if (pfad === '/passwort' || pfad === '/geraet') {
        if (zuVieleSitzung(schluessel)) return text(429, 'Zu viele Aufrufe. Bitte warten Sie eine Minute.');
        return await nacheinander(schluessel, async () => {
          const w = await anmeldung.wer(schluessel);
          if (!(w instanceof Object)) return gehe('/');
          if (pfad === '/geraet') {
            const wahl = feld('antwort');
            const ok = ['ja', 'nein', 'weg'].includes(wahl) && await anmeldung.geraet(w, Number(feld('id')), wahl === 'ja');
            return gehe(ok && wahl === 'nein' && w.passwort ? '/passwort' : '/#konto');
          }
          if (feld('neu') !== feld('neu2')) return zeige(422, passwortseite('Die beiden neuen Passwörter sind verschieden.'));
          const a = await anmeldung.aenderePasswort(w, feld('alt'), feld('neu'));
          return 'grund' in a ? zeige(422, passwortseite(a.grund)) : zeige(200, nachricht('Passwort geändert', 'Ab jetzt gilt das neue Passwort. Alle anderen Geräte sind abgemeldet.', '/#konto', 'Zurück zu Mein Konto'), { 'set-cookie': cookie(a.schluessel) });
        });
      }
      const geraet = geraetVon(anfrage);
      const a = pfad === '/code' ? await anmeldung.code(schluessel, feld('code'), geraet) : await anmeldung.anmelden(feld('kennung'), feld('passwort'), woher(anfrage), geraet);
      if ('grund' in a) {
        const status = a.grund === 'falsch' ? 401 : a.grund === 'gesperrt' ? 429 : 503;
        return zeige(status, pfad === '/code' && a.grund === 'falsch' ? codeseite(GRUND.falsch) : anmeldeseite(GRUND[a.grund]));
      }
      if (pfad === '/anmelden' && schluessel) await anmeldung.abmelden(schluessel); // die alte Sitzung dieses Browsers endet
      return gehe('/', { 'set-cookie': [cookie(a.schluessel), ...(a.geraet ? [geraetCookie(a.geraet)] : [])] });
    })().catch((f: unknown) => {
      // Nur der Fehlercode. Meldungen der Datenbank können Eingaben enthalten.
      console.error('Aufruf fehlgeschlagen:', (f as { code?: string } | null)?.code ?? (f instanceof Error ? f.name : 'unbekannter Fehler'));
      if (!antwort.headersSent) text(500, 'Das hat nicht geklappt. Bitte versuchen Sie es noch einmal.'); else antwort.destroy();
    });
  });
  server.maxConnections = 500;
  server.on('close', () => clearInterval(nachsehen));
  return server;
}
