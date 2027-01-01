import type { Fuer } from '../beispiel/src/konten.ts';
/** Antwort des Servers auf jeden Aufruf aus dem Browser: fertige Seitenteile und die Eingaben, die stehen bleiben. */
export interface Ansicht {
  wo: string; fuer: Fuer; menue: string; schalter: string; inhalt: string; warnung: string;
  felder: Record<string, string>; anlagen: string[];
  melde?: string; gehe?: string; fehler?: boolean; fokus?: string; still?: boolean; kopie?: string;
}
