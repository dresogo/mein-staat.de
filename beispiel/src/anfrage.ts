// Fragen ans Amt mit Terminvergabe. Ohne Oberfläche, damit sich die Regeln einzeln testen lassen.
import { alsDatum, istFeiertag, plusTage } from './zuschuss.ts';
import { BETRIEB } from './betrieb.ts';
import { freieTage, standardZeiten, type Belegt, type Zeiten } from './termine.ts';

export const THEMEN = ['Ausweis und Pass', 'Umzug', 'Führungszeugnis', 'Urkunden', 'Gewerbe', 'Müll und Gebühren', 'Hundesteuer', 'Verein und Veranstaltung', 'Etwas anderes'];
export const ICH = 'Kim Beispiel';
export const BUERO_PERSON = 'Alex Muster';
export const BUERO = 'Bürgerbüro Musterstadt'; // Bürger schreiben ans Amt, nicht an einzelne Beschäftigte.

export type Seite = 'buerger' | 'kommune';
export interface Nachricht {
  von: Seite;
  text: string;
  am: string;
  dateien: string[];
  gelesen?: string; // Tag, an dem die andere Seite die Nachricht geöffnet hat
}
/** Nur für die Verwaltung. Ein echter Server darf Notizen gar nicht erst an Bürger ausliefern. */
export interface Notiz { wer: string; text: string; am: string }
/** Im Beispiel nachgestellt. Im Betrieb soll das Gespräch über OpenTalk laufen. */
export type Video = 'geplant' | 'wartet' | 'laeuft' | 'beendet' | 'fertig';
export interface Anfrage {
  id: string;
  wer: string;
  thema: string;
  status: 'offen' | 'beantwortet' | 'erledigt';
  nachrichten: Nachricht[];
  notizen: Notiz[];
  angebot: string[]; // freie Termine als "JJJJ-MM-TT HH:MM"
  videoMoeglich: boolean; // Bürger dürfen Video wählen, müssen aber nie
  termin?: string;
  video?: Video; // nur bei einem Termin per Video
}

/** Nur diese vorbereiteten Dateien lassen sich anhängen, echte Dateien nimmt nur die Webapp an. */
export const DATEIEN: Record<Seite, string[]> = {
  buerger: ['Bestätigung des Vermieters.pdf', 'Gebührenbescheid.pdf'],
  kommune: ['Merkblatt Umzug.pdf', 'Vordruck Vollmacht.pdf'],
};

/** Zählt Montag bis Freitag, bundesweite Feiertage nicht. */
export function plusWerktage(tag: string, anzahl: number): string {
  for (let n = 0; n < anzahl;) { tag = plusTage(tag, 1); if (![0, 6].includes(alsDatum(tag).getDay()) && !istFeiertag(tag)) n++; }
  return tag;
}
export const ANTWORT_WERKTAGE = 3;
/** Bis wann das Amt antworten will. Zählt ab der ersten unbeantworteten Nachricht. */
export function antwortBis(a: Anfrage): string | undefined {
  if (a.status !== 'offen') return undefined;
  const letzteAntwort = a.nachrichten.map((n) => n.von).lastIndexOf('kommune');
  return plusWerktage((a.nachrichten[letzteAntwort + 1] ?? a.nachrichten.at(-1)!).am, ANTWORT_WERKTAGE);
}

export const ungelesen = (a: Anfrage, seite: Seite): number => a.nachrichten.filter((n) => n.von !== seite && !n.gelesen).length;
/** Vermerkt, dass eine Seite den Verlauf geöffnet hat. */
export function gelesen(a: Anfrage, seite: Seite, heute: string): Anfrage {
  const n = structuredClone(a);
  for (const x of n.nachrichten) if (x.von !== seite) x.gelesen ??= heute;
  return n;
}

/** Textbausteine der Stadt. Sie stehen als Vorschlag im Antwortfeld, abschicken muss ein Mensch. */
export const BAUSTEINE: Record<string, string> = {
  'Ausweis und Pass': 'Sie brauchen ein neues digitales Passfoto. Das können Sie bei uns im Bürgerbüro machen. Bringen Sie bitte Ihren alten Ausweis mit.',
  Umzug: 'Eine Person kann die ganze Familie ummelden, wenn alle gemeinsam umziehen. Bringen Sie bitte alle Ausweise und die Bestätigung des Vermieters mit.',
  Führungszeugnis: 'Am schnellsten geht es online beim Bundesamt für Justiz. Bei uns im Bürgerbüro geht es auch, bringen Sie dafür bitte Ihren Ausweis mit.',
  Gewerbe: 'Bringen Sie bitte Ihren Ausweis mit. Für ein Handwerk brauchen wir außerdem die Eintragung in die Handwerksrolle.',
  Urkunden: 'Eine Geburtsurkunde stellt das Standesamt des Geburtsortes aus. War das Musterstadt, bekommen Sie die Urkunde bei uns. Bringen Sie bitte Ihren Ausweis mit.',
  'Müll und Gebühren': 'Bitte schreiben Sie uns noch das Aktenzeichen. Es steht oben auf Ihrem Gebührenbescheid.',
};

export const terminText = (t: string): string => {
  const [tag = '', zeit = ''] = t.split(' ');
  return `${alsDatum(tag).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}, ${zeit} Uhr`;
};

/** Drei freie Termine an drei verschiedenen Tagen. */
export const freieTermine = (alle: Belegt, heute: string, zeiten: Zeiten = standardZeiten()): string[] =>
  freieTage(alle, heute, zeiten, 3).map((t) => t.frei[0]!);

export type Schritt =
  | { art: 'schreiben'; text: string; dateien: string[] }
  | { art: 'antworten'; text: string; dateien: string[]; angebot: string[]; video: boolean }
  | { art: 'buchen'; termin: string; video: boolean }
  | { art: 'absagen'; grund: string; angebot: string[] }
  | { art: 'erledigen' }
  | { art: 'notieren'; text: string }
  | { art: 'warten' } | { art: 'verlassen' } | { art: 'hereinlassen' } | { art: 'auflegen' }
  | { art: 'festhalten'; text: string };

/** Vom Warteraum bis das Ergebnis aufgeschrieben ist. */
export const imGespraech = (a: Anfrage) => a.video === 'wartet' || a.video === 'laeuft' || a.video === 'beendet';

export function anfrageSchritt(a: Anfrage, seite: Seite, s: Schritt, heute: string, amt = BUERO_PERSON): Anfrage {
  const n = structuredClone(a);
  const pruefe = (geht: boolean) => { if (!geht) throw new Error(`Schritt "${s.art}" ist jetzt nicht möglich.`); };
  const nur = (wer: Seite, geht: boolean) => pruefe(seite === wer && geht);
  const sende = (text: string, dateien: string[] = []) => {
    pruefe(!!text.trim() && dateien.every((d) => BETRIEB.echt || DATEIEN[seite].includes(d)) && new Set(dateien).size === dateien.length);
    n.nachrichten.push({ von: seite, text, am: heute, dateien });
  };
  switch (s.art) {
    case 'schreiben':
      nur('buerger', a.status !== 'erledigt');
      sende(s.text, s.dateien); n.status = 'offen'; break;
    case 'antworten':
      nur('kommune', a.status === 'offen');
      sende(s.text, s.dateien); n.status = 'beantwortet';
      if (!a.termin) { n.angebot = s.angebot; n.videoMoeglich = s.video && s.angebot.length > 0; }
      break;
    case 'buchen':
      nur('buerger', a.status !== 'erledigt' && !a.termin && a.angebot.includes(s.termin) && (!s.video || a.videoMoeglich));
      n.termin = s.termin; n.angebot = []; if (s.video) n.video = 'geplant'; break;
    case 'absagen': // geht von beiden Seiten, danach stehen gleich neue Termine zur Wahl
      pruefe(!!a.termin && a.status !== 'erledigt' && !imGespraech(a) && a.video !== 'fertig');
      sende(`Termin am ${terminText(a.termin!)} abgesagt. ${s.grund}`.trim());
      delete n.termin; delete n.video; n.angebot = s.angebot; break;
    case 'erledigen':
      nur('buerger', a.status === 'beantwortet' && !imGespraech(a));
      n.status = 'erledigt'; n.angebot = []; break;
    case 'notieren':
      nur('kommune', !!s.text.trim());
      n.notizen.push({ wer: amt, text: s.text, am: heute }); break;
    // Hinein kommt nur, wen das Amt aus dem Warteraum hereinlässt.
    case 'warten': nur('buerger', a.video === 'geplant' && a.status !== 'erledigt'); n.video = 'wartet'; break;
    case 'verlassen': nur('buerger', a.video === 'wartet'); n.video = 'geplant'; break;
    case 'hereinlassen': nur('kommune', a.video === 'wartet'); n.video = 'laeuft'; break;
    case 'auflegen': pruefe(a.video === 'laeuft'); n.video = 'beendet'; break;
    case 'festhalten':
      nur('kommune', a.video === 'beendet');
      sende(s.text); n.video = 'fertig'; n.status = 'beantwortet'; break;
  }
  return n;
}

export function neueAnfrage(thema: string, text: string, dateien: string[], alle: Anfrage[], heute: string, wer = ICH): Anfrage {
  const nr = Math.max(0, ...alle.map((x) => Number(x.id.split('-')[1]))) + 1;
  return { id: `fr-${String(nr).padStart(3, '0')}`, wer, thema, status: 'offen', angebot: [], videoMoeglich: false, notizen: [], nachrichten: [{ von: 'buerger', text, am: heute, dateien: dateien.filter((d) => BETRIEB.echt || DATEIEN.buerger.includes(d)) }] };
}

export function beispielAnfragen(heute: string): Anfrage[] {
  const vor = (n: number) => plusTage(heute, -n);
  const frage = (id: string, wer: string, thema: string, tage: number, text: string): Anfrage =>
    ({ id, wer, thema, status: 'offen', angebot: [], videoMoeglich: false, notizen: [], nachrichten: [{ von: 'buerger', text, am: vor(tage), dateien: [] }] });
  const meine = frage('fr-041', ICH, 'Ausweis und Pass', 3, 'Mein Personalausweis läuft in drei Monaten ab. Brauche ich ein neues Foto, und wann kann ich vorbeikommen?');
  const umzug = frage('fr-040', ICH, 'Umzug', 12, 'Ich bin in die Gartenstraße gezogen. Was muss ich zum Ummelden mitbringen?');
  return [
    { ...meine, status: 'beantwortet', angebot: freieTermine([], heute), nachrichten: [{ ...meine.nachrichten[0]!, gelesen: vor(2) }, { von: 'kommune', text: BAUSTEINE['Ausweis und Pass']!, am: vor(2), dateien: [] }] },
    { ...frage('fr-042', 'Sascha Umzugskiste', 'Umzug', 1, 'Wir ziehen zu viert innerhalb von Musterstadt um. Müssen wir alle einzeln kommen?'), notizen: [{ wer: BUERO_PERSON, text: 'Vier Personen. Für den Termin mehr Zeit einplanen.', am: heute }] },
    { ...umzug, status: 'erledigt', nachrichten: [{ ...umzug.nachrichten[0]!, gelesen: vor(11) }, { von: 'kommune', text: BAUSTEINE['Umzug']!, am: vor(11), dateien: [], gelesen: vor(10) }] },
    frage('fr-043', 'Mina Musterkind', 'Urkunden', 1, 'Die Kita möchte eine Geburtsurkunde sehen. Wo bekomme ich die?'),
  ];
}
