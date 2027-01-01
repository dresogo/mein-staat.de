// Anträge und Anmeldungen, die immer gleich laufen: stellen, prüfen, vielleicht bezahlen, erledigen. Ohne Oberfläche, damit sich die Regeln einzeln testen lassen.
// Gebühren, Fristen und Termine von Musterstadt sind erfunden.
import { ICH, type Seite } from './anfrage.ts';
import { BETRIEB } from './betrieb.ts';
import { alsDatum, datum, euro, istFeiertag, plusTage, tagText } from './zuschuss.ts';

export type LeistungId = 'parken' | 'sperrmuell' | 'hundan' | 'hundab' | 'urkunde' | 'fund' | 'anspruch';
export type Leistungsamt = 'buero' | 'bauhof' | 'steuer' | 'standesamt';
export type Stand = 'eingereicht' | 'rueckfrage' | 'zahlung' | 'arbeit' | 'fertig' | 'abgelehnt' | 'zurueckgezogen';
export interface Schritt { am: string; von: Seite; was: string; text?: string }
export interface Auftrag {
  id: string;
  leistung: LeistungId;
  wer: string;
  angaben: Record<string, string>;
  anlagen: string[];
  stand: Stand;
  verlauf: Schritt[];
  gebuehr: number; // in Cent, null bei kostenlosen Leistungen
  bescheidAm?: string;
  fund?: string; // bei „anspruch“: um welche Fundsache es geht
}
/** Eine Sache im Fundbüro. `merkmal` kennt nur das Amt, damit sich niemand etwas Fremdes holen kann. */
export interface Fund { id: string; was: string; am: string; ort: string; merkmal: string; stand: 'da' | 'reserviert' | 'abgeholt' }

export interface Frage {
  id: string;
  name: string;
  kurz: string; // so heißt die Angabe später am Vorgang
  hilfe?: string;
  art?: 'lang' | 'datum' | 'wahl';
  optionen?: (heute: string) => [string, string][];
  max?: number;
  pruefe?: (wert: string, heute: string, alle: Record<string, string>) => string | undefined;
  leerErlaubt?: boolean;
}
export interface Leistung {
  name: string;
  titel: string; // Überschrift über dem Formular
  text: string;
  amt: Leistungsamt;
  stelle: string;
  fragen: Frage[];
  unterlagen: string[];
  gebuehr: (a: Record<string, string>, heute: string) => number;
  gebuehrText?: string;
  ausweis?: boolean; // Antrag nur nach Bestätigung mit dem Online-Ausweis
  nachJa: 'zahlung' | 'arbeit' | 'fertig';
  nachZahlung?: 'arbeit' | 'fertig';
  arbeit?: [string, string]; // Name des Schritts und was das Amt dabei tut
  knopf: string; // womit das Amt zustimmt
  absenden: string;
  neben?: string;
}

const HEUTE_ODER_FRUEHER = (w: string, heute: string) => (w > heute ? 'Der Tag darf nicht in der Zukunft liegen.' : undefined);
const KENNZEICHEN = /^[A-ZÄÖÜ]{1,3}[- ][A-Z]{1,2}[- ]?[1-9]\d{0,3}[EH]?$/i;
const JA_NEIN = (ja: string, nein: string) => (): [string, string][] => [[ja, ja], [nein, nein]];
export const NUTZER = ['Auf mich', 'Auf jemand anderen'];
export const URKUNDEN = ['Geburtsurkunde', 'Eheurkunde', 'Sterbeurkunde'];
export const BEZUG = ['Das bin ich selbst', 'Ehe- oder Lebenspartner', 'Eltern oder Großeltern', 'Kind oder Enkelkind', 'Jemand anderes'];

/** Die nächsten Abholtage: vier Mittwoche ohne Feiertage, frühestens in einer Woche. */
export function abholtage(heute: string): string[] {
  const tage: string[] = [];
  for (let t = plusTage(heute, 7); tage.length < 4; t = plusTage(t, 1)) if (alsDatum(t).getDay() === 3 && !istFeiertag(t)) tage.push(t);
  return tage;
}

export const LEISTUNGEN: Record<LeistungId, Leistung> = {
  parken: {
    name: 'Bewohnerparkausweis', titel: 'Bewohnerparkausweis beantragen', text: 'Für ein Auto, das Sie dauerhaft nutzen. Es gibt einen Ausweis je Person.', amt: 'buero', stelle: 'Bürgerbüro',
    fragen: [
      { id: 'anschrift', kurz: 'Anschrift', name: 'Wo wohnen Sie?', hilfe: 'Straße und Hausnummer. Bitte keine echte Anschrift eingeben, das hier ist ein Beispiel.' },
      { id: 'kennzeichen', kurz: 'Kennzeichen', name: 'Kennzeichen', hilfe: 'Zum Beispiel MU-ST 123.', max: 12, pruefe: (w) => (KENNZEICHEN.test(w) ? undefined : 'Geben Sie das Kennzeichen so ein: MU-ST 123.') },
      { id: 'halter', kurz: 'Zugelassen', name: 'Auf wen ist das Auto zugelassen?', art: 'wahl', optionen: JA_NEIN(NUTZER[0]!, NUTZER[1]!) },
      { id: 'beginn', kurz: 'Beginn', name: 'Ab wann brauchen Sie den Ausweis?', art: 'datum', pruefe: (w, h) => (w < h ? 'Wählen Sie heute oder einen späteren Tag.' : w > plusTage(h, 90) ? 'Möglich ist ein Beginn in den nächsten 90 Tagen.' : undefined) },
    ],
    unterlagen: ['Zulassungsbescheinigung Teil I', 'Bestätigung der dauerhaften Nutzung'],
    gebuehr: () => 6000, gebuehrText: '60 Euro für ein Jahr', nachJa: 'zahlung', nachZahlung: 'fertig', knopf: 'Genehmigen', absenden: 'Antrag absenden',
    neben: 'Die Bestätigung der dauerhaften Nutzung brauchen Sie nur, wenn das Auto auf jemand anderen zugelassen ist.',
  },
  sperrmuell: {
    name: 'Sperrmüll abholen lassen', titel: 'Sperrmüll anmelden', text: 'Musterstadt holt zweimal im Jahr kostenlos ab.', amt: 'bauhof', stelle: 'Bauhof',
    fragen: [
      { id: 'was', kurz: 'Was', name: 'Was soll abgeholt werden?', art: 'lang', hilfe: 'Möbel, Matratzen, Teppiche. Bauschutt, Reifen, Farben und Elektrogeräte bleiben stehen.' },
      { id: 'anschrift', kurz: 'Anschrift', name: 'Wo steht es?', hilfe: 'Straße und Hausnummer. Bitte keine echte Anschrift eingeben.' },
      { id: 'tag', kurz: 'Abholtag', name: 'Abholtag', art: 'wahl', optionen: (h) => abholtage(h).map((t) => [t, alsDatum(t).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })]) },
    ],
    unterlagen: [], gebuehr: () => 0, nachJa: 'arbeit', arbeit: ['Abholung', 'Als abgeholt melden'], knopf: 'Abholung bestätigen', absenden: 'Abholung anmelden',
    neben: 'Stellen Sie alles frühestens am Abend vorher an den Straßenrand.',
  },
  hundan: {
    name: 'Hund anmelden', titel: 'Hund anmelden', text: 'Sie bekommen den Steuerbescheid und die Nummer der Hundemarke hier am Vorgang.', amt: 'steuer', stelle: 'Steueramt',
    fragen: [
      { id: 'hund', kurz: 'Name des Hundes', name: 'Wie heißt der Hund?', max: 60 },
      { id: 'rasse', kurz: 'Rasse', name: 'Rasse oder Mischung', max: 60 },
      { id: 'geboren', kurz: 'Geboren', name: 'Wann ist er geboren?', art: 'datum', hilfe: 'Eine Schätzung genügt.', pruefe: HEUTE_ODER_FRUEHER },
      { id: 'seit', kurz: 'In Musterstadt seit', name: 'Seit wann lebt er bei Ihnen in Musterstadt?', art: 'datum', pruefe: (w, h, a) => HEUTE_ODER_FRUEHER(w, h) ?? (a['geboren'] && w < a['geboren'] ? 'Dieser Tag liegt vor der Geburt des Hundes.' : undefined) },
    ],
    unterlagen: [], gebuehr: (a, h) => steuer(a['seit'] ?? '', h), gebuehrText: '96 Euro im Jahr, 8 Euro im Monat', nachJa: 'zahlung', nachZahlung: 'fertig', knopf: 'Steuer festsetzen', absenden: 'Hund anmelden',
    neben: 'Ihre Angaben fallen unter das Steuergeheimnis. Andere Ämter sehen sie nicht.',
  },
  hundab: {
    name: 'Hund abmelden', titel: 'Hund abmelden', text: 'Die Steuer endet mit dem Monat, in dem der Hund nicht mehr bei Ihnen lebt.', amt: 'steuer', stelle: 'Steueramt',
    fragen: [
      { id: 'hund', kurz: 'Name des Hundes', name: 'Wie heißt der Hund?', max: 60 },
      { id: 'marke', kurz: 'Hundemarke', name: 'Nummer der Hundemarke', max: 20, hilfe: 'Sie steht im Steuerbescheid, zum Beispiel HM-014.' },
      { id: 'grund', kurz: 'Grund', name: 'Warum melden Sie ihn ab?', art: 'wahl', optionen: () => ['Wir ziehen weg', 'Er lebt jetzt bei jemand anderem', 'Er ist gestorben'].map((x) => [x, x]) },
      { id: 'bis', kurz: 'Letzter Tag', name: 'Seit wann lebt er nicht mehr bei Ihnen?', art: 'datum', pruefe: HEUTE_ODER_FRUEHER },
    ],
    unterlagen: [], gebuehr: () => 0, nachJa: 'fertig', knopf: 'Abmeldung bestätigen', absenden: 'Hund abmelden',
  },
  urkunde: {
    name: 'Urkunde', titel: 'Urkunde bestellen', text: 'Für Geburten, Ehen und Sterbefälle, die in Musterstadt beurkundet sind. Sie kommt mit der Post.', amt: 'standesamt', stelle: 'Standesamt',
    fragen: [
      { id: 'art', kurz: 'Urkunde', name: 'Welche Urkunde brauchen Sie?', art: 'wahl', optionen: () => URKUNDEN.map((x) => [x, x]) },
      { id: 'person', kurz: 'Ausgestellt für', name: 'Für wen ist sie ausgestellt?', hilfe: 'Vorname und Name, bei Eheurkunden beide. Bitte erfundene Namen eingeben.' },
      { id: 'tag', kurz: 'Tag des Ereignisses', name: 'Tag der Geburt, der Eheschließung oder des Todes', art: 'datum', pruefe: HEUTE_ODER_FRUEHER },
      { id: 'bezug', kurz: 'Verhältnis zur Person', name: 'Wer ist das für Sie?', art: 'wahl', optionen: () => BEZUG.map((x) => [x, x]) },
      { id: 'zweck', kurz: 'Zweck', name: 'Wofür brauchen Sie die Urkunde?', leerErlaubt: true, hilfe: 'Nur nötig, wenn es um jemand anderen geht.', pruefe: (w, _h, a) => (a['bezug'] === BEZUG[4] && !w ? 'Schreiben Sie, warum Sie die Urkunde brauchen.' : undefined) },
      { id: 'anzahl', kurz: 'Exemplare', name: 'Wie viele Exemplare?', art: 'wahl', optionen: () => ['1', '2', '3'].map((x) => [x, x]) },
    ],
    unterlagen: ['Nachweis über Ihr rechtliches Interesse'],
    gebuehr: (a) => 1200 * Math.max(1, Number(a['anzahl']) || 1), gebuehrText: '12 Euro je Exemplar', ausweis: true, nachJa: 'zahlung', nachZahlung: 'arbeit', arbeit: ['Versand', 'Als verschickt melden'], knopf: 'Anspruch bestätigen', absenden: 'Urkunde bestellen',
    neben: 'Den Nachweis brauchen Sie nur, wenn die Urkunde weder Sie noch Partner, Eltern, Großeltern, Kinder oder Enkel betrifft.',
  },
  fund: {
    name: 'Fund melden', titel: 'Fund melden', text: 'Melden Sie, was Sie gefunden haben, und geben Sie es im Bürgerbüro ab.', amt: 'buero', stelle: 'Fundbüro',
    fragen: [
      { id: 'was', kurz: 'Was', name: 'Was haben Sie gefunden?', max: 80, hilfe: 'Kurz, zum Beispiel „Blauer Rucksack“.' },
      { id: 'ort', kurz: 'Fundort', name: 'Wo lag es?', max: 120 },
      { id: 'am', kurz: 'Gefunden am', name: 'Wann haben Sie es gefunden?', art: 'datum', pruefe: HEUTE_ODER_FRUEHER },
      { id: 'merkmal', kurz: 'Erkennungsmerkmal', name: 'Woran erkennt man die Sache?', art: 'lang', hilfe: 'Inhalt, Gravur, Schäden. Das sieht nur das Fundbüro und prüft damit, wem die Sache gehört.' },
    ],
    unterlagen: [], gebuehr: () => 0, nachJa: 'fertig', knopf: 'Annehmen und veröffentlichen', absenden: 'Fund melden',
    neben: 'Einen Fund über 10 Euro müssen Sie melden. Meldet sich sechs Monate lang niemand, gehört er in der Regel Ihnen. Für Ausweise und Schlüssel gilt das in Städten wie Berlin nicht.',
  },
  anspruch: {
    name: 'Verlorenes zurückholen', titel: 'Das gehört mir', text: 'Beschreiben Sie die Sache so genau, dass das Fundbüro Sie als Eigentümer erkennt.', amt: 'buero', stelle: 'Fundbüro',
    fragen: [
      { id: 'merkmal', kurz: 'Erkennungsmerkmal', name: 'Woran erkennt man, dass es Ihre Sache ist?', art: 'lang', hilfe: 'Nennen Sie etwas, das nicht in der Liste steht: Inhalt, Gravur, Schäden.' },
      { id: 'verloren', kurz: 'Verloren am', name: 'Wann haben Sie sie verloren?', art: 'datum', pruefe: HEUTE_ODER_FRUEHER },
    ],
    unterlagen: ['Kaufbeleg oder Foto'], gebuehr: () => 0, nachJa: 'arbeit', arbeit: ['Abholung', 'Als abgeholt vermerken'], knopf: 'Beschreibung passt', absenden: 'Beim Fundbüro anmelden',
    neben: 'Zum Abholen bringen Sie Ihren Ausweis mit.',
  },
};
export const istLeistung = (t: string): t is LeistungId => Object.hasOwn(LEISTUNGEN, t);
export const GRENZE = 1000;

/** Musterstadt rechnet monatsweise bis zum Ende des laufenden Jahres, der erste Monat ist frei. */
export function steuer(seit: string, heute: string): number {
  const [jahr, monat] = [Number(seit.slice(0, 4)), Number(seit.slice(5, 7))];
  return monat >= 1 && monat <= 12 ? ((Number(heute.slice(0, 4)) - jahr) * 12 + 12 - monat) * 800 : 0;
}

export function pruefe(id: LeistungId, a: Record<string, string>, heute: string): { feld: string; text: string }[] {
  return LEISTUNGEN[id].fragen.flatMap((f) => {
    const w = (a[f.id] ?? '').trim();
    if (!w && !f.leerErlaubt) return [{ feld: f.id, text: f.art === 'wahl' ? `Bitte auswählen: ${f.name}` : f.art === 'datum' ? `Geben Sie einen Tag an: ${f.name}` : `Bitte ausfüllen: ${f.name}` }];
    if (w.length > (f.max ?? (f.art === 'lang' ? GRENZE : 160))) return [{ feld: f.id, text: `Kürzen Sie die Angabe auf ${f.max ?? (f.art === 'lang' ? GRENZE : 160)} Zeichen.` }];
    if (f.art === 'wahl' && !f.optionen!(heute).some(([x]) => x === w)) return [{ feld: f.id, text: `Bitte auswählen: ${f.name}` }];
    if (f.art === 'datum' && (!/^\d{4}-\d\d-\d\d$/.test(w) || Number.isNaN(alsDatum(w).getTime()) || tagText(alsDatum(w)) !== w)) return [{ feld: f.id, text: 'Geben Sie einen gültigen Tag an.' }];
    const x = f.pruefe?.(w, heute, a);
    return x ? [{ feld: f.id, text: x }] : [];
  });
}
const LAEUFT: Stand[] = ['eingereicht', 'rueckfrage', 'zahlung', 'arbeit'];
export const laeuft = (a: Auftrag): boolean => LAEUFT.includes(a.stand);
/** Warum es diesen Antrag gerade nicht noch einmal gibt. */
export function gesperrt(id: LeistungId, wer: string, alle: Auftrag[], heute: string, fund?: string): string | undefined {
  const meine = alle.filter((a) => a.leistung === id && a.wer === wer && !['abgelehnt', 'zurueckgezogen'].includes(a.stand));
  if (id === 'parken' && meine.some((a) => laeuft(a) || gueltigBis(a) >= heute)) return 'Sie haben schon einen Bewohnerparkausweis oder einen laufenden Antrag. Es gibt einen je Person.';
  if (id === 'sperrmuell' && meine.filter((a) => a.verlauf[0]!.am.slice(0, 4) === heute.slice(0, 4)).length >= 2) return 'Sie haben in diesem Jahr schon zwei Abholungen angemeldet.';
  if (id === 'anspruch' && meine.some((a) => a.fund === fund)) return 'Sie haben sich zu dieser Sache schon gemeldet.';
  return undefined;
}
export const gueltigBis = (a: Auftrag): string => { const b = a.angaben['beginn']; return b ? plusTage(b, 364) : ''; };

export function neuerAuftrag(id: LeistungId, eingabe: Record<string, string>, anlagen: string[], alle: Auftrag[], heute: string, wer = ICH, extra: { fund?: string; bestaetigt?: boolean } = {}): Auftrag {
  const { fund, bestaetigt = false } = extra;
  if ((LEISTUNGEN[id].ausweis && !bestaetigt) || pruefe(id, eingabe, heute).length || gesperrt(id, wer, alle, heute, fund) || (id === 'anspruch' && !fund)) throw new Error('Der Antrag ist unvollständig.');
  const nr = Math.max(0, ...alle.map((x) => Number(x.id.split('-')[1]))) + 1;
  const angaben = Object.fromEntries(LEISTUNGEN[id].fragen.map((f) => [f.id, (eingabe[f.id] ?? '').trim()]).filter(([, w]) => w));
  if (angaben['kennzeichen']) angaben['kennzeichen'] = angaben['kennzeichen'].toUpperCase();
  return {
    id: `an-${String(nr).padStart(3, '0')}`, leistung: id, wer, angaben, anlagen: anlagen.filter((x) => LEISTUNGEN[id].unterlagen.includes(x)), stand: 'eingereicht',
    gebuehr: LEISTUNGEN[id].gebuehr(angaben, heute), verlauf: [{ am: heute, von: 'buerger', was: 'Abgeschickt' }], ...(fund ? { fund } : {}),
  };
}

export type Tat =
  | { art: 'fragen' | 'ablehnen'; text: string }
  | { art: 'antworten'; text: string; anlagen: string[] }
  | { art: 'annehmen' | 'zahlen' | 'erledigen' | 'zurueckziehen' };
export function tu(a: Auftrag, seite: Seite, wer: string, t: Tat, heute: string): Auftrag {
  const n = structuredClone(a);
  const l = LEISTUNGEN[a.leistung];
  const erlaube = (geht: boolean) => { if (!geht) throw new Error(`Schritt "${t.art}" ist jetzt nicht möglich.`); };
  const amt = (stand: Stand) => erlaube(seite === 'kommune' && a.stand === stand);
  const ich = (...stand: Stand[]) => erlaube(seite === 'buerger' && wer === a.wer && stand.includes(a.stand));
  const text = (): string => { const x = 'text' in t ? t.text.trim() : ''; erlaube(!!x && x.length <= GRENZE); return x; };
  const merke = (was: string, x?: string) => n.verlauf.push({ am: heute, von: seite, was, ...(x ? { text: x } : {}) });
  switch (t.art) {
    case 'fragen': amt('eingereicht'); merke('Rückfrage', text()); n.stand = 'rueckfrage'; break;
    case 'antworten': ich('rueckfrage'); merke('Antwort', text()); n.anlagen = [...new Set([...a.anlagen, ...t.anlagen.filter((x) => l.unterlagen.includes(x))])]; n.stand = 'eingereicht'; break;
    case 'ablehnen': amt('eingereicht'); merke('Abgelehnt', text()); n.stand = 'abgelehnt'; n.bescheidAm = heute; break;
    case 'annehmen': amt('eingereicht'); n.stand = l.nachJa === 'zahlung' && !a.gebuehr ? l.nachZahlung! : l.nachJa; n.bescheidAm = heute; merke(ANGENOMMEN[a.leistung]); break;
    case 'zahlen': ich('zahlung'); n.stand = l.nachZahlung!; merke('Bezahlt', `${euro(a.gebuehr)}, ${!BETRIEB.echt ? 'im Beispiel nachgestellt' : BETRIEB.dienste.zahlung === 'test' ? 'vom nachgestellten Bezahldienst bestätigt' : 'vom Bezahldienst bestätigt'}`); break;
    case 'erledigen': amt('arbeit'); n.stand = 'fertig'; merke(a.leistung === 'urkunde' ? 'Verschickt' : 'Abgeholt'); break;
    case 'zurueckziehen': ich('eingereicht', 'rueckfrage'); n.stand = 'zurueckgezogen'; merke('Zurückgezogen'); break;
  }
  return n;
}
const ANGENOMMEN: Record<LeistungId, string> = {
  parken: 'Genehmigt', sperrmuell: 'Abholung bestätigt', hundan: 'Steuer festgesetzt', hundab: 'Abmeldung bestätigt', urkunde: 'Anspruch bestätigt', fund: 'Fund angenommen', anspruch: 'Liegt zur Abholung bereit',
};

/** Was das Annehmen im Fundbüro ändert. Die öffentliche Bezeichnung hat das Amt geprüft. */
export function fundeNach(a: Auftrag, art: Tat['art'], funde: Fund[], oeffentlich: { was: string; ort: string }): Fund[] {
  if (a.leistung === 'fund' && art === 'annehmen') {
    if (!oeffentlich.was || !oeffentlich.ort || oeffentlich.was.length > 80 || oeffentlich.ort.length > 120) throw new Error('Für die Liste fehlt eine Angabe.');
    const nr = Math.max(0, ...funde.map((x) => Number(x.id.split('-')[1]))) + 1;
    return [...funde, { id: `fs-${String(nr).padStart(3, '0')}`, ...oeffentlich, am: a.angaben['am']!, merkmal: a.angaben['merkmal']!, stand: 'da' }];
  }
  if (a.leistung !== 'anspruch' || (art !== 'annehmen' && art !== 'erledigen')) return funde;
  if (!funde.some((x) => x.id === a.fund && x.stand === (art === 'annehmen' ? 'da' : 'reserviert'))) throw new Error('Die Sache ist nicht mehr im Fundbüro.');
  return funde.map((x) => (x.id === a.fund ? { ...x, stand: art === 'annehmen' ? 'reserviert' as const : 'abgeholt' as const } : x));
}

/** Hinweise für das Amt. Entscheiden muss ein Mensch. */
export function pruefpunkte(a: Auftrag, alle: Auftrag[], funde: Fund[], heute: string): { ok: boolean; text: string }[] {
  const da = (u: string) => a.anlagen.includes(u);
  const beleg = (u: string) => ({ ok: da(u), text: da(u) ? `${u} liegt vor` : `${u} fehlt` });
  switch (a.leistung) {
    case 'parken': {
      const doppelt = alle.some((x) => x.id !== a.id && x.leistung === 'parken' && x.wer === a.wer && !['abgelehnt', 'zurueckgezogen'].includes(x.stand) && (laeuft(x) || gueltigBis(x) >= heute));
      return [beleg('Zulassungsbescheinigung Teil I'), ...(a.angaben['halter'] === NUTZER[1] ? [beleg('Bestätigung der dauerhaften Nutzung')] : []), { ok: !doppelt, text: doppelt ? 'Es gibt schon einen Ausweis für diese Person' : 'Noch kein Ausweis für diese Person' }];
    }
    case 'sperrmuell': { const passt = !/reifen|farbe|lack|bauschutt|k(ü|ue)hlschrank|waschmaschine|fernseher|asbest|batterie/i.test(a.angaben['was']!); return [{ ok: passt, text: passt ? 'Keine Hinweise auf Reifen, Farben, Bauschutt oder Elektrogeräte' : 'Darunter ist vielleicht etwas, das nicht zum Sperrmüll gehört' }]; }
    case 'hundan': { const zeitig = Date.parse(a.verlauf[0]!.am) - Date.parse(a.angaben['seit']!) <= 28 * 864e5; return [{ ok: zeitig, text: zeitig ? 'Innerhalb von vier Wochen angemeldet' : 'Später als vier Wochen angemeldet' }]; }
    case 'urkunde': { const fremd = a.angaben['bezug'] === BEZUG[4]; return [{ ok: !fremd, text: fremd ? 'Die Urkunde betrifft jemand anderen, prüfen Sie das rechtliche Interesse' : `Anspruchsberechtigt nach eigener Angabe: ${a.angaben['bezug']}` }, ...(fremd ? [beleg('Nachweis über Ihr rechtliches Interesse')] : []), { ok: true, text: `Name und Geburtstag kamen aus dem Online-Ausweis${BETRIEB.echt && BETRIEB.dienste.ausweis === 'echt' ? '' : ' (nachgestellt)'}` }]; }
    case 'anspruch': { const f = funde.find((x) => x.id === a.fund); return [{ ok: f?.stand === 'da', text: f?.stand === 'da' ? 'Die Sache liegt im Fundbüro' : 'Die Sache ist schon vergeben' }]; }
    default: return [];
  }
}

/** Welche Unterlagen das Amt nachfordern müsste. */
export const fehlend = (a: Auftrag, alle: Auftrag[], funde: Fund[], heute: string): string[] =>
  pruefpunkte(a, alle, funde, heute).filter((p) => !p.ok && p.text.endsWith(' fehlt')).map((p) => p.text.slice(0, -' fehlt'.length));

/** Der Text, den Bürger nach der Entscheidung lesen. */
export function ergebnis(a: Auftrag): { titel: string; saetze: string[] } {
  const w = a.angaben;
  const marke = `HM-${a.id.slice(3)}`;
  if (a.stand === 'abgelehnt') return { titel: 'Ablehnung', saetze: [a.verlauf.at(-1)!.text ?? ''] };
  switch (a.leistung) {
    case 'parken': return { titel: 'Bewohnerparkausweis', saetze: [`Kennzeichen ${w['kennzeichen']}, Parkzone A.`, `Gültig vom ${datum(w['beginn']!)} bis ${datum(gueltigBis(a))}.`, a.stand === 'zahlung' ? 'Der Ausweis gilt, sobald die Gebühr bezahlt ist.' : 'Die Gebühr ist bezahlt.'] };
    case 'hundan': return { titel: 'Bescheid über die Hundesteuer', saetze: [`Für ${w['hund']} (${w['rasse']}) setzen wir bis Ende ${a.verlauf[0]!.am.slice(0, 4)} ${euro(a.gebuehr)} Hundesteuer fest.`, `Nummer der Hundemarke: ${marke}. Danach kostet die Steuer 96 Euro im Jahr.`] };
    case 'hundab': return { titel: 'Bestätigung der Abmeldung', saetze: [`${w['hund']} (Marke ${w['marke']}) ist zum ${datum(w['bis']!)} abgemeldet.`, 'Zu viel gezahlte Steuer kommt zurück.'] };
    case 'sperrmuell': return { titel: 'Abholtermin', saetze: [`Wir holen am ${datum(w['tag']!)} ab: ${w['was']}`, 'Stellen Sie alles frühestens am Abend vorher an den Straßenrand.'] };
    case 'urkunde': return { titel: w['art']!, saetze: [`${w['anzahl']} ${w['anzahl'] === '1' ? 'Exemplar' : 'Exemplare'}, ${euro(a.gebuehr)}.`, a.stand === 'fertig' ? 'Die Urkunde ist mit der Post unterwegs.' : a.stand === 'arbeit' ? 'Das Standesamt druckt die Urkunde und schickt sie an Ihre Meldeanschrift.' : 'Nach der Zahlung schickt das Standesamt die Urkunde an Ihre Meldeanschrift.'] };
    case 'fund': return { titel: 'Bestätigung des Fundes', saetze: [`${w['was']}, gefunden am ${datum(w['am']!)}.`, `Meldet sich niemand, können Sie die Sache ab dem ${datum(sechsMonate(a.verlauf[0]!.am))} bekommen. Das Fundbüro schreibt Ihnen dann.`] };
    case 'anspruch': return { titel: 'Ihre Sache liegt bereit', saetze: [a.stand === 'fertig' ? 'Sie haben die Sache abgeholt.' : 'Holen Sie sie im Bürgerbüro ab und bringen Sie Ihren Ausweis mit.'] };
  }
}
function sechsMonate(tag: string): string {
  const d = alsDatum(tag); const t = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + 6);
  d.setDate(Math.min(t, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return tagText(d);
}

export function beispielFunde(heute: string): Fund[] {
  const vor = (n: number) => plusTage(heute, -n);
  return [
    { id: 'fs-001', was: 'Schlüsselbund', am: vor(9), ort: 'Bahnhofsvorplatz', merkmal: 'Vier Schlüssel, Anhänger mit rotem Leuchtturm', stand: 'da' },
    { id: 'fs-002', was: 'Kinderfahrrad, grün', am: vor(16), ort: 'Musterpark', merkmal: 'Klingel mit Marienkäfer, Kratzer am Rahmen', stand: 'da' },
    { id: 'fs-003', was: 'Brille in schwarzem Etui', am: vor(4), ort: 'Buslinie 2', merkmal: 'Im Etui steht der Name eines Optikers', stand: 'da' },
  ];
}
export function beispielAuftraege(heute: string): Auftrag[] {
  const vor = (n: number) => plusTage(heute, -n);
  const gestellt = (id: string, leistung: LeistungId, wer: string, tage: number, angaben: Record<string, string>, anlagen: string[] = [], fund?: string): Auftrag =>
    ({ id, leistung, wer, angaben, anlagen, stand: 'eingereicht', gebuehr: LEISTUNGEN[leistung].gebuehr(angaben, vor(tage)), verlauf: [{ am: vor(tage), von: 'buerger', was: 'Abgeschickt' }], ...(fund ? { fund } : {}) });
  return [
    gestellt('an-011', 'parken', 'Sascha Umzugskiste', 2, { anschrift: 'Lindenstraße 8', kennzeichen: 'MU-SK 41', halter: NUTZER[1]!, beginn: plusTage(heute, 10) }, ['Zulassungsbescheinigung Teil I']),
    gestellt('an-012', 'sperrmuell', 'Mina Musterkind', 1, { was: 'Sofa, Kleiderschrank, zwei alte Reifen', anschrift: 'Bahnhofstraße 12', tag: abholtage(heute)[1]! }),
    gestellt('an-013', 'hundan', 'Mina Musterkind', 3, { hund: 'Krümel', rasse: 'Dackelmischung', geboren: vor(200), seit: vor(12) }),
    gestellt('an-014', 'urkunde', 'Toni Beispiel', 1, { art: 'Geburtsurkunde', person: 'Toni Beispiel', tag: '1988-05-14', bezug: BEZUG[0]!, anzahl: '2' }),
    gestellt('an-015', 'anspruch', 'Sascha Umzugskiste', 1, { merkmal: 'Am Bund hängt ein roter Leuchtturm.', verloren: vor(10) }, [], 'fs-001'),
  ];
}
