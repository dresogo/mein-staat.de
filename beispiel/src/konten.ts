// Wer sieht was? Alle Rechte stehen an dieser einen Stelle. Was hier nicht erlaubt ist, bleibt gesperrt.
// Im Beispiel läuft das im Browser und schützt nichts. Ein echter Server muss dasselbe bei jedem Aufruf prüfen.
import { EIGENER_VEREIN, NAMEN, type Antrag, type Rolle, type Status } from './zuschuss.ts';
import { BUERO_PERSON, ICH, type Anfrage, type Seite } from './anfrage.ts';
import type { Mangel, Stelle } from './mangel.ts';
import { LEISTUNGEN, type Auftrag, type Leistungsamt } from './leistung.ts';

export type Fuer = 'ich' | 'verein';
export type Amtsrolle = 'buero' | 'foerderung' | 'leitung' | 'kasse' | Fachamt | Leistungsamt | 'beteiligung' | 'betreuung';
export type Fachamt = 'tiefbau' | 'bauhof' | 'gruen' | 'stadtwerke';
export type Konto = { seite: 'buerger'; fuer: Fuer; wer?: string } | { seite: 'kommune'; rolle: Amtsrolle };

/** Wem ein Vorgang gehört. Der Verein ist nicht dasselbe wie die Person, die für ihn handelt. */
export const INHABER: Record<Fuer, string> = { ich: ICH, verein: EIGENER_VEREIN };
export const kontoArt = (rolle?: Amtsrolle): Seite => (rolle ? 'kommune' : 'buerger');
/** `echt` setzt nur der Server in webapp/. Dann gibt es keine Knöpfe, die ohne Anmeldung in ein anderes Konto führen. */
export const BETRIEB = { echt: false };
const gehoert = (wem: string, k: Konto): boolean => { const wer = k.seite === 'buerger' ? k.wer ?? INHABER[k.fuer] : ''; return !!wer && wem === wer; };

type Bereich = 'start' | 'vorgaenge' | 'haushalt' | 'einstellungen' | 'termine' | 'anliegen' | 'seite' | 'befragung';
interface Amt { name: string; stelle: string; menue: [Bereich, string][]; weitere?: Bereich[]; sieht: string }
const HEUTE: [Bereich, string] = ['start', 'Heute'];
const VORGAENGE: [Bereich, string] = ['vorgaenge', 'Vorgänge'];
const FACHAMT = { menue: [HEUTE, VORGAENGE] as [Bereich, string][], sieht: 'Nur Mängel, für die es selbst zuständig ist, ohne den Namen der meldenden Person.' };
const AUSWERTUNG: [Bereich, string] = ['haushalt', 'Auswertung'];
export const ROLLEN: Record<Amtsrolle, Amt> = {
  buero: { name: BUERO_PERSON, stelle: 'Bürgerbüro', menue: [HEUTE, VORGAENGE], sieht: 'Fragen, Termine, Bewohnerparkausweise und Fundsachen. Keine Zuschüsse und keine Steuern.' },
  foerderung: { name: NAMEN.amt, stelle: 'Vereinsförderung', menue: [HEUTE, VORGAENGE], sieht: 'Zuschüsse mit allen Unterlagen. Keine Fragen ans Bürgerbüro.' },
  leitung: { name: NAMEN.freigabe, stelle: 'Leitung Vereinsförderung', menue: [HEUTE, VORGAENGE, AUSWERTUNG], sieht: 'Zuschüsse, Freigaben und die Auswertung des eigenen Amts.' },
  kasse: { name: NAMEN.kasse, stelle: 'Kämmerei', menue: [HEUTE, VORGAENGE, AUSWERTUNG], sieht: 'Empfänger, Betrag und Freigabe bewilligter Zuschüsse. Weder Antrag noch Rückfragen oder Unterlagen.' },
  tiefbau: { name: 'Mika Pflaster', stelle: 'Tiefbauamt', ...FACHAMT },
  bauhof: { name: 'Charlie Besen', stelle: 'Bauhof', ...FACHAMT, sieht: `${FACHAMT.sieht} Dazu Sperrmüll mit Anschrift, ebenfalls ohne Namen.` },
  gruen: { name: 'Noa Linde', stelle: 'Grünflächenamt', ...FACHAMT },
  stadtwerke: { name: 'Luca Leuchte', stelle: 'Stadtwerke', ...FACHAMT },
  steuer: { name: 'Kai Groschen', stelle: 'Steueramt', menue: [HEUTE, VORGAENGE], sieht: 'An- und Abmeldungen von Hunden. Wegen des Steuergeheimnisses sieht sie sonst kein Amt.' },
  standesamt: { name: 'Juno Register', stelle: 'Standesamt', menue: [HEUTE, VORGAENGE], sieht: 'Bestellte Urkunden mit den Nachweisen dazu.' },
  beteiligung: { name: 'Nika Stimme', stelle: 'Bürgerbeteiligung', menue: [['start', 'Befragungen']], weitere: ['befragung'], sieht: 'Befragungen der Stadt und wie viele mitgemacht haben. Weder Namen noch einzelne Antworten.' },
  betreuung: { name: 'Jona Kabel', stelle: 'Betreuung der Plattform', menue: [['einstellungen', 'Einstellungen']], weitere: ['termine', 'anliegen', 'seite'], sieht: 'Auskunftsseiten, Terminzeiten und Rechte. Keinen einzigen Vorgang.' },
};
export const istRolle = (t: string): t is Amtsrolle => Object.hasOwn(ROLLEN, t);
export const istFuer = (t: string): t is Fuer => Object.hasOwn(INHABER, t);

/** Darf eine Rolle diesen Bereich öffnen? Gilt auch, wenn jemand die Adresse von Hand eintippt. */
export const darfBereich = (r: Amtsrolle, b: string): boolean => ROLLEN[r].menue.some(([ziel]) => ziel === b) || !!ROLLEN[r].weitere?.some((x) => x === b);

export const siehtAnfrage = (a: Anfrage, k: Konto): boolean =>
  (k.seite === 'buerger' ? gehoert(a.wer, k) : k.rolle === 'buero');

const FUER_KASSE: Status[] = ['bewilligt', 'ausgezahlt', 'nachweis', 'abgeschlossen'];
export function siehtAntrag(a: Antrag, k: Konto): boolean {
  if (k.seite === 'buerger') return gehoert(a.verein, k);
  if (k.rolle === 'kasse') return FUER_KASSE.includes(a.status);
  return k.rolle === 'foerderung' || k.rolle === 'leitung';
}

export const FACHAMT_ZU: Record<Stelle, Fachamt> = { Tiefbauamt: 'tiefbau', Bauhof: 'bauhof', Grünflächenamt: 'gruen', Stadtwerke: 'stadtwerke' };
export const istFachamt = (r: Amtsrolle): r is Fachamt => (Object.values(FACHAMT_ZU) as string[]).includes(r);
/** Den ganzen Vorgang sehen nur, wer gemeldet hat, und das zuständige Amt. Alle anderen bekommen höchstens die veröffentlichte Fassung aus oeffentlich(). */
export const siehtMeldung = (m: Mangel, k: Konto): boolean =>
  (k.seite === 'buerger' ? gehoert(m.wer, k) : k.rolle === FACHAMT_ZU[m.stelle]);

export const siehtAuftrag = (a: Auftrag, k: Konto): boolean =>
  (k.seite === 'buerger' ? gehoert(a.wer, k) : LEISTUNGEN[a.leistung].amt === k.rolle);

/** In welcher Rolle ein Konto an einem Zuschuss mitarbeitet. Ohne Rolle ist kein Schritt möglich. */
export function rolleImAntrag(k: Konto): Rolle | undefined {
  if (k.seite === 'buerger') return k.fuer === 'verein' ? 'verein' : undefined;
  return ({ foerderung: 'amt', leitung: 'freigabe', kasse: 'kasse' } as Partial<Record<Amtsrolle, Rolle>>)[k.rolle];
}
export const AMT_ZU: Record<Exclude<Rolle, 'verein'>, Amtsrolle> = { amt: 'foerderung', freigabe: 'leitung', kasse: 'kasse' };

/** Liest "als-kasse/vf-014" und trennt das Konto vom Ziel. Unbekannte Konten werden ignoriert. */
export function leseWechsel(wo: string, s: Seite): { als?: Fuer | Amtsrolle; ziel: string } {
  const m = /^als-([a-z]+)\/(.*)$/.exec(wo);
  if (!m) return { ziel: wo };
  const ok = s === 'buerger' ? istFuer(m[1]!) : istRolle(m[1]!);
  return { ...(ok ? { als: m[1] as Fuer | Amtsrolle } : {}), ziel: m[2] || 'start' };
}
