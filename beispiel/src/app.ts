// Verbindet Zustand, Adresse und Klicks.
import {
  ANLAGEN, beispiele, euro, hoechstens, leseEuro, neuerAntrag, plusTage, pruefeEingabe, schritt, tagText,
  type Aktion, type Angaben, type Antrag, type Fehler,
} from './zuschuss.ts';
import { BAUSTEINE, ICH, THEMEN, anfrageSchritt, beispielAnfragen, freieTermine, gelesen, neueAnfrage, ungelesen, type Schritt, type Seite } from './anfrage.ts';
import { alleEintraege, alsEntwurf, ausEntwurf, beispielSuchen, pruefeEntwurf, zaehle, type Entwurf, type Feld } from './wegweiser.ts';
import { FOTOS, beispielMaengel, handle, neuerMangel, pruefeMangel, zusammenlegen, type Handlung } from './mangel.ts';
import { LEISTUNGEN, beispielAuftraege, beispielFunde, fehlend, fundeNach, gesperrt, istLeistung, neuerAuftrag, pruefe, tu, type LeistungId, type Tat } from './leistung.ts';
import { beende, beispielBefragungen, beispielStimmen, neueBefragung, pruefeBefragung, stimmeAb, type Entwurf as Fragebogen } from './befragung.ts';
import { feldId, leseAntrag, vorwahl } from './leistungen.ts';
import { bestaetigt, istZweck } from './ausweis.ts';
import { html, Html, setze } from './html.ts';
import { neuerTermin, standardZeiten } from './termine.ts';
import { INHABER, leseWechsel, rolleImAntrag, siehtAnfrage, siehtAntrag, siehtAuftrag, siehtMeldung, istFuer, istRolle } from './konten.ts';
import { angehaengt, bereich, grenzeText, kontoVon, menue, schalter, seite, type Zustand } from './seiten.ts';

const SPEICHER = 'mein-staat-beispiel-2';
const heute = () => tagText(new Date());
const $ = (id: string) => document.getElementById(id);

const ICH_BIN = $('konto')!.dataset['seite'] as Seite;
const anfang = (): Zustand => ({ anfragen: beispielAnfragen(heute()), antraege: beispiele(heute()), maengel: beispielMaengel(heute()), auftraege: beispielAuftraege(heute()), funde: beispielFunde(heute()), befragungen: beispielBefragungen(heute()), stimmen: beispielStimmen(), nachweis: [], felder: {}, anlagen: [], geaendert: [], suchen: beispielSuchen(), zeiten: standardZeiten(), fuer: 'ich', rolle: 'buero', ausgeblendet: [] });
let z: Zustand = anfang();
let fehler: Fehler[] = [];

const gueltig = (d: unknown): d is Zustand => !!d && Array.isArray((d as Zustand).antraege) && Array.isArray((d as Zustand).anfragen) && !!(d as Zustand).felder && Array.isArray((d as Zustand).anlagen);
function lade(): void {
  try {
    const s: unknown = JSON.parse(localStorage.getItem(SPEICHER) ?? 'null');
    if (gueltig(s)) z = { ...anfang(), ...s }; // ältere Stände kennen den Wegweiser und die Konten noch nicht
    if (!istFuer(z.fuer)) z.fuer = 'ich';
    if (!istRolle(z.rolle)) z.rolle = 'buero';
    if (!Array.isArray(z.maengel)) z.maengel = beispielMaengel(heute());
    if (!Array.isArray(z.auftraege) || !z.auftraege.every((a) => istLeistung(a.leistung))) z.auftraege = beispielAuftraege(heute());
    if (!Array.isArray(z.funde)) z.funde = beispielFunde(heute());
    if (!Array.isArray(z.befragungen) || !z.stimmen?.teilnahme || !z.stimmen.urne) { z.befragungen = beispielBefragungen(heute()); z.stimmen = beispielStimmen(); }
    if (!Array.isArray(z.nachweis)) z.nachweis = [];
    if (!Array.isArray(z.ausgeblendet)) z.ausgeblendet = [];
    z.geaendert = z.geaendert.map((e) => ({ ...e, lage: e.lage ?? alleEintraege([]).find((x) => x.id === e.id)?.lage ?? '' }));
  } catch { /* ohne Speicher beginnt das Beispiel von vorn */ }
}
const sichere = () => { try { localStorage.setItem(SPEICHER, JSON.stringify(z)); } catch { /* siehe oben */ } };

const NAME = document.title.split(', ').at(-1)!;
const wo = (): string => location.hash.slice(1) || 'start';
function zeichne(ziel?: 'oben' | 'fehler'): void {
  const hier = bereich(wo(), ICH_BIN);
  setze($('kontomenue')!, html`${menue(z, ICH_BIN).map(([ziel, name]) => html`<a href="#${ziel}" ${(ziel === hier || (hier === 'start' && ziel === 'einstellungen')) && new Html('aria-current="page"')}>${name}</a>`)}`);
  setze($('schalter')!, schalter(z, ICH_BIN, wo()));
  setze($('konto')!, seite(z, ICH_BIN, wo(), fehler, heute()));
  document.title = `${fehler.length ? 'Fehler: ' : ''}${document.querySelector('#konto h1')?.textContent ?? 'Beispiel'}, ${NAME}`;
  // Stile im HTML verbietet der Server, deshalb hier.
  for (const b of document.querySelectorAll<HTMLElement>('[data-breite]')) b.style.width = `${b.dataset['breite']}%`;
  if (ziel === 'oben') { document.querySelector<HTMLElement>('#konto h1')?.focus({ preventScroll: true }); scrollTo(0, 0); }
  if (ziel === 'fehler') $('fehlerliste')?.focus();
}
const melde = (t: string) => { const m = $('meldung')!; m.textContent = t; m.classList.add('da'); clearTimeout(uhr); uhr = window.setTimeout(() => m.classList.remove('da'), 5000); };
let uhr = 0;
const gehe = (h: string) => { if (location.hash === `#${h}`) zeichne('oben'); else location.hash = h; };
const wert = (id: string) => (z.felder[id] ?? '').trim();
const leere = (...ids: string[]) => { for (const i of ids) delete z.felder[i]; };
const ohneAnlagen = (wo: string) => { z.anlagen = z.anlagen.filter((x) => !x.startsWith(`${wo}:`)); };
const zeigeFehler = (f: Fehler[]) => { fehler = f; zeichne('fehler'); };

function angaben(): Angaben {
  return { zweck: wert('zweck'), beschreibung: wert('beschreibung'), beginn: wert('beginn'), ende: wert('ende'), kosten: leseEuro(wert('kosten')) ?? 0, betrag: leseEuro(wert('betrag')) ?? 0, anlagen: angehaengt(z, 'neu') };
}
function absenden(): void {
  const a = angaben();
  const f = pruefeEingabe(a, heute());
  if (f.length) return zeigeFehler(f);
  const n = neuerAntrag(a, z.antraege, heute());
  z.antraege.push(n); leere('zweck', 'beschreibung', 'beginn', 'ende', 'kosten', 'betrag');
  z.anlagen = z.anlagen.filter((x) => !x.startsWith('neu:')); fehler = []; sichere();
  gehe(n.id); melde('Antrag eingereicht');
}

function frageAbsenden(): void {
  const f: Fehler[] = [];
  if (!THEMEN.includes(wert('thema'))) f.push({ feld: 'thema', text: 'Wählen Sie ein Thema aus.' });
  if (!wert('nachricht')) f.push({ feld: 'nachricht', text: 'Schreiben Sie Ihre Frage.' });
  if (f.length) return zeigeFehler(f);
  const n = neueAnfrage(wert('thema'), wert('nachricht'), angehaengt(z, 'frage'), z.anfragen, heute(), INHABER[z.fuer]);
  z.anfragen.push(n); leere('thema', 'nachricht'); ohneAnlagen('frage'); fehler = []; sichere(); gehe(n.id); melde('Frage gesendet');
}

const TEXTFELD: Record<string, string> = { schreiben: 'nachricht', auskunft: 'auskunft', notieren: 'notiz', festhalten: 'ergebnis' };
const GETAN: Record<string, string> = {
  schreiben: 'Nachricht gesendet', auskunft: 'Antwort gesendet', buchen: 'Termin gebucht', absagen: 'Termin abgesagt', erledigen: 'Frage abgeschlossen', notieren: 'Notiz gespeichert',
  warten: 'Sie sind im Warteraum', verlassen: 'Warteraum verlassen', hereinlassen: 'Gespräch begonnen', auflegen: 'Gespräch beendet', festhalten: 'Ergebnis gesendet',
};
function anfrageTun(was: string, termin = ''): void {
  const i = z.anfragen.findIndex((a) => a.id === wo());
  const a = z.anfragen[i];
  if (!a || !siehtAnfrage(a, kontoVon(z, ICH_BIN))) return;
  const feld = TEXTFELD[was];
  const text = feld ? wert(feld) : '';
  if (feld && !text) return zeigeFehler([{ feld, text: was === 'notieren' ? 'Schreiben Sie eine Notiz.' : 'Schreiben Sie eine Nachricht.' }]);
  if (was === 'absagen' && ICH_BIN === 'kommune' && !wert('absage')) return zeigeFehler([{ feld: 'absage', text: 'Schreiben Sie, warum der Termin ausfällt.' }]);
  const dateien = angehaengt(z, a.id);
  const drei = () => freieTermine(z.anfragen, heute(), z.zeiten);
  const s: Schritt = was === 'auskunft' ? { art: 'antworten', text, dateien, angebot: wert('mit-termin') === 'nein' ? [] : drei(), video: wert('mit-video') === 'ja' }
    : was === 'schreiben' ? { art: 'schreiben', text, dateien }
    : was === 'buchen' ? { art: 'buchen', termin, video: a.videoMoeglich && wert('ort') === 'video' }
    : was === 'absagen' ? { art: 'absagen', grund: wert('absage'), angebot: drei() }
    : { art: was, text } as Schritt;
  z.anfragen[i] = anfrageSchritt(a, ICH_BIN, s, heute());
  if (feld) leere(feld);
  if (was === 'auskunft') leere('mit-termin', 'mit-video', 'fuer');
  if (was === 'buchen' || was === 'absagen') leere('ort', 'absage');
  if (was === 'auskunft' || was === 'schreiben') ohneAnlagen(a.id);
  fehler = []; sichere(); zeichne('oben'); melde(GETAN[was]!);
}
/** Wer den Verlauf vor sich hat, hat ihn gelesen. Ein Fenster im Hintergrund zählt nicht. */
function vermerkeGelesen(): void {
  const i = z.anfragen.findIndex((a) => a.id === wo());
  const a = z.anfragen[i];
  if (!a || document.hidden || !siehtAnfrage(a, kontoVon(z, ICH_BIN)) || !ungelesen(a, ICH_BIN)) return;
  z.anfragen[i] = gelesen(a, ICH_BIN, heute()); sichere();
}

function tue(art: Aktion['art']): void {
  const i = z.antraege.findIndex((a) => a.id === wo());
  const a = z.antraege[i] as Antrag;
  const rolle = rolleImAntrag(kontoVon(z, ICH_BIN));
  if (!a || !rolle || !siehtAntrag(a, kontoVon(z, ICH_BIN))) return;
  const pflicht = (feld: string, text: string): Fehler[] => (wert(feld) ? [] : [{ feld, text }]);
  let f: Fehler[] = [];
  let akt: Aktion;
  switch (art) {
    case 'fragen': f = pflicht('frage', 'Schreiben Sie, was Sie wissen möchten.'); akt = { art, frage: wert('frage') }; break;
    case 'antworten': f = pflicht('antwort', 'Schreiben Sie eine Antwort.'); akt = { art, antwort: wert('antwort'), anlagen: angehaengt(z, a.id) }; break;
    case 'zurueckgeben': f = pflicht('hinweis', 'Schreiben Sie, was geändert werden soll.'); akt = { art, hinweis: wert('hinweis') }; break;
    case 'vorschlagen': {
      const wahl = wert('art') === 'ablehnen' ? 'ablehnen' : 'bewilligen';
      const betrag = leseEuro(wert('bewilligt')) ?? 0;
      const max = Math.min(a.betrag, hoechstens(a.kosten));
      if (wahl === 'bewilligen' && !(betrag > 0 && betrag <= max)) f.push({ feld: 'bewilligt', text: `Geben Sie einen Betrag bis ${euro(max)} an.` });
      f.push(...pflicht('begruendung', 'Begründen Sie die Entscheidung.'));
      akt = { art, vorschlag: { art: wahl, betrag, begruendung: wert('begruendung') } }; break;
    }
    case 'nachweisen': {
      const ausgaben = leseEuro(wert('ausgaben')) ?? 0;
      if (!ausgaben) f.push({ feld: 'ausgaben', text: 'Geben Sie die tatsächlichen Kosten als Betrag an.' });
      f.push(...pflicht('bericht', 'Schreiben Sie kurz, was erreicht wurde.'));
      akt = { art, nachweis: { ausgaben, bericht: wert('bericht'), belege: angehaengt(z, a.id).includes('Rechnungen und Belege') } }; break;
    }
    default: akt = { art };
  }
  if (f.length) return zeigeFehler(f);
  z.antraege[i] = schritt(a, rolle, akt, heute());
  leere('frage', 'antwort', 'hinweis', 'art', 'bewilligt', 'begruendung', 'ausgaben', 'bericht', 'fuer');
  z.anlagen = z.anlagen.filter((x) => !x.startsWith(`${a.id}:`));
  fehler = []; sichere(); zeichne('oben'); melde(z.antraege[i]!.verlauf.at(-1)!.was);
}

/* ---------- Mängel ---------- */
function mangelAbsenden(): void {
  const e = { art: wert('m-art'), ort: wert('m-ort'), text: wert('m-text'), foto: angehaengt(z, 'mangel').includes(FOTOS[0]!) };
  const f = pruefeMangel(e);
  if (f.length) return zeigeFehler(f.map((x) => ({ feld: `m-${x.feld}`, text: x.text })));
  const n = neuerMangel(e, z.maengel, heute(), INHABER[z.fuer]);
  z.maengel.push(n); leere('m-art', 'm-ort', 'm-text'); ohneAnlagen('mangel'); fehler = []; sichere(); gehe(n.id); melde('Meldung gesendet');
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
function mangelTun(was: string): void {
  const m = z.maengel.find((x) => x.id === wo());
  const schritt = Object.hasOwn(AM_MANGEL, was) ? AM_MANGEL[was] : undefined;
  if (!m || !schritt || (was !== 'mitmelden' && !siehtMeldung(m, kontoVon(z, ICH_BIN)))) return;
  const [feld, fehlt, getan] = schritt;
  const text = feld && wert(feld);
  const f: Fehler[] = was === 'freigeben' && !wert('m-frei-ort') ? [{ feld: 'm-frei-ort', text: 'Beschreiben Sie den Ort.' }] : [];
  if (feld && !text) f.push({ feld, text: fehlt });
  if (f.length) return zeigeFehler(f);
  try {
    if (was === 'zusammenlegen') z.maengel = zusammenlegen(z.maengel, m.id, text, heute());
    else {
      const h = { art: was, text, stelle: text, ort: wert('m-frei-ort'), foto: wert('m-foto') === 'ja' } as Handlung;
      const n = handle(m, ICH_BIN, INHABER[z.fuer], h, heute());
      z.maengel = z.maengel.map((x) => (x.id === m.id ? n : x));
    }
  } catch { return zeigeFehler([{ feld: feld || 'konto', text: 'Das geht gerade nicht. Kürzen Sie den Text oder laden Sie die Seite neu.' }]); }
  // Beide Seiten teilen sich den Speicher, jede leert nur ihre eigenen Felder.
  leere(...(ICH_BIN === 'kommune' ? ['fuer', ...MANGELFELDER] : ['m-nachricht'])); fehler = []; vorbelegen(); sichere(); melde(getan);
  if (was === 'weitergeben') gehe('start'); else zeichne('oben');
}

/* ---------- Anträge mit festem Ablauf ---------- */
const LFELDER = (Object.keys(LEISTUNGEN) as LeistungId[]).flatMap((l) => LEISTUNGEN[l].fragen.map((q) => feldId(l, q.id)));
const KFELDER = ['k-frage', 'k-grund', 'k-was', 'k-ort'];
const verbrauche = (zweck: string) => { z.nachweis = z.nachweis.filter((x) => x !== zweck); };
function leistungAbsenden(): void {
  const ziel = leseAntrag(wo());
  if (!ziel || z.fuer !== 'ich') return;
  const { id, rest } = ziel;
  const ein = Object.fromEntries(LEISTUNGEN[id].fragen.map((q) => [q.id, wert(feldId(id, q.id))]));
  const f = pruefe(id, ein, heute());
  if (f.length) return zeigeFehler(f.map((x) => ({ feld: feldId(id, x.feld), text: x.text })));
  if (gesperrt(id, ICH, z.auftraege, heute(), rest)) return zeichne('oben');
  if (id === 'anspruch' && !z.funde.some((x) => x.id === rest && x.stand === 'da')) return zeichne('oben');
  try {
    const n = neuerAuftrag(id, ein, angehaengt(z, `antrag-${id}`), z.auftraege, heute(), ICH, { ...(id === 'anspruch' ? { fund: rest } : {}), bestaetigt: bestaetigt(z, id) });
    z.auftraege.push(n); verbrauche(id); leere(...LFELDER.filter((x) => x.startsWith(`l-${id}-`))); ohneAnlagen(`antrag-${id}`); fehler = []; sichere(); gehe(n.id); melde('Abgeschickt');
  } catch { zeichne('oben'); melde('Das hat nicht geklappt. Laden Sie die Seite neu.'); }
}
/** Zu jedem Schritt das Pflichtfeld und was fehlt, wenn es leer ist. */
const AM_AUFTRAG: Record<Tat['art'], [string, string]> = {
  fragen: ['k-frage', 'Schreiben Sie, was Sie wissen möchten.'], ablehnen: ['k-grund', 'Begründen Sie die Ablehnung.'], antworten: ['l-antwort', 'Schreiben Sie eine Antwort.'],
  annehmen: ['', ''], zahlen: ['', ''], erledigen: ['', ''], zurueckziehen: ['', ''],
};
function auftragTun(art: string): void {
  const a = z.auftraege.find((x) => x.id === wo());
  if (!a || !Object.hasOwn(AM_AUFTRAG, art) || !siehtAuftrag(a, kontoVon(z, ICH_BIN))) return;
  const [feld, fehlt] = AM_AUFTRAG[art as Tat['art']];
  const f: Fehler[] = feld && !wert(feld) ? [{ feld, text: fehlt }] : [];
  if (art === 'annehmen' && a.leistung === 'fund') for (const [id, text] of [['k-was', 'Geben Sie eine Bezeichnung an.'], ['k-ort', 'Geben Sie den Fundort an.']] as const) if (!wert(id)) f.push({ feld: id, text });
  if (f.length) return zeigeFehler(f);
  try {
    const n = tu(a, ICH_BIN, INHABER[z.fuer], { art, text: feld && wert(feld), anlagen: angehaengt(z, a.id) } as Tat, heute());
    const funde = fundeNach(a, art as Tat['art'], z.funde, { was: wert('k-was'), ort: wert('k-ort') });
    z.funde = funde; z.auftraege = z.auftraege.map((x) => (x.id === a.id ? n : x));
    leere(...(ICH_BIN === 'kommune' ? ['fuer', ...KFELDER] : ['l-antwort'])); if (ICH_BIN === 'buerger') ohneAnlagen(a.id);
    fehler = []; vorbelegen(); sichere(); zeichne('oben'); melde(n.verlauf.at(-1)!.was);
  } catch { zeigeFehler([{ feld: feld || 'konto', text: 'Das geht gerade nicht. Kürzen Sie den Text oder laden Sie die Seite neu.' }]); }
}

/* ---------- Ausweis und Befragungen ---------- */
function ausweisTun(was: string, zweck = ''): void {
  if (ICH_BIN !== 'buerger' || z.fuer !== 'ich') return;
  const laufend = wert('ausweis');
  if (was === 'start' && istZweck(zweck)) z.felder['ausweis'] = zweck;
  else if (was === 'ja' && istZweck(laufend)) { z.nachweis = [...z.nachweis.filter((x) => x !== laufend), laufend]; leere('ausweis'); }
  else if (was === 'nein') leere('ausweis');
  else if (was === 'ab') verbrauche('anmelden');
  else return;
  sichere(); zeichne('oben');
  if (was !== 'start') melde({ ja: 'Mit dem Ausweis bestätigt', nein: 'Abgebrochen', ab: 'Abgemeldet' }[was]!); // sonst läge die Meldung auf dem nächsten Knopf
}
function stimmeAbsenden(): void {
  const b = z.befragungen.find((x) => x.id === wo());
  if (!b || ICH_BIN !== 'buerger' || z.fuer !== 'ich') return;
  if (!wert('b-wahl')) return zeigeFehler([{ feld: 'b-wahl-0', text: 'Wählen Sie eine Antwort aus.' }]);
  try { z.stimmen = stimmeAb(b, z.stimmen, ICH, Number(wert('b-wahl')), bestaetigt(z, b.id), heute()); } catch { zeichne('oben'); melde('Diese Antwort ließ sich nicht abgeben.'); return; }
  verbrauche(b.id); leere('b-wahl'); fehler = []; sichere(); zeichne('oben'); melde('Antwort gezählt'); // die Wahl bleibt nirgends stehen
}
const BFELDER = ['frage', 'text', 'folge', 'optionen', 'bis'] as const;
function befragungStarten(): void {
  if (ICH_BIN !== 'kommune' || z.rolle !== 'beteiligung') return;
  const e = Object.fromEntries(BFELDER.map((n) => [n, wert(`b-${n}`)])) as unknown as Fragebogen;
  const f = pruefeBefragung(e, heute());
  if (f.length) return zeigeFehler(f.map((x) => ({ feld: `b-${x.feld}`, text: x.text })));
  const n = neueBefragung(e, z.befragungen, heute());
  z.befragungen = [n, ...z.befragungen]; leere(...BFELDER.map((x) => `b-${x}`)); fehler = []; sichere(); gehe(n.id); melde('Befragung gestartet');
}
function befragungBeenden(): void {
  const b = z.befragungen.find((x) => x.id === wo());
  if (!b || ICH_BIN !== 'kommune' || z.rolle !== 'beteiligung') return;
  try { const n = beende(b); z.befragungen = z.befragungen.map((x) => (x === b ? n : x)); } catch { return; }
  sichere(); zeichne('oben'); melde('Befragung beendet');
}

/* ---------- Wegweiser ---------- */
const FELDER: Feld[] = ['was', 'kurz', 'unterlagen', 'gut', 'stelle', 'adresse', 'worte', 'lage'];
const seitenId = (): string => wo().slice('seite-'.length);
const eintrag = (id: string) => alleEintraege(z.geaendert).find((e) => e.id === id);

function sucheTun(): void {
  z.felder['gesucht'] = wert('suchwort').slice(0, 80);
  z.suchen = zaehle(z.suchen, z.felder['gesucht']); sichere();
  if (wo() !== 'anliegen') return gehe('anliegen');
  zeichne(); $('treffer')?.focus();
}
function terminBuchen(w: string): void {
  const [id = '', termin = ''] = w.split('|');
  const e = eintrag(id);
  if (!e?.thema) return;
  try {
    const n = neuerTermin(e.thema, e.was, termin, z.anfragen, heute(), z.zeiten, INHABER[z.fuer]);
    z.anfragen.push(n); sichere(); gehe(n.id); melde('Termin gebucht');
  } catch { zeichne('oben'); melde('Dieser Termin ist nicht mehr frei. Bitte wählen Sie einen anderen.'); }
}
const ersetze = (e: Zustand['geaendert'][number]) => { z.geaendert = [...z.geaendert.filter((x) => x.id !== e.id), e]; };
function seiteSpeichern(): void {
  const e = Object.fromEntries(FELDER.map((n) => [n, wert(`w-${n}`)])) as unknown as Entwurf;
  const f = pruefeEntwurf(e);
  if (f.length) return zeigeFehler(f.map((x) => ({ feld: `w-${x.feld}`, text: x.text })));
  const n = ausEntwurf(e, eintrag(seitenId()), alleEintraege(z.geaendert), heute());
  ersetze(n); leere('fuer', ...FELDER.map((x) => `w-${x}`)); fehler = []; sichere(); gehe('anliegen'); melde(`„${n.was}“ ist veröffentlicht`);
}
function zuordnen(form: HTMLFormElement): void {
  const wort = form.dataset['wort']!;
  const wahl = form.querySelector('select')!;
  if (!wahl.value) { wahl.focus(); melde('Bitte wählen Sie erst eine Seite aus.'); return; }
  const ziel = eintrag(wahl.value);
  if (!ziel) {
    leere(...FELDER.map((x) => `w-${x}`));
    Object.assign(z.felder, { fuer: 'seite-neu', 'w-was': wort.charAt(0).toUpperCase() + wort.slice(1), 'w-stelle': 'Bürgerbüro Musterstadt', 'w-worte': wort });
    sichere(); return gehe('seite-neu');
  }
  ersetze({ ...ziel, worte: [...ziel.worte, wort] }); sichere(); zeichne('oben'); melde(`Wer „${wort}“ sucht, findet jetzt „${ziel.was}“`);
}
function zeitenSpeichern(form: HTMLFormElement): void {
  const d = new FormData(form);
  const zeiten = { tage: d.getAll('tag').map(Number), uhr: d.getAll('uhr').map(String) };
  if (!zeiten.tage.length || !zeiten.uhr.length) return zeigeFehler([{ feld: 'tag-1', text: 'Wählen Sie mindestens einen Tag und eine Uhrzeit aus.' }]);
  z.zeiten = zeiten; fehler = []; sichere(); zeichne('oben'); melde('Zeiten gespeichert');
}

/** Angefangene Texte gehören zum Konto, in dem sie geschrieben wurden. Beim Wechseln verschwinden sie, der Zuschussantrag bleibt beim Verein liegen. */
const EIGENE: Record<Seite, string[]> = {
  buerger: ['thema', 'nachricht', 'ort', 'absage', 'antwort', 'ausgaben', 'bericht', 'suchwort', 'gesucht', 'm-art', 'm-ort', 'm-text', 'm-nachricht', 'l-antwort', 'ausweis', 'b-wahl', ...LFELDER],
  kommune: ['fuer', 'auskunft', 'mit-termin', 'mit-video', 'notiz', 'ergebnis', 'absage', 'frage', 'art', 'bewilligt', 'begruendung', 'hinweis', ...MANGELFELDER, ...KFELDER, ...BFELDER.map((x) => `b-${x}`), ...FELDER.map((x) => `w-${x}`)],
};
/** Adressen wie #als-kasse/vf-014 wechseln erst das Konto und führen dann ans Ziel. Nur im Beispiel, echte Konten brauchen eine Anmeldung. */
function wechsle(): void {
  const { als, ziel } = leseWechsel(wo(), ICH_BIN);
  if (ziel === wo()) return;
  if (als && als !== (ICH_BIN === 'buerger' ? z.fuer : z.rolle)) {
    if (ICH_BIN === 'buerger') z.fuer = als as Zustand['fuer']; else z.rolle = als as Zustand['rolle'];
    leere(...EIGENE[ICH_BIN]);
    if (ICH_BIN === 'buerger') z.nachweis = [];
    z.anlagen = z.anlagen.filter((x) => (ICH_BIN === 'buerger' ? x.startsWith('neu:') : false));
    sichere();
  }
  history.replaceState(null, '', `#${ziel}`);
}

/** Füllt Vorschläge vor, damit niemand Text erfinden muss. */
function vorbelegen(): void {
  if (ICH_BIN !== 'kommune') {
    const thema = wo().startsWith('frage-') && eintrag(wo().slice('frage-'.length))?.thema;
    if (thema) z.felder['thema'] = thema;
    const ziel = leseAntrag(wo());
    const art = ziel && vorwahl(ziel.id, ziel.rest);
    if (art) z.felder[feldId(ziel.id, 'art')] = art;
    return;
  }
  if (z.rolle === 'betreuung' && wo().startsWith('seite-') && z.felder['fuer'] !== wo()) {
    const e = eintrag(seitenId());
    leere(...FELDER.map((x) => `w-${x}`)); z.felder['fuer'] = wo();
    if (e) { const w = alsEntwurf(e); for (const n of FELDER) z.felder[`w-${n}`] = w[n]; } else z.felder['w-stelle'] = 'Bürgerbüro Musterstadt';
  }
  const q = z.rolle === 'buero' && z.anfragen.find((x) => x.id === wo() && x.status === 'offen');
  if (q && z.felder['fuer'] !== q.id) {
    leere('mit-termin', 'mit-video'); z.felder['fuer'] = q.id;
    z.felder['auskunft'] = q.nachrichten.length === 1 ? BAUSTEINE[q.thema] ?? '' : '';
  }
  const m = z.maengel.find((x) => x.id === wo() && siehtMeldung(x, kontoVon(z, ICH_BIN)));
  if (m && z.felder['fuer'] !== m.id) { leere(...MANGELFELDER); Object.assign(z.felder, { fuer: m.id, 'm-frei-ort': m.ort, 'm-frei-text': m.text }); }
  const l = z.auftraege.find((x) => x.id === wo() && x.stand === 'eingereicht' && siehtAuftrag(x, kontoVon(z, ICH_BIN)));
  if (l && z.felder['fuer'] !== l.id) {
    leere(...KFELDER); z.felder['fuer'] = l.id;
    if (l.leistung === 'fund') Object.assign(z.felder, { 'k-was': l.angaben['was'], 'k-ort': l.angaben['ort'] });
    const nach = fehlend(l, z.auftraege, z.funde, heute());
    if (nach.length) z.felder['k-frage'] = `Bitte reichen Sie noch nach: ${nach.join(', ')}.`;
  }
  const a = z.antraege.find((x) => x.id === wo());
  if (z.rolle !== 'foerderung' || a?.status !== 'eingereicht') return;
  if (z.felder['fuer'] === a.id) return;
  leere('frage', 'art', 'bewilligt', 'begruendung');
  z.felder['fuer'] = a.id;
  z.felder['bewilligt'] = (Math.min(a.betrag, hoechstens(a.kosten)) / 100).toLocaleString('de-DE', { minimumFractionDigits: 2 });
  z.felder['begruendung'] = 'Das Vorhaben kommt der Allgemeinheit zugute und erfüllt die Richtlinie.';
  const fehlt = ANLAGEN.filter((x) => !a.anlagen.includes(x));
  if (fehlt.length) z.felder['frage'] = `Bitte reichen Sie noch nach: ${fehlt.join(', ')}.`;
}

function kopiere(): void {
  const zelle = (t: string) => `"${(/^\s*[=+\-@＝＋－＠]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`;
  const nurZahlung = z.rolle === 'kasse'; // die Kämmerei bekommt auch in der Liste nicht mehr zu sehen als am Bildschirm
  const text = [['Aktenzeichen', 'Verein', ...(nurZahlung ? [] : ['Vorhaben']), 'Stand', ...(nurZahlung ? [] : ['Beantragt']), 'Bewilligt'], ...z.antraege.filter((a) => siehtAntrag(a, kontoVon(z, ICH_BIN))).map((a) => [a.id.toUpperCase(), a.verein, ...(nurZahlung ? [] : [a.zweck]), a.status, ...(nurZahlung ? [] : [euro(a.betrag)]), euro(a.vorschlag?.betrag ?? 0)])]
    .map((r) => r.map(zelle).join(';')).join('\n');
  navigator.clipboard.writeText(text).then(() => melde('Liste kopiert, in eine Tabelle einfügen'), () => melde('Kopieren ist in diesem Browser nicht erlaubt'));
}

document.addEventListener('click', (e) => {
  const offen = document.querySelector<HTMLDetailsElement>('.schalter[open]');
  if (offen && !offen.contains(e.target as Node)) offen.open = false;
  if ((e.target as Element).closest('.sprung')) { e.preventDefault(); document.querySelector<HTMLElement>('#konto h1')?.focus(); return; }
  const t = (e.target as Element).closest<HTMLElement>('[data-tun],[data-zu]');
  if (!t) return;
  if (t.dataset['zu']) { e.preventDefault(); $(t.dataset['zu'])?.focus(); return; }
  const was = t.dataset['tun']!;
  if (was === 'neustart') { z = anfang(); fehler = []; sichere(); gehe('start'); melde('Das Beispiel beginnt von vorn'); return; }
  if (was in GETAN) return anfrageTun(was, t.dataset['wert']);
  if (was.startsWith('m-')) return mangelTun(was.slice(2));
  if (was.startsWith('l-')) return auftragTun(was.slice(2));
  if (was.startsWith('a-')) return ausweisTun(was.slice(2), t.dataset['wert']);
  if (was === 'b-beenden') return befragungBeenden();
  if (was === 'termin') return terminBuchen(t.dataset['wert']!);
  if (was === 'suchezu') { leere('suchwort', 'gesucht'); sichere(); zeichne('oben'); return; }
  if (was === 'ausblenden') { z.ausgeblendet = [...z.ausgeblendet, t.dataset['wert']!]; sichere(); zeichne('oben'); melde('Vorschlag ausgeblendet'); return; }
  if (was === 'kopieren') return kopiere();
  if (was === 'anlage') {
    const w = t.dataset['wert']!;
    z.anlagen = z.anlagen.includes(w) ? z.anlagen.filter((x) => x !== w) : [...z.anlagen, w];
    sichere(); zeichne();
    [...document.querySelectorAll<HTMLElement>('[data-tun=anlage]')].find((x) => x.dataset['wert'] === w)?.focus();
    return;
  }
  if (was === 'beispiel') {
    Object.assign(z.felder, { zweck: 'Trikots für die Mädchenmannschaft', beschreibung: 'Unsere neue Mädchenmannschaft mit 22 Spielerinnen startet bald in den Ligabetrieb. Wir schaffen einen Satz Trikots und Trainingsmaterial an.', beginn: plusTage(heute(), 45), ende: plusTage(heute(), 75), kosten: '3.200,00', betrag: '1.600,00' });
    z.anlagen = [...z.anlagen.filter((x) => !x.startsWith('neu:')), 'neu:Vereinssatzung', 'neu:Kostenplan']; fehler = []; sichere(); zeichne('oben'); melde('Ausgefüllt, ein Dokument fehlt absichtlich'); return;
  }
  tue(was as Aktion['art']);
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target as HTMLFormElement;
  if (form.classList.contains('zuordnen')) return zuordnen(form);
  switch (form.id) {
    case 'frage': return frageAbsenden();
    case 'mangel': return mangelAbsenden();
    case 'leistung': return leistungAbsenden();
    case 'stimme': return stimmeAbsenden();
    case 'befragung': return befragungStarten();
    case 'suche': return sucheTun();
    case 'seite': return seiteSpeichern();
    case 'zeiten': return zeitenSpeichern(form);
    case 'antrag': return absenden();
  }
});
document.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.closest('#zeiten, .zuordnen')) return; // werden erst beim Absenden gelesen
  z.felder[t.name] = t.type === 'checkbox' ? (t.checked ? 'ja' : 'nein') : t.value; sichere();
  if (t.name === 'kosten') { const g = $('grenze'); if (g) g.textContent = grenzeText(z); }
  if (t.name === 'art') $('nur-ja')!.hidden = t.value === 'ablehnen';
});
addEventListener('hashchange', () => { wechsle(); fehler = []; vorbelegen(); vermerkeGelesen(); zeichne('oben'); });
// Sind beide Ansichten in zwei Fenstern offen, sieht jede sofort, was die andere tut.
addEventListener('storage', (e) => { if (e.key === SPEICHER) { lade(); vorbelegen(); vermerkeGelesen(); zeichne(); } });
document.addEventListener('visibilitychange', vermerkeGelesen);
document.addEventListener('keydown', (e) => {
  const offen = document.querySelector<HTMLDetailsElement>('.schalter[open]');
  if (e.key === 'Escape' && offen) { offen.open = false; offen.querySelector('summary')!.focus(); }
});

lade(); wechsle(); vorbelegen(); vermerkeGelesen(); zeichne();
