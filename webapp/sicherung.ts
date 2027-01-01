// Sichert die Datenbank einmal am Tag: Abzug, Probe-Wiederherstellung, Verschlüsselung, Ablage an einem oder mehreren Orten.
// Zum Verschlüsseln reicht der öffentliche Schlüssel. Den privaten braucht erst die Wiederherstellung, er gehört nicht auf diesen Rechner.
import { createCipheriv, createDecipheriv, createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync, randomBytes, type KeyObject } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { copyFile, open } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { Sql } from 'postgres';
import { neueDatenbank, verbinde } from './datenbank.ts';
import { programm, type Zugang } from './postgres.ts';

export const PRIVAT = 'sicherung-schluessel.txt';
const OEFFENTLICH = 'sicherung-oeffentlich.txt';
const KENNUNG = Buffer.from('mein-staat-sicherung-1\n');
const [PUNKT, IV, MARKE] = [32, 12, 16];
const KOPF = KENNUNG.length + PUNKT + IV;
const PROBE = 'mein_staat_probe';
const NAME = /^mein-staat-(\d{4}-\d\d-\d\d)T\d\d-\d\d-\d\d\.sicherung$/;
const TAG = 864e5;

/* ---------- Verschlüsselung: X25519, HKDF-SHA256 und AES-256-GCM, für jede Sicherung ein neuer Schlüssel ---------- */
const rohPunkt = (k: KeyObject): Buffer => Buffer.from(k.export({ format: 'jwk' }).x!, 'base64url');
const ausPunkt = (x: Buffer): KeyObject => createPublicKey({ key: { kty: 'OKP', crv: 'X25519', x: x.toString('base64url') }, format: 'jwk' });
const leite = (privat: KeyObject, oeffentlich: KeyObject, einmal: Buffer, empfaenger: Buffer): Buffer =>
  Buffer.from(hkdfSync('sha256', diffieHellman({ privateKey: privat, publicKey: oeffentlich }), Buffer.concat([einmal, empfaenger]), KENNUNG, 32));

/** Legt das Schlüsselpaar beim ersten Mal an und gibt den öffentlichen Teil zurück. */
export function schluessel(ordner: string): KeyObject {
  const datei = join(ordner, OEFFENTLICH);
  if (!existsSync(datei)) {
    const { publicKey, privateKey } = generateKeyPairSync('x25519');
    writeFileSync(join(ordner, PRIVAT), privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' });
    writeFileSync(datei, publicKey.export({ type: 'spki', format: 'pem' }), { flag: 'wx' });
  }
  return createPublicKey(readFileSync(datei));
}
export async function verschluessle(von: string, nach: string, fuer: KeyObject): Promise<void> {
  const einmal = generateKeyPairSync('x25519');
  const [punkt, iv] = [rohPunkt(einmal.publicKey), randomBytes(IV)];
  const kopf = Buffer.concat([KENNUNG, punkt, iv]);
  const c = createCipheriv('aes-256-gcm', leite(einmal.privateKey, fuer, punkt, rohPunkt(fuer)), iv).setAAD(kopf);
  await pipeline(createReadStream(von), c, async function* (teile: AsyncIterable<Buffer>) { yield kopf; yield* teile; yield c.getAuthTag(); }, createWriteStream(nach, { mode: 0o600, flush: true }));
}
/** Wirft einen Fehler und hinterlässt nichts, wenn die Datei verändert wurde oder der Schlüssel nicht passt. */
export async function entschluessle(von: string, nach: string, privat: KeyObject): Promise<void> {
  const laenge = statSync(von).size;
  const d = await open(von);
  const lies = async (ab: number, n: number) => (await d.read(Buffer.alloc(n), 0, n, ab)).buffer;
  try {
    const kopf = await lies(0, KOPF);
    if (laenge < KOPF + MARKE || !kopf.subarray(0, KENNUNG.length).equals(KENNUNG)) throw new Error('Das ist keine Sicherung von mein-staat.de.');
    const punkt = kopf.subarray(KENNUNG.length, KENNUNG.length + PUNKT);
    const c = createDecipheriv('aes-256-gcm', leite(privat, ausPunkt(punkt), punkt, rohPunkt(createPublicKey(privat))), kopf.subarray(KOPF - IV), { authTagLength: MARKE }).setAAD(kopf).setAuthTag(await lies(laenge - MARKE, MARKE));
    await pipeline(createReadStream(von, { start: KOPF, end: laenge - MARKE - 1 }), c, createWriteStream(nach, { mode: 0o600 }));
  } catch (f) {
    rmSync(nach, { force: true });
    throw /^Das ist/.test((f as Error).message) ? f : new Error('Die Sicherung lässt sich nicht öffnen. Entweder passt der Schlüssel nicht, oder die Datei wurde verändert.');
  } finally { await d.close(); }
}
export const privaterSchluessel = (datei: string): KeyObject => createPrivateKey(readFileSync(datei));

/* ---------- Was aufgehoben wird ---------- */
export const sicherungen = (ordner: string): string[] => (existsSync(ordner) ? readdirSync(ordner).filter((x) => NAME.test(x)).sort().reverse() : []);
/** Je eine Sicherung für die letzten 7 Tage, 4 Wochen und 12 Monate, in denen es eine gab. */
export function behalte(namen: string[]): Set<string> {
  const tag = (n: string): string => NAME.exec(n)![1]!;
  const woche = (n: string): string => String(Math.floor((Date.parse(tag(n)) / TAG + 3) / 7)); // Montag bis Sonntag
  const bleibt = new Set<string>();
  for (const [gruppe, anzahl] of [[tag, 7], [woche, 4], [(n: string) => tag(n).slice(0, 7), 12]] as const) {
    const da = new Set<string>();
    for (const n of [...namen].sort().reverse()) { if (da.size === anzahl) break; if (!da.has(gruppe(n))) { da.add(gruppe(n)); bleibt.add(n); } }
  }
  return bleibt;
}

/* ---------- Sichern ---------- */
/** Wie viele Zeilen jede Tabelle hat. Damit wird der Abzug mit dem Original verglichen. */
async function zaehle(sql: Sql): Promise<string> {
  const tabellen = await sql<{ t: string }[]>`select tablename as t from pg_tables where schemaname = 'public' order by 1`;
  const zahl: string[] = [];
  for (const { t } of tabellen) zahl.push(`${t} ${(await sql<{ n: string }[]>`select count(*) as n from ${sql(t)}`)[0]!.n}`);
  return zahl.join('\n');
}
/** Spielt einen Abzug in eine eigene Datenbank ein und gibt zurück, was darin steht. */
export async function spieleEin(z: Zugang, name: string, ordner: string, abzug: string): Promise<string> {
  const verwaltung = verbinde(z, 'besitzer', 'postgres', 1);
  try { await verwaltung`drop database if exists ${verwaltung(name)} with (force)`; await neueDatenbank(verwaltung, name); } finally { await verwaltung.end(); }
  await programm(z, 'pg_restore', ['-d', name, '--exit-on-error', '--single-transaction', abzug], ordner);
  const neu = verbinde(z, 'besitzer', name, 1);
  try { return await zaehle(neu); } finally { await neu.end(); }
}

export async function sichere(z: Zugang, ordner: string, orte: string[], fuer: KeyObject, jetzt = new Date()): Promise<{ datei: string; fehlt: string[] }> {
  const abzug = 'sicherung.tmp';
  rmSync(join(ordner, abzug), { force: true });
  const sql = verbinde(z, 'besitzer', 'mein_staat', 1);
  try {
    // Gezählt wird genau der Stand, den auch pg_dump sieht. Sonst stimmten die Zahlen nicht, wenn nebenher jemand arbeitet.
    const soll = await sql.begin('isolation level repeatable read read only', async (t) => {
      const [{ id } = { id: '' }] = await t<{ id: string }[]>`select pg_export_snapshot() as id`;
      await programm(z, 'pg_dump', ['-d', 'mein_staat', '-Fc', `--snapshot=${id}`, '-f', abzug], ordner);
      return zaehle(t as unknown as Sql);
    });
    if (await spieleEin(z, PROBE, ordner, abzug) !== soll) throw new Error('Die Probe ergab andere Zahlen als die Datenbank.');
    const datei = `mein-staat-${jetzt.toISOString().slice(0, 19).replaceAll(':', '-')}.sicherung`;
    const fertig = join(ordner, 'sicherung.neu');
    await verschluessle(join(ordner, abzug), fertig, fuer);
    const fehlt: string[] = [];
    for (const ort of orte) {
      try {
        mkdirSync(ort, { recursive: true, mode: 0o700 });
        await copyFile(fertig, join(ort, `${datei}.teil`));
        renameSync(join(ort, `${datei}.teil`), join(ort, datei)); // erst jetzt gilt sie als vollständig
        const alle = sicherungen(ort); const bleibt = behalte(alle);
        for (const x of alle) if (!bleibt.has(x)) rmSync(join(ort, x));
      } catch { fehlt.push(ort); }
    }
    rmSync(fertig, { force: true });
    return { datei, fehlt };
  } finally {
    await sql`drop database if exists ${sql(PROBE)} with (force)`.catch(() => {});
    await sql.end();
    rmSync(join(ordner, abzug), { force: true });
  }
}

/** Sichert beim Start und danach jede Stunde, wenn die letzte Sicherung älter als ein Tag ist. Scheitert es, gibt es einen Alarm. */
export function sichereTaeglich(z: Zugang, ordner: string, weitere: string[], melde: (t: string) => void, alarm: (t: string) => void): { stoppe: () => void; jetzt: Promise<void> } {
  const orte = [join(ordner, 'sicherungen'), ...weitere];
  const fuer = schluessel(ordner);
  let laeuft = false, zu = false;
  const pruefe = async (): Promise<void> => {
    const letzte = Math.min(...orte.map((o) => { const n = sicherungen(o)[0]; return n ? statSync(join(o, n)).mtimeMs : 0; }));
    if (laeuft || zu || Date.now() - letzte < TAG) return;
    laeuft = true;
    try {
      const { datei, fehlt } = await sichere(z, ordner, orte, fuer);
      melde(`Datenbank gesichert und Probe bestanden: ${datei}`);
      if (fehlt.length) alarm(`Die Sicherung ließ sich hier nicht ablegen: ${fehlt.join(', ')}`);
    } catch { if (!zu) alarm('Die tägliche Sicherung ist gescheitert. Der nächste Versuch läuft in einer Stunde.'); } finally { laeuft = false; }
  };
  const uhr = setInterval(() => void pruefe(), 36e5);
  return { stoppe: () => { zu = true; clearInterval(uhr); }, jetzt: pruefe() };
}
