// Der Browser zeigt nur an, was der Server schickt, und meldet Klicks und Eingaben. Er entscheidet nichts und speichert nichts dauerhaft.
import { Html, setze } from '../beispiel/src/html.ts';
import { grenzeText } from '../beispiel/src/zuschuss.ts';
import type { Fuer } from '../beispiel/src/konten.ts';
import type { Eingang } from '../beispiel/src/ablauf.ts';
import type { Ansicht } from './ansicht.ts';

const $ = (id: string) => document.getElementById(id);
const konto = $('konto')!;
const NAME = document.title.split(', ').at(-1)!;
let felder: Record<string, string> = {}; // angefangene Eingaben, nur bis zum Neuladen oder Abmelden
let fuer: Fuer = 'ich';
let nummer = 0; // eine späte Antwort darf keine neuere überschreiben
let handelt = false;
let getippt = false;
let benutzt = Date.now();
let zuletzt = '';
let gewarnt = '';

const wo = (): string => location.hash.slice(1) || 'start';
let uhr = 0;
const melde = (t: string) => { const m = $('meldung')!; m.textContent = t; m.classList.add('da'); clearTimeout(uhr); uhr = window.setTimeout(() => m.classList.remove('da'), 5000); };

/** `still`: niemand hat geklickt, es bleibt also alles stehen. `aktiv`: Der Mensch war zuletzt da, die Sitzung läuft weiter. */
async function frage(o: { tun?: Eingang; still?: boolean; aktiv?: boolean } = {}): Promise<boolean> {
  if (o.tun && handelt) return false; // ein Doppelklick schickt nichts zweimal ab
  const meine = ++nummer;
  if (o.tun) handelt = true;
  let r: Response;
  try {
    r = await fetch('/app', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wo: wo(), fuer, felder, sichtbar: !document.hidden, still: !!o.still && !o.aktiv, ...(o.tun ? { tun: o.tun } : {}) }) });
  } catch { if (!o.still) melde('Der Server ist gerade nicht erreichbar. Ihre Eingaben sind noch da.'); return false; } finally { if (o.tun) handelt = false; }
  if (r.status === 401) { location.replace('/'); return false; }
  if (!r.ok) { if (!o.still) melde(await r.text()); return false; }
  const a = await r.json() as Ansicht;
  if (meine !== nummer && !o.tun) return false;
  if (o.still && (getippt || (a.inhalt === zuletzt && a.warnung === gewarnt) || document.activeElement?.closest('#konto form'))) return false;

  ({ felder, fuer } = a); getippt = false;
  if (a.melde) melde(a.melde);
  if (a.kopie !== undefined) navigator.clipboard.writeText(a.kopie).then(() => melde('Liste kopiert, in eine Tabelle einfügen'), () => melde('Kopieren ist in diesem Browser nicht erlaubt'));
  if (a.gehe && a.gehe !== wo()) { location.hash = a.gehe; return true; }
  if (a.wo !== wo()) history.replaceState(null, '', `#${a.wo}`);
  setze($('kontomenue')!, new Html(a.menue)); setze($('schalter')!, new Html(a.schalter)); if (a.warnung !== gewarnt) setze($('warnung')!, new Html(gewarnt = a.warnung)); // nur bei Änderung, sonst liest der Screenreader sie jedes Mal vor
  setze(konto, new Html(a.inhalt)); zuletzt = a.inhalt;
  document.title = `${a.fehler ? 'Fehler: ' : ''}${konto.querySelector('h1')?.textContent ?? 'Start'}, ${NAME}`;
  for (const b of konto.querySelectorAll<HTMLElement>('[data-breite]')) b.style.width = `${b.dataset['breite']}%`;
  if (a.fehler) $('fehlerliste')?.focus();
  else if (a.fokus) $(a.fokus)?.focus();
  else if (!o.still && !a.still) { konto.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true }); scrollTo(0, 0); }
  return true;
}

document.addEventListener('click', async (e) => {
  benutzt = Date.now();
  const offen = document.querySelector<HTMLDetailsElement>('.schalter[open]');
  if (offen && !offen.contains(e.target as Node)) offen.open = false;
  if ((e.target as Element).closest('.sprung')) { e.preventDefault(); konto.querySelector<HTMLElement>('h1')?.focus(); return; }
  const t = (e.target as Element).closest<HTMLElement>('[data-tun],[data-zu]');
  if (!t) return;
  if (t.dataset['zu']) { e.preventDefault(); $(t.dataset['zu'])?.focus(); return; }
  const w = t.dataset['wert'];
  const was = t.dataset['tun']!;
  if (await frage({ tun: { was, ...(w === undefined ? {} : { wert: w }) } }) && was === 'anhang-weg') konto.querySelector<HTMLElement>('input[type=file]')?.focus();
});
document.addEventListener('submit', async (e) => {
  const form = e.target as HTMLFormElement;
  if (form.method === 'post') return; // Abmelden geht ohne Skript
  e.preventDefault(); benutzt = Date.now();
  if (form.classList.contains('zuordnen')) {
    const wahl = form.querySelector('select')!;
    const nr = wahl.id;
    await frage({ tun: { formular: 'zuordnen', was: form.dataset['wort']!, wert: wahl.value } });
    if (!wahl.value) $(nr)?.focus();
    return;
  }
  const d = new FormData(form);
  await frage({ tun: { formular: form.id, tage: d.getAll('tag').map(String), uhr: d.getAll('uhr').map(String) } });
});
document.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  benutzt = Date.now(); getippt = true;
  if (t.type === 'file' || t.closest('#zeiten, .zuordnen')) return; // werden erst beim Absenden gelesen
  felder[t.name] = t.type === 'checkbox' ? (t.checked ? 'ja' : 'nein') : t.value;
  if (t.name === 'kosten') { const g = $('grenze'); if (g) g.textContent = grenzeText(t.value); }
  if (t.name === 'art') $('nur-ja')!.hidden = t.value === 'ablehnen';
});
// Dateien gehen sofort zum Server und warten dort am Formular. Der Name steht im Kopf, nicht in der Adresse, die in Protokollen landen könnte.
document.addEventListener('change', async (e) => {
  const t = e.target as HTMLInputElement;
  const { platz, art } = t.dataset;
  if (t.type !== 'file' || platz === undefined || art === undefined || handelt) return;
  const dateien = [...t.files ?? []];
  const wer = fuer;
  let fehler = '';
  handelt = true; t.disabled = true; benutzt = Date.now();
  melde(dateien.length === 1 ? 'Die Datei wird geprüft' : `${dateien.length} Dateien werden geprüft`);
  for (const d of dateien) {
    if (d.size > 10 * 1024 * 1024) { fehler = `${d.name}: Die Datei ist größer als 10 MB.`; continue; }
    const kopf = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify({ platz, art, name: d.name.slice(-200), fuer: wer })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    try {
      const r = await fetch('/anhang', { method: 'POST', headers: { 'content-type': 'application/octet-stream', 'x-anhang': kopf }, body: d });
      if (r.status === 401) { location.replace('/'); return; }
      if (!r.ok) fehler = `${d.name}: ${await r.text()}`;
    } catch { fehler = `${d.name}: Die Datei ist nicht angekommen. Bitte versuchen Sie es noch einmal.`; }
  }
  handelt = false;
  await frage({ tun: { was: 'anhang-da' } });
  $(t.id)?.focus();
  melde(fehler || (dateien.length === 1 ? 'Datei angehängt' : 'Dateien angehängt'));
});
document.addEventListener('keydown', (e) => {
  const offen = document.querySelector<HTMLDetailsElement>('.schalter[open]');
  if (e.key === 'Escape' && offen) { offen.open = false; offen.querySelector('summary')!.focus(); }
});
addEventListener('hashchange', () => { benutzt = Date.now(); void frage(); });
// Alle 20 Sekunden nachsehen, ob die andere Seite etwas getan hat. Wer nichts tut, bleibt dadurch nicht länger angemeldet.
let gemeldet = Date.now();
setInterval(() => {
  if (document.hidden || handelt) return;
  const aktiv = benutzt > gemeldet;
  gemeldet = Date.now();
  void (getippt || Object.keys(felder).length ? fetch('/wach', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ still: !aktiv }) }).then((r) => { if (r.status === 401) location.replace('/'); }, () => {}) : frage({ still: true, aktiv }));
}, 20_000);
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); }); // nach dem Abmelden zeigt „Zurück“ nichts mehr
void frage();
