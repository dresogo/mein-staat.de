// Passwörter, zweiter Faktor, Sitzungen und die Bremse gegen Durchprobieren.
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { Sql } from 'postgres';
import { istRolle, type Amtsrolle } from '../beispiel/src/konten.ts';

/** Wer angemeldet ist. Bürger haben `ich`, Beschäftigte eine `rolle`, nie beides. */
export interface Wer { konto: number; name: string; ich?: string; verein?: { id: string; name: string }; rolle?: Amtsrolle; geboren: string; anschrift: string; nachweis: string[]; sitzung: Buffer }

const MIN = 60_000;
export const GRENZEN = {
  ruhe: { buerger: 30 * MIN, amt: 15 * MIN }, // so lange bleibt man ohne Zutun angemeldet
  laengstens: 8 * 60 * MIN, code: 5 * MIN,
  fenster: 15 * MIN, jeKonto: 10, jeAnschluss: 40, // Fehlversuche
  gleichzeitig: 2, warten: 20, // jede Passwortprüfung braucht 128 MB
};

/* ---------- Passwort ---------- */
const [LOG_N, R, P] = [17, 8, 1]; // Empfehlung von OWASP für scrypt
const rechne = (passwort: string, salz: Buffer, n = LOG_N, r = R, p = P): Promise<Buffer> => new Promise((ok, nein) =>
  scrypt(passwort.normalize('NFKC'), salz, 32, { N: 2 ** n, r, p, maxmem: 2 ** n * r * 256 }, (e, k) => (e ? nein(e) : ok(k))));
export async function verschluessle(passwort: string): Promise<string> {
  const salz = randomBytes(16);
  return ['scrypt', LOG_N, R, P, salz.toString('base64'), (await rechne(passwort, salz)).toString('base64')].join('$');
}
async function stimmt(passwort: string, gespeichert: string): Promise<boolean> {
  const [, n, r, p, salz = '', soll = ''] = gespeichert.split('$');
  return timingSafeEqual(await rechne(passwort, Buffer.from(salz, 'base64'), Number(n), Number(r), Number(p)), Buffer.from(soll, 'base64'));
}
// Auch bei unbekannter Kennung wird gerechnet, sonst verriete die kürzere Wartezeit, welche Konten es gibt.
const ATTRAPPE = `scrypt$${LOG_N}$${R}$${P}$${randomBytes(16).toString('base64')}$${randomBytes(32).toString('base64')}`;

/* ---------- Zweiter Faktor nach RFC 6238 ---------- */
const SCHRITT = 30_000;
export function totp(geheim: Buffer, zaehler: number): string {
  const z = Buffer.alloc(8); z.writeBigUInt64BE(BigInt(zaehler));
  const h = createHmac('sha1', geheim).update(z).digest();
  return String((h.readUInt32BE(h[19]! & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
export const jetztCode = (geheim: Buffer, ms = Date.now()): string => totp(geheim, Math.floor(ms / SCHRITT));

/* ---------- Anmelden ---------- */
const pruefsumme = (t: string | Buffer): Buffer => createHash('sha256').update(t).digest();
export type Ausgang = { schluessel: string; stufe: 1 | 2 } | { grund: 'falsch' | 'gesperrt' | 'voll' };
export interface Melder { alarm: (text: string) => void; zeigeCode?: (kennung: string, code: string) => void }

export class Anmeldung {
  private laufend = 0;
  private schlange: (() => void)[] = [];
  private readonly sql: Sql;
  private readonly melder: Melder;
  constructor(sql: Sql, melder: Melder) { this.sql = sql; this.melder = melder; }

  /** Zählt vor der Prüfung. So helfen auch viele gleichzeitige Versuche nicht. */
  private async zaehle(schluessel: Buffer, hoechstens: number, wer: string, konto: number | null): Promise<boolean> {
    const [x] = await this.sql<{ anzahl: number }[]>`
      insert into versuche values (${schluessel}, 1, now()) on conflict (schluessel) do update set
        anzahl = case when versuche.seit < now() - ${GRENZEN.fenster / 1000} * interval '1 second' then 1 else versuche.anzahl + 1 end,
        seit = case when versuche.seit < now() - ${GRENZEN.fenster / 1000} * interval '1 second' then now() else versuche.seit end
      returning anzahl`;
    if (x!.anzahl === hoechstens + 1) { await this.merke(konto, 'Alarm: Durchprobieren'); this.melder.alarm(`Zu viele Anmeldeversuche, ${wer} ist für ${GRENZEN.fenster / MIN} Minuten gesperrt.`); }
    return x!.anzahl <= hoechstens;
  }
  private merke(konto: number | null, was: string) { return this.sql`insert into protokoll (konto, was) values (${konto}, ${was})`; }

  private async rechnePlatz<T>(tun: () => Promise<T>): Promise<T | undefined> {
    if (this.laufend >= GRENZEN.gleichzeitig) {
      if (this.schlange.length >= GRENZEN.warten) return undefined;
      await new Promise<void>((r) => this.schlange.push(r));
    } else this.laufend++;
    try { return await tun(); } finally { const n = this.schlange.shift(); if (n) n(); else this.laufend--; }
  }

  async anmelden(kennung: string, passwort: string, anschluss: string): Promise<Ausgang> {
    const name = kennung.trim().toLowerCase().slice(0, 60);
    const [k] = await this.sql<{ id: number; passwort: string; rolle: string | null; totp: Buffer | null }[]>`select id, passwort, rolle, totp from konten where kennung = ${name.replace(/\0/g, '')}`;
    const vom = pruefsumme(`a:${anschluss}`);
    const fuer = pruefsumme(`k:${name}`);
    // Nacheinander: Ein gesperrter Anschluss soll fremde Konten nicht weiter zuzählen können.
    if (!await this.zaehle(vom, GRENZEN.jeAnschluss, 'ein Anschluss', null) || !await this.zaehle(fuer, GRENZEN.jeKonto, k ? `Konto ${k.id}` : 'eine unbekannte Kennung', k?.id ?? null)) return { grund: 'gesperrt' };
    const ok = await this.rechnePlatz(() => stimmt(passwort.slice(0, 200), k?.passwort ?? ATTRAPPE));
    if (ok === undefined) return { grund: 'voll' };
    if (!ok || !k) {
      if (k) { await this.sql`update konten set fehler = fehler + 1 where id = ${k.id}`; await this.merke(k.id, 'Passwort falsch'); }
      return { grund: 'falsch' };
    }
    await this.sql`update versuche set anzahl = anzahl - 1 where schluessel = ${vom} and anzahl > 0`;
    if (!k.rolle) { await this.sql`delete from versuche where schluessel = ${fuer}`; return this.oeffne(k.id, 2); }
    this.melder.zeigeCode?.(name, jetztCode(k.totp!));
    return this.oeffne(k.id, 1);
  }

  async code(schluessel: string, eingabe: string): Promise<Ausgang> {
    const hash = pruefsumme(schluessel);
    const [k] = await this.sql<{ id: number; kennung: string; totp: Buffer; totp_zuletzt: string }[]>`
      select k.id, k.kennung, k.totp, k.totp_zuletzt from sitzungen s join konten k on k.id = s.konto where s.hash = ${hash} and s.stufe = 1 and s.erstellt > now() - ${GRENZEN.code / 1000} * interval '1 second'`;
    if (!k) return { grund: 'gesperrt' };
    if (!await this.zaehle(pruefsumme(`k:${k.kennung}`), GRENZEN.jeKonto, `Konto ${k.id}`, k.id)) { await this.sql`delete from sitzungen where hash = ${hash}`; return { grund: 'gesperrt' }; }
    const mitte = Math.floor(Date.now() / SCHRITT);
    const gib = eingabe.replace(/\s/g, '');
    const zaehler = [mitte - 1, mitte, mitte + 1].find((z) => /^\d{6}$/.test(gib) && timingSafeEqual(Buffer.from(totp(k.totp, z)), Buffer.from(gib)));
    // Der Vergleich in der Datenbank sorgt dafür, dass jeder Code nur einmal gilt, auch bei zwei gleichzeitigen Versuchen.
    if (zaehler === undefined || !(await this.sql`update konten set totp_zuletzt = ${zaehler} where id = ${k.id} and totp_zuletzt < ${zaehler}`).count) {
      await this.sql`update konten set fehler = fehler + 1 where id = ${k.id}`; await this.merke(k.id, 'Code falsch');
      return { grund: 'falsch' };
    }
    await this.sql`delete from versuche where schluessel = ${pruefsumme(`k:${k.kennung}`)}`;
    await this.sql`delete from sitzungen where hash = ${hash}`; // danach gilt ein neuer Schlüssel
    return this.oeffne(k.id, 2);
  }

  private async oeffne(konto: number, stufe: 1 | 2): Promise<Ausgang> {
    const schluessel = randomBytes(32).toString('base64url');
    await this.sql`insert into sitzungen (hash, konto, stufe) values (${pruefsumme(schluessel)}, ${konto}, ${stufe})`;
    if (stufe === 2) {
      await this.sql`update konten set davor = angemeldet, angemeldet = now(), fehler_davor = fehler, fehler = 0 where id = ${konto}`;
      await this.merke(konto, 'Angemeldet');
    }
    return { schluessel, stufe };
  }

  /* ---------- Sitzungen ---------- */
  /** `still` ist eine Nachfrage ohne Zutun des Menschen. Sie verlängert die Sitzung nicht. */
  async wer(schluessel: string, still = false): Promise<Wer | 'code' | undefined> {
    if (!/^[\w-]{43}$/.test(schluessel)) return undefined;
    const hash = pruefsumme(schluessel);
    const [s] = await this.sql<{ stufe: number; konto: number; name: string; rolle: string | null; inhaber: string | null; geboren: string | null; anschrift: string | null; nachweis: string[]; verein: string | null; vereinsname: string | null }[]>`
      select s.stufe, s.konto, s.nachweis, k.name, k.rolle, k.inhaber, i.geboren, i.anschrift, v.id as verein, v.name as vereinsname
      from sitzungen s join konten k on k.id = s.konto left join inhaber i on i.id = k.inhaber
        left join lateral (select x.id, x.name from vertretungen t join inhaber x on x.id = t.verein where t.konto = k.id order by x.id limit 1) v on true
      where s.hash = ${hash} and s.erstellt > now() - (case s.stufe when 1 then ${GRENZEN.code / 1000}::float8 else ${GRENZEN.laengstens / 1000}::float8 end) * interval '1 second'
        and s.zuletzt > now() - (case when k.rolle is null then ${GRENZEN.ruhe.buerger / 1000}::float8 else ${GRENZEN.ruhe.amt / 1000}::float8 end) * interval '1 second'`;
    if (!s) return undefined;
    if (s.stufe === 1) return 'code';
    if (!still) await this.sql`update sitzungen set zuletzt = now() where hash = ${hash} and zuletzt < now() - interval '10 seconds'`;
    const grund = { konto: s.konto, name: s.name, geboren: s.geboren ?? '', anschrift: s.anschrift ?? '', nachweis: s.nachweis, sitzung: hash };
    if (s.rolle !== null) return istRolle(s.rolle) ? { ...grund, rolle: s.rolle } : undefined;
    return { ...grund, ich: s.inhaber!, ...(s.verein ? { verein: { id: s.verein, name: s.vereinsname! } } : {}) };
  }
  async setzeNachweis(w: Wer, nachweis: string[]): Promise<void> { await this.sql`update sitzungen set nachweis = ${nachweis} where hash = ${w.sitzung}`; }
  async abmelden(schluessel: string): Promise<void> {
    const [x] = await this.sql<{ konto: number }[]>`delete from sitzungen where hash = ${pruefsumme(schluessel)} returning konto`;
    if (x) await this.merke(x.konto, 'Abgemeldet');
  }
  async ueberallAbmelden(w: Wer): Promise<void> { await this.sql`delete from sitzungen where konto = ${w.konto}`; await this.merke(w.konto, 'Überall abgemeldet'); }
  async uebersicht(w: Wer) {
    const [k] = await this.sql<{ davor: Date | null; fehler_davor: number }[]>`select davor, fehler_davor from konten where id = ${w.konto}`;
    const sitzungen = await this.sql<{ erstellt: Date; zuletzt: Date; diese: boolean }[]>`select erstellt, zuletzt, hash = ${w.sitzung} as diese from sitzungen where konto = ${w.konto} and stufe = 2 and erstellt > now() - ${GRENZEN.laengstens / 1000} * interval '1 second' and zuletzt > now() - ${(w.rolle ? GRENZEN.ruhe.amt : GRENZEN.ruhe.buerger) / 1000} * interval '1 second' order by zuletzt desc`;
    return { davor: k!.davor, fehler: k!.fehler_davor, sitzungen: [...sitzungen] };
  }
  async aufraeumen(): Promise<void> {
    await this.sql`delete from sitzungen where erstellt < now() - ${GRENZEN.laengstens / 1000} * interval '1 second' or (stufe = 1 and erstellt < now() - ${GRENZEN.code / 1000} * interval '1 second')`;
    await this.sql`delete from versuche where seit < now() - ${GRENZEN.fenster / 1000} * interval '1 second'`;
  }
}
