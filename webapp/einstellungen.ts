// Liest daten/einstellungen.json. Ohne diese Datei gelten die Vorgaben. Vorlage: betrieb/einstellungen.beispiel.json
import { X509Certificate } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import type { BundidZugang } from './bundid.ts';
import { stelleAus } from './zertifikat.ts';

export interface Einstellungen {
  /** Weitere Ordner für die Sicherungen, am besten auf einer anderen Festplatte oder einem anderen Rechner. */
  sicherungen: string[];
  /** Ordner für das Protokoll. */
  protokoll: string;
  /** Die echte BundID. Ohne diese Angaben ist sie nachgestellt. */
  bundid?: BundidZugang;
}
type Roh = Record<string, unknown>;
const fehler = (was: string): Error => new Error(`In einstellungen.json stimmt „${was}“ nicht. Vorlage: betrieb/einstellungen.beispiel.json`);
const objekt = (x: unknown, was: string, erlaubt: string[]): Roh => {
  if (!x || typeof x !== 'object' || Array.isArray(x)) throw fehler(was);
  const fremd = Object.keys(x).find((k) => !erlaubt.includes(k));
  if (fremd) throw fehler(was ? `${was}.${fremd}` : fremd); // Tippfehler sollen auffallen und nicht still wirkungslos bleiben
  return x as Roh;
};
const pfad = (x: unknown, was: string): string => { if (typeof x !== 'string' || !isAbsolute(x)) throw fehler(was); return x; };

const text = (x: unknown, was: string): string => { if (typeof x !== 'string' || !x.trim() || x.length > 2_000) throw fehler(was); return x.trim(); };
/** Nur verschlüsselt. Diese Adressen ruft der Server auf oder schickt Menschen dorthin. */
const adresse = (x: unknown, was: string): string => { const t = text(x, was); if (!URL.canParse(t) || new URL(t).protocol !== 'https:' || new URL(t).username) throw fehler(was); return t; };

function leseBundid(x: unknown, ordner: string): BundidZugang {
  const o = objekt(x, 'bundid', ['anmeldung', 'gegenueber', 'zertifikat', 'kennung', 'name', 'dienst']);
  const zertifikat = readFileSync(pfad(o['zertifikat'], 'bundid.zertifikat'), 'utf8');
  try { if (Date.parse(new X509Certificate(zertifikat).validTo) < Date.now()) throw 0; } catch { throw fehler('bundid.zertifikat'); }
  // Der eigene Schlüssel entsteht beim ersten Mal hier. Zur BundID geht nur das Zertifikat, über /bundid/metadaten.
  const [d, p, z] = [join(ordner, 'bundid'), join(ordner, 'bundid', 'privat.txt'), join(ordner, 'bundid', 'zertifikat.txt')];
  if (!existsSync(z)) { mkdirSync(d, { recursive: true, mode: 0o700 }); const s = stelleAus(text(o['name'], 'bundid.name')); writeFileSync(p, s.privat, { mode: 0o600 }); writeFileSync(z, s.zertifikat); }
  return {
    art: 'echt', anmeldung: adresse(o['anmeldung'], 'bundid.anmeldung'), gegenueber: text(o['gegenueber'], 'bundid.gegenueber'), zertifikat,
    kennung: text(o['kennung'], 'bundid.kennung'), name: text(o['name'], 'bundid.name'), dienst: text(o['dienst'], 'bundid.dienst'),
    schluessel: { privat: readFileSync(p, 'utf8'), zertifikat: readFileSync(z, 'utf8') },
  };
}

export function leseEinstellungen(ordner: string): Einstellungen {
  const datei = join(ordner, 'einstellungen.json');
  let roh: unknown = {};
  try { if (existsSync(datei)) roh = JSON.parse(readFileSync(datei, 'utf8').replace(/^\uFEFF/, '')); } catch { throw new Error('einstellungen.json lässt sich nicht lesen. In Pfaden muss jeder Backslash doppelt stehen, zum Beispiel "E:\\\\Sicherungen".'); }
  const o = objekt(roh, '', ['sicherungen', 'protokoll', 'bundid']);
  if (o['sicherungen'] !== undefined && !Array.isArray(o['sicherungen'])) throw fehler('sicherungen');
  return {
    sicherungen: ((o['sicherungen'] ?? []) as unknown[]).map((x) => pfad(x, 'sicherungen')),
    protokoll: o['protokoll'] === undefined ? join(ordner, 'protokoll') : pfad(o['protokoll'], 'protokoll'),
    ...(o['bundid'] === undefined ? {} : { bundid: leseBundid(o['bundid'], ordner) }),
  };
}
