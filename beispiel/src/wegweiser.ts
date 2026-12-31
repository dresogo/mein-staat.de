// Wegweiser: Was brauche ich, wer ist zuständig, wo geht es online? Ohne Oberfläche, damit sich die Regeln einzeln testen lassen.
export interface Eintrag {
  id: string;
  was: string;
  kurz: string;
  unterlagen: string[];
  gut: string; // Frist oder Hinweis
  stelle: string;
  adresse: string; // leer oder eine geprüfte amtliche Seite
  worte: string[]; // wonach Leute sonst noch suchen
  thema?: string; // nur wenn das Bürgerbüro hilft: Thema für Fragen und Termine
  geprueft: string;
  eigen?: boolean; // von der Kommune geändert oder angelegt
}
export interface Suche { wort: string; anzahl: number }

const AM = '2026-12-31'; // An diesem Tag wurden die Angaben unten geprüft: Seiten der zuständigen Behörden, Auskünfte einzelner Städte, beim Führerschein der ADAC.
/** Die häufigsten Anliegen, das häufigste zuerst. Steuer, Kindergeld, Arbeit und Rente laufen ohne die Kommune und stehen deshalb am Ende. */
export const EINTRAEGE: Eintrag[] = [
  { id: 'kfz', was: 'Auto an-, um- oder abmelden', kurz: 'Zuständig ist die Zulassungsstelle am Wohnort. Vieles geht online.',
    unterlagen: ['Personalausweis oder Reisepass', 'eVB-Nummer Ihrer Versicherung', 'SEPA-Lastschriftmandat für die Kfz-Steuer', 'Zulassungsbescheinigung Teil II, bei einem Gebrauchten auch Teil I', 'Bericht der letzten Hauptuntersuchung, wenn das Auto nicht neu ist'],
    gut: 'Zum Abmelden genügen die Zulassungsbescheinigung Teil I und die Kennzeichen. Online geht das nur mit Papieren, die nach dem 1. Januar 2015 ausgestellt wurden.',
    stelle: 'Zulassungsstelle des Landkreises', adresse: 'https://www.bmv.de/i-kfz', worte: ['fahrzeug', 'kfz', 'pkw', 'zulassung', 'kennzeichen', 'anmelden', 'ummelden', 'motorrad'], geprueft: AM },
  { id: 'ausweis', was: 'Personalausweis oder Reisepass', kurz: 'Den Antrag stellen Sie persönlich im Bürgerbüro.',
    unterlagen: ['Digitales Passfoto, im Bürgerbüro oder in einem zertifizierten Fotostudio aufgenommen', 'Ihr alter Ausweis oder Pass, auch wenn er abgelaufen ist', 'Geburts- oder Eheurkunde, wenn es Ihr erster Ausweis ist oder sich Ihr Name geändert hat'],
    gut: 'Auch Kinder müssen beim Antrag dabei sein.',
    stelle: 'Bürgerbüro Musterstadt', adresse: 'https://www.personalausweisportal.de/', worte: ['perso', 'pass', 'kinderpass', 'passfoto', 'verloren', 'abgelaufen'], thema: 'Ausweis und Pass', geprueft: AM },
  { id: 'fuehrungszeugnis', was: 'Führungszeugnis', kurz: 'Mit Online-Ausweis direkt beim Bundesamt für Justiz, sonst im Bürgerbüro.',
    unterlagen: ['Personalausweis oder Reisepass', 'Für ein erweitertes Führungszeugnis: das Schreiben der Stelle, die es verlangt', 'Für eine Behörde: deren Anschrift und der Verwendungszweck'],
    gut: 'Online brauchen Sie einen Ausweis mit eingeschalteter Online-Funktion und ein Smartphone. Das Führungszeugnis kommt mit der Post.',
    stelle: 'Bundesamt für Justiz, Antrag auch im Bürgerbüro', adresse: 'https://www.fuehrungszeugnis.bund.de/', worte: ['polizeiliches', 'erweitertes', 'vorstrafen', 'ehrenamt'], thema: 'Führungszeugnis', geprueft: AM },
  { id: 'umzug', was: 'Umziehen und ummelden', kurz: 'In vielen Orten geht das online, sonst im Bürgerbüro.',
    unterlagen: ['Ausweise aller Personen, die umziehen', 'Bestätigung des Vermieters über den Einzug'],
    gut: 'Melden Sie sich innerhalb von zwei Wochen nach dem Einzug an.',
    stelle: 'Bürgerbüro der neuen Gemeinde', adresse: 'https://wohnsitzanmeldung.gov.de/', worte: ['umzug', 'wohnsitz', 'wohnung', 'anmelden', 'adresse', 'anschrift', 'meldebescheinigung'], thema: 'Umzug', geprueft: AM },
  { id: 'fuehrerschein', was: 'Führerschein umtauschen', kurz: 'Zuständig ist die Führerscheinstelle am Wohnort. Eine Prüfung ist nicht nötig.',
    unterlagen: ['Personalausweis oder Reisepass', 'Biometrisches Passfoto', 'Ihr bisheriger Führerschein'],
    gut: 'Karten aus den Jahren 2002 bis 2004 gelten nur bis zum 19. Januar 2027. Wer vor 1953 geboren ist, hat bis 2033 Zeit.',
    stelle: 'Führerscheinstelle des Landkreises', adresse: 'https://servicesuche.bund.de/', worte: ['fahrerlaubnis', 'umtausch', 'lappen'], geprueft: AM },
  { id: 'gewerbe', was: 'Gewerbe anmelden', kurz: 'Das Gewerbeamt nimmt die Anmeldung an, oft auch online.',
    unterlagen: ['Personalausweis oder Reisepass', 'Im Handwerk: Eintragung in die Handwerksrolle', 'Erlaubnis, wenn die Tätigkeit eine braucht, zum Beispiel als Makler oder im Taxigewerbe'],
    gut: 'Melden Sie das Gewerbe an, wenn Sie damit anfangen. Freie Berufe melden kein Gewerbe an.',
    stelle: 'Gewerbeamt Musterstadt', adresse: 'https://verwaltung.bund.de/', worte: ['firma', 'selbstständig', 'gewerbeschein', 'gründen', 'anmelden', 'unternehmen'], thema: 'Gewerbe', geprueft: AM },
  { id: 'urkunde', was: 'Geburtsurkunde', kurz: 'Die Urkunde kommt vom Standesamt des Geburtsortes, nicht vom Wohnort.',
    unterlagen: ['Personalausweis oder Reisepass', 'Name, Tag und Ort der Geburt'],
    gut: 'Wurden Sie in Musterstadt geboren, hilft das Bürgerbüro weiter.',
    stelle: 'Standesamt des Geburtsortes', adresse: 'https://servicesuche.bund.de/', worte: ['urkunde', 'geburt', 'standesamt', 'kind', 'baby'], thema: 'Urkunden', geprueft: AM },
  { id: 'steuer', was: 'Steuererklärung', kurz: 'Sie geht an das Finanzamt, am einfachsten über ELSTER.',
    unterlagen: ['Steuerliche Identifikationsnummer', 'Lohnsteuerbescheinigung', 'Belege für Ausgaben, die Sie absetzen möchten'],
    gut: 'Wer eine Erklärung abgeben muss, hat dafür grundsätzlich bis zum 31. Juli des folgenden Jahres Zeit.',
    stelle: 'Finanzamt', adresse: 'https://www.elster.de/', worte: ['elster', 'finanzamt', 'einkommensteuer'], geprueft: AM },
  { id: 'kindergeld', was: 'Kindergeld', kurz: 'Den Antrag bearbeitet die Familienkasse der Bundesagentur für Arbeit.',
    unterlagen: ['Ihre steuerliche Identifikationsnummer', 'Steuerliche Identifikationsnummer des Kindes'],
    gut: 'Kindergeld wird höchstens für sechs Monate rückwirkend gezahlt.',
    stelle: 'Familienkasse', adresse: 'https://www.arbeitsagentur.de/familie-und-kinder', worte: ['familienkasse', 'kind', 'kinderzuschlag', 'geburt', 'baby'], geprueft: AM },
  { id: 'arbeitslos', was: 'Arbeitslos melden', kurz: 'Das geht online mit dem Online-Ausweis oder in der Agentur für Arbeit.',
    unterlagen: ['Personalausweis, online mit eingeschalteter Online-Funktion', 'Mit Reisepass: dazu eine aktuelle Meldebescheinigung'],
    gut: 'Melden Sie sich spätestens am ersten Tag ohne Arbeit, frühestens drei Monate vorher. Vor der Online-Meldung müssen Sie sich arbeitsuchend melden.',
    stelle: 'Agentur für Arbeit', adresse: 'https://www.arbeitsagentur.de/arbeitslos-melden', worte: ['arbeitsamt', 'arbeitslosengeld', 'gekündigt', 'kündigung', 'jobcenter'], geprueft: AM },
  { id: 'rente', was: 'Rente beantragen', kurz: 'Die Rente kommt nur auf Antrag, er geht an die Rentenversicherung.',
    unterlagen: ['Rentenversicherungsnummer', 'Angaben zur Kranken- und Pflegeversicherung', 'Steuerliche Identifikationsnummer', 'IBAN Ihres Kontos'],
    gut: 'Die Rentenversicherung empfiehlt, den Antrag etwa drei Monate vor Rentenbeginn zu stellen.',
    stelle: 'Deutsche Rentenversicherung', adresse: 'https://www.deutsche-rentenversicherung.de/rentenantrag', worte: ['altersrente', 'ruhestand', 'rentenversicherung', 'rentenantrag'], geprueft: AM },
];

/** Geänderte Seiten ersetzen die mitgelieferten, neue kommen dahinter. */
export const alleEintraege = (geaendert: Eintrag[]): Eintrag[] => [
  ...EINTRAEGE.map((e) => geaendert.find((g) => g.id === e.id) ?? e),
  ...geaendert.filter((g) => !EINTRAEGE.some((e) => e.id === g.id)),
];

const AMTLICH = ['bund.de', 'gov.de', 'bmv.de', 'elster.de', 'arbeitsagentur.de', 'deutsche-rentenversicherung.de', 'personalausweisportal.de'];
/** Lässt nur verschlüsselte Adressen geprüfter Behörden durch. Ein gekapertes Konto soll niemanden auf eine fremde Seite schicken können. */
export function amtlicheAdresse(t: string): string | null {
  let u: URL;
  try { u = new URL(t.trim()); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  return AMTLICH.some((d) => u.hostname === d || u.hostname.endsWith(`.${d}`)) ? u.href : null;
}
export const adressName = (t: string): string => new URL(t).hostname.replace(/^www\./, '');

const klein = (t: string) => t.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
const woerter = (t: string) => klein(t).split(/[^a-z0-9]+/).filter((w) => w.length > 2);
const FUELL = new Set(woerter('ich mein meine meinen meiner ein eine einen einem einer der die das den dem für von mit und oder wie was wer wann muss kann will möchte brauche bekomme beantragen antrag machen neu neue neuer neuen neues'));

/** Sucht nach jedem Wort, die meisten Treffer zuerst. Reine Füllwörter zählen nicht. */
export function suche(alle: Eintrag[], text: string): Eintrag[] {
  const gesucht = woerter(text).filter((w) => !FUELL.has(w));
  return alle.map((e) => {
    const titel = woerter(e.was);
    const kenn = [...titel, ...e.worte.flatMap(woerter)];
    return { e, n: gesucht.reduce((n, w) => n + (titel.includes(w) ? 3 : kenn.includes(w) ? 2 : kenn.some((k) => k.startsWith(w) || (k.length > 3 && w.includes(k))) ? 1 : 0), 0) };
  }).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).map((x) => x.e);
}

/** Zählt ein Suchwort mit. Was nach persönlichen Angaben aussieht, wird gar nicht erst gezählt. */
export function zaehle(suchen: Suche[], text: string): Suche[] {
  const wort = text.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!wort || wort.length > 40 || /[\d@]/.test(wort) || wort.split(' ').length > 4) return suchen;
  const da = suchen.find((s) => s.wort === wort);
  if (da) return suchen.map((s) => (s === da ? { wort, anzahl: s.anzahl + 1 } : s));
  return suchen.length < 200 ? [...suchen, { wort, anzahl: 1 }] : suchen;
}
export const beispielSuchen = (): Suche[] => [
  { wort: 'personalausweis', anzahl: 64 }, { wort: 'auto ummelden', anzahl: 41 }, { wort: 'sperrmüll', anzahl: 23 },
  { wort: 'nummernschild', anzahl: 17 }, { wort: 'führungszeugnis', anzahl: 15 }, { wort: 'perso verloren', anzahl: 9 },
];
export const ohneTreffer = (alle: Eintrag[], suchen: Suche[]): Suche[] =>
  suchen.filter((s) => !suche(alle, s.wort).length).sort((a, b) => b.anzahl - a.anzahl);

/** Nach einem halben Jahr soll jemand nachsehen, ob die Angaben noch stimmen. */
export const veraltet = (e: Eintrag, heute: string): boolean => Date.parse(heute) - Date.parse(e.geprueft) > 183 * 864e5;

export interface Entwurf { was: string; kurz: string; unterlagen: string; gut: string; stelle: string; adresse: string; worte: string }
export type Feld = keyof Entwurf;
export function pruefeEntwurf(e: Entwurf): { feld: Feld; text: string }[] {
  const f: { feld: Feld; text: string }[] = [];
  if (!e.was) f.push({ feld: 'was', text: 'Geben Sie dem Anliegen einen Namen.' });
  if (!e.kurz) f.push({ feld: 'kurz', text: 'Schreiben Sie einen Satz, der weiterhilft.' });
  if (!e.stelle) f.push({ feld: 'stelle', text: 'Schreiben Sie, wer zuständig ist.' });
  if (e.adresse && !amtlicheAdresse(e.adresse)) f.push({ feld: 'adresse', text: 'Diese Adresse steht nicht auf der Liste der geprüften Behördenseiten.' });
  return f;
}
const zeilen = (t: string, trenner: RegExp) => t.split(trenner).map((x) => x.trim()).filter(Boolean);
/** Macht aus den Eingaben eine Seite. Ohne Vorlage entsteht eine neue, bei der das Bürgerbüro hilft. */
export function ausEntwurf(e: Entwurf, vorlage: Eintrag | undefined, alle: Eintrag[], heute: string): Eintrag {
  let id = vorlage?.id ?? '';
  if (!id) {
    const stamm = woerter(e.was).join('-').slice(0, 30) || 'anliegen';
    id = stamm;
    for (let n = 2; alle.some((x) => x.id === id); n++) id = `${stamm}-${n}`;
  }
  return {
    id, was: e.was, kurz: e.kurz, unterlagen: zeilen(e.unterlagen, /\n/), gut: e.gut, stelle: e.stelle, adresse: e.adresse ? amtlicheAdresse(e.adresse) ?? '' : '',
    worte: zeilen(e.worte, /[,\n]/), geprueft: heute, eigen: true,
    ...(vorlage ? (vorlage.thema ? { thema: vorlage.thema } : {}) : { thema: 'Etwas anderes' }),
  };
}
export const alsEntwurf = (e: Eintrag): Entwurf => ({ was: e.was, kurz: e.kurz, unterlagen: e.unterlagen.join('\n'), gut: e.gut, stelle: e.stelle, adresse: e.adresse, worte: e.worte.join(', ') });
