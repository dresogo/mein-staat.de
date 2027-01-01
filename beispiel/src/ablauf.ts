// Was ein Klick oder ein abgeschicktes Formular bewirkt. Ohne Oberfläche, damit das Beispiel im Browser und der Server in webapp/ dieselben Regeln nutzen.
// Alles hier prüft selbst, ob das Konto das darf. Der Browser entscheidet nichts.
import {
  ANLAGEN, euro, hoechstens, leseEuro, neuerAntrag, plusTage, pruefeEingabe, schritt,
  type Aktion, type Angaben, type Fehler,
} from './zuschuss.ts';
import { BAUSTEINE, THEMEN, anfrageSchritt, freieTermine, gelesen, neueAnfrage, ungelesen, type Schritt, type Seite } from './anfrage.ts';
import { alleEintraege, alsEntwurf, ausEntwurf, pruefeEntwurf, zaehle, type Entwurf, type Feld } from './wegweiser.ts';
import { FOTOS, handle, neuerMangel, pruefeMangel, zusammenlegen, type Handlung } from './mangel.ts';
import { LEISTUNGEN, fehlend, fundeNach, gesperrt, neuerAuftrag, pruefe, tu, type LeistungId, type Tat } from './leistung.ts';
import { beende, neueBefragung, pruefeBefragung, stimmeAb, type Entwurf as Fragebogen } from './befragung.ts';
import { feldId, leseAntrag, vorwahl } from './leistungen.ts';
import { bestaetigt, istZweck } from './ausweis.ts';
import { TAGE, UHRZEITEN, neuerTermin } from './termine.ts';
import { BETRIEB, rolleImAntrag, siehtAnfrage, siehtAntrag, siehtAuftrag, siehtMeldung } from './konten.ts';
import { angehaengt, belegt, kontoVon, type Zustand } from './seiten.ts';

/** Wer gerade wo handelt. `name` steht im Verlauf, `z` enthält nur, was dieses Konto laden durfte. */
export interface Lauf { z: Zustand; seite: Seite; wo: string; heute: string; name: string }
/** Was danach zu tun ist. Ohne Antwort passiert nichts, etwa wenn dem Konto das Recht fehlt. */
export interface Antwort { fehler?: Fehler[]; gehe?: string; melde?: string; fokus?: string; still?: boolean }
export interface Eingang { was?: string; wert?: string; formular?: string; tage?: string[]; uhr?: string[] }

const wert = (l: Lauf, id: string) => (l.z.felder[id] ?? '').trim();
const leere = (z: Zustand, ...ids: string[]) => { for (const i of ids) delete z.felder[i]; };
const ohneAnlagen = (z: Zustand, wo: string) => { z.anlagen = z.anlagen.filter((x) => !x.startsWith(`${wo}:`)); };
const anhang = (z: Zustand, wo: string, erlaubt: string[]) => [...new Set(angehaengt(z, wo))].filter((x) => erlaubt.includes(x));
const konto = (l: Lauf) => kontoVon(l.z, l.seite);
const inhaber = (l: Lauf): string => l.z.inhaber[l.z.fuer];
const alsBuerger = (l: Lauf) => l.seite === 'buerger' && !!inhaber(l);
const NICHT = 'Das geht gerade nicht. Kürzen Sie den Text oder laden Sie die Seite neu.';

function antragAbsenden(l: Lauf): Antwort | undefined {
  if (!alsBuerger(l) || l.z.fuer !== 'verein') return;
  const a: Angaben = { zweck: wert(l, 'zweck'), beschreibung: wert(l, 'beschreibung'), beginn: wert(l, 'beginn'), ende: wert(l, 'ende'), kosten: leseEuro(wert(l, 'kosten')) ?? 0, betrag: leseEuro(wert(l, 'betrag')) ?? 0, anlagen: anhang(l.z, 'neu', ANLAGEN) };
  const f = pruefeEingabe(a, l.heute);
  if (f.length) return { fehler: f };
  const n = neuerAntrag(a, l.z.antraege, l.heute, inhaber(l), l.name);
  l.z.antraege.push(n); leere(l.z, 'zweck', 'beschreibung', 'beginn', 'ende', 'kosten', 'betrag'); ohneAnlagen(l.z, 'neu');
  return { gehe: n.id, melde: 'Antrag eingereicht' };
}
function frageAbsenden(l: Lauf): Antwort | undefined {
  if (!alsBuerger(l)) return;
  const f: Fehler[] = [];
  if (!THEMEN.includes(wert(l, 'thema'))) f.push({ feld: 'thema', text: 'Wählen Sie ein Thema aus.' });
  if (!wert(l, 'nachricht')) f.push({ feld: 'nachricht', text: 'Schreiben Sie Ihre Frage.' });
  if (f.length) return { fehler: f };
  const n = neueAnfrage(wert(l, 'thema'), wert(l, 'nachricht'), [...new Set(angehaengt(l.z, 'frage'))], l.z.anfragen, l.heute, inhaber(l));
  l.z.anfragen.push(n); leere(l.z, 'thema', 'nachricht'); ohneAnlagen(l.z, 'frage');
  return { gehe: n.id, melde: 'Frage gesendet' };
}

const TEXTFELD: Record<string, string> = { schreiben: 'nachricht', auskunft: 'auskunft', notieren: 'notiz', festhalten: 'ergebnis' };
const GETAN: Record<string, string> = {
  schreiben: 'Nachricht gesendet', auskunft: 'Antwort gesendet', buchen: 'Termin gebucht', absagen: 'Termin abgesagt', erledigen: 'Frage abgeschlossen', notieren: 'Notiz gespeichert',
  warten: 'Sie sind im Warteraum', verlassen: 'Warteraum verlassen', hereinlassen: 'Gespräch begonnen', auflegen: 'Gespräch beendet', festhalten: 'Ergebnis gesendet',
};
function anfrageTun(l: Lauf, was: string, termin = ''): Antwort | undefined {
  const i = l.z.anfragen.findIndex((a) => a.id === l.wo);
  const a = l.z.anfragen[i];
  if (!a || !siehtAnfrage(a, konto(l))) return;
  const feld = Object.hasOwn(TEXTFELD, was) ? TEXTFELD[was] : undefined;
  const text = feld ? wert(l, feld) : '';
  if (feld && !text) return { fehler: [{ feld, text: was === 'notieren' ? 'Schreiben Sie eine Notiz.' : 'Schreiben Sie eine Nachricht.' }] };
  if (was === 'absagen' && l.seite === 'kommune' && !wert(l, 'absage')) return { fehler: [{ feld: 'absage', text: 'Schreiben Sie, warum der Termin ausfällt.' }] };
  const dateien = angehaengt(l.z, a.id);
  const drei = () => freieTermine(belegt(l.z), l.heute, l.z.zeiten);
  const s: Schritt = was === 'auskunft' ? { art: 'antworten', text, dateien, angebot: wert(l, 'mit-termin') === 'nein' ? [] : drei(), video: wert(l, 'mit-video') === 'ja' }
    : was === 'schreiben' ? { art: 'schreiben', text, dateien }
    : was === 'buchen' ? { art: 'buchen', termin, video: a.videoMoeglich && wert(l, 'ort') === 'video' }
    : was === 'absagen' ? { art: 'absagen', grund: wert(l, 'absage'), angebot: drei() }
    : { art: was, text } as Schritt;
  try { l.z.anfragen[i] = anfrageSchritt(a, l.seite, s, l.heute, l.name); } catch { return { fehler: [{ feld: feld ?? 'konto', text: NICHT }] }; }
  if (feld) leere(l.z, feld);
  if (was === 'auskunft') leere(l.z, 'mit-termin', 'mit-video', 'fuer');
  if (was === 'buchen' || was === 'absagen') leere(l.z, 'ort', 'absage');
  if (was === 'auskunft' || was === 'schreiben') ohneAnlagen(l.z, a.id);
  return { melde: GETAN[was]! };
}
/** Wer den Verlauf vor sich hat, hat ihn gelesen. Ein Fenster im Hintergrund zählt nicht, das prüft der Browser vorher. */
export function vermerkeGelesen(l: Lauf): boolean {
  const i = l.z.anfragen.findIndex((a) => a.id === l.wo);
  const a = l.z.anfragen[i];
  if (!a || !siehtAnfrage(a, konto(l)) || !ungelesen(a, l.seite)) return false;
  l.z.anfragen[i] = gelesen(a, l.seite, l.heute);
  return true;
}

const AM_ANTRAG: Aktion['art'][] = ['fragen', 'antworten', 'vorschlagen', 'zurueckgeben', 'freigeben', 'auszahlen', 'nachweisen', 'abschliessen'];
function antragTun(l: Lauf, art: Aktion['art']): Antwort | undefined {
  const i = l.z.antraege.findIndex((a) => a.id === l.wo);
  const a = l.z.antraege[i];
  const rolle = rolleImAntrag(konto(l));
  if (!a || !rolle || !siehtAntrag(a, konto(l))) return;
  const pflicht = (feld: string, text: string): Fehler[] => (wert(l, feld) ? [] : [{ feld, text }]);
  let f: Fehler[] = [];
  let akt: Aktion;
  switch (art) {
    case 'fragen': f = pflicht('frage', 'Schreiben Sie, was Sie wissen möchten.'); akt = { art, frage: wert(l, 'frage') }; break;
    case 'antworten': f = pflicht('antwort', 'Schreiben Sie eine Antwort.'); akt = { art, antwort: wert(l, 'antwort'), anlagen: anhang(l.z, a.id, ANLAGEN) }; break;
    case 'zurueckgeben': f = pflicht('hinweis', 'Schreiben Sie, was geändert werden soll.'); akt = { art, hinweis: wert(l, 'hinweis') }; break;
    case 'vorschlagen': {
      const wahl = wert(l, 'art') === 'ablehnen' ? 'ablehnen' : 'bewilligen';
      const betrag = leseEuro(wert(l, 'bewilligt')) ?? 0;
      const max = Math.min(a.betrag, hoechstens(a.kosten));
      if (wahl === 'bewilligen' && !(betrag > 0 && betrag <= max)) f.push({ feld: 'bewilligt', text: `Geben Sie einen Betrag bis ${euro(max)} an.` });
      f.push(...pflicht('begruendung', 'Begründen Sie die Entscheidung.'));
      akt = { art, vorschlag: { art: wahl, betrag, begruendung: wert(l, 'begruendung') } }; break;
    }
    case 'nachweisen': {
      const ausgaben = leseEuro(wert(l, 'ausgaben')) ?? 0;
      if (!ausgaben) f.push({ feld: 'ausgaben', text: 'Geben Sie die tatsächlichen Kosten als Betrag an.' });
      f.push(...pflicht('bericht', 'Schreiben Sie kurz, was erreicht wurde.'));
      akt = { art, nachweis: { ausgaben, bericht: wert(l, 'bericht'), belege: angehaengt(l.z, a.id).includes('Rechnungen und Belege') } }; break;
    }
    default: akt = { art };
  }
  if (f.length) return { fehler: f };
  try { l.z.antraege[i] = schritt(a, rolle, akt, l.heute, l.name); } catch { return { melde: NICHT }; }
  leere(l.z, 'frage', 'antwort', 'hinweis', 'art', 'bewilligt', 'begruendung', 'ausgaben', 'bericht', 'fuer'); ohneAnlagen(l.z, a.id);
  return { melde: l.z.antraege[i]!.verlauf.at(-1)!.was };
}

/* ---------- Mängel ---------- */
function mangelAbsenden(l: Lauf): Antwort | undefined {
  if (!alsBuerger(l)) return;
  const e = { art: wert(l, 'm-art'), ort: wert(l, 'm-ort'), text: wert(l, 'm-text'), foto: angehaengt(l.z, 'mangel').includes(FOTOS[0]!) };
  const f = pruefeMangel(e);
  if (f.length) return { fehler: f.map((x) => ({ feld: `m-${x.feld}`, text: x.text })) };
  const n = neuerMangel(e, l.z.maengel, l.heute, inhaber(l));
  l.z.maengel.push(n); leere(l.z, 'm-art', 'm-ort', 'm-text'); ohneAnlagen(l.z, 'mangel');
  return { gehe: n.id, melde: 'Meldung gesendet' };
}
/** Zu jedem Schritt: das Pflichtfeld, was fehlt, und die Bestätigung. */
const AM_MANGEL: Record<string, [string, string, string]> = {
  mitmelden: ['', '', 'Gespeichert'], freigeben: ['m-frei-text', 'Beschreiben Sie den Mangel.', 'Meldung veröffentlicht'],
  fragen: ['m-frage', 'Schreiben Sie, was Sie wissen möchten.', 'Rückfrage gesendet'], antworten: ['m-nachricht', 'Schreiben Sie eine Antwort.', 'Antwort gesendet'],
  berichten: ['m-bericht', 'Schreiben Sie, wie der Stand ist.', 'Zwischenstand gesendet'], beheben: ['m-bericht', 'Schreiben Sie, was gemacht wurde.', 'Als behoben gemeldet'],
  weitergeben: ['m-stelle', 'Wählen Sie ein Amt aus.', 'Weitergegeben'], ablehnen: ['m-grund', 'Begründen Sie, warum es nicht geht.', 'Meldung geschlossen'],
  widersprechen: ['m-nachricht', 'Schreiben Sie, was noch kaputt ist.', 'Ans Amt zurückgegeben'], zusammenlegen: ['m-original', 'Wählen Sie die passende Meldung aus.', 'Meldungen zusammengelegt'],
};
const MANGELFELDER = ['m-frei-ort', 'm-frei-text', 'm-foto', 'm-frage', 'm-bericht', 'm-stelle', 'm-grund', 'm-original'];
function mangelTun(l: Lauf, was: string): Antwort | undefined {
  const m = l.z.maengel.find((x) => x.id === l.wo);
  const schritt = Object.hasOwn(AM_MANGEL, was) ? AM_MANGEL[was] : undefined;
  if (!m || !schritt || (was !== 'mitmelden' && !siehtMeldung(m, konto(l)))) return;
  const [feld, fehlt, getan] = schritt;
  const text = feld && wert(l, feld);
  const f: Fehler[] = was === 'freigeben' && !wert(l, 'm-frei-ort') ? [{ feld: 'm-frei-ort', text: 'Beschreiben Sie den Ort.' }] : [];
  if (feld && !text) f.push({ feld, text: fehlt });
  if (f.length) return { fehler: f };
  try {
    if (was === 'zusammenlegen') {
      if (l.seite !== 'kommune' || !l.z.maengel.some((x) => x.id === text && siehtMeldung(x, konto(l)))) return;
      l.z.maengel = zusammenlegen(l.z.maengel, m.id, text, l.heute);
    } else {
      const h = { art: was, text, stelle: text, ort: wert(l, 'm-frei-ort'), foto: wert(l, 'm-foto') === 'ja' } as Handlung;
      const n = handle(m, l.seite, inhaber(l), h, l.heute);
      l.z.maengel = l.z.maengel.map((x) => (x.id === m.id ? n : x));
    }
  } catch { return { fehler: [{ feld: feld || 'konto', text: NICHT }] }; }
  // Beide Seiten teilen sich im Beispiel den Speicher, jede leert nur ihre eigenen Felder.
  leere(l.z, ...(l.seite === 'kommune' ? ['fuer', ...MANGELFELDER] : ['m-nachricht']));
  return { melde: getan, ...(was === 'weitergeben' ? { gehe: 'start' } : {}) };
}

/* ---------- Anträge mit festem Ablauf ---------- */
const LFELDER = (Object.keys(LEISTUNGEN) as LeistungId[]).flatMap((x) => LEISTUNGEN[x].fragen.map((q) => feldId(x, q.id)));
const KFELDER = ['k-frage', 'k-grund', 'k-was', 'k-ort'];
const verbrauche = (z: Zustand, zweck: string) => { z.nachweis = z.nachweis.filter((x) => x !== zweck); };
function leistungAbsenden(l: Lauf): Antwort | undefined {
  const ziel = leseAntrag(l.wo);
  if (!ziel || !alsBuerger(l) || l.z.fuer !== 'ich') return;
  const { id, rest } = ziel;
  const ein = Object.fromEntries(LEISTUNGEN[id].fragen.map((q) => [q.id, wert(l, feldId(id, q.id))]));
  const f = pruefe(id, ein, l.heute);
  if (f.length) return { fehler: f.map((x) => ({ feld: feldId(id, x.feld), text: x.text })) };
  if (gesperrt(id, inhaber(l), l.z.auftraege, l.heute, rest)) return {};
  if (id === 'anspruch' && !l.z.funde.some((x) => x.id === rest && x.stand === 'da')) return {};
  try {
    const n = neuerAuftrag(id, ein, [...new Set(angehaengt(l.z, `antrag-${id}`))], l.z.auftraege, l.heute, inhaber(l), { ...(id === 'anspruch' ? { fund: rest } : {}), bestaetigt: bestaetigt(l.z, id) });
    l.z.auftraege.push(n); verbrauche(l.z, id); leere(l.z, ...LFELDER.filter((x) => x.startsWith(`l-${id}-`))); ohneAnlagen(l.z, `antrag-${id}`);
    return { gehe: n.id, melde: 'Abgeschickt' };
  } catch { return { melde: 'Das hat nicht geklappt. Laden Sie die Seite neu.' }; }
}
/** Zu jedem Schritt das Pflichtfeld und was fehlt, wenn es leer ist. */
const AM_AUFTRAG: Record<Tat['art'], [string, string]> = {
  fragen: ['k-frage', 'Schreiben Sie, was Sie wissen möchten.'], ablehnen: ['k-grund', 'Begründen Sie die Ablehnung.'], antworten: ['l-antwort', 'Schreiben Sie eine Antwort.'],
  annehmen: ['', ''], zahlen: ['', ''], erledigen: ['', ''], zurueckziehen: ['', ''],
};
function auftragTun(l: Lauf, art: string): Antwort | undefined {
  const a = l.z.auftraege.find((x) => x.id === l.wo);
  if (!a || !Object.hasOwn(AM_AUFTRAG, art) || !siehtAuftrag(a, konto(l))) return;
  if (art === 'zahlen' && BETRIEB.echt) return; // das bestätigt nur der Bezahldienst, siehe webapp/zahlung.ts
  const [feld, fehlt] = AM_AUFTRAG[art as Tat['art']];
  const f: Fehler[] = feld && !wert(l, feld) ? [{ feld, text: fehlt }] : [];
  if (art === 'annehmen' && a.leistung === 'fund') for (const [id, text] of [['k-was', 'Geben Sie eine Bezeichnung an.'], ['k-ort', 'Geben Sie den Fundort an.']] as const) if (!wert(l, id)) f.push({ feld: id, text });
  if (f.length) return { fehler: f };
  try {
    const n = tu(a, l.seite, inhaber(l), { art, text: feld && wert(l, feld), anlagen: angehaengt(l.z, a.id) } as Tat, l.heute);
    const funde = fundeNach(a, art as Tat['art'], l.z.funde, { was: wert(l, 'k-was'), ort: wert(l, 'k-ort') });
    l.z.funde = funde; l.z.auftraege = l.z.auftraege.map((x) => (x.id === a.id ? n : x));
    leere(l.z, ...(l.seite === 'kommune' ? ['fuer', ...KFELDER] : ['l-antwort'])); if (l.seite === 'buerger') ohneAnlagen(l.z, a.id);
    return { melde: n.verlauf.at(-1)!.was };
  } catch { return { fehler: [{ feld: feld || 'konto', text: NICHT }] }; }
}

/* ---------- Ausweis und Befragungen ---------- */
function ausweisTun(l: Lauf, was: string, zweck = ''): Antwort | undefined {
  if (!alsBuerger(l) || l.z.fuer !== 'ich') return;
  if (BETRIEB.echt) return; // dort bestätigt nur die BundID, siehe webapp/server.ts
  const laufend = wert(l, 'ausweis');
  if (was === 'start' && istZweck(zweck)) l.z.felder['ausweis'] = zweck;
  else if (was === 'ja' && istZweck(laufend)) { l.z.nachweis = [...l.z.nachweis.filter((x) => x !== laufend), laufend]; leere(l.z, 'ausweis'); }
  else if (was === 'nein') leere(l.z, 'ausweis');
  else if (was === 'ab') verbrauche(l.z, 'anmelden');
  else return;
  return was === 'start' ? {} : { melde: { ja: 'Mit dem Ausweis bestätigt', nein: 'Abgebrochen', ab: 'Abgemeldet' }[was]! }; // beim Start läge die Meldung auf dem nächsten Knopf
}
function stimmeAbsenden(l: Lauf): Antwort | undefined {
  const b = l.z.befragungen.find((x) => x.id === l.wo);
  if (!b || !alsBuerger(l) || l.z.fuer !== 'ich') return;
  if (!wert(l, 'b-wahl')) return { fehler: [{ feld: 'b-wahl-0', text: 'Wählen Sie eine Antwort aus.' }] };
  try { l.z.stimmen = stimmeAb(b, l.z.stimmen, inhaber(l), Number(wert(l, 'b-wahl')), bestaetigt(l.z, b.id), l.heute); } catch { return { melde: 'Diese Antwort ließ sich nicht abgeben.' }; }
  verbrauche(l.z, b.id); leere(l.z, 'b-wahl'); // die Wahl bleibt nirgends stehen
  return { melde: 'Antwort gezählt' };
}
const BFELDER = ['frage', 'text', 'folge', 'optionen', 'bis'] as const;
const istRolle = (l: Lauf, r: Zustand['rolle']) => l.seite === 'kommune' && l.z.rolle === r;
function befragungStarten(l: Lauf): Antwort | undefined {
  if (!istRolle(l, 'beteiligung')) return;
  const e = Object.fromEntries(BFELDER.map((n) => [n, wert(l, `b-${n}`)])) as unknown as Fragebogen;
  const f = pruefeBefragung(e, l.heute);
  if (f.length) return { fehler: f.map((x) => ({ feld: `b-${x.feld}`, text: x.text })) };
  const n = neueBefragung(e, l.z.befragungen, l.heute);
  l.z.befragungen = [n, ...l.z.befragungen]; leere(l.z, ...BFELDER.map((x) => `b-${x}`));
  return { gehe: n.id, melde: 'Befragung gestartet' };
}
function befragungBeenden(l: Lauf): Antwort | undefined {
  const b = l.z.befragungen.find((x) => x.id === l.wo);
  if (!b || !istRolle(l, 'beteiligung')) return;
  try { const n = beende(b); l.z.befragungen = l.z.befragungen.map((x) => (x === b ? n : x)); } catch { return; }
  return { melde: 'Befragung beendet' };
}

/* ---------- Wegweiser ---------- */
const FELDER: Feld[] = ['was', 'kurz', 'unterlagen', 'gut', 'stelle', 'adresse', 'worte', 'lage'];
const eintrag = (z: Zustand, id: string) => alleEintraege(z.geaendert).find((e) => e.id === id);
const seitenId = (l: Lauf): string => (l.wo.startsWith('seite-') ? l.wo.slice('seite-'.length) : '');

function sucheTun(l: Lauf): Antwort | undefined {
  if (l.seite !== 'buerger') return;
  l.z.felder['gesucht'] = wert(l, 'suchwort').slice(0, 80);
  l.z.suchen = zaehle(l.z.suchen, l.z.felder['gesucht']);
  return l.wo === 'anliegen' ? { still: true, fokus: 'treffer' } : { gehe: 'anliegen' };
}
function terminBuchen(l: Lauf, w: string): Antwort | undefined {
  const [id = '', termin = ''] = w.split('|');
  const e = eintrag(l.z, id);
  if (!e?.thema || !alsBuerger(l)) return;
  try {
    const n = neuerTermin(e.thema, e.was, termin, l.z.anfragen, l.heute, l.z.zeiten, inhaber(l), belegt(l.z));
    l.z.anfragen.push(n);
    return { gehe: n.id, melde: 'Termin gebucht' };
  } catch { return { melde: 'Dieser Termin ist nicht mehr frei. Bitte wählen Sie einen anderen.' }; }
}
const ersetze = (z: Zustand, e: Zustand['geaendert'][number]) => { z.geaendert = [...z.geaendert.filter((x) => x.id !== e.id), e]; };
function seiteSpeichern(l: Lauf): Antwort | undefined {
  const da = eintrag(l.z, seitenId(l));
  if (!istRolle(l, 'betreuung') || (!da && seitenId(l) !== 'neu')) return;
  const e = Object.fromEntries(FELDER.map((n) => [n, wert(l, `w-${n}`)])) as unknown as Entwurf;
  const f = pruefeEntwurf(e);
  if (f.length) return { fehler: f.map((x) => ({ feld: `w-${x.feld}`, text: x.text })) };
  const n = ausEntwurf(e, da, alleEintraege(l.z.geaendert), l.heute);
  ersetze(l.z, n); leere(l.z, 'fuer', ...FELDER.map((x) => `w-${x}`));
  return { gehe: 'anliegen', melde: `„${n.was}“ ist veröffentlicht` };
}
function zuordnen(l: Lauf, wort: string, wahl: string): Antwort | undefined {
  if (!istRolle(l, 'betreuung') || !l.z.suchen.some((s) => s.wort === wort)) return;
  if (!wahl) return { still: true, melde: 'Bitte wählen Sie erst eine Seite aus.' };
  const ziel = eintrag(l.z, wahl);
  if (!ziel) {
    leere(l.z, ...FELDER.map((x) => `w-${x}`));
    Object.assign(l.z.felder, { fuer: 'seite-neu', 'w-was': wort.charAt(0).toUpperCase() + wort.slice(1), 'w-stelle': 'Bürgerbüro Musterstadt', 'w-worte': wort });
    return { gehe: 'seite-neu' };
  }
  ersetze(l.z, { ...ziel, worte: [...ziel.worte, wort] });
  return { melde: `Wer „${wort}“ sucht, findet jetzt „${ziel.was}“` };
}
function zeitenSpeichern(l: Lauf, tage: string[], uhr: string[]): Antwort | undefined {
  if (!istRolle(l, 'betreuung')) return;
  const zeiten = { tage: TAGE.map(([n]) => n).filter((n) => tage.includes(String(n))), uhr: UHRZEITEN.filter((u) => uhr.includes(u)) };
  if (!zeiten.tage.length || !zeiten.uhr.length) return { fehler: [{ feld: 'tag-1', text: 'Wählen Sie mindestens einen Tag und eine Uhrzeit aus.' }] };
  l.z.zeiten = zeiten;
  return { melde: 'Zeiten gespeichert' };
}

/** Angefangene Texte gehören zum Konto, in dem sie geschrieben wurden. Beim Wechseln verschwinden sie, der Zuschussantrag bleibt beim Verein liegen. */
export const EIGENE: Record<Seite, string[]> = {
  buerger: ['thema', 'nachricht', 'ort', 'absage', 'antwort', 'ausgaben', 'bericht', 'suchwort', 'gesucht', 'm-art', 'm-ort', 'm-text', 'm-nachricht', 'l-antwort', 'ausweis', 'b-wahl', ...LFELDER],
  kommune: ['fuer', 'auskunft', 'mit-termin', 'mit-video', 'notiz', 'ergebnis', 'absage', 'frage', 'art', 'bewilligt', 'begruendung', 'hinweis', ...MANGELFELDER, ...KFELDER, ...BFELDER.map((x) => `b-${x}`), ...FELDER.map((x) => `w-${x}`)],
};

/** Füllt Vorschläge vor, damit niemand Text erfinden muss. */
export function vorbelegen(l: Lauf): void {
  if (l.seite !== 'kommune') {
    const thema = l.wo.startsWith('frage-') && eintrag(l.z, l.wo.slice('frage-'.length))?.thema;
    if (thema) l.z.felder['thema'] = thema;
    const ziel = leseAntrag(l.wo);
    const art = ziel && vorwahl(ziel.id, ziel.rest);
    if (art) l.z.felder[feldId(ziel.id, 'art')] = art;
    return;
  }
  if (l.z.rolle === 'betreuung' && l.wo.startsWith('seite-') && l.z.felder['fuer'] !== l.wo) {
    const e = eintrag(l.z, seitenId(l));
    leere(l.z, ...FELDER.map((x) => `w-${x}`)); l.z.felder['fuer'] = l.wo;
    if (e) { const w = alsEntwurf(e); for (const n of FELDER) l.z.felder[`w-${n}`] = w[n]; } else l.z.felder['w-stelle'] = 'Bürgerbüro Musterstadt';
  }
  const q = l.z.rolle === 'buero' && l.z.anfragen.find((x) => x.id === l.wo && x.status === 'offen');
  if (q && l.z.felder['fuer'] !== q.id) {
    leere(l.z, 'mit-termin', 'mit-video'); l.z.felder['fuer'] = q.id;
    l.z.felder['auskunft'] = q.nachrichten.length === 1 ? BAUSTEINE[q.thema] ?? '' : '';
  }
  const m = l.z.maengel.find((x) => x.id === l.wo && siehtMeldung(x, konto(l)));
  if (m && l.z.felder['fuer'] !== m.id) { leere(l.z, ...MANGELFELDER); Object.assign(l.z.felder, { fuer: m.id, 'm-frei-ort': m.ort, 'm-frei-text': m.text }); }
  const u = l.z.auftraege.find((x) => x.id === l.wo && x.stand === 'eingereicht' && siehtAuftrag(x, konto(l)));
  if (u && l.z.felder['fuer'] !== u.id) {
    leere(l.z, ...KFELDER); l.z.felder['fuer'] = u.id;
    if (u.leistung === 'fund') Object.assign(l.z.felder, { 'k-was': u.angaben['was'], 'k-ort': u.angaben['ort'] });
    const nach = fehlend(u, l.z.auftraege, l.z.funde, l.heute);
    if (nach.length) l.z.felder['k-frage'] = `Bitte reichen Sie noch nach: ${nach.join(', ')}.`;
  }
  const a = l.z.antraege.find((x) => x.id === l.wo);
  if (l.z.rolle !== 'foerderung' || a?.status !== 'eingereicht') return;
  if (l.z.felder['fuer'] === a.id) return;
  leere(l.z, 'frage', 'art', 'bewilligt', 'begruendung');
  l.z.felder['fuer'] = a.id;
  l.z.felder['bewilligt'] = (Math.min(a.betrag, hoechstens(a.kosten)) / 100).toLocaleString('de-DE', { minimumFractionDigits: 2 });
  l.z.felder['begruendung'] = 'Das Vorhaben kommt der Allgemeinheit zugute und erfüllt die Richtlinie.';
  const fehlt = ANLAGEN.filter((x) => !a.anlagen.includes(x));
  if (fehlt.length) l.z.felder['frage'] = `Bitte reichen Sie noch nach: ${fehlt.join(', ')}.`;
}

/** Die Liste zum Einfügen in eine Tabelle. */
export function alsListe(z: Zustand): string {
  const zelle = (t: string) => `"${(/^\s*[=+\-@＝＋－＠]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`;
  const nurZahlung = z.rolle === 'kasse'; // die Kämmerei bekommt auch in der Liste nicht mehr zu sehen als am Bildschirm
  return [['Aktenzeichen', 'Verein', ...(nurZahlung ? [] : ['Vorhaben']), 'Stand', ...(nurZahlung ? [] : ['Beantragt']), 'Bewilligt'], ...z.antraege.filter((a) => siehtAntrag(a, kontoVon(z, 'kommune'))).map((a) => [a.id.toUpperCase(), a.verein, ...(nurZahlung ? [] : [a.zweck]), a.status, ...(nurZahlung ? [] : [euro(a.betrag)]), euro(a.vorschlag?.betrag ?? 0)])]
    .map((r) => r.map(zelle).join(';')).join('\n');
}

/** Führt aus, was angeklickt oder abgeschickt wurde. Unbekanntes bewirkt nichts. */
export function tue(l: Lauf, e: Eingang): Antwort | undefined {
  switch (e.formular) {
    case undefined: break;
    case 'frage': return frageAbsenden(l);
    case 'mangel': return mangelAbsenden(l);
    case 'leistung': return leistungAbsenden(l);
    case 'stimme': return stimmeAbsenden(l);
    case 'befragung': return befragungStarten(l);
    case 'suche': return sucheTun(l);
    case 'seite': return seiteSpeichern(l);
    case 'zeiten': return zeitenSpeichern(l, e.tage ?? [], e.uhr ?? []);
    case 'zuordnen': return zuordnen(l, e.was ?? '', e.wert ?? '');
    case 'antrag': return antragAbsenden(l);
    default: return;
  }
  const { was = '', wert: w = '' } = e;
  if (Object.hasOwn(GETAN, was)) return anfrageTun(l, was, w);
  if (was.startsWith('m-')) return mangelTun(l, was.slice(2));
  if (was.startsWith('l-')) return auftragTun(l, was.slice(2));
  if (was.startsWith('a-')) return ausweisTun(l, was.slice(2), w);
  if ((AM_ANTRAG as string[]).includes(was)) return antragTun(l, was as Aktion['art']);
  switch (was) {
    case 'b-beenden': return befragungBeenden(l);
    case 'termin': return terminBuchen(l, w);
    case 'suchezu': leere(l.z, 'suchwort', 'gesucht'); return {};
    case 'ausblenden': l.z.ausgeblendet = [...new Set([...l.z.ausgeblendet, w])]; return { melde: 'Vorschlag ausgeblendet' };
    case 'anlage': if (BETRIEB.echt) return; l.z.anlagen = l.z.anlagen.includes(w) ? l.z.anlagen.filter((x) => x !== w) : [...l.z.anlagen, w]; return { still: true };
    case 'beispiel':
      if (l.seite !== 'buerger') return;
      Object.assign(l.z.felder, { zweck: 'Trikots für die Mädchenmannschaft', beschreibung: 'Unsere neue Mädchenmannschaft mit 22 Spielerinnen startet bald in den Ligabetrieb. Wir schaffen einen Satz Trikots und Trainingsmaterial an.', beginn: plusTage(l.heute, 45), ende: plusTage(l.heute, 75), kosten: '3.200,00', betrag: '1.600,00' });
      if (BETRIEB.echt) return { melde: 'Ausgefüllt, die Unterlagen hängen Sie selbst an' };
      l.z.anlagen = [...l.z.anlagen.filter((x) => !x.startsWith('neu:')), 'neu:Vereinssatzung', 'neu:Kostenplan']; return { melde: 'Ausgefüllt, ein Dokument fehlt absichtlich' };
    default: return;
  }
}
