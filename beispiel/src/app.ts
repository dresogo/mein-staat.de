// Verbindet Zustand, Adresse und Klicks.
import {
  ANLAGEN, beispiele, euro, hoechstens, leseEuro, neuerAntrag, plusTage, pruefeEingabe, schritt, tagText,
  type Aktion, type Angaben, type Antrag, type Fehler,
} from './zuschuss.ts';
import { BAUSTEINE, THEMEN, anfrageSchritt, beispielAnfragen, freieTermine, gelesen, neueAnfrage, ungelesen, type Schritt, type Seite } from './anfrage.ts';
import { angehaengt, zuSehen, bereich, grenzeText, rolleFuer, seite, type Zustand } from './seiten.ts';

const SPEICHER = 'mein-staat-beispiel-2';
const heute = () => tagText(new Date());
const $ = (id: string) => document.getElementById(id);

const ICH_BIN = $('konto')!.dataset['seite'] as Seite;
const anfang = (): Zustand => ({ anfragen: beispielAnfragen(heute()), antraege: beispiele(heute()), felder: {}, anlagen: [] });
let z: Zustand = anfang();
let fehler: Fehler[] = [];

const gueltig = (d: unknown): d is Zustand => !!d && Array.isArray((d as Zustand).antraege) && Array.isArray((d as Zustand).anfragen) && !!(d as Zustand).felder && Array.isArray((d as Zustand).anlagen);
function lade(): void {
  try {
    const s: unknown = JSON.parse(localStorage.getItem(SPEICHER) ?? 'null');
    if (gueltig(s)) z = s;
  } catch { /* ohne Speicher beginnt das Beispiel von vorn */ }
}
const sichere = () => { try { localStorage.setItem(SPEICHER, JSON.stringify(z)); } catch { /* siehe oben */ } };

const wo = (): string => location.hash.slice(1) || 'start';
function zeichne(ziel?: 'oben' | 'fehler'): void {
  for (const a of document.querySelectorAll<HTMLAnchorElement>('#kontomenue a')) {
    if (a.hash === `#${bereich(wo())}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  $('konto')!.innerHTML = seite(z, ICH_BIN, wo(), fehler).text;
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
  const n = neueAnfrage(wert('thema'), wert('nachricht'), angehaengt(z, 'frage'), z.anfragen, heute());
  z.anfragen.push(n); leere('thema', 'nachricht'); ohneAnlagen('frage'); fehler = []; sichere(); gehe(n.id); melde('Frage gesendet');
}

const TEXTFELD: Record<string, string> = { schreiben: 'nachricht', auskunft: 'auskunft', notieren: 'notiz', festhalten: 'ergebnis' };
const GETAN: Record<string, string> = {
  schreiben: 'Nachricht gesendet', auskunft: 'Antwort gesendet', buchen: 'Termin gebucht', erledigen: 'Frage abgeschlossen', notieren: 'Notiz gespeichert',
  warten: 'Sie sind im Warteraum', verlassen: 'Warteraum verlassen', hereinlassen: 'Gespräch begonnen', auflegen: 'Gespräch beendet', festhalten: 'Ergebnis gesendet',
};
function anfrageTun(was: string, termin = ''): void {
  const i = z.anfragen.findIndex((a) => a.id === wo());
  const a = z.anfragen[i]!;
  const feld = TEXTFELD[was];
  const text = feld ? wert(feld) : '';
  if (feld && !text) return zeigeFehler([{ feld, text: was === 'notieren' ? 'Schreiben Sie eine Notiz.' : 'Schreiben Sie eine Nachricht.' }]);
  const dateien = angehaengt(z, a.id);
  const s: Schritt = was === 'auskunft' ? { art: 'antworten', text, dateien, angebot: wert('mit-termin') === 'nein' ? [] : freieTermine(z.anfragen, heute()), video: wert('mit-video') === 'ja' }
    : was === 'schreiben' ? { art: 'schreiben', text, dateien }
    : was === 'buchen' ? { art: 'buchen', termin, video: a.videoMoeglich && wert('ort') === 'video' }
    : { art: was, text } as Schritt;
  z.anfragen[i] = anfrageSchritt(a, ICH_BIN, s, heute());
  if (feld) leere(feld);
  if (was === 'auskunft') leere('mit-termin', 'mit-video', 'fuer');
  if (was === 'buchen') leere('ort');
  if (was === 'auskunft' || was === 'schreiben') ohneAnlagen(a.id);
  fehler = []; sichere(); zeichne('oben'); melde(GETAN[was]!);
}
/** Wer den Verlauf vor sich hat, hat ihn gelesen. Ein Fenster im Hintergrund zählt nicht. */
function vermerkeGelesen(): void {
  const i = z.anfragen.findIndex((a) => a.id === wo());
  const a = z.anfragen[i];
  if (!a || document.hidden || !zuSehen(a, ICH_BIN) || !ungelesen(a, ICH_BIN)) return;
  z.anfragen[i] = gelesen(a, ICH_BIN, heute()); sichere();
}

function tue(art: Aktion['art']): void {
  const i = z.antraege.findIndex((a) => a.id === wo());
  const a = z.antraege[i] as Antrag;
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
  z.antraege[i] = schritt(a, rolleFuer(a, ICH_BIN), akt, heute());
  leere('frage', 'antwort', 'hinweis', 'art', 'bewilligt', 'begruendung', 'ausgaben', 'bericht', 'fuer');
  z.anlagen = z.anlagen.filter((x) => !x.startsWith(`${a.id}:`));
  fehler = []; sichere(); zeichne('oben'); melde(z.antraege[i]!.verlauf.at(-1)!.was);
}

/** Füllt Vorschläge vor, damit niemand Text erfinden muss. */
function vorbelegen(): void {
  if (ICH_BIN !== 'kommune') return;
  const q = z.anfragen.find((x) => x.id === wo() && x.status === 'offen');
  if (q && z.felder['fuer'] !== q.id) {
    leere('mit-termin', 'mit-video'); z.felder['fuer'] = q.id;
    z.felder['auskunft'] = q.nachrichten.length === 1 ? BAUSTEINE[q.thema] ?? '' : '';
  }
  const a = z.antraege.find((x) => x.id === wo());
  if (a?.status !== 'eingereicht') return;
  if (z.felder['fuer'] === a.id) return;
  leere('frage', 'art', 'bewilligt', 'begruendung');
  z.felder['fuer'] = a.id;
  z.felder['bewilligt'] = (Math.min(a.betrag, hoechstens(a.kosten)) / 100).toLocaleString('de-DE', { minimumFractionDigits: 2 });
  z.felder['begruendung'] = 'Das Vorhaben kommt der Allgemeinheit zugute und erfüllt die Richtlinie.';
  const fehlt = ANLAGEN.filter((x) => !a.anlagen.includes(x));
  if (fehlt.length) z.felder['frage'] = `Bitte reichen Sie noch nach: ${fehlt.join(', ')}.`;
}

function kopiere(): void {
  const zelle = (t: string) => `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`;
  const text = [['Aktenzeichen', 'Verein', 'Vorhaben', 'Stand', 'Beantragt', 'Bewilligt'], ...z.antraege.map((a) => [a.id.toUpperCase(), a.verein, a.zweck, a.status, euro(a.betrag), euro(a.vorschlag?.betrag ?? 0)])]
    .map((r) => r.map(zelle).join(';')).join('\n');
  navigator.clipboard.writeText(text).then(() => melde('Liste kopiert, in eine Tabelle einfügen'), () => melde('Kopieren ist in diesem Browser nicht erlaubt'));
}

document.addEventListener('click', (e) => {
  if ((e.target as Element).closest('.sprung')) { e.preventDefault(); document.querySelector<HTMLElement>('#konto h1')?.focus(); return; }
  const t = (e.target as Element).closest<HTMLElement>('[data-tun],[data-zu]');
  if (!t) return;
  if (t.dataset['zu']) { e.preventDefault(); $(t.dataset['zu'])?.focus(); return; }
  const was = t.dataset['tun']!;
  if (was === 'neustart') { z = anfang(); fehler = []; sichere(); gehe('start'); melde('Das Beispiel beginnt von vorn'); return; }
  if (was in GETAN) return anfrageTun(was, t.dataset['wert']);
  if (was === 'kopieren') return kopiere();
  if (was === 'anlage') {
    const w = t.dataset['wert']!;
    z.anlagen = z.anlagen.includes(w) ? z.anlagen.filter((x) => x !== w) : [...z.anlagen, w];
    sichere(); zeichne();
    [...document.querySelectorAll<HTMLElement>('[data-tun=anlage]')].find((x) => x.dataset['wert'] === w)?.focus();
    return;
  }
  if (was === 'beispiel') {
    Object.assign(z.felder, { zweck: 'Trikots für die Mädchenmannschaft', beschreibung: 'Unsere neue Mädchenmannschaft mit 22 Spielerinnen startet im Frühjahr in den Ligabetrieb. Wir schaffen einen Satz Trikots und Trainingsmaterial an.', beginn: plusTage(heute(), 45), ende: plusTage(heute(), 75), kosten: '3.200,00', betrag: '1.600,00' });
    z.anlagen = [...z.anlagen.filter((x) => !x.startsWith('neu:')), 'neu:Vereinssatzung', 'neu:Kostenplan']; fehler = []; sichere(); zeichne('oben'); melde('Ausgefüllt, ein Dokument fehlt absichtlich'); return;
  }
  tue(was as Aktion['art']);
});
document.addEventListener('submit', (e) => { e.preventDefault(); if ((e.target as Element).id === 'frage') frageAbsenden(); else absenden(); });
document.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  z.felder[t.name] = t.type === 'checkbox' ? (t.checked ? 'ja' : 'nein') : t.value; sichere();
  if (t.name === 'kosten') { const g = $('grenze'); if (g) g.textContent = grenzeText(z); }
  if (t.name === 'art') $('nur-ja')!.hidden = t.value === 'ablehnen';
});
addEventListener('hashchange', () => { fehler = []; vorbelegen(); vermerkeGelesen(); zeichne('oben'); });
// Sind beide Ansichten in zwei Fenstern offen, sieht jede sofort, was die andere tut.
addEventListener('storage', (e) => { if (e.key === SPEICHER) { lade(); vorbelegen(); vermerkeGelesen(); zeichne(); } });
document.addEventListener('visibilitychange', vermerkeGelesen);

lade(); vorbelegen(); vermerkeGelesen(); zeichne();
