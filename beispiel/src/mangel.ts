// Mängel in der Stadt melden und beheben. Ohne Oberfläche, damit sich die Regeln einzeln testen lassen.
// Begriffe und Ablauf folgen Open311 GeoReport v2 und den Erweiterungen von Klarschiff, damit sich ein solches System später anschließen lässt.
import { ICH, plusWerktage, type Seite } from './anfrage.ts';
import { plusTage } from './zuschuss.ts';

export const STELLEN = ['Tiefbauamt', 'Bauhof', 'Grünflächenamt', 'Stadtwerke'] as const;
export type Stelle = (typeof STELLEN)[number];
export const istStelle = (t: string): t is Stelle => (STELLEN as readonly string[]).includes(t);
export interface Art { id: string; name: string; stelle: Stelle }
export const ARTEN: Art[] = [
  { id: 'strasse', name: 'Schlagloch oder kaputter Gehweg', stelle: 'Tiefbauamt' },
  { id: 'licht', name: 'Straßenlampe defekt', stelle: 'Stadtwerke' },
  { id: 'schild', name: 'Ampel oder Verkehrsschild beschädigt', stelle: 'Tiefbauamt' },
  { id: 'muell', name: 'Müll oder Sperrmüll abgeladen', stelle: 'Bauhof' },
  { id: 'gruen', name: 'Spielplatz oder Grünanlage', stelle: 'Grünflächenamt' },
];
export const artName = (id: string): string => ARTEN.find((a) => a.id === id)?.name ?? 'Mangel';
export const FOTOS = ['Foto vom Mangel.jpg']; // im Beispiel nur vorbereitet, echte Fotos nimmt die Seite nicht an
export const GRENZE = { ort: 120, text: 1000 };

export type Stand = 'eingegangen' | 'rueckfrage' | 'inArbeit' | 'behoben' | 'nichtMoeglich' | 'doppelt';
export interface Schritt { am: string; von: Seite; was: string; text?: string }
export interface Mangel {
  id: string;
  wer: string;
  art: string;
  ort: string;
  text: string;
  foto: boolean;
  stand: Stand;
  stelle: Stelle;
  verlauf: Schritt[];
  auch: string[]; // wer denselben Mangel ebenfalls gesehen hat
  gehoertZu?: string; // bei Doppelten die Meldung, die weiterläuft
  /** Was alle sehen dürfen. Fehlt, solange das Amt die Meldung nicht geprüft hat. */
  frei?: { ort: string; text: string; foto: boolean; hinweis?: string };
}

/** Meldung in der Form, in der Klarschiff sie veröffentlicht. Die Ansicht für alle zeigt nur das, Namen und interne Texte kommen darin nicht vor. */
export interface Oeffentlich {
  service_request_id: string;
  service_code: string;
  service_name: string;
  status: 'open' | 'closed';
  status_notes: string | null;
  description: string;
  address: string;
  agency_responsible: string;
  requested_datetime: string;
  updated_datetime: string;
  extended_attributes: { detailed_status: 'IN_PROCESS' | 'PROCESSED' | 'REJECTED'; votes: number; photo: boolean };
}
export function oeffentlich(m: Mangel): Oeffentlich | null {
  if (!m.frei || m.stand === 'doppelt') return null;
  const zu = m.stand === 'behoben' || m.stand === 'nichtMoeglich';
  return {
    service_request_id: m.id, service_code: m.art, service_name: artName(m.art),
    status: zu ? 'closed' : 'open', status_notes: m.frei.hinweis ?? null,
    description: m.frei.text, address: m.frei.ort, agency_responsible: m.stelle,
    requested_datetime: m.verlauf[0]!.am, updated_datetime: m.verlauf.at(-1)!.am,
    extended_attributes: { detailed_status: m.stand === 'behoben' ? 'PROCESSED' : zu ? 'REJECTED' : 'IN_PROCESS', votes: m.auch.length, photo: m.frei.foto },
  };
}

export const PRUEFEN_WERKTAGE = 3;
export const ZWISCHENSTAND_TAGE = 21;
/** Bis wann das Amt sich rühren soll: erst prüfen, während der Arbeit spätestens alle drei Wochen berichten. Beides handhabt Rostock so. */
export function faellig(m: Mangel): string | undefined {
  const zuletzt = m.verlauf.at(-1)!.am;
  return m.stand === 'eingegangen' ? plusWerktage(zuletzt, PRUEFEN_WERKTAGE) : m.stand === 'inArbeit' ? plusTage(zuletzt, ZWISCHENSTAND_TAGE) : undefined;
}
/** Was gerade beim Amt liegt. Laufende Arbeiten zählen erst, wenn ein Zwischenstand fällig ist. */
export const amtDran = (m: Mangel, heute: string): boolean => m.stand === 'eingegangen' || (m.stand === 'inArbeit' && faellig(m)! <= heute);

export interface Eingabe { art: string; ort: string; text: string; foto: boolean }
export function pruefeMangel(e: Eingabe): { feld: 'art' | 'ort' | 'text'; text: string }[] {
  const f: { feld: 'art' | 'ort' | 'text'; text: string }[] = [];
  if (!ARTEN.some((a) => a.id === e.art)) f.push({ feld: 'art', text: 'Wählen Sie aus, was kaputt ist.' });
  if (!e.ort.trim()) f.push({ feld: 'ort', text: 'Beschreiben Sie, wo es ist.' });
  else if (e.ort.length > GRENZE.ort) f.push({ feld: 'ort', text: `Beschreiben Sie den Ort mit höchstens ${GRENZE.ort} Zeichen.` });
  if (!e.text.trim()) f.push({ feld: 'text', text: 'Schreiben Sie, was Sie gesehen haben.' });
  else if (e.text.length > GRENZE.text) f.push({ feld: 'text', text: `Kürzen Sie den Text auf höchstens ${GRENZE.text} Zeichen.` });
  return f;
}
export function neuerMangel(e: Eingabe, alle: Mangel[], heute: string, wer = ICH): Mangel {
  if (pruefeMangel(e).length) throw new Error('Die Meldung ist unvollständig.');
  const nr = Math.max(0, ...alle.map((x) => Number(x.id.split('-')[1]))) + 1;
  return { id: `mm-${String(nr).padStart(3, '0')}`, wer, ...e, stand: 'eingegangen', stelle: ARTEN.find((a) => a.id === e.art)!.stelle, auch: [], verlauf: [{ am: heute, von: 'buerger', was: 'Gemeldet' }] };
}

export type Handlung =
  | { art: 'freigeben'; ort: string; text: string; foto: boolean }
  | { art: 'fragen'; text: string }
  | { art: 'antworten'; text: string }
  | { art: 'berichten'; text: string }
  | { art: 'weitergeben'; stelle: string }
  | { art: 'beheben'; text: string }
  | { art: 'ablehnen'; text: string }
  | { art: 'widersprechen'; text: string }
  | { art: 'mitmelden' };

/** Führt einen Schritt aus. `wer` ist die angemeldete Person, bei der Kommune spielt der Name keine Rolle. */
export function handle(m: Mangel, seite: Seite, wer: string, h: Handlung, heute: string): Mangel {
  const n = structuredClone(m);
  const pruefe = (geht: boolean) => { if (!geht) throw new Error(`Schritt "${h.art}" ist jetzt nicht möglich.`); };
  const amt = (...stand: Stand[]) => pruefe(seite === 'kommune' && stand.includes(m.stand));
  const melder = (stand: Stand) => pruefe(seite === 'buerger' && wer === m.wer && m.stand === stand);
  const text = (max = GRENZE.text): string => { const t = 'text' in h ? h.text.trim() : ''; pruefe(!!t && t.length <= max); return t; };
  const merke = (was: string, t?: string) => n.verlauf.push({ am: heute, von: seite, was, ...(t ? { text: t } : {}) });
  const sage = (t: string) => { if (n.frei) n.frei.hinweis = t; }; // sieht jeder, wenn die Meldung veröffentlicht ist
  switch (h.art) {
    case 'freigeben': {
      amt('eingegangen');
      const ort = h.ort.trim();
      pruefe(!!ort && ort.length <= GRENZE.ort);
      n.frei = { ort, text: text(), foto: h.foto && m.foto }; n.stand = 'inArbeit'; merke(`Geprüft, ${n.stelle} kümmert sich`); break;
    }
    case 'fragen': amt('eingegangen'); merke('Rückfrage', text()); n.stand = 'rueckfrage'; break;
    case 'antworten': melder('rueckfrage'); merke('Antwort', text()); n.stand = 'eingegangen'; break;
    case 'berichten': amt('inArbeit'); sage(text()); merke('Zwischenstand', text()); break;
    case 'weitergeben': amt('eingegangen', 'inArbeit'); if (!istStelle(h.stelle) || h.stelle === m.stelle) { pruefe(false); break; } n.stelle = h.stelle; merke(`Weitergegeben an ${n.stelle}`); break;
    case 'beheben': amt('inArbeit'); sage(text()); merke('Behoben', text()); n.stand = 'behoben'; break;
    case 'ablehnen': amt('eingegangen', 'inArbeit'); sage(text()); merke('Nicht möglich', text()); n.stand = 'nichtMoeglich'; break;
    case 'widersprechen': // Der Text geht nur ans Amt, der Hinweis für alle verschwindet, weil er nicht mehr stimmt.
      melder('behoben'); merke('Noch nicht behoben', text()); n.stand = 'inArbeit'; if (n.frei) delete n.frei.hinweis; break;
    case 'mitmelden': // Nur bei veröffentlichten, laufenden Meldungen anderer. Ein zweiter Klick nimmt es zurück.
      pruefe(seite === 'buerger' && wer !== m.wer && oeffentlich(m)?.status === 'open');
      n.auch = m.auch.includes(wer) ? m.auch.filter((x) => x !== wer) : [...m.auch, wer]; break;
  }
  return n;
}

/** Meldungen, zu denen eine neue gehören könnte: gleiche Art, schon in Arbeit. */
export const aehnliche = (alle: Mangel[], m: Mangel): Mangel[] => alle.filter((x) => x.id !== m.id && x.art === m.art && x.stand === 'inArbeit');
/** Legt eine doppelte Meldung zu einer laufenden. Wer sie geschrieben hat, zählt dort mit und sieht, wie es weitergeht. */
export function zusammenlegen(alle: Mangel[], id: string, ziel: string, heute: string): Mangel[] {
  const m = alle.find((x) => x.id === id);
  if (m?.stand !== 'eingegangen' || !aehnliche(alle, m).some((x) => x.id === ziel)) throw new Error('Diese Meldungen lassen sich nicht zusammenlegen.');
  return alle.map((x) => (x.id === id ? { ...x, stand: 'doppelt' as const, gehoertZu: ziel, verlauf: [...x.verlauf, { am: heute, von: 'kommune' as const, was: 'Schon bekannt', text: `Der Mangel ist als ${ziel.toUpperCase()} in Arbeit.` }] }
    : x.id === ziel && x.wer !== m.wer && !x.auch.includes(m.wer) ? { ...x, auch: [...x.auch, m.wer] } : x));
}

export function beispielMaengel(heute: string): Mangel[] {
  const vor = (n: number) => plusTage(heute, -n);
  const gemeldet = (id: string, wer: string, art: string, tage: number, ort: string, text: string, foto = false): Mangel =>
    ({ id, wer, art, ort, text, foto, stand: 'eingegangen', stelle: ARTEN.find((a) => a.id === art)!.stelle, auch: [], verlauf: [{ am: vor(tage), von: 'buerger', was: 'Gemeldet' }] });
  const frei = (m: Mangel, tage: number, text = m.text): Mangel =>
    handle(m, 'kommune', '', { art: 'freigeben', ort: m.ort, text, foto: m.foto }, vor(tage));
  const lampe = frei(gemeldet('mm-017', ICH, 'licht', 6, 'Musterweg, Ecke Lindenstraße', 'Die Lampe an der Bushaltestelle ist seit Tagen aus.'), 5);
  const bank = frei(gemeldet('mm-016', 'Mina Musterkind', 'gruen', 20, 'Spielplatz am Musterpark', 'An der Bank neben der Rutsche fehlt eine Latte.'), 18);
  return [
    handle(bank, 'kommune', '', { art: 'beheben', text: 'Die Latte ist ersetzt.' }, vor(4)),
    handle(lampe, 'kommune', '', { art: 'berichten', text: 'Das Ersatzteil ist bestellt.' }, vor(2)),
    { ...frei(gemeldet('mm-018', 'Sascha Umzugskiste', 'strasse', 26, 'Bahnhofstraße, vor dem Parkplatz', 'Tiefes Schlagloch auf der rechten Spur.', true), 23), auch: ['Mina Musterkind', 'Toni Beispiel'] },
    gemeldet('mm-019', 'Mina Musterkind', 'strasse', 1, 'Bahnhofstraße beim Parkplatz', 'Großes Loch in der Fahrbahn. Mein Nachbar Sascha ist mit dem Rad gestürzt.'),
    gemeldet('mm-020', 'Sascha Umzugskiste', 'muell', 1, 'Feldweg hinter dem Sportplatz', 'Dort liegen eine Matratze und mehrere Reifen.', true),
  ];
}
