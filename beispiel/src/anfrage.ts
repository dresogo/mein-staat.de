// Fragen ans Amt mit Terminvergabe. Ohne Oberfläche, damit sich die Regeln einzeln testen lassen.
import { alsDatum, plusTage } from './zuschuss.ts';

export const THEMEN = ['Ausweis und Pass', 'Umzug', 'Urkunden', 'Müll und Gebühren', 'Etwas anderes'];
export const ICH = 'Kim Beispiel';
export const BUERO = 'Bürgerbüro Musterstadt'; // Bürger schreiben ans Amt, nicht an einzelne Beschäftigte.

export type Seite = 'buerger' | 'kommune';
export interface Nachricht { von: Seite; text: string; am: string }
export interface Anfrage {
  id: string;
  wer: string;
  thema: string;
  status: 'offen' | 'beantwortet' | 'erledigt';
  nachrichten: Nachricht[];
  angebot: string[]; // freie Termine als "JJJJ-MM-TT HH:MM"
  termin?: string;
}

/** Textbausteine der Stadt. Sie stehen als Vorschlag im Antwortfeld, abschicken muss ein Mensch. */
export const BAUSTEINE: Record<string, string> = {
  'Ausweis und Pass': 'Sie brauchen ein neues digitales Passfoto. Das können Sie bei uns im Bürgerbüro machen. Bringen Sie bitte Ihren alten Ausweis mit.',
  Umzug: 'Eine Person kann die ganze Familie ummelden, wenn alle gemeinsam umziehen. Bringen Sie bitte alle Ausweise und die Bestätigung des Vermieters mit.',
  Urkunden: 'Eine Geburtsurkunde stellt das Standesamt des Geburtsortes aus. War das Musterstadt, bekommen Sie die Urkunde bei uns. Bringen Sie bitte Ihren Ausweis mit.',
  'Müll und Gebühren': 'Bitte schreiben Sie uns noch das Aktenzeichen. Es steht oben auf Ihrem Gebührenbescheid.',
};

export const terminText = (t: string): string => {
  const [tag = '', zeit = ''] = t.split(' ');
  return `${alsDatum(tag).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}, ${zeit} Uhr`;
};

/** Drei freie Termine an den nächsten Werktagen. Schon vergebene Zeiten fallen weg. */
export function freieTermine(alle: Anfrage[], heute: string): string[] {
  const belegt = new Set(alle.flatMap((a) => [...a.angebot, a.termin ?? '']));
  const frei: string[] = [];
  for (let n = 2; frei.length < 3; n++) {
    const tag = plusTage(heute, n);
    if ([0, 6].includes(alsDatum(tag).getDay())) continue;
    const zeit = ['09:20', '11:00', '15:40'].map((u) => `${tag} ${u}`).find((t) => !belegt.has(t));
    if (zeit) frei.push(zeit);
  }
  return frei;
}

export type Schritt =
  | { art: 'schreiben'; text: string }
  | { art: 'antworten'; text: string; angebot: string[] }
  | { art: 'buchen'; termin: string }
  | { art: 'erledigen' };

export function anfrageSchritt(a: Anfrage, seite: Seite, s: Schritt, heute: string): Anfrage {
  const n = structuredClone(a);
  const nur = (wer: Seite, geht: boolean) => { if (seite !== wer || !geht) throw new Error(`Schritt "${s.art}" ist jetzt nicht möglich.`); };
  switch (s.art) {
    case 'schreiben':
      nur('buerger', a.status !== 'erledigt');
      n.nachrichten.push({ von: seite, text: s.text, am: heute }); n.status = 'offen'; break;
    case 'antworten':
      nur('kommune', a.status === 'offen');
      n.nachrichten.push({ von: seite, text: s.text, am: heute }); n.status = 'beantwortet';
      if (!a.termin) n.angebot = s.angebot;
      break;
    case 'buchen':
      nur('buerger', a.status !== 'erledigt' && !a.termin && a.angebot.includes(s.termin));
      n.termin = s.termin; n.angebot = []; break;
    case 'erledigen':
      nur('buerger', a.status === 'beantwortet');
      n.status = 'erledigt'; n.angebot = []; break;
  }
  return n;
}

export function neueAnfrage(thema: string, text: string, alle: Anfrage[], heute: string): Anfrage {
  const nr = Math.max(0, ...alle.map((x) => Number(x.id.split('-')[1]))) + 1;
  return { id: `fr-${String(nr).padStart(3, '0')}`, wer: ICH, thema, status: 'offen', angebot: [], nachrichten: [{ von: 'buerger', text, am: heute }] };
}

export function beispielAnfragen(heute: string): Anfrage[] {
  const vor = (n: number) => plusTage(heute, -n);
  const frage = (id: string, wer: string, thema: string, tage: number, text: string): Anfrage =>
    ({ id, wer, thema, status: 'offen', angebot: [], nachrichten: [{ von: 'buerger', text, am: vor(tage) }] });
  const meine = frage('fr-041', ICH, 'Ausweis und Pass', 3, 'Mein Personalausweis läuft im Frühjahr ab. Brauche ich ein neues Foto, und wann kann ich vorbeikommen?');
  return [
    { ...meine, status: 'beantwortet', angebot: freieTermine([], heute), nachrichten: [...meine.nachrichten, { von: 'kommune', text: BAUSTEINE['Ausweis und Pass']!, am: vor(2) }] },
    frage('fr-042', 'Sascha Umzugskiste', 'Umzug', 1, 'Wir ziehen zu viert innerhalb von Musterstadt um. Müssen wir alle einzeln kommen?'),
    frage('fr-043', 'Mina Musterkind', 'Urkunden', 1, 'Die Kita möchte eine Geburtsurkunde sehen. Wo bekomme ich die?'),
  ];
}
