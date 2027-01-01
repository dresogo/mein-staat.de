// Liest daten/einstellungen.json. Ohne diese Datei gelten die Vorgaben. Vorlage: betrieb/einstellungen.beispiel.json
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';

export interface Einstellungen {
  /** Weitere Ordner für die Sicherungen, am besten auf einer anderen Festplatte oder einem anderen Rechner. */
  sicherungen: string[];
  /** Ordner für das Protokoll. */
  protokoll: string;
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

export function leseEinstellungen(ordner: string): Einstellungen {
  const datei = join(ordner, 'einstellungen.json');
  let roh: unknown = {};
  try { if (existsSync(datei)) roh = JSON.parse(readFileSync(datei, 'utf8').replace(/^\uFEFF/, '')); } catch { throw new Error('einstellungen.json lässt sich nicht lesen. In Pfaden muss jeder Backslash doppelt stehen, zum Beispiel "E:\\\\Sicherungen".'); }
  const o = objekt(roh, '', ['sicherungen', 'protokoll']);
  if (o['sicherungen'] !== undefined && !Array.isArray(o['sicherungen'])) throw fehler('sicherungen');
  return {
    sicherungen: ((o['sicherungen'] ?? []) as unknown[]).map((x) => pfad(x, 'sicherungen')),
    protokoll: o['protokoll'] === undefined ? join(ordner, 'protokoll') : pfad(o['protokoll'], 'protokoll'),
  };
}
