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
  lage: string; // Lebenslage aus LAGEN, unter der die Seite steht
  fuer?: Gruppe[]; // ohne Angabe für Privatpersonen
  antrag?: string; // Formular in dieser Webapp
  eigen?: boolean; // von der Kommune geändert oder angelegt
}
export type Gruppe = 'ich' | 'verein' | 'firma';
export const GRUPPEN: Record<Gruppe, string> = { ich: 'Für Privatpersonen', verein: 'Für Vereine', firma: 'Für Unternehmen' };
/** Die Lebenslagen heißen wie im Serviceportal von Berlin, damit später auch der amtliche Katalog hineinpasst. */
export const LAGEN: Record<string, string> = {
  geburt: 'Geburt', familie: 'Partnerschaft und Familie', bildung: 'Schule, Ausbildung und Studium', arbeit: 'Arbeit', wohnen: 'Bauen und Wohnen',
  steuern: 'Steuern und Abgaben', dokumente: 'Ausweise und Dokumente', migration: 'Migration und Integration', verkehr: 'Mobilität und Fahrzeuge',
  engagement: 'Wahlen, Engagement und Beteiligung', freizeit: 'Hobby und Freizeit', reisen: 'Reisen und Auslandsaufenthalt', gesundheit: 'Gesundheit und Vorsorge',
  soziales: 'Sozialleistungen', recht: 'Recht und Verbraucherschutz', notlagen: 'Notlagen und Opferhilfen', umwelt: 'Umwelt und Klima', alter: 'Altersvorsorge und Ruhestand', sterbefall: 'Sterbefall und Nachlass',
};
/** Was auf dieser Seite möglich ist. Steht an jedem Anliegen, bevor jemand klickt. */
export type Art = 'hier' | 'termin' | 'amt' | 'info';
export const ARTEN: Record<Art, string> = { hier: 'Geht direkt hier', termin: 'Termin hier buchen', amt: 'Weiter zum amtlichen Dienst', info: 'Nur Auskunft' };
export const artVon = (e: Eintrag): Art => (e.antrag ? 'hier' : e.thema ? 'termin' : e.adresse ? 'amt' : 'info');
export const passtZu = (e: Eintrag, g: Gruppe): boolean => (e.fuer ?? ['ich']).includes(g);

export interface Suche { wort: string; anzahl: number }

const AM = '2026-12-31'; // An diesem Tag wurden die Angaben unten geprüft: Seiten der zuständigen Behörden, Auskünfte einzelner Städte, beim Führerschein der ADAC. Bei Hund, Bewohnerparken und Veranstaltungen gilt, was mehrere Städte übereinstimmend verlangen.
/** Die häufigsten Anliegen, das häufigste zuerst, danach seltenere. Steuer, Kindergeld, Arbeit und Rente laufen ohne die Kommune und stehen deshalb am Ende. */
export const EINTRAEGE: Eintrag[] = [
  { id: 'kfz', was: 'Auto an-, um- oder abmelden', kurz: 'Zuständig ist die Zulassungsstelle am Wohnort. Vieles geht online.',
    unterlagen: ['Personalausweis oder Reisepass', 'eVB-Nummer Ihrer Versicherung', 'SEPA-Lastschriftmandat für die Kfz-Steuer', 'Zulassungsbescheinigung Teil II, bei einem Gebrauchten auch Teil I', 'Bericht der letzten Hauptuntersuchung, wenn das Auto nicht neu ist'],
    gut: 'Zum Abmelden genügen die Zulassungsbescheinigung Teil I und die Kennzeichen. Online geht das nur mit Papieren, die nach dem 1. Januar 2015 ausgestellt wurden.',
    stelle: 'Zulassungsstelle des Landkreises', adresse: 'https://www.bmv.de/i-kfz', worte: ['fahrzeug', 'kfz', 'pkw', 'zulassung', 'kennzeichen', 'anmelden', 'ummelden', 'motorrad'], lage: 'verkehr', fuer: ['ich', 'verein', 'firma'], geprueft: AM },
  { id: 'ausweis', was: 'Personalausweis oder Reisepass', kurz: 'Den Antrag stellen Sie persönlich im Bürgerbüro.',
    unterlagen: ['Digitales Passfoto, im Bürgerbüro oder in einem zertifizierten Fotostudio aufgenommen', 'Ihr alter Ausweis oder Pass, auch wenn er abgelaufen ist', 'Geburts- oder Eheurkunde, wenn es Ihr erster Ausweis ist oder sich Ihr Name geändert hat'],
    gut: 'Auch Kinder müssen beim Antrag dabei sein.',
    stelle: 'Bürgerbüro Musterstadt', adresse: 'https://www.personalausweisportal.de/', worte: ['perso', 'pass', 'kinderpass', 'passfoto', 'verloren', 'abgelaufen'], thema: 'Ausweis und Pass', lage: 'dokumente', geprueft: AM },
  { id: 'fuehrungszeugnis', was: 'Führungszeugnis', kurz: 'Mit Online-Ausweis direkt beim Bundesamt für Justiz, sonst im Bürgerbüro.',
    unterlagen: ['Personalausweis oder Reisepass', 'Für ein erweitertes Führungszeugnis: das Schreiben der Stelle, die es verlangt', 'Für eine Behörde: deren Anschrift und der Verwendungszweck'],
    gut: 'Online brauchen Sie einen Ausweis mit eingeschalteter Online-Funktion und ein Smartphone. Das Führungszeugnis kommt mit der Post.',
    stelle: 'Bundesamt für Justiz, Antrag auch im Bürgerbüro', adresse: 'https://www.fuehrungszeugnis.bund.de/', worte: ['polizeiliches', 'erweitertes', 'vorstrafen', 'ehrenamt'], thema: 'Führungszeugnis', lage: 'dokumente', fuer: ['ich', 'verein'], geprueft: AM },
  { id: 'umzug', was: 'Umziehen und ummelden', kurz: 'In vielen Orten geht das online, sonst im Bürgerbüro.',
    unterlagen: ['Ausweise aller Personen, die umziehen', 'Bestätigung des Vermieters über den Einzug'],
    gut: 'Melden Sie sich innerhalb von zwei Wochen nach dem Einzug an.',
    stelle: 'Bürgerbüro der neuen Gemeinde', adresse: 'https://wohnsitzanmeldung.gov.de/', worte: ['umzug', 'wohnsitz', 'wohnung', 'anmelden', 'adresse', 'anschrift', 'meldebescheinigung'], thema: 'Umzug', lage: 'wohnen', geprueft: AM },
  { id: 'fuehrerschein', was: 'Führerschein umtauschen', kurz: 'Zuständig ist die Führerscheinstelle am Wohnort. Eine Prüfung ist nicht nötig.',
    unterlagen: ['Personalausweis oder Reisepass', 'Biometrisches Passfoto', 'Ihr bisheriger Führerschein'],
    gut: 'Karten aus den Jahren 2002 bis 2004 gelten nur bis zum 19. Januar 2027. Wer vor 1953 geboren ist, hat bis 2033 Zeit.',
    stelle: 'Führerscheinstelle des Landkreises', adresse: 'https://servicesuche.bund.de/', worte: ['fahrerlaubnis', 'umtausch', 'lappen'], lage: 'verkehr', geprueft: AM },
  { id: 'gewerbe', was: 'Gewerbe anmelden', kurz: 'Das Gewerbeamt nimmt die Anmeldung an, oft auch online.',
    unterlagen: ['Personalausweis oder Reisepass', 'Im Handwerk: Eintragung in die Handwerksrolle', 'Erlaubnis, wenn die Tätigkeit eine braucht, zum Beispiel als Makler oder im Taxigewerbe'],
    gut: 'Melden Sie das Gewerbe an, wenn Sie damit anfangen. Freie Berufe melden kein Gewerbe an.',
    stelle: 'Gewerbeamt Musterstadt', adresse: 'https://verwaltung.bund.de/', worte: ['firma', 'selbstständig', 'gewerbeschein', 'gründen', 'anmelden', 'unternehmen'], thema: 'Gewerbe', lage: 'arbeit', fuer: ['ich', 'firma'], geprueft: AM },
  { id: 'urkunde', was: 'Geburtsurkunde', kurz: 'Die Urkunde kommt vom Standesamt des Geburtsortes, nicht vom Wohnort.',
    unterlagen: ['Personalausweis oder Reisepass', 'Name, Tag und Ort der Geburt'],
    gut: 'Wurden Sie in Musterstadt geboren, bestellen Sie die Urkunde gleich hier.',
    stelle: 'Standesamt des Geburtsortes', adresse: 'https://servicesuche.bund.de/', worte: ['urkunde', 'geburt', 'standesamt', 'kind', 'baby'], thema: 'Urkunden', lage: 'geburt', antrag: 'urkunde-0', geprueft: AM },
  { id: 'steuer', was: 'Steuererklärung', kurz: 'Sie geht an das Finanzamt, am einfachsten über ELSTER.',
    unterlagen: ['Steuerliche Identifikationsnummer', 'Lohnsteuerbescheinigung', 'Belege für Ausgaben, die Sie absetzen möchten'],
    gut: 'Wer eine Erklärung abgeben muss, hat dafür grundsätzlich bis zum 31. Juli des folgenden Jahres Zeit.',
    stelle: 'Finanzamt', adresse: 'https://www.elster.de/', worte: ['elster', 'finanzamt', 'einkommensteuer'], lage: 'steuern', fuer: ['ich', 'firma'], geprueft: AM },
  { id: 'kindergeld', was: 'Kindergeld', kurz: 'Den Antrag bearbeitet die Familienkasse der Bundesagentur für Arbeit.',
    unterlagen: ['Ihre steuerliche Identifikationsnummer', 'Steuerliche Identifikationsnummer des Kindes'],
    gut: 'Kindergeld wird höchstens für sechs Monate rückwirkend gezahlt.',
    stelle: 'Familienkasse', adresse: 'https://www.arbeitsagentur.de/familie-und-kinder', worte: ['familienkasse', 'kind', 'kinderzuschlag', 'geburt', 'baby'], lage: 'familie', geprueft: AM },
  { id: 'arbeitslos', was: 'Arbeitslos melden', kurz: 'Das geht online mit dem Online-Ausweis oder in der Agentur für Arbeit.',
    unterlagen: ['Personalausweis, online mit eingeschalteter Online-Funktion', 'Mit Reisepass: dazu eine aktuelle Meldebescheinigung'],
    gut: 'Melden Sie sich spätestens am ersten Tag ohne Arbeit, frühestens drei Monate vorher. Vor der Online-Meldung müssen Sie sich arbeitsuchend melden.',
    stelle: 'Agentur für Arbeit', adresse: 'https://www.arbeitsagentur.de/arbeitslos-melden', worte: ['arbeitsamt', 'arbeitslosengeld', 'gekündigt', 'kündigung', 'jobcenter'], lage: 'arbeit', geprueft: AM },
  { id: 'rente', was: 'Rente beantragen', kurz: 'Die Rente kommt nur auf Antrag, er geht an die Rentenversicherung.',
    unterlagen: ['Rentenversicherungsnummer', 'Angaben zur Kranken- und Pflegeversicherung', 'Steuerliche Identifikationsnummer', 'IBAN Ihres Kontos'],
    gut: 'Die Rentenversicherung empfiehlt, den Antrag etwa drei Monate vor Rentenbeginn zu stellen.',
    stelle: 'Deutsche Rentenversicherung', adresse: 'https://www.deutsche-rentenversicherung.de/rentenantrag', worte: ['altersrente', 'ruhestand', 'rentenversicherung', 'rentenantrag'], lage: 'alter', geprueft: AM },
  { id: 'zuschuss', was: 'Zuschuss für einen Verein', kurz: 'Musterstadt fördert Vorhaben, von denen viele etwas haben. Die Regeln sind erfunden.',
    unterlagen: ['Vereinssatzung', 'Freistellungsbescheid des Finanzamts', 'Kostenplan'],
    gut: 'Möglich ist höchstens die Hälfte der Kosten, bis 2.500 €. Stellen Sie den Antrag vier Wochen vor Beginn.',
    stelle: 'Vereinsförderung Musterstadt', adresse: '', worte: ['förderung', 'fördermittel', 'vereinsförderung', 'geld'], antrag: 'zuschuss', lage: 'engagement', fuer: ['verein'], geprueft: AM },
  { id: 'veranstaltung', was: 'Veranstaltung auf der Straße anmelden', kurz: 'Feste, Umzüge oder Läufe auf öffentlichen Straßen und Plätzen brauchen eine Erlaubnis.',
    unterlagen: ['Lageplan oder Skizze mit gesperrten Flächen', 'Nachweis einer Haftpflichtversicherung', 'Angaben zu Ort, Zeit und erwarteten Gästen'],
    gut: 'Fragen Sie früh nach. Städte verlangen den Antrag oft sechs bis neun Wochen vorher.',
    stelle: 'Straßenverkehrsbehörde', adresse: 'https://servicesuche.bund.de/', worte: ['fest', 'straßenfest', 'vereinsfest', 'umzug', 'lauf', 'sondernutzung', 'straßensperrung'], thema: 'Verein und Veranstaltung', lage: 'freizeit', fuer: ['verein', 'firma'], geprueft: AM },
  { id: 'parken', was: 'Bewohnerparkausweis', kurz: 'Damit parken Sie in Ihrer Parkzone, wenn Sie dort gemeldet sind und wohnen.',
    unterlagen: ['Personalausweis oder Meldebescheinigung', 'Zulassungsbescheinigung Teil I', 'Gehört das Auto jemand anderem: schriftliche Bestätigung, dass Sie es dauerhaft nutzen'],
    gut: 'Es gibt einen Ausweis je Person. Kosten und Gültigkeit legt die Gemeinde fest.',
    stelle: 'Bürgerbüro Musterstadt', adresse: '', worte: ['parken', 'parkausweis', 'anwohner', 'anwohnerparken', 'parkplatz', 'vignette'], thema: 'Etwas anderes', lage: 'verkehr', antrag: 'parken', geprueft: AM },
  { id: 'hund-an', was: 'Hund anmelden', kurz: 'Wer einen Hund aufnimmt oder mit ihm zuzieht, meldet ihn für die Hundesteuer an.',
    unterlagen: ['Angaben zum Hund: Rasse, Alter und Tag der Aufnahme'],
    gut: 'Frist und Höhe der Steuer legt die Gemeinde fest. Üblich sind zwei bis vier Wochen. Für manche Hunde gelten je nach Land weitere Pflichten.',
    stelle: 'Steueramt Musterstadt', adresse: '', worte: ['hundesteuer', 'hundemarke', 'welpe'], thema: 'Hundesteuer', lage: 'steuern', antrag: 'hundan', geprueft: AM },
  { id: 'hund-ab', was: 'Hund abmelden', kurz: 'Nötig, wenn Sie wegziehen, den Hund abgeben oder er gestorben ist.',
    unterlagen: ['Hundesteuermarke, falls Sie eine bekommen haben', 'Name und Anschrift, wenn der Hund zu jemand anderem kommt'],
    gut: 'Schon gezahlte Steuer kann es anteilig zurückgeben.',
    stelle: 'Steueramt Musterstadt', adresse: '', worte: ['hundesteuer', 'hundemarke', 'gestorben'], thema: 'Hundesteuer', lage: 'steuern', antrag: 'hundab', geprueft: AM },
  { id: 'hund-fund', was: 'Hund gefunden', kurz: 'Melden Sie den Fund sofort dem Fundbüro, dem Ordnungsamt oder dem Tierheim.',
    unterlagen: [],
    gut: 'Behalten dürfen Sie das Tier nicht einfach. Außerhalb der Öffnungszeiten hilft die Polizei weiter.',
    stelle: 'Fundbüro oder Ordnungsamt am Fundort', adresse: '', worte: ['fundtier', 'zugelaufen', 'tierheim', 'entlaufen', 'fundbüro'], lage: 'recht', geprueft: AM },
  { id: 'hund-reise', was: 'Mit dem Hund ins Ausland', kurz: 'Innerhalb der EU braucht Ihr Hund einen Heimtierausweis, einen Chip und eine Impfung gegen Tollwut.',
    unterlagen: ['EU-Heimtierausweis, ihn stellt die Tierarztpraxis aus', 'Mikrochip', 'Gültige Impfung gegen Tollwut'],
    gut: 'Seit dem 22. April 2026 gelten neue Regeln der EU. Für Länder außerhalb der EU kann mehr nötig sein.',
    stelle: 'Bundesministerium für Landwirtschaft, Ernährung und Heimat', adresse: 'https://www.bmleh.de/DE/themen/tiere/haus-und-zootiere/reisen-hunde-katzen-frettchen.html', worte: ['reise', 'urlaub', 'heimtierausweis', 'katze', 'tollwut'], lage: 'reisen', geprueft: AM },
  { id: 'mangel', was: 'Mangel in der Stadt', kurz: 'Melden Sie, was in Musterstadt kaputt oder verschmutzt ist, zum Beispiel ein Schlagloch oder eine dunkle Straßenlampe.',
    unterlagen: [],
    gut: 'Bei Gefahr rufen Sie sofort an: Feuerwehr und Rettungsdienst 112, Polizei 110. Meldungen hier liest das Amt nur zu den Arbeitszeiten.',
    stelle: 'Tiefbauamt, Bauhof, Grünflächenamt oder Stadtwerke, je nach Mangel', adresse: '', worte: ['schlagloch', 'straßenschaden', 'straßenlampe', 'laterne', 'gehweg', 'spielplatz', 'ampel', 'verkehrsschild', 'schaden', 'kaputt', 'defekt', 'abgeladen', 'mängel'], lage: 'verkehr', fuer: ['ich', 'verein', 'firma'], antrag: 'mangel', geprueft: AM },
  { id: 'sperrmuell', was: 'Sperrmüll abholen lassen', kurz: 'Musterstadt holt alte Möbel und Matratzen zweimal im Jahr kostenlos ab.',
    unterlagen: ['Eine Liste der Sachen, die abgeholt werden sollen'],
    gut: 'Bauschutt, Reifen, Farben und Elektrogeräte gehören nicht dazu. Was dazuzählt und was es kostet, regelt jede Stadt selbst.',
    stelle: 'Bauhof Musterstadt', adresse: '', worte: ['sperrgut', 'möbel', 'sofa', 'matratze', 'müll', 'entsorgen', 'abfall', 'abholung'], lage: 'wohnen', antrag: 'sperrmuell', geprueft: AM },
  { id: 'fund-verloren', was: 'Etwas verloren', kurz: 'Sehen Sie nach, ob Ihre Sache im Fundbüro abgegeben wurde.',
    unterlagen: ['Eine genaue Beschreibung', 'Kaufbeleg oder Foto, falls vorhanden'],
    gut: 'Haben Sie Ihren Ausweis verloren, melden Sie das sofort im Bürgerbüro.',
    stelle: 'Fundbüro im Bürgerbüro Musterstadt', adresse: '', worte: ['fundbüro', 'fundsache', 'fundsachen', 'schlüssel', 'geldbeutel', 'handy', 'vermisst'], lage: 'recht', antrag: 'fundsachen', geprueft: AM },
  { id: 'fund-gefunden', was: 'Etwas gefunden', kurz: 'Melden Sie den Fund und geben Sie die Sache im Fundbüro ab.',
    unterlagen: ['Angaben dazu, wann und wo Sie die Sache gefunden haben'],
    gut: 'Einen Fund über 10 Euro müssen Sie melden. Meldet sich sechs Monate lang niemand, gehört er in der Regel Ihnen.',
    stelle: 'Fundbüro im Bürgerbüro Musterstadt', adresse: '', worte: ['fundbüro', 'fundsache', 'finderlohn', 'abgeben', 'schlüssel', 'geldbeutel', 'handy'], lage: 'recht', antrag: 'fund', geprueft: AM },
  { id: 'urkunde-ehe', was: 'Eheurkunde', kurz: 'Die Urkunde kommt vom Standesamt, bei dem die Ehe geschlossen wurde.',
    unterlagen: ['Personalausweis oder Reisepass', 'Namen beider Personen und Tag der Eheschließung'],
    gut: 'Bestellen können Sie selbst sowie Ihre Eltern, Großeltern, Kinder und Enkel. Alle anderen müssen ein rechtliches Interesse nachweisen.',
    stelle: 'Standesamt des Ortes der Eheschließung', adresse: 'https://servicesuche.bund.de/', worte: ['heiratsurkunde', 'heirat', 'hochzeit', 'standesamt', 'urkunde'], thema: 'Urkunden', lage: 'familie', antrag: 'urkunde-1', geprueft: AM },
  { id: 'urkunde-sterbe', was: 'Sterbeurkunde', kurz: 'Die Urkunde kommt vom Standesamt des Sterbeortes.',
    unterlagen: ['Personalausweis oder Reisepass', 'Name und Todestag der verstorbenen Person'],
    gut: 'Oft bestellt das Bestattungsunternehmen die ersten Exemplare mit. Hier bekommen Sie weitere.',
    stelle: 'Standesamt des Sterbeortes', adresse: 'https://servicesuche.bund.de/', worte: ['todesfall', 'tod', 'gestorben', 'standesamt', 'urkunde', 'beerdigung'], thema: 'Urkunden', lage: 'sterbefall', antrag: 'urkunde-2', geprueft: AM },
  { id: 'befragung', was: 'An einer Befragung teilnehmen', kurz: 'Stadt, Land und Bund fragen nach Ihrer Meinung. Das Ergebnis ist nicht bindend.',
    unterlagen: ['Personalausweis mit eingeschalteter Online-Funktion'],
    gut: 'Im Beispiel ist der Ausweis nachgestellt. Eine Befragung ersetzt weder Wahl noch Bürgerentscheid.',
    stelle: 'Bürgerbeteiligung Musterstadt', adresse: '', worte: ['abstimmung', 'abstimmen', 'umfrage', 'bürgerbeteiligung', 'mitbestimmen', 'meinung'], lage: 'engagement', antrag: 'befragungen', geprueft: AM },
];

/** Geänderte Seiten ersetzen die mitgelieferten, neue kommen dahinter. */
export const alleEintraege = (geaendert: Eintrag[]): Eintrag[] => [
  ...EINTRAEGE.map((e) => geaendert.find((g) => g.id === e.id) ?? e),
  ...geaendert.filter((g) => !EINTRAEGE.some((e) => e.id === g.id)),
];

const AMTLICH = ['bund.de', 'gov.de', 'bmv.de', 'elster.de', 'arbeitsagentur.de', 'deutsche-rentenversicherung.de', 'bmleh.de', 'personalausweisportal.de'];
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
export function suche(alle: Eintrag[], text: string, gruppe: Gruppe = 'ich'): Eintrag[] {
  const gesucht = woerter(text).filter((w) => !FUELL.has(w));
  return alle.map((e) => {
    const titel = woerter(e.was);
    const kenn = [...titel, ...e.worte.flatMap(woerter)];
    return { e, n: gesucht.reduce((n, w) => n + (titel.includes(w) ? 3 : kenn.includes(w) ? 2 : kenn.some((k) => k.startsWith(w) || (k.length > 3 && w.includes(k))) ? 1 : 0), 0) };
  }).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || Number(passtZu(b.e, gruppe)) - Number(passtZu(a.e, gruppe))).map((x) => x.e);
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
  { wort: 'personalausweis', anzahl: 64 }, { wort: 'auto ummelden', anzahl: 41 }, { wort: 'grünschnitt', anzahl: 23 },
  { wort: 'nummernschild', anzahl: 17 }, { wort: 'führungszeugnis', anzahl: 15 }, { wort: 'perso verloren', anzahl: 9 },
];
export const ohneTreffer = (alle: Eintrag[], suchen: Suche[]): Suche[] =>
  suchen.filter((s) => !suche(alle, s.wort).length).sort((a, b) => b.anzahl - a.anzahl);

/** Nach einem halben Jahr soll jemand nachsehen, ob die Angaben noch stimmen. */
export const veraltet = (e: Eintrag, heute: string): boolean => Date.parse(heute) - Date.parse(e.geprueft) > 183 * 864e5;

export interface Entwurf { was: string; kurz: string; unterlagen: string; gut: string; stelle: string; adresse: string; worte: string; lage: string }
export type Feld = keyof Entwurf;
export function pruefeEntwurf(e: Entwurf): { feld: Feld; text: string }[] {
  const f: { feld: Feld; text: string }[] = [];
  if (!e.was) f.push({ feld: 'was', text: 'Geben Sie dem Anliegen einen Namen.' });
  if (!Object.hasOwn(LAGEN, e.lage)) f.push({ feld: 'lage', text: 'Wählen Sie, zu welchem Thema das Anliegen gehört.' });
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
    worte: zeilen(e.worte, /[,\n]/), geprueft: heute, lage: e.lage, eigen: true,
    ...(vorlage?.fuer ? { fuer: vorlage.fuer } : {}), ...(vorlage?.antrag ? { antrag: vorlage.antrag } : {}),
    ...(vorlage ? (vorlage.thema ? { thema: vorlage.thema } : {}) : { thema: 'Etwas anderes' }),
  };
}
export const alsEntwurf = (e: Eintrag): Entwurf => ({ was: e.was, kurz: e.kurz, unterlagen: e.unterlagen.join('\n'), gut: e.gut, stelle: e.stelle, adresse: e.adresse, worte: e.worte.join(', '), lage: e.lage });
