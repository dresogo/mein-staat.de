// Nimmt Dateien an, liefert sie aus und entfernt sie wieder. Welche zu einem Vorgang gehören, entscheidet vorgaenge.ts beim Absenden.
import type { Sql } from 'postgres';
import { LEISTUNGEN, type Auftrag } from '../beispiel/src/leistung.ts';
import { leseAntrag } from '../beispiel/src/leistungen.ts';
import { siehtAnfrage, siehtAntrag, siehtAuftrag, type Fuer, type Konto } from '../beispiel/src/konten.ts';
import { FOTOS } from '../beispiel/src/mangel.ts';
import type { Anfrage } from '../beispiel/src/anfrage.ts';
import { ANLAGEN, type Antrag } from '../beispiel/src/zuschuss.ts';
import type { Wer } from './anmeldung.ts';
import { als } from './datenbank.ts';
import { DATEI, dateiName, pruefeDatei } from './dateipruefung.ts';
import type { Pruefer } from './virenpruefung.ts';
import { handeltFuer, kontext } from './vorgaenge.ts';

export const MENGE = { offen: 20, jePlatz: 5, jeVorgang: 50, amTag: 100 * 1024 * 1024, insgesamt: 20 * 1024 ** 3 };
export interface Ziel { platz: string; art: string; name: string; fuer: Fuer }
export type Aufnahme = { ok: true } | { grund: string; alarm?: string };

/** Ob es dieses Formular für dieses Konto gerade gibt und ob es diese Unterlage verlangt. */
export async function darfAnhaengen(app: Sql, w: Wer, z: Ziel): Promise<boolean> {
  const fuer = handeltFuer(w, z.fuer);
  const k: Konto = w.rolle ? { seite: 'kommune', rolle: w.rolle } : { seite: 'buerger', fuer, wer: (fuer === 'verein' ? w.verein?.id : w.ich)! };
  if (!w.rolle) {
    if (z.platz === 'frage') return z.art === '';
    if (z.platz === 'neu') return fuer === 'verein' && ANLAGEN.includes(z.art);
    if (z.platz === 'mangel') return FOTOS.includes(z.art);
    const neu = leseAntrag(z.platz);
    if (neu) return fuer === 'ich' && !neu.rest && LEISTUNGEN[neu.id].unterlagen.includes(z.art);
  }
  const [zeile] = await als(app, kontext(w), false, (sql) => sql<{ art: string; daten: unknown }[]>`select art, daten from vorgaenge where id = ${z.platz}`);
  if (zeile?.art === 'fr') { const a = zeile.daten as Anfrage; return siehtAnfrage(a, k) && z.art === '' && (w.rolle ? a.status === 'offen' : a.status !== 'erledigt'); }
  if (w.rolle) return false;
  if (zeile?.art === 'vf') { const a = zeile.daten as Antrag; return siehtAntrag(a, k) && (a.status === 'rueckfrage' ? ANLAGEN.includes(z.art) : a.status === 'ausgezahlt' && z.art === 'Rechnungen und Belege'); }
  if (zeile?.art === 'an') { const a = zeile.daten as Auftrag; return siehtAuftrag(a, k) && a.stand === 'rueckfrage' && LEISTUNGEN[a.leistung].unterlagen.includes(z.art); }
  return false;
}

/** `pflicht`: ohne Ergebnis des Virenscanners kommt keine Datei hinein. */
export async function nimmAnhang(app: Sql, w: Wer, z: Ziel, roh: Buffer, pruefer: Pruefer, pflicht: boolean): Promise<Aufnahme> {
  const { typ, inhalt } = pruefeDatei(roh);
  if (z.platz === 'mangel' && typ === 'application/pdf') return { grund: 'Hier passt nur ein Foto.' };
  const befund = await pruefer(inhalt);
  if (befund === 'schadcode') return { grund: 'Der Virenscanner hat diese Datei abgelehnt.', alarm: `Konto ${w.konto} hat eine Datei mit Schadcode hochgeladen.` };
  if (befund === 'unbekannt' && pflicht) return { grund: 'Dateien lassen sich gerade nicht prüfen. Bitte versuchen Sie es später noch einmal.', alarm: 'Der Virenscanner fehlt oder antwortet nicht, es werden keine Dateien angenommen.' };
  return als(app, kontext(w), 'ohneSperre', async (sql): Promise<Aufnahme> => {
    await sql`select pg_advisory_xact_lock(2, ${w.konto})`; // zwei gleichzeitige Dateien dürfen die Grenzen nicht gemeinsam reißen
    const [m] = await sql<{ offen: number; hier: number; bytes: number; alle: number; platz: number }[]>`
      select count(*) filter (where vorgang is null)::int as offen, count(*) filter (where vorgang is null and platz = ${z.platz} and art = ${z.art})::int as hier,
        coalesce(sum(groesse) filter (where erstellt > now() - interval '1 day'), 0)::float8 as bytes, count(*) filter (where vorgang = ${z.platz})::int as platz, anhaenge_groesse() as alle
      from anhaenge where konto = ${w.konto} or vorgang = ${z.platz}`;
    if (m!.hier >= MENGE.jePlatz) return { grund: `Mehr als ${MENGE.jePlatz} Dateien auf einmal gehen hier nicht.` };
    if (m!.offen >= MENGE.offen) return { grund: 'Es warten schon sehr viele Dateien. Schicken Sie erst ein Formular ab oder entfernen Sie welche.' };
    if (m!.platz >= MENGE.jeVorgang) return { grund: 'An diesem Vorgang hängen schon sehr viele Dateien.' };
    if (m!.bytes + inhalt.length > MENGE.amTag) return { grund: 'Heute haben Sie schon sehr viele Dateien hochgeladen. Bitte machen Sie morgen weiter.' };
    if (m!.alle > MENGE.insgesamt) return { grund: 'Gerade ist kein Platz für Dateien. Bitte versuchen Sie es später noch einmal.', alarm: 'Der Speicher für Dateien ist voll.' };
    await sql`insert into anhaenge (konto, inhaber, platz, art, name, typ, groesse, geprueft, inhalt) values (${w.konto}, ${w.rolle ? null : handeltFuer(w, z.fuer) === 'verein' ? w.verein!.id : w.ich!}, ${z.platz}, ${z.art}, ${dateiName(z.name, typ)}, ${typ}, ${inhalt.length}, ${befund === 'sauber'}, ${inhalt})`;
    return { ok: true };
  });
}

/** Die Regeln der Datenbank geben nur heraus, was dieses Konto sehen darf. */
export async function holeAnhang(app: Sql, w: Wer, id: string): Promise<{ name: string; vorgang: string | null; inhalt: Buffer } | undefined> {
  if (!/^\d{1,15}$/.test(id)) return undefined;
  const [d] = await als(app, kontext(w), false, (sql) => sql<{ name: string; vorgang: string | null; inhalt: Buffer }[]>`select name, vorgang, inhalt from anhaenge where id = ${id}`);
  return d;
}
export const HOECHSTENS = DATEI.hoechstens;
