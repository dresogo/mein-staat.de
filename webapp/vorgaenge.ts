// Lädt, was ein Konto sehen darf, führt eine Handlung aus und speichert das Ergebnis.
// Der Browser schickt nur seine angefangenen Eingaben. Namen, Rollen, Zustände und fremde Vorgänge kommen immer aus der Datenbank.
import type postgres from 'postgres';
import type { Sql } from 'postgres';
import { tue, vermerkeGelesen, vorbelegen, type Antwort, type Eingang, type Lauf } from '../beispiel/src/ablauf.ts';
import type { Anfrage } from '../beispiel/src/anfrage.ts';
import type { Befragung } from '../beispiel/src/befragung.ts';
import { FACHAMT_ZU, istFachamt, kontoArt, siehtAnfrage, siehtAntrag, siehtAuftrag, siehtMeldung, type Amtsrolle, type Fuer } from '../beispiel/src/konten.ts';
import { LEISTUNGEN, type Auftrag, type Fund } from '../beispiel/src/leistung.ts';
import type { Mangel } from '../beispiel/src/mangel.ts';
import { kontoVon, type Datei, type Zustand } from '../beispiel/src/seiten.ts';
import { standardZeiten, type Zeiten } from '../beispiel/src/termine.ts';
import type { Eintrag } from '../beispiel/src/wegweiser.ts';
import type { Antrag } from '../beispiel/src/zuschuss.ts';
import type { Wer } from './anmeldung.ts';
import { als, type Kontext, type Tx } from './datenbank.ts';

export const VORGANG = /^(fr|vf|mm|an)-\d{3,12}$/;
type JSONValue = postgres.JSONValue;
export const GRENZEN = { neueAmTag: 20, termine: 3, groesse: 200_000 };
export type Vorgang = Antrag | Anfrage | Mangel | Auftrag;
/** Was der Browser mitschickt. `server.ts` hat Form und Länge schon geprüft. */
export interface Eingabe { wo: string; fuer: Fuer; felder: Record<string, string>; sichtbar: boolean; tun?: Eingang }

export const kontext = (w: Wer): Kontext => ({ konto: w.konto, ...(w.rolle ? { inhaber: [], rolle: w.rolle } : { inhaber: [w.ich!, ...(w.verein ? [w.verein.id] : [])] }) });
export const handeltFuer = (w: Wer, gewuenscht: Fuer): Fuer => (w.verein && gewuenscht === 'verein' ? 'verein' : 'ich');
export const amtVon = (v: Vorgang): Amtsrolle => ('leistung' in v ? LEISTUNGEN[v.leistung].amt : 'thema' in v ? 'buero' : 'ort' in v ? FACHAMT_ZU[v.stelle] : 'foerderung');
export const inhaberVon = (v: Vorgang): string => ('verein' in v ? v.verein : v.wer);
export const standVon = (v: Vorgang): string => ('status' in v ? v.status : v.stand);
/** Wer mitgemeldet hat, liegt in einer eigenen Tabelle, damit niemand dafür eine fremde Meldung ändern muss. */
export const ablage = (v: Vorgang): JSONValue => { if (!('ort' in v)) return v as unknown as JSONValue; const { auch: _, ...rest } = v; return rest as unknown as JSONValue; };
const alle = (z: Zustand): Vorgang[] => [...z.anfragen, ...z.antraege, ...z.maengel, ...z.auftraege];

/** So steht eine wartende Datei in `anlagen`. Die Abläufe kennen nur diese Namen, nie die Dateien selbst. */
const schluesselVon = (d: Datei): string => `${d.platz}:${d.art || d.name}`;

/* ---------- Laden ---------- */
async function lade(sql: Tx, w: Wer, e: Eingabe): Promise<Zustand> {
  const eigene = kontext(w).inhaber;
  const fuer = handeltFuer(w, e.fuer);
  // Die Bedingung steht hier und noch einmal als Regel in der Datenbank.
  const zeilen = await sql<{ art: string; daten: Vorgang }[]>`select art, daten from vorgaenge where ${w.rolle ? sql`amt = ${w.rolle === 'leitung' || w.rolle === 'kasse' ? 'foerderung' : w.rolle}` : sql`inhaber = any(${eigene})`} order by erstellt, id`;
  const art = <T extends Vorgang>(x: string) => zeilen.filter((v) => v.art === x).map((v) => v.daten as T);
  const zusatz = <T>(wann: boolean, frage: () => PromiseLike<T[]>): PromiseLike<T[]> => (wann ? frage() : Promise.resolve([]));
  const buerger = !w.rolle;
  const maengel = art<Mangel>('mm');

  const [mit, zahl, fremde, zeiten, topf, funde, befragungen, dabei, urne, seiten, suchen, plattform, vorlieben, anhaenge, zahlung] = await Promise.all([
    zusatz(buerger || maengel.length > 0, () => sql<{ mangel: string; inhaber: string }[]>`select mangel, inhaber from mitgemeldet`),
    zusatz(buerger && maengel.length > 0, () => sql<{ mangel: string; zahl: number }[]>`select mangel, zahl from mitgemeldet_zahl where mangel = any(${maengel.map((m) => m.id)})`),
    zusatz(buerger, () => sql<{ id: string; art: string; stand: Mangel['stand']; stelle: Mangel['stelle']; frei: NonNullable<Mangel['frei']>; von: string; zuletzt: string; mit: number }[]>`select * from maengel_oeffentlich where not id = any(${maengel.map((m) => m.id)})`),
    zusatz(buerger || w.rolle === 'buero' || w.rolle === 'betreuung', () => sql<{ zeit: string }[]>`select zeit from belegte_zeiten`),
    zusatz(w.rolle === 'kasse', () => sql<{ stand: Antrag['status']; betrag: number; bewilligt: number; rueckzahlung: number }[]>`select * from foerdertopf where stand in ('eingereicht', 'rueckfrage', 'freigabe')`),
    zusatz<Fund>(buerger || w.rolle === 'buero', async () => (buerger
      ? (await sql<Omit<Fund, 'merkmal' | 'stand'>[]>`select * from fundsachen`).map((f) => ({ ...f, merkmal: '', stand: 'da' as const }))
      : (await sql<{ daten: Fund }[]>`select daten from funde order by id`).map((f) => f.daten))),
    zusatz(buerger || w.rolle === 'beteiligung', () => sql<{ daten: Befragung }[]>`select daten from befragungen order by daten->>'von' desc, id`),
    zusatz(buerger, () => sql<{ befragung: string; inhaber: string }[]>`select befragung, inhaber from teilnahme`),
    zusatz(buerger || w.rolle === 'beteiligung', () => sql<{ befragung: string; anzahl: number }[]>`select befragung, anzahl from auszaehlung order by befragung, nr`),
    zusatz(buerger || w.rolle === 'betreuung', () => sql<{ daten: Eintrag }[]>`select daten from seiten order by id`),
    zusatz(w.rolle === 'betreuung', () => sql<{ wort: string; anzahl: number }[]>`select wort, anzahl from suchwoerter order by anzahl desc, wort`),
    sql<{ daten: Zeiten }[]>`select daten from plattform where name = 'zeiten'`,
    zusatz(buerger, () => sql<{ ausgeblendet: string[] }[]>`select ausgeblendet from vorlieben where inhaber = ${w.ich!}`),
    // Angehängtes zu dem Vorgang, der gerade offen ist, und was noch an einem Formular wartet.
    sql<Datei[]>`select id, vorgang, platz, art, name, groesse, geprueft from anhaenge where vorgang = ${e.wo} or (vorgang is null and inhaber is not distinct from ${w.rolle ? null : fuer === 'verein' ? w.verein!.id : w.ich!}) order by id`,
    zusatz(buerger && e.wo.startsWith('an-'), () => sql<{ stand: NonNullable<Zustand['zahlung']> }[]>`select stand from zahlungen where vorgang = ${e.wo} order by id desc limit 1`),
  ]);
  // Gleiche Namen an einem Vorgang bekommen eine Nummer, sonst wäre unklar, welche Datei zu welcher Nachricht gehört.
  const vergeben = new Set(anhaenge.filter((d) => d.vorgang).map((d) => d.name));
  const dateien = anhaenge.map((d): Datei => {
    if (d.vorgang) return { ...d };
    let name = d.name;
    for (let n = 2; vergeben.has(name); n++) name = d.name.replace(/(\.\w+)$/, ` (${n})$1`);
    vergeben.add(name);
    return { ...d, name };
  });

  const platzhalter = (n: number) => Array.from({ length: Math.max(0, n) }, (_, i) => `?${i}`); // zählt mit, verrät aber keine Person
  for (const m of maengel) m.auch = buerger ? platzhalter(zahl.find((x) => x.mangel === m.id)?.zahl ?? 0) : mit.filter((x) => x.mangel === m.id).map((x) => x.inhaber);
  const stand = (b: string) => urne.filter((x) => x.befragung === b).map((x) => x.anzahl);
  return {
    anfragen: art<Anfrage>('fr'), auftraege: art<Auftrag>('an'),
    antraege: [...art<Antrag>('vf'), ...topf.map((t): Antrag => ({ id: '', verein: '', kontakt: '', zweck: '', beschreibung: '', beginn: '', ende: '', kosten: 0, betrag: t.betrag, anlagen: [], status: t.stand, rueckfragen: [], verlauf: [], vorschlag: { art: 'bewilligen', betrag: t.bewilligt, begruendung: '', von: '' } }))],
    // Von fremden Meldungen kennt diese Stelle nur die geprüfte Fassung.
    maengel: [...maengel, ...fremde.map((m): Mangel => {
      const meine = mit.filter((x) => x.mangel === m.id).map((x) => x.inhaber);
      return { id: m.id, wer: '', art: m.art, ort: m.frei.ort, text: m.frei.text, foto: false, stand: m.stand, stelle: m.stelle, frei: m.frei, auch: [...meine, ...platzhalter(m.mit - meine.length)], verlauf: [{ am: m.von, von: 'buerger', was: '' }, { am: m.zuletzt, von: 'kommune', was: '' }] };
    })],
    funde, befragungen: befragungen.map((b) => b.daten),
    stimmen: { teilnahme: Object.fromEntries(befragungen.map((b) => [b.daten.id, dabei.filter((d) => d.befragung === b.daten.id).map((d) => d.inhaber)])), urne: Object.fromEntries(befragungen.map((b) => [b.daten.id, stand(b.daten.id)])) },
    nachweis: w.nachweis, felder: { ...e.felder }, anlagen: [...new Set(dateien.filter((d) => !d.vorgang).map(schluesselVon))], dateien, geaendert: seiten.map((s) => s.daten), suchen: [...suchen],
    zeiten: plattform[0]?.daten ?? standardZeiten(), belegt: zeiten.map((x) => x.zeit), ausgeblendet: vorlieben[0]?.ausgeblendet ?? [],
    ...(zahlung[0] ? { zahlung: zahlung[0].stand } : {}), fuer, rolle: w.rolle ?? 'buero',
    inhaber: { ich: w.ich ?? '', verein: w.verein?.id ?? '' }, person: { geboren: w.geboren, anschrift: w.anschrift },
  };
}

/* ---------- Speichern ---------- */
const gleich = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
class Abbruch extends Error {}

/** Vergleicht mit dem Stand davor und schreibt nur, was sich geändert hat. Neue Vorgänge bekommen ihr Aktenzeichen aus der Datenbank. */
async function speichere(sql: Tx, w: Wer, vor: Zustand, z: Zustand, a: Antwort): Promise<Antwort> {
  const eins = (r: { count: number }) => { if (r.count !== 1) throw new Error('Nicht gespeichert.'); };
  const neueNummer = async (art: 'fr' | 'vf' | 'mm' | 'an' | 'fs' | 'bf') => {
    const [x] = await sql<{ n: string }[]>`select nextval(${`nr_${art}`}::regclass) as n`;
    return `${art}-${x!.n.padStart(3, '0')}`;
  };
  let gehe = a.gehe;
  const umbenannt = async <T extends { id: string }>(v: T, art: Parameters<typeof neueNummer>[0]): Promise<T> => {
    const id = await neueNummer(art);
    if (gehe === v.id) gehe = id;
    return { ...v, id };
  };

  let neuer: string | undefined;
  const davor = new Map(alle(vor).filter((v) => v.id).map((v) => [v.id, v]));
  for (const v of alle(z)) {
    if (!v.id) continue;
    const alt = davor.get(v.id);
    if (JSON.stringify(v).length > GRENZEN.groesse) throw new Abbruch('Dieser Vorgang ist voll. Beginnen Sie bitte einen neuen.');
    if (!alt) {
      if (w.rolle) throw new Error('Ämter legen keine Vorgänge an.');
      const [heute] = await sql<{ n: number }[]>`select count(*)::int as n from vorgaenge where inhaber = any(${kontext(w).inhaber}) and erstellt > now() - interval '1 day'`;
      if (heute!.n >= GRENZEN.neueAmTag) throw new Abbruch('Heute haben Sie schon sehr viele Vorgänge begonnen. Bitte machen Sie morgen weiter.');
      const n = await umbenannt(v, v.id.slice(0, 2) as 'fr'); neuer = n.id;
      await sql`insert into vorgaenge (id, inhaber, amt, stand, daten) values (${n.id}, ${inhaberVon(n)}, ${amtVon(n)}, ${standVon(n)}, ${sql.json(ablage(n))})`;
      continue;
    }
    if ('ort' in v && 'ort' in alt) for (const x of [...v.auch.filter((y) => !alt.auch.includes(y)), ...alt.auch.filter((y) => !v.auch.includes(y))]) {
      if (v.auch.includes(x)) await sql`insert into mitgemeldet values (${v.id}, ${x})`;
      else eins(await sql`delete from mitgemeldet where mangel = ${v.id} and inhaber = ${x}`);
    }
    if (gleich(ablage(v), ablage(alt))) continue;
    if (inhaberVon(v) !== inhaberVon(alt)) throw new Error('Der Inhaber ändert sich nie.');
    if (amtVon(v) !== amtVon(alt)) await sql`select weitergeben(${v.id}, ${amtVon(v)}, ${sql.json(ablage(v))})`;
    else eins(await sql`update vorgaenge set stand = ${standVon(v)}, daten = ${sql.json(ablage(v))} where id = ${v.id}`);
  }
  // Abgeschickte Dateien gehören ab jetzt zum Vorgang.
  for (const d of z.dateien ?? []) {
    if (d.vorgang || z.anlagen.includes(schluesselVon(d))) continue;
    d.vorgang = VORGANG.test(d.platz) ? d.platz : neuer ?? null;
    eins(await sql`update anhaenge set vorgang = ${d.vorgang}, name = ${d.name} where id = ${d.id}`);
  }
  // Schutz gegen massenhaftes Reservieren: Auch angebotene Zeiten sind für andere gesperrt.
  const haelt = (x: Zustand) => x.anfragen.filter((f) => f.angebot.length || (f.termin ?? '') > heute()).length;
  if (!w.rolle && haelt(z) > GRENZEN.termine && haelt(z) > haelt(vor)) throw new Abbruch(`Mehr als ${GRENZEN.termine} Termine oder Terminangebote gleichzeitig gehen nicht. Schließen Sie erst einen davon ab.`);

  for (const f of z.funde) {
    const alt = vor.funde.find((x) => x.id === f.id);
    if (!alt) { const n = await umbenannt(f, 'fs'); await sql`insert into funde values (${n.id}, ${sql.json(n as unknown as JSONValue)})`; }
    else if (!gleich(alt, f)) eins(await sql`update funde set daten = ${sql.json(f as unknown as JSONValue)} where id = ${f.id}`);
  }
  for (const b of z.befragungen) {
    const alt = vor.befragungen.find((x) => x.id === b.id);
    if (!alt) { const n = await umbenannt(b, 'bf'); await sql`insert into befragungen values (${n.id}, ${n.ebene}, ${sql.json(n as unknown as JSONValue)})`; await sql`select urne_aufstellen(${n.id})`; }
    else if (!gleich(alt, b)) eins(await sql`update befragungen set daten = ${sql.json(b as unknown as JSONValue)} where id = ${b.id}`);
    if (!gleich(vor.stimmen.teilnahme[b.id], z.stimmen.teilnahme[b.id])) {
      const wahl = b.optionen.findIndex((_, i) => (z.stimmen.urne[b.id]?.[i] ?? 0) !== (vor.stimmen.urne[b.id]?.[i] ?? 0));
      await sql`select stimme_abgeben(${b.id}, ${wahl})`;
    }
  }
  for (const s of z.geaendert) if (!gleich(vor.geaendert.find((x) => x.id === s.id), s)) await sql`insert into seiten values (${s.id}, ${sql.json(s as unknown as JSONValue)}) on conflict (id) do update set daten = excluded.daten`;
  if (!w.rolle) for (const s of z.suchen) await sql`select suchwort(${s.wort})`;
  if (!gleich(vor.zeiten, z.zeiten)) eins(await sql`update plattform set daten = ${sql.json(z.zeiten as unknown as JSONValue)} where name = 'zeiten'`);
  if (!w.rolle && !gleich(vor.ausgeblendet, z.ausgeblendet)) await sql`insert into vorlieben values (${w.ich!}, ${z.ausgeblendet.slice(0, 50)}) on conflict (inhaber) do update set ausgeblendet = excluded.ausgeblendet`;
  return { ...a, ...(gehe ? { gehe } : {}) };
}
const heute = (): string => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());

/* ---------- Für die Anzeige ---------- */
/** Setzt Namen statt Kennungen ein und nimmt heraus, was diese Seite nicht zu sehen bekommt. Danach wird nichts mehr gespeichert. */
async function fuerAnzeige(sql: Tx, w: Wer, z: Zustand): Promise<Zustand> {
  const namen = new Map<string, string>();
  if (w.rolle) {
    const zeilen = await sql<{ id: string; name: string }[]>`select id, name from inhaber`;
    // Zwei Menschen mit gleichem Namen dürfen nicht wie einer aussehen.
    for (const x of zeilen) namen.set(x.id, zeilen.some((y) => y.name === x.name && y.id !== x.id) ? `${x.name} (${x.id.toUpperCase()})` : x.name);
  } else { namen.set(w.ich!, w.name); if (w.verein) namen.set(w.verein.id, w.verein.name); }
  const name = (k: string) => namen.get(k) ?? '';
  const k = kontoVon(z, kontoArt(w.rolle));
  const ohneName = w.rolle && istFachamt(w.rolle);
  return {
    ...z,
    anfragen: z.anfragen.filter((a) => siehtAnfrage(a, k)).map((a) => ({ ...a, wer: name(a.wer), notizen: w.rolle ? a.notizen : [] })),
    antraege: z.antraege.filter((a) => !a.id || siehtAntrag(a, k)).map((a) => ({ ...a, verein: name(a.verein), ...(w.rolle === 'kasse' ? { zweck: '', beschreibung: '', kontakt: '', anlagen: [], rueckfragen: [], verlauf: a.verlauf.slice(-1) } : {}) })),
    maengel: z.maengel.filter((m) => siehtMeldung(m, k) || (!w.rolle && !m.wer)).map((m) => ({ ...m, wer: name(m.wer), auch: m.auch.map((x) => name(x) || '?') })),
    auftraege: z.auftraege.filter((a) => siehtAuftrag(a, k)).map((a) => ({ ...a, wer: ohneName ? '' : name(a.wer) })),
    stimmen: { ...z.stimmen, teilnahme: Object.fromEntries(Object.entries(z.stimmen.teilnahme).map(([b, x]) => [b, x.map(name)])) },
    inhaber: { ich: w.rolle ? '' : w.name, verein: w.verein?.name ?? '' },
  };
}

/** Mitmachen darf, wer 16 ist und im Gebiet wohnt. Geburtstag und Wohnort kommen gerade vom Ausweis und werden nicht gespeichert. */
// ponytail: Ob jemand im Bundesland wohnt, sagt die BundID nicht. Dafür bräuchte es eine Liste der Postleitzahlen, sobald es echte Befragungen eines Landes gibt.
export async function darfMitmachen(app: Sql, w: Wer, befragung: string, p: { geboren: string; ort: string }): Promise<boolean> {
  const [b] = await als(app, kontext(w), false, (sql) => sql<{ ebene: string }[]>`select ebene from befragungen where id = ${befragung}`);
  const vor16 = `${Number(heute().slice(0, 4)) - 16}${heute().slice(4)}`;
  return !!b && p.geboren <= vor16 && (b.ebene !== 'stadt' || p.ort.toUpperCase() === 'MUSTERSTADT');
}

export interface Ergebnis { z: Zustand; antwort: Antwort; vorgang?: string }
/** Ein Aufruf aus dem Browser: ansehen oder handeln. Liefert den Zustand, aus dem die Seite entsteht. */
export async function bearbeite(app: Sql, w: Wer, e: Eingabe): Promise<Ergebnis> {
  const seite = kontoArt(w.rolle);
  const lauf = (z: Zustand): Lauf => ({ z, seite, wo: e.wo, heute: heute(), name: w.name });
  const zeige = async (sql: Tx, z: Zustand, antwort: Antwort): Promise<Ergebnis> => {
    const k = kontoVon(z, seite);
    const offen = z.anfragen.some((v) => v.id === e.wo && siehtAnfrage(v, k)) || z.antraege.some((v) => v.id === e.wo && siehtAntrag(v, k)) || z.maengel.some((v) => v.id === e.wo && siehtMeldung(v, k)) || z.auftraege.some((v) => v.id === e.wo && siehtAuftrag(v, k));
    return { z: await fuerAnzeige(sql, w, z), antwort, ...(offen ? { vorgang: e.wo } : {}) };
  };
  const tun = e.tun;
  if (!tun) {
    const r = await als(app, kontext(w), false, async (sql) => {
      const z = await lade(sql, w, e);
      if (e.sichtbar && vermerkeGelesen(lauf(z))) return undefined; // dann noch einmal, diesmal mit Speichern
      vorbelegen(lauf(z));
      return zeige(sql, z, {});
    });
    if (r) return r;
  }
  try {
    return await als(app, kontext(w), true, async (sql) => {
      if (tun?.was === 'anhang-weg' && /^\d{1,15}$/.test(tun.wert ?? '')) { // geht nur, solange die Datei nicht abgeschickt ist
        await sql`delete from anhaenge where id = ${tun.wert!}`;
        const z = await lade(sql, w, e); vorbelegen(lauf(z));
        return zeige(sql, z, { still: true, melde: 'Datei entfernt' });
      }
      const z = await lade(sql, w, e);
      const vor = structuredClone(z);
      const a = tun ? tue(lauf(z), tun) : {};
      if (!a) return zeige(sql, z, { still: true });
      if (a.fehler) return zeige(sql, { ...vor, felder: z.felder }, a);
      if (e.sichtbar) vermerkeGelesen(lauf(z));
      const fertig = await speichere(sql, w, vor, z, a);
      if (tun && (w.rolle || !z.befragungen.some((b) => b.id === e.wo))) await sql`insert into protokoll (konto, was, vorgang) values (${w.konto}, ${protokollName(tun)}, ${bekannt(e.wo, z)})`; // wann jemand abgestimmt hat, steht nirgends
      if (!fertig.gehe) vorbelegen(lauf(z));
      return zeige(sql, z, fertig);
    });
  } catch (f) {
    if (!(f instanceof Abbruch)) throw f;
    const { tun: _, ...ohne } = e;
    const r = await bearbeite(app, w, { ...ohne, sichtbar: false });
    return { ...r, antwort: { melde: f.message } };
  }
}
/** Ins Protokoll kommt nur, was es wirklich gibt. Frei eingegebener Text könnte dort Spuren fälschen. */
const bekannt = (wo: string, z: Zustand): string | null => (alle(z).some((v) => v.id === wo) || z.befragungen.some((b) => b.id === wo) ? wo : null);
const protokollName = (t: Eingang): string => `Tat: ${(t.formular ?? t.was ?? '').replace(/[^a-z-]/g, '').slice(0, 30)}`;
