// Ablauf und Regeln der Vereinsförderung. Ohne Oberfläche, damit sich die Regeln einzeln testen lassen.

export type Rolle = 'verein' | 'amt' | 'freigabe' | 'kasse';
export type Status =
  | 'eingereicht' | 'rueckfrage' | 'freigabe' | 'bewilligt' | 'abgelehnt'
  | 'ausgezahlt' | 'nachweis' | 'abgeschlossen';

export interface Angaben {
  zweck: string;
  beschreibung: string;
  beginn: string; // JJJJ-MM-TT
  ende: string;
  kosten: number; // Cent
  betrag: number; // Cent
  anlagen: string[];
}
export interface Rueckfrage { frage: string; antwort?: string }
export interface Vorschlag {
  art: 'bewilligen' | 'ablehnen';
  betrag: number;
  begruendung: string;
  von: string;
}
export interface Nachweis { ausgaben: number; bericht: string; belege: boolean }
export interface Ereignis { am: string; wer: string; was: string }

export interface Antrag extends Angaben {
  id: string;
  verein: string;
  kontakt: string;
  status: Status;
  rueckfragen: Rueckfrage[];
  vorschlag?: Vorschlag;
  zurueck?: string;
  bescheidAm?: string;
  bescheidVon?: string;
  nachweis?: Nachweis;
  rueckzahlung?: number;
  verlauf: Ereignis[];
}

// Erfundene Richtlinie von Musterstadt
export const REGEL = { anteil: 50, hoechstbetrag: 250_000, vorlaufWochen: 4, nachweisMonate: 2, topf: 4_000_000 };
export const ANLAGEN = ['Vereinssatzung', 'Freistellungsbescheid des Finanzamts', 'Kostenplan'];
export const NAMEN: Record<Rolle, string> = {
  verein: 'Kim Beispiel', amt: 'Nika Ordner', freigabe: 'Robin Vorlage', kasse: 'Toni Zahl',
};

export const euro = (cent: number): string =>
  new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(cent / 100);

/** Liest "1.250,50", "1250,5" oder "1250" als Cent. Ungültiges ergibt null. */
export function leseEuro(text: string): number | null {
  const t = text.replace(/[\s€]/g, '');
  if (t.length > 20 || !/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t.replace(/\./g, '').replace(',', '.')) * 100);
}

export const tagText = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function alsDatum(t: string): Date {
  const [j = 0, m = 1, d = 1] = t.split('-').map(Number);
  return new Date(j, m - 1, d);
}
export const plusTage = (t: string, n: number): string => {
  const d = alsDatum(t);
  d.setDate(d.getDate() + n);
  return tagText(d);
};
/** Feiertage, die in allen Bundesländern gelten. Regionale wie Heilige Drei Könige müsste jede Kommune selbst eintragen. */
export function istFeiertag(t: string): boolean {
  if (['01-01', '05-01', '10-03', '12-25', '12-26'].includes(t.slice(5))) return true;
  // Ostersonntag nach Gauß, in der Fassung von Lichtenberg
  const j = Number(t.slice(0, 4));
  const k = Math.floor(j / 100);
  const m = 15 + Math.floor((3 * k + 3) / 4) - Math.floor((8 * k + 13) / 25);
  const a = j % 19;
  const d = (19 * a + m) % 30;
  const og = 21 + d - Math.floor((d + Math.floor(a / 11)) / 29);
  const sz = 7 - ((j + Math.floor(j / 4) + 2 - Math.floor((3 * k + 3) / 4)) % 7);
  const ostern = plusTage(`${j}-03-01`, og + 7 - ((og - sz) % 7) - 1);
  return [-2, 1, 39, 50].some((n) => plusTage(ostern, n) === t); // Karfreitag, Ostermontag, Himmelfahrt, Pfingstmontag
}
/** Addiert Monate und bleibt am Monatsende, statt in den nächsten Monat zu rutschen. */
export function plusMonate(t: string, n: number): string {
  const d = alsDatum(t);
  const tag = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(tag, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return tagText(d);
}
export const istTag = (t: string): boolean => /^\d{4}-\d\d-\d\d$/.test(t) && tagText(alsDatum(t)) === t;
export const datum = (t: string): string =>
  alsDatum(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });

export const hoechstens = (kosten: number): number =>
  Math.min(Math.floor((kosten * REGEL.anteil) / 100), REGEL.hoechstbetrag);
export function grenzeText(kosten: string): string {
  const k = leseEuro(kosten);
  return k ? `Bei Kosten von ${euro(k)} sind höchstens ${euro(hoechstens(k))} möglich.` : `Möglich sind ${REGEL.anteil} % der Kosten, höchstens ${euro(REGEL.hoechstbetrag)}.`;
}
export const nachweisFrist = (a: Angaben): string => plusMonate(a.ende, REGEL.nachweisMonate);

export interface Fehler { feld: string; text: string }

export function pruefeEingabe(a: Angaben, heute: string): Fehler[] {
  const f: Fehler[] = [];
  if (!a.zweck.trim()) f.push({ feld: 'zweck', text: 'Geben Sie an, wofür der Zuschuss ist.' });
  if (a.beschreibung.trim().length < 20) f.push({ feld: 'beschreibung', text: 'Beschreiben Sie das Vorhaben in mindestens einem Satz.' });
  if (!istTag(a.beginn)) f.push({ feld: 'beginn', text: 'Geben Sie an, wann das Vorhaben beginnt.' });
  else if (a.beginn <= heute) f.push({ feld: 'beginn', text: 'Das Vorhaben darf noch nicht begonnen haben. Wählen Sie ein Datum in der Zukunft.' });
  if (!istTag(a.ende)) f.push({ feld: 'ende', text: 'Geben Sie an, wann das Vorhaben endet.' });
  else if (a.beginn && a.ende < a.beginn) f.push({ feld: 'ende', text: 'Das Ende muss nach dem Beginn liegen.' });
  if (!(a.kosten > 0)) f.push({ feld: 'kosten', text: 'Geben Sie die Gesamtkosten als Betrag an, zum Beispiel 3.200,00.' });
  if (!(a.betrag > 0)) f.push({ feld: 'betrag', text: 'Geben Sie den gewünschten Zuschuss als Betrag an, zum Beispiel 1.600,00.' });
  else if (a.kosten > 0 && a.betrag > hoechstens(a.kosten))
    f.push({ feld: 'betrag', text: `Bei diesen Kosten sind höchstens ${euro(hoechstens(a.kosten))} möglich.` });
  return f;
}

export interface Punkt { ok: boolean; text: string }
/** Prüfungen, die der Computer dem Amt abnimmt. Die Entscheidung bleibt beim Menschen. */
export function pruefpunkte(a: Antrag): Punkt[] {
  const max = hoechstens(a.kosten);
  const eingang = a.verlauf[0]?.am ?? a.beginn;
  const fehlt = ANLAGEN.filter((x) => !a.anlagen.includes(x));
  return [
    { ok: a.betrag <= max, text: `Beantragt sind ${euro(a.betrag)}, möglich sind ${euro(max)}.` },
    {
      ok: a.beginn >= plusTage(eingang, REGEL.vorlaufWochen * 7),
      text: `Beginn am ${datum(a.beginn)}, Eingang am ${datum(eingang)}. Vorgesehen sind ${REGEL.vorlaufWochen} Wochen Vorlauf.`,
    },
    { ok: fehlt.length === 0, text: fehlt.length ? `Es fehlt: ${fehlt.join(', ')}.` : 'Alle Unterlagen liegen vor.' },
  ];
}

export type Aktion =
  | { art: 'fragen'; frage: string }
  | { art: 'antworten'; antwort: string; anlagen: string[] }
  | { art: 'vorschlagen'; vorschlag: Omit<Vorschlag, 'von'> }
  | { art: 'zurueckgeben'; hinweis: string }
  | { art: 'freigeben' }
  | { art: 'auszahlen' }
  | { art: 'nachweisen'; nachweis: Nachweis }
  | { art: 'abschliessen' };

const ERLAUBT: Record<Aktion['art'], [Rolle, Status[]]> = {
  fragen: ['amt', ['eingereicht']],
  antworten: ['verein', ['rueckfrage']],
  vorschlagen: ['amt', ['eingereicht']],
  zurueckgeben: ['freigabe', ['freigabe']],
  freigeben: ['freigabe', ['freigabe']],
  auszahlen: ['kasse', ['bewilligt']],
  nachweisen: ['verein', ['ausgezahlt']],
  abschliessen: ['amt', ['nachweis']],
};
export const darf = (a: Antrag, rolle: Rolle, art: Aktion['art']): boolean =>
  ERLAUBT[art][0] === rolle && ERLAUBT[art][1].includes(a.status);

/** Zu viel gezahlter Zuschuss, wenn das Vorhaben billiger war als geplant. */
export const zuViel = (a: Antrag): number =>
  Math.max(0, (a.vorschlag?.betrag ?? 0) - hoechstens(a.nachweis?.ausgaben ?? a.kosten));

/** Führt einen Schritt aus und gibt einen neuen Antrag zurück. */
export function schritt(a: Antrag, rolle: Rolle, akt: Aktion, heute: string, wer = NAMEN[rolle]): Antrag {
  if (!darf(a, rolle, akt.art)) throw new Error(`Schritt "${akt.art}" ist jetzt nicht möglich.`);
  const n: Antrag = structuredClone(a);
  const merke = (was: string) => { n.verlauf.push({ am: heute, wer, was }); };
  switch (akt.art) {
    case 'fragen':
      n.rueckfragen.push({ frage: akt.frage }); n.status = 'rueckfrage'; merke('Rückfrage gestellt'); break;
    case 'antworten': {
      const r = n.rueckfragen.at(-1);
      if (r) r.antwort = akt.antwort;
      n.anlagen = [...new Set([...n.anlagen, ...akt.anlagen])];
      n.status = 'eingereicht'; merke('Rückfrage beantwortet'); break;
    }
    case 'vorschlagen':
      if (akt.vorschlag.art === 'bewilligen' && !(akt.vorschlag.betrag > 0 && akt.vorschlag.betrag <= Math.min(a.betrag, hoechstens(a.kosten))))
        throw new Error('Der Betrag liegt außerhalb der Richtlinie.');
      n.vorschlag = { ...akt.vorschlag, betrag: akt.vorschlag.art === 'ablehnen' ? 0 : akt.vorschlag.betrag, von: wer };
      delete n.zurueck; n.status = 'freigabe'; merke('Zur Freigabe gegeben'); break;
    case 'zurueckgeben':
      n.zurueck = akt.hinweis; n.status = 'eingereicht'; merke('Zurück an die Sachbearbeitung gegeben'); break;
    case 'freigeben':
      if (a.vorschlag?.von === wer) throw new Error('Freigeben muss eine zweite Person.');
      n.bescheidAm = heute; n.bescheidVon = wer;
      n.status = n.vorschlag?.art === 'bewilligen' ? 'bewilligt' : 'abgelehnt';
      merke(n.status === 'bewilligt' ? 'Bewilligung freigegeben, Bescheid zugestellt' : 'Ablehnung freigegeben, Bescheid zugestellt'); break;
    case 'auszahlen':
      n.status = 'ausgezahlt'; merke('Zuschuss ausgezahlt'); break;
    case 'nachweisen':
      n.nachweis = akt.nachweis; n.status = 'nachweis'; merke('Verwendungsnachweis eingereicht'); break;
    case 'abschliessen':
      n.rueckzahlung = zuViel(n); n.status = 'abgeschlossen';
      merke(n.rueckzahlung ? `Nachweis geprüft, ${euro(n.rueckzahlung)} zurückgefordert` : 'Nachweis geprüft, Vorgang abgeschlossen'); break;
  }
  return n;
}

export interface Topf { ausgezahlt: number; bewilligt: number; beantragt: number; frei: number }
export function topf(alle: Antrag[]): Topf {
  const summe = (s: Status[], f: (a: Antrag) => number) => alle.filter((a) => s.includes(a.status)).reduce((x, a) => x + f(a), 0);
  const zahl = (a: Antrag) => (a.vorschlag?.betrag ?? 0) - (a.rueckzahlung ?? 0);
  const ausgezahlt = summe(['ausgezahlt', 'nachweis', 'abgeschlossen'], zahl);
  const bewilligt = summe(['bewilligt'], zahl);
  const beantragt = summe(['eingereicht', 'rueckfrage', 'freigabe'], (a) => (a.status === 'freigabe' ? zahl(a) : a.betrag));
  return { ausgezahlt, bewilligt, beantragt, frei: REGEL.topf - ausgezahlt - bewilligt };
}

export function neuerAntrag(a: Angaben, alle: Antrag[], heute: string, verein = EIGENER_VEREIN, kontakt = NAMEN.verein): Antrag {
  const nr = Math.max(0, ...alle.map((x) => Number(x.id.split('-')[1]))) + 1;
  return {
    ...a, id: `vf-${String(nr).padStart(3, '0')}`, verein, kontakt,
    status: 'eingereicht', rueckfragen: [], verlauf: [{ am: heute, wer: kontakt, was: 'Antrag eingereicht' }],
  };
}

export const EIGENER_VEREIN = 'SV Blau-Weiß Musterstadt e. V.';

export function beispiele(heute: string): Antrag[] {
  const vor = (n: number) => plusTage(heute, -n);
  const in_ = (n: number) => plusTage(heute, n);
  return [
    {
      id: 'vf-011', verein: EIGENER_VEREIN, kontakt: NAMEN.verein, zweck: 'Neue Handballtore für die Jugend',
      beschreibung: 'Die alten Tore sind durchgerostet. Wir ersetzen zwei Tore samt Netzen für die Jugendmannschaften.',
      beginn: vor(60), ende: vor(20), kosten: 240_000, betrag: 120_000, anlagen: [...ANLAGEN], status: 'ausgezahlt', rueckfragen: [],
      vorschlag: { art: 'bewilligen', betrag: 120_000, begruendung: 'Das Vorhaben stärkt die Jugendarbeit und erfüllt die Richtlinie.', von: NAMEN.amt },
      bescheidAm: vor(95),
      verlauf: [
        { am: vor(110), wer: NAMEN.verein, was: 'Antrag eingereicht' }, { am: vor(97), wer: NAMEN.amt, was: 'Zur Freigabe gegeben' },
        { am: vor(95), wer: NAMEN.freigabe, was: 'Bewilligung freigegeben, Bescheid zugestellt' }, { am: vor(88), wer: NAMEN.kasse, was: 'Zuschuss ausgezahlt' },
      ],
    },
    {
      id: 'vf-012', verein: 'Chorgemeinschaft Klangfarben e. V.', kontakt: 'Mika Tonleiter', zweck: 'Konzert im Stadtpark',
      beschreibung: 'Öffentliches Konzert mit drei Chören aus der Region. Der Eintritt ist frei.',
      beginn: in_(80), ende: in_(81), kosten: 380_000, betrag: 190_000, anlagen: ['Vereinssatzung', 'Kostenplan'], status: 'eingereicht', rueckfragen: [],
      verlauf: [{ am: vor(6), wer: 'Mika Tonleiter', was: 'Antrag eingereicht' }],
    },
    {
      id: 'vf-013', verein: 'Repair-Café Lötzinn e. V.', kontakt: 'Jo Schraub', zweck: 'Werkzeug für die offene Werkstatt',
      beschreibung: 'Zwei Lötstationen, ein Prüfgerät und Handwerkzeug für die monatliche Reparaturwerkstatt.',
      beginn: in_(45), ende: in_(75), kosten: 160_000, betrag: 80_000, anlagen: [...ANLAGEN], status: 'freigabe', rueckfragen: [],
      vorschlag: { art: 'bewilligen', betrag: 80_000, begruendung: 'Das Angebot steht allen offen und erfüllt die Richtlinie.', von: NAMEN.amt },
      verlauf: [{ am: vor(12), wer: 'Jo Schraub', was: 'Antrag eingereicht' }, { am: vor(2), wer: NAMEN.amt, was: 'Zur Freigabe gegeben' }],
    },
    {
      id: 'vf-014', verein: 'Theatergruppe Vorhang auf e. V.', kontakt: 'Luca Bühne', zweck: 'Kinderstück zum Stadtfest',
      beschreibung: 'Kostüme, Technikmiete und Bühnenbild für vier Vorstellungen mit freiem Eintritt.',
      beginn: in_(50), ende: in_(95), kosten: 420_000, betrag: 210_000, anlagen: [...ANLAGEN], status: 'bewilligt', rueckfragen: [],
      vorschlag: { art: 'bewilligen', betrag: 210_000, begruendung: 'Das Stück ist öffentlich und Teil des Stadtfests.', von: NAMEN.amt }, bescheidAm: vor(1),
      verlauf: [
        { am: vor(20), wer: 'Luca Bühne', was: 'Antrag eingereicht' }, { am: vor(4), wer: NAMEN.amt, was: 'Zur Freigabe gegeben' },
        { am: vor(1), wer: NAMEN.freigabe, was: 'Bewilligung freigegeben, Bescheid zugestellt' },
      ],
    },
  ];
}
