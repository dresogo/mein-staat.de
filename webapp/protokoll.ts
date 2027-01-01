// Schreibt das Protokoll der Datenbank laufend in Dateien an einem anderen Ort, dazu jeden Alarm.
// Jede Zeile enthält die Prüfsumme der vorigen. Wer eine Zeile ändert oder herausnimmt, unterbricht die Kette, und der nächste Start schlägt Alarm.
import { createHash } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, truncateSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import type { Sql } from 'postgres';

interface Eintrag { nr?: number; am: string; konto?: number | null; was: string; vorgang?: string | null }
const ANFANG = '0'.repeat(64);
const WIEDERHERGESTELLT = 'Datenbank wiederhergestellt';
const ZURUECK = 500; // gleichzeitige Vorgänge können ihre Nummern in anderer Reihenfolge abschließen
const DATEI = /^protokoll-\d{4}-\d\d\.jsonl$/;
const summe = (vorher: string, inhalt: string): string => createHash('sha256').update(vorher).update(inhalt).digest('hex');

/** Liest alle Dateien und prüft die Kette. `bruch` nennt die erste Stelle, an der sie nicht stimmt. */
export function pruefeKette(ordner: string): { eintraege: Eintrag[]; letzte: string; bruch?: string } {
  const eintraege: Eintrag[] = [];
  let letzte = ANFANG; let bruch: string | undefined;
  for (const datei of existsSync(ordner) ? readdirSync(ordner).filter((x) => DATEI.test(x)).sort() : []) {
    const zeilen = readFileSync(join(ordner, datei), 'utf8').split('\n');
    zeilen.forEach((z, i) => {
      if (!z) return;
      try {
        const { summe: s, ...e } = JSON.parse(z) as Eintrag & { summe: string };
        if (s !== summe(letzte, JSON.stringify(e))) bruch ??= `${datei}, Zeile ${i + 1}`;
        letzte = s; eintraege.push(e);
      } catch { bruch ??= `${datei}, Zeile ${i + 1}`; }
    });
  }
  return { eintraege, letzte, ...(bruch ? { bruch } : {}) };
}

/** Ein Stromausfall kann die letzte Zeile halb geschrieben zurücklassen. Sie fällt weg und kommt neu aus der Datenbank. */
function kuerze(ordner: string): void {
  const datei = existsSync(ordner) ? readdirSync(ordner).filter((x) => DATEI.test(x)).sort().at(-1) : undefined;
  if (!datei) return;
  const roh = readFileSync(join(ordner, datei));
  if (roh.length && roh.at(-1) !== 10) truncateSync(join(ordner, datei), roh.lastIndexOf(10) + 1);
}

export class Protokoll {
  private letzte = ANFANG;
  private gesehen = new Set<number>();
  private bis = 0;
  private boden = 0; // bis hierher stand alles schon vor der letzten Wiederherstellung im Protokoll
  private wartend: Eintrag[] = [];
  private uhr: NodeJS.Timeout | undefined;
  private gestoert = false;
  private laeuft: Promise<void> = Promise.resolve();
  private ordner: string;
  private sql: Sql;
  private melde: (t: string) => void;
  constructor(ordner: string, sql: Sql, melde: (t: string) => void) { this.ordner = ordner; this.sql = sql; this.melde = melde; }

  /** Prüft zuerst, ob Dateien und Datenbank noch zusammenpassen, und schreibt dann alle zwei Sekunden mit. */
  async starte(): Promise<void> {
    kuerze(this.ordner);
    const { eintraege, letzte, bruch } = pruefeKette(this.ordner);
    this.letzte = letzte;
    if (bruch) this.alarm(`Das Protokoll wurde verändert (${bruch}).`);
    // Nach einer Wiederherstellung fehlen in der Datenbank mit Recht Einträge, deshalb zählt nur, was danach kam.
    const ab = eintraege.findLastIndex((e) => e.was === WIEDERHERGESTELLT);
    this.boden = this.bis = eintraege[ab]?.nr ?? 0;
    const danach = eintraege.slice(ab + 1).filter((e) => e.nr !== undefined);
    for (const e of danach) { this.gesehen.add(e.nr!); this.bis = Math.max(this.bis, e.nr!); }
    const soll = danach.slice(-10_000); // die jüngsten, damit der Start auch nach Jahren schnell bleibt
    if (soll.length) {
      const ist = new Map((await this.zeilen(Math.min(...soll.map((e) => e.nr!)) - 1)).map((e) => [e.nr!, JSON.stringify(e)]));
      const falsch = soll.filter((e) => ist.get(e.nr!) !== JSON.stringify(e)).length;
      if (falsch) this.alarm(`In der Datenbank fehlen ${falsch} Einträge des Protokolls, oder sie wurden verändert.`);
      if (Math.max(0, ...ist.keys()) < this.bis) { // die Datenbank zählt von vorn, sonst bliebe alles Neue liegen
        this.wartend.push({ nr: 0, am: new Date().toISOString(), was: WIEDERHERGESTELLT });
        this.boden = this.bis = 0; this.gesehen.clear();
      }
    }
    await this.hole();
    this.uhr = setInterval(() => void this.hole(), 2_000);
    this.uhr.unref();
  }
  private async zeilen(nach: number): Promise<Eintrag[]> {
    const z = await this.sql<{ nr: string; am: Date; konto: number | null; was: string; vorgang: string | null }[]>`select nr, am, konto, was, vorgang from protokoll where nr > ${nach} order by nr`;
    return z.map((x) => ({ nr: Number(x.nr), am: x.am.toISOString(), konto: x.konto, was: x.was, vorgang: x.vorgang }));
  }
  /** Ein Alarm erscheint sofort und steht danach auch in der Datei. */
  alarm(t: string): void { this.melde(t); this.wartend.push({ am: new Date().toISOString(), was: `ALARM: ${t}` }); }

  hole(): Promise<void> {
    this.laeuft = this.laeuft.then(async () => {
      try {
        const neu = (await this.zeilen(Math.max(this.boden, this.bis - ZURUECK))).filter((e) => !this.gesehen.has(e.nr!));
        const alle = [...this.wartend, ...neu];
        if (!alle.length) return;
        this.schreibe(alle);
        this.wartend.splice(0, alle.length - neu.length);
        for (const e of neu) { this.gesehen.add(e.nr!); this.bis = Math.max(this.bis, e.nr!); }
        for (const n of this.gesehen) if (n <= this.bis - ZURUECK) this.gesehen.delete(n);
        this.gestoert = false;
      } catch {
        // Nichts geht verloren: Die Einträge bleiben in der Datenbank und werden beim nächsten Mal nachgeholt.
        if (!this.gestoert) { this.gestoert = true; this.alarm(`Das Protokoll lässt sich nicht schreiben: ${this.ordner}`); }
      }
    });
    return this.laeuft;
  }
  private schreibe(eintraege: Eintrag[]): void {
    mkdirSync(this.ordner, { recursive: true, mode: 0o700 });
    let kette = this.letzte;
    const zeilen = eintraege.map((e) => { const t = JSON.stringify(e); kette = summe(kette, t); return `${t.slice(0, -1)},"summe":"${kette}"}\n`; });
    const d = openSync(join(this.ordner, `protokoll-${new Date().toISOString().slice(0, 7)}.jsonl`), 'a', 0o600);
    try { writeSync(d, zeilen.join('')); fsyncSync(d); } finally { closeSync(d); }
    this.letzte = kette;
  }
  async stoppe(): Promise<void> { clearInterval(this.uhr); await this.hole(); }

  /** Nach einer Wiederherstellung: vermerken, bis zu welcher Nummer die Sicherung reicht. Von dort an zählt das Protokoll weiter. */
  static vermerke(ordner: string, sicherung: string, nr: number): void {
    kuerze(ordner);
    const p = new Protokoll(ordner, undefined as unknown as Sql, () => {});
    p.letzte = pruefeKette(ordner).letzte;
    const am = new Date().toISOString();
    p.schreibe([{ am, was: `Sicherung ${sicherung}` }, { nr, am, was: WIEDERHERGESTELLT }]);
  }
}
