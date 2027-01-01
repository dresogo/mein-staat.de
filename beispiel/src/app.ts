// Verbindet Zustand, Adresse und Klicks. Was ein Klick bewirkt, steht in ablauf.ts.
import { beispiele, grenzeText, tagText, type Fehler } from './zuschuss.ts';
import { beispielAnfragen, type Seite } from './anfrage.ts';
import { alleEintraege, beispielSuchen } from './wegweiser.ts';
import { beispielMaengel } from './mangel.ts';
import { beispielAuftraege, beispielFunde, istLeistung } from './leistung.ts';
import { beispielBefragungen, beispielStimmen } from './befragung.ts';
import { PERSON } from './ausweis.ts';
import { EIGENE, alsListe, tue, vermerkeGelesen, vorbelegen, type Antwort, type Eingang, type Lauf } from './ablauf.ts';
import { html, Html, setze } from './html.ts';
import { standardZeiten } from './termine.ts';
import { INHABER, ROLLEN, leseWechsel, istFuer, istRolle } from './konten.ts';
import { bereich, menue, schalter, seite, type Zustand } from './seiten.ts';

const SPEICHER = 'mein-staat-beispiel-2';
const heute = () => tagText(new Date());
const $ = (id: string) => document.getElementById(id);

const ICH_BIN = $('konto')!.dataset['seite'] as Seite;
const anfang = (): Zustand => ({ anfragen: beispielAnfragen(heute()), antraege: beispiele(heute()), maengel: beispielMaengel(heute()), auftraege: beispielAuftraege(heute()), funde: beispielFunde(heute()), befragungen: beispielBefragungen(heute()), stimmen: beispielStimmen(), nachweis: [], felder: {}, anlagen: [], geaendert: [], suchen: beispielSuchen(), zeiten: standardZeiten(), fuer: 'ich', rolle: 'buero', ausgeblendet: [], inhaber: INHABER, person: PERSON });
let z: Zustand = anfang();
let fehler: Fehler[] = [];

const gueltig = (d: unknown): d is Zustand => !!d && Array.isArray((d as Zustand).antraege) && Array.isArray((d as Zustand).anfragen) && !!(d as Zustand).felder && Array.isArray((d as Zustand).anlagen);
function lade(): void {
  try {
    const s: unknown = JSON.parse(localStorage.getItem(SPEICHER) ?? 'null');
    if (gueltig(s)) z = { ...anfang(), ...s, inhaber: INHABER, person: PERSON }; // ältere Stände kennen den Wegweiser und die Konten noch nicht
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
const zeigeFehler = (f: Fehler[]) => { fehler = f; zeichne('fehler'); };
const lauf = (): Lauf => ({ z, seite: ICH_BIN, wo: wo(), heute: heute(), name: ICH_BIN === 'buerger' ? INHABER.ich : ROLLEN[z.rolle].name });
const vorbereiten = () => { vorbelegen(lauf()); if (!document.hidden && vermerkeGelesen(lauf())) sichere(); };

function handle(e: Eingang): Antwort | undefined {
  const a = tue(lauf(), e);
  if (!a) return;
  if (a.fehler) { zeigeFehler(a.fehler); return a; }
  fehler = []; if (!a.gehe) vorbelegen(lauf()); sichere();
  if (a.gehe) gehe(a.gehe); else zeichne(a.still ? undefined : 'oben');
  if (a.fokus) $(a.fokus)?.focus();
  if (a.melde) melde(a.melde);
  return a;
}

/** Adressen wie #als-kasse/vf-014 wechseln erst das Konto und führen dann ans Ziel. Nur im Beispiel, echte Konten brauchen eine Anmeldung. */
function wechsle(): void {
  const { als, ziel } = leseWechsel(wo(), ICH_BIN);
  if (ziel === wo()) return;
  if (als && als !== (ICH_BIN === 'buerger' ? z.fuer : z.rolle)) {
    if (ICH_BIN === 'buerger') z.fuer = als as Zustand['fuer']; else z.rolle = als as Zustand['rolle'];
    for (const i of EIGENE[ICH_BIN]) delete z.felder[i];
    if (ICH_BIN === 'buerger') z.nachweis = [];
    z.anlagen = z.anlagen.filter((x) => (ICH_BIN === 'buerger' ? x.startsWith('neu:') : false));
    sichere();
  }
  history.replaceState(null, '', `#${ziel}`);
}

const kopiere = () => navigator.clipboard.writeText(alsListe(z)).then(() => melde('Liste kopiert, in eine Tabelle einfügen'), () => melde('Kopieren ist in diesem Browser nicht erlaubt'));

document.addEventListener('click', (e) => {
  const offen = document.querySelector<HTMLDetailsElement>('.schalter[open]');
  if (offen && !offen.contains(e.target as Node)) offen.open = false;
  if ((e.target as Element).closest('.sprung')) { e.preventDefault(); document.querySelector<HTMLElement>('#konto h1')?.focus(); return; }
  const t = (e.target as Element).closest<HTMLElement>('[data-tun],[data-zu]');
  if (!t) return;
  if (t.dataset['zu']) { e.preventDefault(); $(t.dataset['zu'])?.focus(); return; }
  const was = t.dataset['tun']!;
  if (was === 'neustart') { z = anfang(); fehler = []; sichere(); gehe('start'); melde('Das Beispiel beginnt von vorn'); return; }
  if (was === 'kopieren') return void kopiere();
  const w = t.dataset['wert'];
  handle({ was, ...(w === undefined ? {} : { wert: w }) });
  if (was === 'anlage') [...document.querySelectorAll<HTMLElement>('[data-tun=anlage]')].find((x) => x.dataset['wert'] === w)?.focus();
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target as HTMLFormElement;
  const d = new FormData(form);
  if (form.classList.contains('zuordnen')) {
    const wahl = form.querySelector('select')!;
    const nr = wahl.id;
    handle({ formular: 'zuordnen', was: form.dataset['wort']!, wert: wahl.value });
    if (!wahl.value) $(nr)?.focus();
    return;
  }
  handle({ formular: form.id, tage: d.getAll('tag').map(String), uhr: d.getAll('uhr').map(String) });
});
document.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.closest('#zeiten, .zuordnen')) return; // werden erst beim Absenden gelesen
  z.felder[t.name] = t.type === 'checkbox' ? (t.checked ? 'ja' : 'nein') : t.value; sichere();
  if (t.name === 'kosten') { const g = $('grenze'); if (g) g.textContent = grenzeText(t.value); }
  if (t.name === 'art') $('nur-ja')!.hidden = t.value === 'ablehnen';
});
addEventListener('hashchange', () => { wechsle(); fehler = []; vorbereiten(); zeichne('oben'); });
// Sind beide Ansichten in zwei Fenstern offen, sieht jede sofort, was die andere tut.
addEventListener('storage', (e) => { if (e.key === SPEICHER) { lade(); vorbereiten(); zeichne(); } });
document.addEventListener('visibilitychange', vorbereiten);
document.addEventListener('keydown', (e) => {
  const offen = document.querySelector<HTMLDetailsElement>('.schalter[open]');
  if (e.key === 'Escape' && offen) { offen.open = false; offen.querySelector('summary')!.focus(); }
});

lade(); wechsle(); vorbereiten(); zeichne();
