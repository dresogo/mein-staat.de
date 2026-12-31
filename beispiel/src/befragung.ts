// Befragungen von Stadt, Land und Bund. Unverbindlich, keine Wahlen und keine Bürgerentscheide. Ohne Oberfläche, damit sich die Regeln einzeln testen lassen.
// Wer teilgenommen hat und was gewählt wurde, liegt getrennt. Im Betrieb gehört beides zu zwei verschiedenen Stellen, auf einem Rechner schützt die Trennung nur wenig.
import { plusTage } from './zuschuss.ts';

export type Ebene = 'stadt' | 'land' | 'bund';
export const EBENEN: Record<Ebene, string> = { stadt: 'Stadt Musterstadt', land: 'Land (Beispiel)', bund: 'Bund (Beispiel)' };
export interface Befragung {
  id: string;
  ebene: Ebene;
  frage: string;
  text: string;
  folge: string; // was mit dem Ergebnis passiert
  optionen: string[];
  von: string;
  bis: string;
  stand: 'laeuft' | 'beendet';
}
/** Nur wer schon dran war, ohne die Antwort. */
export type Teilnahme = Record<string, string[]>;
/** Nur Zahlen je Antwort, ohne Person und Uhrzeit. */
export type Urne = Record<string, number[]>;
export interface Stimmen { teilnahme: Teilnahme; urne: Urne }

export const AB = 16;
/** Weniger Stimmen werden nicht aufgeschlüsselt, sonst ließe sich erraten, wer was gewählt hat. */
export const MINDESTENS = 10;
export const offen = (b: Befragung, heute: string): boolean => b.stand === 'laeuft' && b.von <= heute && heute <= b.bis;
export const hatTeilgenommen = (s: Stimmen, id: string, wer: string): boolean => !!s.teilnahme[id]?.includes(wer);
export const anzahl = (s: Stimmen, id: string): number => (s.urne[id] ?? []).reduce((n, x) => n + x, 0);

/** `bestaetigt` heißt: Der Ausweis hat Wohnort und Mindestalter bestätigt. */
export function stimmeAb(b: Befragung, s: Stimmen, wer: string, wahl: number, bestaetigt: boolean, heute: string): Stimmen {
  if (!offen(b, heute) || !bestaetigt || hatTeilgenommen(s, b.id, wer) || !Number.isInteger(wahl) || !b.optionen[wahl]) throw new Error('Diese Stimme lässt sich nicht abgeben.');
  const urne = b.optionen.map((_, i) => (s.urne[b.id]?.[i] ?? 0) + (i === wahl ? 1 : 0));
  // Sortiert, damit die Reihenfolge der Namen nichts über die Reihenfolge der Stimmen verrät.
  return { teilnahme: { ...s.teilnahme, [b.id]: [...(s.teilnahme[b.id] ?? []), wer].sort() }, urne: { ...s.urne, [b.id]: urne } };
}

export interface Ergebnis { gesamt: number; antworten: { text: string; anzahl: number; anteil: number }[] | null }
/** Vor dem Ende gibt es kein Zwischenergebnis, auch nicht für das Amt. */
export function ergebnis(b: Befragung, s: Stimmen, heute: string): Ergebnis | null {
  if (b.stand === 'laeuft' && heute <= b.bis) return null;
  const gesamt = anzahl(s, b.id);
  return { gesamt, antworten: gesamt < MINDESTENS ? null : b.optionen.map((text, i) => ({ text, anzahl: s.urne[b.id]![i] ?? 0, anteil: ((s.urne[b.id]![i] ?? 0) / gesamt) * 100 })) };
}

export interface Entwurf { frage: string; text: string; folge: string; optionen: string; bis: string }
export const antworten = (t: string): string[] => t.split('\n').map((x) => x.trim()).filter(Boolean);
export function pruefeBefragung(e: Entwurf, heute: string): { feld: keyof Entwurf; text: string }[] {
  const f: { feld: keyof Entwurf; text: string }[] = [];
  if (!e.frage || e.frage.length > 160) f.push({ feld: 'frage', text: 'Stellen Sie eine Frage mit höchstens 160 Zeichen.' });
  if (!e.text || e.text.length > 1000) f.push({ feld: 'text', text: 'Erklären Sie in höchstens 1000 Zeichen, worum es geht.' });
  const o = antworten(e.optionen);
  if (o.length < 2 || o.length > 6 || new Set(o.map((x) => x.toLowerCase())).size < o.length || o.some((x) => x.length > 100)) f.push({ feld: 'optionen', text: 'Geben Sie zwei bis sechs verschiedene Antworten an, jede in einer eigenen Zeile.' });
  if (!e.folge || e.folge.length > 400) f.push({ feld: 'folge', text: 'Schreiben Sie, was mit dem Ergebnis passiert.' });
  if (!/^\d{4}-\d\d-\d\d$/.test(e.bis) || e.bis < plusTage(heute, 7) || e.bis > plusTage(heute, 90)) f.push({ feld: 'bis', text: 'Das Ende muss zwischen 7 und 90 Tagen in der Zukunft liegen.' });
  return f;
}
export function neueBefragung(e: Entwurf, alle: Befragung[], heute: string): Befragung {
  if (pruefeBefragung(e, heute).length) throw new Error('Die Befragung ist unvollständig.');
  const nr = Math.max(0, ...alle.map((x) => Number(x.id.split('-')[1]))) + 1;
  return { id: `bf-${String(nr).padStart(3, '0')}`, ebene: 'stadt', frage: e.frage, text: e.text, folge: e.folge, optionen: antworten(e.optionen), von: heute, bis: e.bis, stand: 'laeuft' };
}
export function beende(b: Befragung): Befragung {
  if (b.ebene !== 'stadt' || b.stand !== 'laeuft') throw new Error('Diese Befragung kann die Stadt nicht beenden.');
  return { ...b, stand: 'beendet' };
}

export const beispielBefragungen = (heute: string): Befragung[] => [
  { id: 'bf-003', ebene: 'stadt', frage: 'Was soll am Marktplatz zuerst passieren?', text: 'Musterstadt hat Geld für eine Verbesserung am Marktplatz. Das Tiefbauamt hält alle drei Vorschläge für machbar.', folge: 'Der Stadtrat berät am Ergebnis entlang, entscheidet aber selbst.', optionen: ['Mehr Bäume und Schatten', 'Ein Trinkbrunnen', 'Neue Fahrradständer'], von: plusTage(heute, -9), bis: plusTage(heute, 19), stand: 'laeuft' },
  { id: 'bf-002', ebene: 'land', frage: 'Welche Formulare des Landes sollen zuerst einfacher werden?', text: 'Erfundene Befragung eines Landes. Sie zeigt, dass alle Ebenen denselben Weg nutzen können.', folge: 'Das Land veröffentlicht das Ergebnis und eine Antwort darauf.', optionen: ['Rund um Schule und Studium', 'Rund um Bauen und Wohnen', 'Rund um Vereine'], von: plusTage(heute, -3), bis: plusTage(heute, 40), stand: 'laeuft' },
  { id: 'bf-004', ebene: 'bund', frage: 'Wie möchten Sie Post von Bundesbehörden bekommen?', text: 'Erfundene Befragung des Bundes. Sie zeigt, dass alle Ebenen denselben Weg nutzen können.', folge: 'Der Bund veröffentlicht das Ergebnis und eine Antwort darauf.', optionen: ['Digital', 'Auf Papier', 'Beides'], von: plusTage(heute, -5), bis: plusTage(heute, 25), stand: 'laeuft' },
  { id: 'bf-001', ebene: 'stadt', frage: 'Soll die Bücherei samstags länger öffnen?', text: 'Zur Wahl stand eine Öffnung bis 16 statt bis 13 Uhr.', folge: 'Die Bücherei öffnet seitdem samstags bis 16 Uhr.', optionen: ['Ja', 'Nein', 'Ist mir egal'], von: plusTage(heute, -80), bis: plusTage(heute, -50), stand: 'beendet' },
];
export const beispielStimmen = (): Stimmen => ({ teilnahme: {}, urne: { 'bf-001': [412, 96, 57], 'bf-002': [1180, 940, 610], 'bf-003': [203, 121, 88], 'bf-004': [5120, 2310, 4480] } });
