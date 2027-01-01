// Passwörter, zweiter Faktor, Sitzungen und die Bremse gegen Durchprobieren.
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { Sql } from 'postgres';
import { istRolle, type Amtsrolle } from '../beispiel/src/konten.ts';
import type { Ausgewiesen } from './bundid.ts';

/** Wer angemeldet ist. Bürger haben `ich`, Beschäftigte eine `rolle`, nie beides. */
export interface Wer { konto: number; name: string; ich?: string; verein?: { id: string; name: string }; rolle?: Amtsrolle; geboren: string; anschrift: string; nachweis: string[]; sitzung: Buffer; geraet: number | null; eigenes: boolean; passwort: boolean }

const MIN = 60_000;
export const GRENZEN = {
  ruhe: { buerger: 30 * MIN, amt: 15 * MIN }, // so lange bleibt man ohne Zutun angemeldet
  laengstens: 8 * 60 * MIN, code: 5 * MIN,
  fenster: 15 * MIN, jeKonto: 10, jeAnschluss: 40, // Fehlversuche
  gleichzeitig: 2, warten: 20, // jede Passwortprüfung braucht 128 MB
  geraete: 20, geraetTage: 400,
  passwort: { mindestens: 12, hoechstens: 200 },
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

const OFT = ['passwort', 'password', 'qwertz', 'qwerty', 'asdf', 'yxcv', '1234', '4321', 'abcd', 'hallo', 'geheim', 'willkommen', 'sommer', 'winter', 'mein-staat', 'meinstaat', 'musterstadt', '2025', '2026', '2027'];
/** Länge zählt mehr als Sonderzeichen. Häufige Wörter und der eigene Name zählen nicht mit, weil Angreifer damit anfangen. */
export function pruefePasswort(neu: string, alt: string, kennung: string, name: string): string | undefined {
  if (neu.length < GRENZEN.passwort.mindestens) return `Das neue Passwort braucht mindestens ${GRENZEN.passwort.mindestens} Zeichen.`;
  if (neu.length > GRENZEN.passwort.hoechstens) return `Das neue Passwort darf höchstens ${GRENZEN.passwort.hoechstens} Zeichen haben.`;
  if (neu.normalize('NFKC') === alt.normalize('NFKC')) return 'Das neue Passwort ist dasselbe wie das alte.';
  const rest = [...OFT, kennung, ...name.toLowerCase().split(/\s+/)].filter((x) => x.length > 2).reduce((t, x) => t.replaceAll(x, ''), neu.toLowerCase());
  return rest.length < 8 || new Set(rest).size < 5 ? 'Das neue Passwort ist zu leicht zu erraten. Nehmen Sie zum Beispiel vier Wörter, die nichts miteinander zu tun haben.' : undefined;
}

/* ---------- Gerät ---------- */
/** Woran jemand sein Gerät in der Liste wiedererkennt. Mehr als das wird vom Browser nicht gespeichert. */
export function geraetName(kopf = ''): string {
  const browser = /Edg/.test(kopf) ? 'Edge' : /OPR/.test(kopf) ? 'Opera' : /Firefox|FxiOS/.test(kopf) ? 'Firefox' : /Chrome|CriOS/.test(kopf) ? 'Chrome' : /Safari/.test(kopf) ? 'Safari' : 'Ein Browser';
  const system = /iPhone/.test(kopf) ? 'einem iPhone' : /iPad/.test(kopf) ? 'einem iPad' : /Android/.test(kopf) ? 'einem Android-Gerät' : /Windows/.test(kopf) ? 'einem Windows-Rechner' : /Mac OS/.test(kopf) ? 'einem Mac' : /Linux|CrOS/.test(kopf) ? 'einem Linux-Rechner' : 'einem unbekannten Gerät';
  return `${browser} auf ${system}`;
}
/* ---------- Angaben aus der BundID ---------- */
const norm = (t: string): string => t.normalize('NFC').toUpperCase().replace(/[\s-]+/g, ' ').trim(); // im Ausweis steht MÜLLER oder GROSS statt Groß
/** Im Ausweis stehen alle Vornamen, im Konto oft nur der erste. */
const gleicherName = (name: string, p: Ausgewiesen): boolean => [p.vorname, p.vorname.trim().split(/\s+/)[0]!].some((v) => norm(`${v} ${p.name}`) === norm(name));
export const geburtstag = (iso: string): string => new Date(`${iso}T12:00:00Z`).toLocaleDateString('de-DE', { dateStyle: 'long', timeZone: 'UTC' });
const lesbar = (t: string): string => (t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (x) => x.toUpperCase()) : t);

/** Der Browser, der sich gerade anmeldet. `schluessel` ist der Wert aus seinem Cookie, falls er schon einen hat. */
export interface Geraet { schluessel: string; name: string }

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
export type Ausgang = { schluessel: string; stufe: 1 | 2; geraet?: string } | { grund: 'falsch' | 'gesperrt' | 'voll' };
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

  async anmelden(kennung: string, passwort: string, anschluss: string, geraet: Geraet): Promise<Ausgang> {
    const name = kennung.trim().toLowerCase().slice(0, 60);
    const [k] = await this.sql<{ id: number; passwort: string | null; rolle: string | null; totp: Buffer | null }[]>`select id, passwort, rolle, totp from konten where kennung = ${name.replace(/\0/g, '')}`;
    const vom = pruefsumme(`a:${anschluss}`);
    const fuer = pruefsumme(`k:${name}`);
    // Nacheinander: Ein gesperrter Anschluss soll fremde Konten nicht weiter zuzählen können.
    if (!await this.zaehle(vom, GRENZEN.jeAnschluss, 'ein Anschluss', null) || !await this.zaehle(fuer, GRENZEN.jeKonto, k ? `Konto ${k.id}` : 'eine unbekannte Kennung', k?.id ?? null)) return { grund: 'gesperrt' };
    const ok = await this.rechnePlatz(() => stimmt(passwort.slice(0, 200), k?.passwort ?? ATTRAPPE));
    if (ok === undefined) return { grund: 'voll' };
    if (!ok || !k?.passwort) {
      if (k) { await this.sql`update konten set fehler = fehler + 1 where id = ${k.id}`; await this.merke(k.id, 'Passwort falsch'); }
      return { grund: 'falsch' };
    }
    await this.sql`update versuche set anzahl = anzahl - 1 where schluessel = ${vom} and anzahl > 0`;
    if (!k.rolle) { await this.sql`delete from versuche where schluessel = ${fuer}`; return this.oeffne(k.id, geraet); }
    this.melder.zeigeCode?.(name, jetztCode(k.totp!));
    return this.neueSitzung(k.id, 1, null);
  }

  async code(schluessel: string, eingabe: string, geraet: Geraet): Promise<Ausgang> {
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
    return this.oeffne(k.id, geraet, true);
  }

  private async neueSitzung(konto: number, stufe: 1 | 2, geraet: number | null): Promise<{ schluessel: string; stufe: 1 | 2 }> {
    const schluessel = randomBytes(32).toString('base64url');
    await this.sql`insert into sitzungen (hash, konto, stufe, geraet) values (${pruefsumme(schluessel)}, ${konto}, ${stufe}, ${geraet})`;
    return { schluessel, stufe };
  }
  /** Die Anmeldung ist vollständig. */
  private async oeffne(konto: number, geraet: Geraet, amt = false): Promise<Ausgang> {
    const g = await this.merkeGeraet(konto, geraet, amt);
    const s = await this.neueSitzung(konto, 2, g.id);
    await this.sql`update konten set davor = angemeldet, angemeldet = now(), fehler_davor = fehler, fehler = 0 where id = ${konto}`;
    await this.merke(konto, 'Angemeldet');
    return { ...s, geraet: g.schluessel };
  }

  /* ---------- Geräte ---------- */
  private async merkeGeraet(konto: number, g: Geraet, amt: boolean): Promise<{ id: number; schluessel: string }> {
    const schluessel = /^[\w-]{43}$/.test(g.schluessel) ? g.schluessel : randomBytes(32).toString('base64url');
    const [x] = await this.sql<{ id: number; eigenes: boolean; neu: boolean }[]>`
      insert into geraete (konto, hash, name, eigenes) values (${konto}, ${pruefsumme(schluessel)}, ${g.name}, not exists (select from geraete where konto = ${konto}))
      on conflict (konto, hash) do update set zuletzt = now(), name = excluded.name returning id, eigenes, xmax = 0 as neu`;
    if (x!.neu && !x!.eigenes) {
      await this.merke(konto, 'Neues Gerät');
      if (amt) this.melder.alarm(`Konto ${konto} der Verwaltung hat sich von einem neuen Gerät angemeldet.`);
      // Nicht bestätigte gehen zuerst. So kann niemand mit vielen Anmeldungen die eigenen Geräte verdrängen.
      await this.sql`delete from geraete where id in (select id from geraete where konto = ${konto} and id <> ${x!.id} order by eigenes desc, zuletzt desc offset ${GRENZEN.geraete - 1})`;
    }
    return { id: x!.id, schluessel };
  }
  /** Geräte, zu denen noch niemand Ja oder Nein gesagt hat. Nur ein eigenes Gerät erfährt davon und darf antworten. */
  async neueGeraete(w: Wer): Promise<{ id: number; name: string; erstellt: Date }[]> {
    return w.eigenes ? [...await this.sql<{ id: number; name: string; erstellt: Date }[]>`select id, name, erstellt from geraete where konto = ${w.konto} and not eigenes order by erstellt`] : [];
  }
  async geraet(w: Wer, id: number, meins: boolean): Promise<boolean> {
    if (!w.eigenes || !Number.isSafeInteger(id) || id > 2 ** 31 - 1 || id === w.geraet) return false;
    const r = meins ? await this.sql`update geraete set eigenes = true where id = ${id} and konto = ${w.konto}` : await this.sql`delete from geraete where id = ${id} and konto = ${w.konto}`;
    if (r.count) await this.merke(w.konto, meins ? 'Gerät bestätigt' : 'Gerät entfernt');
    return r.count === 1;
  }

  /* ---------- Passwort ändern ---------- */
  /** Danach sind alle anderen abgemeldet und ihre Geräte unbekannt. Liefert einen neuen Schlüssel oder den Grund, warum nicht. */
  async aenderePasswort(w: Wer, alt: string, neu: string): Promise<{ schluessel: string } | { grund: string }> {
    const [k] = await this.sql<{ kennung: string; passwort: string | null }[]>`select kennung, passwort from konten where id = ${w.konto}`;
    if (!k!.passwort) return { grund: 'Dieses Konto hat kein Passwort. Sie melden sich mit der BundID an.' };
    const passwort = k!.passwort;
    const zaehler = pruefsumme(`p:${w.konto}`); // ein eigener Zähler, sonst könnte eine gekaperte Sitzung die Anmeldung sperren
    if (!await this.zaehle(zaehler, GRENZEN.jeKonto, `das Ändern des Passworts von Konto ${w.konto}`, w.konto)) return { grund: 'Zu viele Versuche. Bitte warten Sie 15 Minuten.' };
    const ok = await this.rechnePlatz(() => stimmt(alt.slice(0, GRENZEN.passwort.hoechstens), passwort));
    if (ok === undefined) return { grund: 'Gerade ist viel los. Bitte versuchen Sie es gleich noch einmal.' };
    if (!ok) { await this.merke(w.konto, 'Passwort falsch'); return { grund: 'Das bisherige Passwort stimmt nicht.' }; }
    const grund = pruefePasswort(neu, alt, k!.kennung, w.name);
    if (grund) return { grund };
    const hash = await this.rechnePlatz(() => verschluessle(neu));
    if (!hash) return { grund: 'Gerade ist viel los. Bitte versuchen Sie es gleich noch einmal.' };
    await this.sql`select passwort_setzen(${w.sitzung}, ${hash})`;
    await this.sql`delete from versuche where schluessel = ${zaehler}`;
    await this.sql`delete from geraete where konto = ${w.konto} and id is distinct from ${w.geraet}`;
    await this.sql`update geraete set eigenes = true where konto = ${w.konto}`;
    return this.neueSitzung(w.konto, 2, w.geraet);
  }

  /* ---------- BundID ---------- */
  /** Anmelden mit einer Person, die sich bei der BundID ausgewiesen hat. Wer neu ist, bekommt ein Konto. */
  async perBundid(p: Ausgewiesen, geraet: Geraet): Promise<Ausgang | { grund: 'verbinden' }> {
    const [k] = await this.sql<{ konto: number }[]>`select konto from bundid_konten where hash = ${p.hash}`;
    if (k) return this.oeffne(k.konto, geraet);
    // Gleicher Name und Geburtstag kommen vor. Deshalb wird kein vorhandenes Konto übernommen, sondern erst verbunden.
    const geboren = geburtstag(p.geboren);
    const aehnlich = await this.sql<{ name: string }[]>`select name from inhaber where geboren = ${geboren}`;
    if (aehnlich.some((x) => gleicherName(x.name, p))) return { grund: 'verbinden' };
    const [n] = await this.sql<{ id: number }[]>`select bundid_anlegen(${p.hash}, ${lesbar(`${p.vorname} ${p.name}`).slice(0, 120)}, ${geboren}, ${`${p.strasse}, ${p.plz} ${p.ort}`}) as id`;
    return this.oeffne(n!.id, geraet);
  }
  /** Verbindet das angemeldete Konto, wenn Name und Geburtstag stimmen. Schon verbunden zählt als Erfolg. */
  async verbinde(w: Wer, p: Ausgewiesen): Promise<boolean> {
    if (!w.ich) return false;
    const da = await this.sql<{ konto: number }[]>`select konto from bundid_konten where hash = ${p.hash} or konto = ${w.konto}`;
    if (da.length) return this.istSelbst(w, p);
    if (w.geboren !== geburtstag(p.geboren) || !gleicherName(w.name, p)) { await this.merke(w.konto, 'BundID einer anderen Person'); return false; }
    await this.sql`select bundid_verbinden(${w.sitzung}, ${p.hash})`;
    return true;
  }
  /** Gehört der gezeigte Ausweis zu diesem Konto? `still`: Bei Befragungen steht nirgends, wann jemand mitgemacht hat. */
  async istSelbst(w: Wer, p: Ausgewiesen, still = false): Promise<boolean> {
    const ja = (await this.sql`select from bundid_konten where hash = ${p.hash} and konto = ${w.konto}`).length === 1;
    if (!ja || !still) await this.merke(w.konto, ja ? 'Mit Ausweis bestätigt' : 'BundID einer anderen Person');
    return ja;
  }

  /* ---------- Sitzungen ---------- */
  /** `still` ist eine Nachfrage ohne Zutun des Menschen. Sie verlängert die Sitzung nicht. */
  async wer(schluessel: string, still = false): Promise<Wer | 'code' | undefined> {
    if (!/^[\w-]{43}$/.test(schluessel)) return undefined;
    const hash = pruefsumme(schluessel);
    const [s] = await this.sql<{ stufe: number; konto: number; name: string; rolle: string | null; inhaber: string | null; geboren: string | null; anschrift: string | null; nachweis: string[]; verein: string | null; vereinsname: string | null; geraet: number | null; eigenes: boolean; passwort: boolean }[]>`
      select k.passwort is not null as passwort, s.stufe, s.konto, s.nachweis, s.geraet, coalesce(g.eigenes, false) as eigenes, k.name, k.rolle, k.inhaber, i.geboren, i.anschrift, v.id as verein, v.name as vereinsname
      from sitzungen s join konten k on k.id = s.konto left join inhaber i on i.id = k.inhaber left join geraete g on g.id = s.geraet
        left join lateral (select x.id, x.name from vertretungen t join inhaber x on x.id = t.verein where t.konto = k.id order by x.id limit 1) v on true
      where s.hash = ${hash} and s.erstellt > now() - (case s.stufe when 1 then ${GRENZEN.code / 1000}::float8 else ${GRENZEN.laengstens / 1000}::float8 end) * interval '1 second'
        and s.zuletzt > now() - (case when k.rolle is null then ${GRENZEN.ruhe.buerger / 1000}::float8 else ${GRENZEN.ruhe.amt / 1000}::float8 end) * interval '1 second'`;
    if (!s) return undefined;
    if (s.stufe === 1) return 'code';
    if (!still) await this.sql`update sitzungen set zuletzt = now() where hash = ${hash} and zuletzt < now() - interval '10 seconds'`;
    const grund = { konto: s.konto, name: s.name, geboren: s.geboren ?? '', anschrift: s.anschrift ?? '', nachweis: s.nachweis, sitzung: hash, geraet: s.geraet, eigenes: s.eigenes, passwort: s.passwort };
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
    const sitzungen = await this.sql<{ erstellt: Date; zuletzt: Date; diese: boolean; name: string | null }[]>`select erstellt, zuletzt, hash = ${w.sitzung} as diese, (select name from geraete g where g.id = geraet) as name from sitzungen where konto = ${w.konto} and stufe = 2 and erstellt > now() - ${GRENZEN.laengstens / 1000} * interval '1 second' and zuletzt > now() - ${(w.rolle ? GRENZEN.ruhe.amt : GRENZEN.ruhe.buerger) / 1000} * interval '1 second' order by zuletzt desc`;
    const geraete = await this.sql<{ id: number; name: string; eigenes: boolean; zuletzt: Date; dieses: boolean }[]>`select id, name, eigenes, zuletzt, id is not distinct from ${w.geraet} as dieses from geraete where konto = ${w.konto} order by zuletzt desc`;
    const bundid = (await this.sql`select from bundid_konten where konto = ${w.konto}`).length === 1;
    return { bundid, davor: k!.davor, fehler: k!.fehler_davor, sitzungen: [...sitzungen], geraete: [...geraete] };
  }
  async aufraeumen(): Promise<void> {
    await this.sql`delete from sitzungen where erstellt < now() - ${GRENZEN.laengstens / 1000} * interval '1 second' or (stufe = 1 and erstellt < now() - ${GRENZEN.code / 1000} * interval '1 second')`;
    await this.sql`delete from versuche where seit < now() - ${GRENZEN.fenster / 1000} * interval '1 second'`;
    await this.sql`delete from geraete where zuletzt < now() - ${GRENZEN.geraetTage} * interval '1 day'`;
  }
}
