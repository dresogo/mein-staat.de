// Startet für die Prüfungen eine eigene Datenbank in einem Wegwerfordner und die Webapp dazu.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postgres from 'postgres';
import type { Eingang } from '../beispiel/src/ablauf.ts';
import type { Ansicht } from '../webapp/ansicht.ts';
import { fuelle } from '../webapp/beispieldaten.ts';
import { oeffne } from '../webapp/datenbank.ts';
import { findeProgramme, starteDatenbank } from '../webapp/postgres.ts';
import type { Befund } from '../webapp/virenpruefung.ts';
import { ANFRAGEN, webapp } from '../webapp/server.ts';

/** Warum hier nicht geprüft werden kann. In der automatischen Prüfung auf GitHub zählt das als Fehler, damit nie still etwas ausfällt. */
export const hindernis = process.env['CI'] ? undefined : process.getuid?.() === 0 ? 'PostgreSQL startet nicht als root' : findeProgramme() ? undefined : 'PostgreSQL ist nicht installiert';
const freierPort = (): Promise<number> => new Promise((ok) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => ok(port)); }); });

export const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
export interface Antwort { status: number; kopf: Record<string, string | string[] | undefined>; text: string; roh: Buffer }
export async function aufbau(dateien = new Map<string, Buffer>()) {
  ANFRAGEN.sitzung = ANFRAGEN.anschluss = ANFRAGEN.dateien = 100_000; // die Bremse hat ihre eigene Prüfung
  process.env['TZ'] = 'Europe/Berlin';
  const ordner = mkdtempSync(join(tmpdir(), 'mein-staat-'));
  const pg = await starteDatenbank(ordner, await freierPort());
  const zugaenge = join(ordner, 'zugaenge.txt');
  const db = await oeffne(pg.zugang, fuelle(zugaenge));
  const besitzer = postgres({ host: '127.0.0.1', port: pg.zugang.port, database: 'mein_staat', username: 'besitzer', password: pg.zugang.besitzer, max: 1 });
  const port = await freierPort();
  const alarme: string[] = [];
  const codes = new Map<string, string>();
  const scanner: { befund: Befund; gesehen: number } = { befund: 'sauber', gesehen: 0 };
  const server = webapp({ db, adressen: [`http://localhost:${port}`, `http://127.0.0.1:${port}`], dateien, pruefer: async () => { scanner.gesehen++; return scanner.befund; }, melder: { alarm: (t) => alarme.push(t), zeigeCode: (k, c) => codes.set(k, c) } });
  await new Promise<void>((ok) => server.listen(port, '127.0.0.1', ok));
  const adresse = `http://localhost:${port}`;
  const passwort = (k: string): string => new RegExp(`^${k} +(\\S+)`, 'm').exec(readFileSync(zugaenge, 'utf8'))![1]!;

  const rufe = (methode: string, pfad: string, kopf: Record<string, string> = {}, inhalt: string | Buffer = ''): Promise<Antwort> => new Promise((ok, nein) => {
    const r = request({ host: '127.0.0.1', port, method: methode, path: pfad, headers: { host: `localhost:${port}`, ...(methode === 'POST' ? { origin: adresse, 'content-length': String(Buffer.byteLength(inhalt)) } : {}), ...kopf } }, (a) => {
      const teile: Buffer[] = []; a.on('data', (t: Buffer) => teile.push(t)).on('end', () => { const roh = Buffer.concat(teile); ok({ status: a.statusCode!, kopf: a.headers, text: roh.toString('utf8'), roh }); });
    });
    r.on('error', nein); r.end(inhalt);
  });
  const formular = (pfad: string, felder: Record<string, string>, kopf: Record<string, string> = {}) => rufe('POST', pfad, { 'content-type': 'application/x-www-form-urlencoded', ...kopf }, new URLSearchParams(felder).toString());
  const keks = (a: Antwort): string => String(a.kopf['set-cookie'] ?? '').split(';')[0]!;

  /** Ein angemeldeter Browser. Merkt sich wie der echte nur angefangene Eingaben. */
  async function browser(kennung: string) {
    let c = keks(await formular('/anmelden', { kennung, passwort: passwort(kennung) }));
    if (codes.has(kennung)) {
      await besitzer`update konten set totp_zuletzt = 0 where kennung = ${kennung}`; // in der Prüfung meldet sich dasselbe Amt mehrmals in 30 Sekunden an
      c = keks(await formular('/code', { code: codes.get(kennung)! }, { cookie: c })); codes.delete(kennung);
    }
    const roh = (o: Record<string, unknown>) => rufe('POST', '/app', { cookie: c, 'content-type': 'application/json' }, JSON.stringify({ fuer: 'ich', felder: {}, sichtbar: true, ...o }));
    const app = async (wo: string, tun?: Eingang, felder: Record<string, string> = {}, mehr: Record<string, unknown> = {}): Promise<Ansicht> => {
      const a = await roh({ wo, ...(tun ? { tun } : {}), felder, ...mehr });
      if (a.status !== 200) throw new Error(`${a.status} ${a.text}`);
      return JSON.parse(a.text) as Ansicht;
    };
    /** Lädt eine Datei hoch, wie es der Browser nach der Auswahl tut. */
    const haenge = (platz: string, art: string, name = 'test.pdf', inhalt: Buffer = PDF, fuer = 'ich') => rufe('POST', '/anhang', { cookie: c, 'content-type': 'application/octet-stream', 'x-anhang': Buffer.from(JSON.stringify({ platz, art, name, fuer })).toString('base64url') }, inhalt);
    return { keks: () => c, roh, app, haenge };
  }
  return {
    adresse, port, scanner, db, besitzer, alarme, codes, passwort, rufe, formular, keks, browser, ordner, zugang: pg.zugang,
    stoppe: async () => { server.close(); server.closeAllConnections(); await besitzer.end({ timeout: 1 }); await db.schliesse(); await pg.stoppe(); rmSync(ordner, { recursive: true, force: true }); },
  };
}
export type Aufbau = Awaited<ReturnType<typeof aufbau>>;
export const NICHT_GEFUNDEN = 'oder sie gehört nicht zu Ihrem Konto';
