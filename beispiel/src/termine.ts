// Freie Termine des Bürgerbüros. Welche Tage und Uhrzeiten es gibt, legt die Kommune fest.
import { alsDatum, istFeiertag, plusTage } from './zuschuss.ts';
import { neueAnfrage, type Anfrage } from './anfrage.ts';

export interface Zeiten { tage: number[]; uhr: string[] } // Tage wie bei Date: 1 ist Montag
export const TAGE: [number, string][] = [[1, 'Montag'], [2, 'Dienstag'], [3, 'Mittwoch'], [4, 'Donnerstag'], [5, 'Freitag']];
export const UHRZEITEN = ['08:30', '09:20', '11:00', '14:00', '15:40', '17:20'];
export const standardZeiten = (): Zeiten => ({ tage: [1, 2, 3, 4, 5], uhr: ['09:20', '11:00', '15:40'] });

/** Freie Termine ab übermorgen, nach Tagen. An Feiertagen gibt es keine, vergebene und anderen angebotene Zeiten fallen weg. */
export type Belegt = Pick<Anfrage, 'angebot' | 'termin'>[];
export function freieTage(alle: Belegt, heute: string, z: Zeiten, anzahl: number): { tag: string; frei: string[] }[] {
  const belegt = new Set(alle.flatMap((a) => [...a.angebot, a.termin ?? '']));
  const tage: { tag: string; frei: string[] }[] = [];
  for (let n = 2; tage.length < anzahl && n < 60; n++) {
    const tag = plusTage(heute, n);
    if (!z.tage.includes(alsDatum(tag).getDay()) || istFeiertag(tag)) continue;
    const frei = [...z.uhr].sort().map((u) => `${tag} ${u}`).filter((t) => !belegt.has(t));
    if (frei.length) tage.push({ tag, frei });
  }
  return tage;
}

/** Ein direkt gebuchter Termin ist ein Vorgang wie eine Frage, nur steht der Termin schon fest. */
export function neuerTermin(thema: string, was: string, termin: string, alle: Anfrage[], heute: string, z: Zeiten, wer?: string, belegt: Belegt = alle): Anfrage {
  if (!freieTage(belegt, heute, z, 5).some((t) => t.frei.includes(termin))) throw new Error('Dieser Termin ist nicht mehr frei.');
  return { ...neueAnfrage(thema, `Termin gebucht: ${was}`, [], alle, heute, wer), status: 'beantwortet', termin };
}
