// Alle Ansichten. Sie lesen nur den Zustand und geben HTML zurück.
import { html, Html } from './html.ts';
import {
  ANLAGEN, NAMEN, REGEL, EIGENER_VEREIN, alsDatum, datum, euro, hoechstens, tagText, leseEuro, nachweisFrist, pruefpunkte, topf, zuViel, darf,
  type Antrag, type Fehler, type Rolle, type Status,
} from './zuschuss.ts';
import { ANTWORT_WERKTAGE, BAUSTEINE, BUERO, DATEIEN, ICH, THEMEN, antwortBis, terminText, ungelesen, type Anfrage, type Seite } from './anfrage.ts';

export interface Zustand {
  antraege: Antrag[];
  anfragen: Anfrage[];
  felder: Record<string, string>; // angefangene Eingaben, nach Feld-Id
  anlagen: string[]; // angehängte Beispieldateien als "neu:Name" oder "Aktenzeichen:Name"
}
export const DATEI: Record<Seite, string> = { buerger: 'beispiel-buerger.html', kommune: 'beispiel-kommune.html' };

const AUFGABE: Partial<Record<Status, [Rolle, string, string]>> = {
  eingereicht: ['amt', 'Antrag prüfen', 'Sachbearbeitung'], nachweis: ['amt', 'Nachweis prüfen', 'Sachbearbeitung'],
  freigabe: ['freigabe', 'Bescheid freigeben', 'Freigabe'], bewilligt: ['kasse', 'Zuschuss auszahlen', 'Kämmerei'],
};
/** In wessen Namen auf dieser Seite gehandelt wird. In der Kommune hängt das vom Stand des Antrags ab. */
export const rolleFuer = (a: Antrag, s: Seite): Rolle => (s === 'buerger' ? 'verein' : AUFGABE[a.status]?.[0] ?? 'amt');

const STATUS: Record<Status, [string, string]> = {
  eingereicht: ['In Prüfung', 'info'], rueckfrage: ['Rückfrage offen', 'warning'], freigabe: ['Wartet auf Freigabe', 'info'],
  bewilligt: ['Bewilligt', 'success'], abgelehnt: ['Abgelehnt', 'danger'], ausgezahlt: ['Ausgezahlt, Nachweis offen', 'warning'],
  nachweis: ['Nachweis in Prüfung', 'info'], abgeschlossen: ['Abgeschlossen', 'success'],
};
const zeichen = ([text, art]: [string, string]) => html`<span class="kern-badge kern-badge--${art}"><span class="kern-label">${text}</span></span>`;
const marke = (s: Status) => zeichen(STATUS[s]);
const frageMarke = (a: Anfrage): Html => zeichen(a.status === 'erledigt' ? ['Erledigt', 'success'] : a.video === 'wartet' || a.video === 'laeuft' ? ['Im Videogespräch', 'warning'] : a.angebot.length ? ['Termin wählen', 'warning'] : a.termin && a.video !== 'fertig' ? ['Termin steht', 'success'] : a.status === 'offen' ? ['Wartet auf Antwort', 'info'] : ['Beantwortet', 'success']);

const WEG = ['Antrag', 'Prüfung', 'Freigabe', 'Bescheid', 'Auszahlung', 'Nachweis'];
const STAND: Record<Status, number> = { eingereicht: 1, rueckfrage: 1, freigabe: 2, bewilligt: 4, abgelehnt: 4, ausgezahlt: 5, nachweis: 5, abgeschlossen: 6 };
function weg(a: Antrag): Html {
  const jetzt = STAND[a.status];
  const schritte = a.status === 'abgelehnt' ? WEG.slice(0, 4) : WEG;
  return html`<ol class="stationen" aria-label="Stand des Antrags">${schritte.map((w, i) =>
    html`<li class="${i < jetzt ? 'fertig' : i === jetzt ? 'jetzt' : ''}" ${i === jetzt ? new Html('aria-current="step"') : ''}><span>${w}</span><small>${i < jetzt ? 'erledigt' : i === jetzt ? 'jetzt' : 'folgt'}</small></li>`)}</ol>`;
}

const knopf = (text: string, was: string, art = 'primary') =>
  html`<button type="button" class="kern-btn kern-btn--${art}" data-tun="${was}"><span class="kern-label">${text}</span></button>`;
const link = (text: string, ziel: string, art = 'primary') =>
  html`<a class="kern-btn kern-btn--${art}" href="#${ziel}"><span class="kern-label">${text}</span></a>`;
const hinweis = (art: 'info' | 'success' | 'warning' | 'danger', titel: string, text: Html | string, id = '') =>
  html`<div class="kern-alert kern-alert--${art}" ${id && new Html(`id="${id}" tabindex="-1"`)}><div class="kern-alert__header"><span class="kern-icon kern-icon--${art}" aria-hidden="true"></span><span class="kern-title">${titel}</span></div><div class="kern-alert__body">${text instanceof Html ? text : html`<p class="kern-body">${text}</p>`}</div></div>`;

interface FeldArt { hilfe?: string; mehrzeilig?: boolean; typ?: string; modus?: string; wahl?: boolean }
function feld(z: Zustand, fehler: Fehler[], id: string, name: string, o: FeldArt = {}): Html {
  const f = fehler.find((x) => x.feld === id);
  const wert = z.felder[id] ?? '';
  const beschrieben = [o.hilfe && `${id}-hilfe`, f && `${id}-fehler`].filter(Boolean).join(' ');
  const attr = new Html(`id="${id}" name="${id}" class="kern-form-input__input${f ? ' kern-form-input__input--error' : ''}"${beschrieben ? ` aria-describedby="${beschrieben}"` : ''}${f ? ' aria-invalid="true"' : ''}`);
  return html`<div class="kern-form-input${f ? ' kern-form-input--error' : ''}">
    <label class="kern-label" for="${id}">${name}${o.wahl && html` <span class="kern-label__optional">Optional</span>`}</label>
    ${o.hilfe && html`<div class="kern-hint" id="${id}-hilfe">${o.hilfe}</div>`}
    ${o.mehrzeilig ? html`<textarea ${attr} rows="4">${wert}</textarea>` : html`<input ${attr} type="${o.typ ?? 'text'}" ${o.modus && new Html(`inputmode="${o.modus}"`)} value="${wert}" autocomplete="off">`}
    ${f && html`<p class="kern-error" id="${id}-fehler"><span class="kern-icon kern-icon--danger" aria-hidden="true"></span><span class="kern-body">${f.text}</span></p>`}
  </div>`;
}
const fehlerliste = (fehler: Fehler[]) => fehler.length > 0 && hinweis('danger', `Bitte ${fehler.length === 1 ? 'eine Angabe' : `${fehler.length} Angaben`} prüfen`,
  html`<ul class="kern-list kern-list--bullet">${fehler.map((f) => html`<li><a class="kern-link" href="#${f.feld}" data-zu="${f.feld}">${f.text}</a></li>`)}</ul>`, 'fehlerliste');

const paar = (k: string, w: string | Html) => html`<div class="kern-description-list-item"><dt class="kern-description-list-item__key">${k}</dt><dd class="kern-description-list-item__value">${w}</dd></div>`;

interface Zeile { id: string; titel: string; klein: string; mitte: Html | string; rechts: string }
const tabelle = (zeilen: Zeile[], mitte = 'Stand', rechts = 'Letzte Änderung', zahl = false): Html => html`<table class="kern-table liste"><thead class="kern-table__head"><tr class="kern-table__row">
    <th class="kern-table__header" scope="col">Vorgang</th><th class="kern-table__header" scope="col">${mitte}</th><th class="kern-table__header${zahl && ' kern-table__header--numeric'}" scope="col">${rechts}</th></tr></thead>
    <tbody class="kern-table__body">${zeilen.map((x) => html`<tr class="kern-table__row"><td class="kern-table__cell"><a class="kern-link" href="#${x.id}">${x.titel}</a><small>${x.klein}</small></td>
      <td class="kern-table__cell">${x.mitte}</td><td class="kern-table__cell${zahl && ' kern-table__cell--numeric'}">${x.rechts}</td></tr>`)}</tbody></table>`;
const gruppe = (titel: string, zeilen: Zeile[], leer: string, ...spalten: [string?, string?, boolean?]) =>
  html`<section><h2 class="kern-heading-medium">${titel}</h2>${zeilen.length ? tabelle(zeilen, ...spalten) : html`<p class="kern-body">${leer}</p>`}</section>`;
const kurz = (t: string) => alsDatum(t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
const alsZeile = (s: Seite) => (v: Antrag | Anfrage): Zeile => ('thema' in v
  ? { id: v.id, titel: v.thema, klein: s === 'buerger' ? 'Frage ans Bürgerbüro' : v.wer, mitte: frageMarke(v), rechts: kurz(v.nachrichten.at(-1)!.am) }
  : { id: v.id, titel: v.zweck, klein: s === 'buerger' ? 'Zuschuss für Ihren Verein' : v.verein, mitte: marke(v.status), rechts: kurz(v.verlauf.at(-1)!.am) });
const neueste = (v: (Antrag | Anfrage)[]) => { const am = (x: Antrag | Anfrage) => ('thema' in x ? x.nachrichten : x.verlauf).at(-1)!.am; return [...v].sort((a, b) => am(b).localeCompare(am(a))); };

const kopf = (titel: string, text: string | Html, rechts?: Html) =>
  html`<div class="titel"><div><h1 class="kern-heading-large" tabindex="-1">${titel}</h1><p class="kern-body">${text}</p></div>${rechts}</div>`;

/* ---------- Bürger ---------- */
const meineVorgaenge = (z: Zustand) => neueste([...z.anfragen.filter((a) => a.wer === ICH), ...z.antraege.filter((a) => a.verein === EIGENER_VEREIN)]);
function buergerStart(z: Zustand): Html {
  const alle = meineVorgaenge(z);
  const tun = alle.flatMap((v): [string, string, string][] => {
    if ('thema' in v) {
      if (v.angebot.length) return [[v.id, `${v.thema}: Termin wählen`, `Das Bürgerbüro hat geantwortet und bietet ${v.angebot.length} Termine an.`]];
      return ungelesen(v, 'buerger') ? [[v.id, `${v.thema}: Antwort lesen`, 'Das Bürgerbüro hat Ihnen geschrieben.']] : [];
    }
    if (v.status === 'rueckfrage') return [[v.id, `${v.zweck}: Frage beantworten`, 'Das Amt braucht noch eine Angabe.']];
    return v.status === 'ausgezahlt' ? [[v.id, `${v.zweck}: Nachweis einreichen`, `Frist ${datum(nachweisFrist(v))}`]] : [];
  });
  const termine = z.anfragen.filter((a) => a.wer === ICH && a.termin && a.video !== 'fertig' && a.status !== 'erledigt');
  return html`${kopf(`Guten Tag, ${ICH}`, 'Hier steht alles, was Sie gerade mit Musterstadt klären.')}
    <div class="spalten"><div>
      <section><h2 class="kern-heading-medium">Für Sie zu tun</h2>${tun.length
        ? html`<ul class="zutun">${tun.map(([id, titel, text]) => html`<li><a class="kern-link" href="#${id}">${titel}</a><small>${text}</small></li>`)}</ul>`
        : html`<p class="kern-body">Gerade nichts. Sie sehen hier, sobald das Amt etwas von Ihnen braucht.</p>`}</section>
      ${termine.length > 0 && html`<section><h2 class="kern-heading-medium">Ihre Termine</h2><ul class="zutun">${termine.map((a) => html`<li><b>${terminText(a.termin!)}</b><small>${a.video ? 'Videogespräch' : BUERO}, <a class="kern-link" href="#${a.id}">${a.thema}</a></small></li>`)}</ul></section>`}
      ${gruppe('Meine Vorgänge', alle.map(alsZeile('buerger')), 'Sie haben noch keinen Vorgang.')}
    </div><aside class="feld-blau">
      <h2 class="kern-heading-medium">Neues Anliegen</h2><p>Stellen Sie eine Frage oder bitten Sie um einen Termin. Die Antwort kommt hier an.</p>
      ${link('Frage stellen', 'frage')}<p><a href="#anliegen">Alle Anliegen ansehen</a></p>
    </aside></div>`;
}

// Für diese Anliegen gibt es amtliche Dienste. Sie werden verlinkt, nicht nachgebaut.
const WEGWEISER: [string, string, string, string][] = [
  ['Umziehen und ummelden', 'In vielen Orten geht das online, sonst im Bürgerbüro.', 'wohnsitzanmeldung.gov.de', 'https://wohnsitzanmeldung.gov.de/'],
  ['Ausweis oder Pass', 'Den Antrag stellen Sie persönlich. Hier steht, was Sie mitbringen.', 'personalausweisportal.de', 'https://www.personalausweisportal.de/'],
  ['Führungszeugnis', 'Mit Online-Ausweis direkt beim Bundesamt für Justiz, sonst im Bürgerbüro.', 'fuehrungszeugnis.bund.de', 'https://www.fuehrungszeugnis.bund.de/'],
  ['Auto an- oder abmelden', 'Zuständig ist die Zulassungsstelle, vieles geht online.', 'bmv.de/i-kfz', 'https://www.bmv.de/i-kfz'],
];
function anliegen(z: Zustand): Html {
  const angefangen = z.felder['zweck'] || z.felder['kosten'];
  return html`${kopf('Anliegen', 'Womit können wir helfen?')}
    <section><h2 class="kern-heading-medium">Direkt bei Musterstadt</h2><ul class="auswahl">
      <li><div><b>Frage oder Termin</b><p>Schreiben Sie dem Bürgerbüro. Es antwortet am Vorgang und bietet Termine an.</p></div>${link('Frage stellen', 'frage')}</li>
      <li><div><b>Zuschuss für einen Verein</b><p>Bis ${euro(REGEL.hoechstbetrag).replace(',00', '')}, höchstens ${REGEL.anteil} % der Kosten. Antrag ${REGEL.vorlaufWochen} Wochen vor Beginn.</p></div>${link(angefangen ? 'Antrag fortsetzen' : 'Zuschuss beantragen', 'zuschuss', 'secondary')}</li></ul></section>
    <section><h2 class="kern-heading-medium">Bei anderen Stellen</h2><p class="kern-body">Diese Links führen zu echten Seiten des Bundes.</p><ul class="auswahl">
      ${WEGWEISER.map(([was, text, wo, adresse]) => html`<li><div><b>${was}</b><p>${text}</p></div><a class="kern-link" href="${adresse}" rel="noreferrer">${wo}</a></li>`)}</ul></section>`;
}
function frageNeu(z: Zustand, f: Fehler[]): Html {
  const falsch = f.some((x) => x.feld === 'thema');
  return html`<p><a class="kern-link" href="#anliegen">Zurück zu den Anliegen</a></p>${kopf('Frage ans Bürgerbüro', 'Einen Termin bekommen Sie mit der Antwort angeboten, wenn einer nötig ist.')}${fehlerliste(f)}
    <form id="frage" novalidate class="formular"><div class="kern-form-input${falsch && ' kern-form-input--error'}"><label class="kern-label" for="thema">Thema</label>
      ${falsch && html`<p class="kern-error" id="thema-fehler"><span class="kern-icon kern-icon--danger" aria-hidden="true"></span><span class="kern-body">Wählen Sie ein Thema aus.</span></p>`}
      <div class="kern-form-input__select-wrapper"><select class="kern-form-input__select" id="thema" name="thema" ${falsch && new Html('aria-invalid="true" aria-describedby="thema-fehler"')}><option value="">Bitte wählen</option>${THEMEN.map((t) => html`<option ${z.felder['thema'] === t && 'selected'}>${t}</option>`)}</select></div></div>
      ${feld(z, f, 'nachricht', 'Ihre Frage', { mehrzeilig: true, hilfe: 'Bitte keine echten Daten eingeben, das hier ist ein Beispiel.' })}
      ${anhaenge(z, 'frage', 'buerger')}
      <button type="submit" class="kern-btn kern-btn--primary"><span class="kern-label">Frage absenden</span></button></form>`;
}

export function grenzeText(z: Zustand): string {
  const k = leseEuro(z.felder['kosten'] ?? '');
  return k ? `Bei Kosten von ${euro(k)} sind höchstens ${euro(hoechstens(k))} möglich.` : `Möglich sind ${REGEL.anteil} % der Kosten, höchstens ${euro(REGEL.hoechstbetrag)}.`;
}
export const angehaengt = (z: Zustand, wo: string): string[] =>
  z.anlagen.filter((x) => x.startsWith(`${wo}:`)).map((x) => x.slice(wo.length + 1));
function unterlagen(z: Zustand, wo: string, liste: string[]): Html {
  const dabei = angehaengt(z, wo);
  return html`<ul class="unterlagen">${liste.map((x) => html`<li><span><b>${x}</b><small>${dabei.includes(x) ? 'Beispieldatei.pdf angehängt' : 'noch nicht angehängt'}</small></span>
    <button type="button" class="kern-btn kern-btn--secondary kern-btn--small" data-tun="anlage" data-wert="${wo}:${x}" aria-label="${dabei.includes(x) ? 'Entfernen' : 'Beispieldatei anhängen'}: ${x}"><span class="kern-label">${dabei.includes(x) ? 'Entfernen' : 'Beispieldatei anhängen'}</span></button></li>`)}</ul>`;
}
function vereinNeu(z: Zustand, f: Fehler[]): Html {
  return html`<p><a class="kern-link" href="#anliegen">Zurück zu den Anliegen</a></p>
    ${kopf('Zuschuss beantragen', `Für den ${EIGENER_VEREIN} Ihre Eingaben bleiben erhalten, bis Sie den Antrag absenden.`, knopf('Mit Beispiel ausfüllen', 'beispiel', 'secondary'))}
    ${fehlerliste(f)}
    <form id="antrag" novalidate class="formular">
      <fieldset class="kern-fieldset"><legend class="kern-label kern-label--large">Vorhaben</legend><div class="kern-fieldset__body">
        ${feld(z, f, 'zweck', 'Wofür brauchen Sie den Zuschuss?', { hilfe: 'Eine kurze Überschrift genügt.' })}
        ${feld(z, f, 'beschreibung', 'Was haben Sie vor?', { mehrzeilig: true, hilfe: 'Wer hat etwas davon, und was wird angeschafft oder veranstaltet?' })}
        <div class="nebeneinander">${feld(z, f, 'beginn', 'Beginn', { typ: 'date' })}${feld(z, f, 'ende', 'Ende', { typ: 'date' })}</div></div></fieldset>
      <fieldset class="kern-fieldset"><legend class="kern-label kern-label--large">Geld</legend><div class="kern-fieldset__body">
        <div class="nebeneinander">${feld(z, f, 'kosten', 'Gesamtkosten in Euro', { modus: 'decimal' })}${feld(z, f, 'betrag', 'Gewünschter Zuschuss in Euro', { modus: 'decimal' })}</div>
        <p class="kern-body" id="grenze" aria-live="polite">${grenzeText(z)}</p></div></fieldset>
      <fieldset class="kern-fieldset"><legend class="kern-label kern-label--large">Unterlagen</legend><div class="kern-fieldset__body">
        <p class="kern-body">Hier hängen Sie nur Beispieldateien an. Fehlt etwas, fragt das Amt nach.</p>${unterlagen(z, 'neu', ANLAGEN)}</div></fieldset>
      <button type="submit" class="kern-btn kern-btn--primary"><span class="kern-label">Antrag absenden</span></button>
    </form>`;
}

/* ---------- Vorgang ---------- */
function bescheid(a: Antrag): Html {
  const ja = a.status !== 'abgelehnt' && a.vorschlag?.art === 'bewilligen';
  return html`<article class="bescheid" aria-label="Bescheid"><p class="stempel">Beispiel, kein gültiger Bescheid</p>
    <p>Stadt Musterstadt<br>Vereinsförderung</p><p>An ${a.verein}<br>${a.kontakt}</p>
    <p class="rechts">${a.bescheidAm ? datum(a.bescheidAm) : 'Entwurf'}<br>Aktenzeichen ${a.id.toUpperCase()}</p>
    <h3>${ja ? 'Bewilligung' : 'Ablehnung'} Ihres Antrags „${a.zweck}“</h3>
    ${ja ? html`<p>Sie erhalten einen Zuschuss von <b>${euro(a.vorschlag!.betrag)}</b> für das genannte Vorhaben.</p>` : html`<p>Ihrem Antrag auf einen Zuschuss von ${euro(a.betrag)} können wir nicht entsprechen.</p>`}
    <p>Begründung: ${a.vorschlag?.begruendung}</p>
    ${ja && html`<p>Bitte weisen Sie die Verwendung bis zum <b>${datum(nachweisFrist(a))}</b> nach. Fallen die Kosten niedriger aus, sinkt der Zuschuss entsprechend.</p>`}
    <p class="neben">Vorbereitet von ${a.vorschlag?.von}${a.bescheidAm && `, freigegeben von ${NAMEN.freigabe}`}. Im echten Betrieb steht hier die Rechtsbehelfsbelehrung.</p></article>`;
}

function aufgabe(z: Zustand, a: Antrag, r: Rolle, f: Fehler[]): Html {
  const box = (titel: string, inhalt: Html) => html`<section class="aufgabe"><h2 class="kern-heading-medium">${titel}</h2>${inhalt}</section>`;
  if (darf(a, r, 'antworten')) return box('Rückfrage beantworten', html`<blockquote>${a.rueckfragen.at(-1)!.frage}</blockquote>${fehlerliste(f)}
    ${feld(z, f, 'antwort', 'Ihre Antwort', { mehrzeilig: true })}${ANLAGEN.some((x) => !a.anlagen.includes(x)) && html`<p class="kern-body"><b>Fehlende Unterlagen</b></p>${unterlagen(z, a.id, ANLAGEN.filter((x) => !a.anlagen.includes(x)))}`}
    <div class="knoepfe">${knopf('Antwort senden', 'antworten')}</div>`);
  if (darf(a, r, 'nachweisen')) return box('Verwendungsnachweis einreichen', html`<p class="kern-body">Frist: ${datum(nachweisFrist(a))}. Geplant waren Kosten von ${euro(a.kosten)}.</p>${fehlerliste(f)}
    ${feld(z, f, 'ausgaben', 'Tatsächliche Kosten in Euro', { modus: 'decimal' })}${feld(z, f, 'bericht', 'Was wurde erreicht?', { mehrzeilig: true, hilfe: 'Zwei bis drei Sätze genügen.' })}
    ${unterlagen(z, a.id, ['Rechnungen und Belege'])}<div class="knoepfe">${knopf('Nachweis einreichen', 'nachweisen')}</div>`);
  if (darf(a, r, 'vorschlagen')) {
    const art = z.felder['art'] ?? 'bewilligen';
    const punkte = pruefpunkte(a);
    return html`${box('Automatische Vorprüfung', html`<ul class="punkte">${punkte.map((p) => html`<li><span class="kern-icon kern-icon--${p.ok ? 'success' : 'warning'}" role="img" aria-label="${p.ok ? 'In Ordnung' : 'Bitte prüfen'}"></span><span>${p.text}</span></li>`)}</ul><p class="neben">Die Entscheidung trifft immer ein Mensch.</p>`)}
      ${a.zurueck && hinweis('warning', 'Zurück von der Freigabe', a.zurueck)}
      ${box('Entscheidung vorschlagen', html`${fehlerliste(f)}<fieldset class="kern-fieldset"><legend class="kern-label">Vorschlag</legend><div class="kern-fieldset__body">
        ${[['bewilligen', 'Bewilligen'], ['ablehnen', 'Ablehnen']].map(([w, t]) => html`<div class="kern-form-check"><input class="kern-form-check__radio" type="radio" name="art" id="art-${w}" value="${w}" ${art === w && new Html('checked')}><label class="kern-label" for="art-${w}">${t}</label></div>`)}</div></fieldset>
        <div id="nur-ja" ${art === 'ablehnen' && new Html('hidden')}>${feld(z, f, 'bewilligt', 'Zuschuss in Euro', { modus: 'decimal', hilfe: `Beantragt ${euro(a.betrag)}, möglich ${euro(hoechstens(a.kosten))}` })}</div>
        ${feld(z, f, 'begruendung', 'Begründung für den Bescheid', { mehrzeilig: true })}<div class="knoepfe">${knopf('Zur Freigabe geben', 'vorschlagen')}</div>`)}
      <details class="aufgabe" ${(f.some((x) => x.feld === 'frage') || !!z.felder['frage'] || punkte.some((p) => !p.ok)) && new Html('open')}><summary class="kern-title">Rückfrage an den Verein stellen</summary>
        ${feld(z, f, 'frage', 'Ihre Frage', { mehrzeilig: true })}<div class="knoepfe">${knopf('Rückfrage senden', 'fragen', 'secondary')}</div></details>`;
  }
  if (darf(a, r, 'freigeben')) return box('Bescheid freigeben', html`<p class="kern-body">Vorbereitet von ${a.vorschlag!.von}. Erst mit Ihrer Freigabe geht der Bescheid an den Verein.</p>${bescheid(a)}${fehlerliste(f)}
    <div class="knoepfe">${knopf('Freigeben und zustellen', 'freigeben')}</div>
    <details ${!!f.length && new Html('open')}><summary class="kern-title">Nicht einverstanden?</summary>${feld(z, f, 'hinweis', 'Hinweis an die Sachbearbeitung', { mehrzeilig: true })}<div class="knoepfe">${knopf('Zurückgeben', 'zurueckgeben', 'secondary')}</div></details>`);
  if (darf(a, r, 'auszahlen')) return box('Zuschuss auszahlen', html`<p class="kern-body">Der Bescheid ist zugestellt. Im echten Betrieb geht die Zahlung an das Kassenprogramm der Stadt.</p><p class="zahl">${euro(a.vorschlag!.betrag)}</p><div class="knoepfe">${knopf('Als ausgezahlt vermerken', 'auszahlen')}</div>`);
  if (darf(a, r, 'abschliessen')) {
    const z_ = zuViel(a);
    return box('Nachweis prüfen', html`<dl class="kern-description-list">${paar('Geplante Kosten', euro(a.kosten))}${paar('Tatsächliche Kosten', euro(a.nachweis!.ausgaben))}${paar('Bericht', a.nachweis!.bericht)}${paar('Belege', a.nachweis!.belege ? 'liegen vor' : 'fehlen')}</dl>
      ${z_ > 0 ? hinweis('warning', `${euro(z_)} zu viel gezahlt`, `Die Kosten waren niedriger als geplant. Der Zuschuss sinkt auf ${euro(a.vorschlag!.betrag - z_)}.`) : html`<p class="kern-body">Der Zuschuss bleibt innerhalb der Richtlinie.</p>`}
      <div class="knoepfe">${knopf(z_ > 0 ? 'Abschließen und zurückfordern' : 'Nachweis anerkennen', 'abschliessen')}</div>`);
  }
  return html``;
}

const NAECHSTE: Partial<Record<Status, [Seite, string]>> = {
  eingereicht: ['kommune', 'Musterstadt prüft den Antrag.'], rueckfrage: ['buerger', 'Der Verein beantwortet die Rückfrage.'],
  freigabe: ['kommune', 'Eine zweite Person in Musterstadt gibt den Bescheid frei.'], bewilligt: ['kommune', 'Die Kämmerei zahlt den Zuschuss aus.'],
  ausgezahlt: ['buerger', 'Der Verein reicht den Verwendungsnachweis ein.'], nachweis: ['kommune', 'Musterstadt prüft den Nachweis.'],
};
const wechsel = (s: Seite, id: string, text: string, eigener: boolean) => html`<div class="weiter"><p><b>So geht es weiter:</b> ${text}</p>${eigener && html`<a class="kern-btn kern-btn--secondary" href="${DATEI[s]}#${id}"><span class="kern-label">${s === 'kommune' ? 'Als Musterstadt ansehen' : `Als ${ICH} ansehen`}</span></a>`}</div>`;

function vorgang(z: Zustand, a: Antrag, s: Seite, f: Fehler[]): Html {
  const n = NAECHSTE[a.status];
  const r = rolleFuer(a, s);
  const dran = n?.[0] === s;
  return html`<p><a class="kern-link" href="#vorgaenge">Zurück zu den Vorgängen</a></p>
    ${kopf(a.zweck, html`${a.verein}, Aktenzeichen ${a.id.toUpperCase()}`, marke(a.status))}${weg(a)}
    <div class="spalten"><div>
      ${n && !dran && wechsel(n[0], a.id, n[1], a.verein === EIGENER_VEREIN)}
      ${dran && s === 'kommune' && html`<p class="kern-body">Diesen Schritt übernimmt ${NAMEN[r]}, ${AUFGABE[a.status]![2]}.${a.status === 'freigabe' && ' Im echten Betrieb meldet sich dafür eine zweite Person mit eigenem Konto an.'}</p>`}
      ${a.status === 'abgeschlossen' && hinweis('success', 'Vorgang abgeschlossen', a.rueckzahlung ? `${euro(a.rueckzahlung)} werden zurückgefordert.` : 'Der Nachweis ist anerkannt.')}
      ${aufgabe(z, a, r, f)}
      ${a.bescheidAm && html`<section><h2 class="kern-heading-medium">Bescheid</h2>${bescheid(a)}</section>`}
      <section><h2 class="kern-heading-medium">Antrag</h2><p class="kern-body">${a.beschreibung}</p>
        <dl class="kern-description-list">${paar('Zeitraum', `${datum(a.beginn)} bis ${datum(a.ende)}`)}${paar('Gesamtkosten', euro(a.kosten))}${paar('Beantragt', euro(a.betrag))}${paar('Unterlagen', a.anlagen.join(', ') || 'keine')}</dl></section>
    </div><aside><h2 class="kern-heading-small">Verlauf</h2><ol class="verlauf">${[...a.verlauf].reverse().map((e) => html`<li><b>${e.was}</b><small>${e.wer}, ${kurz(e.am)}</small></li>`)}</ol>
      ${a.rueckfragen.map((q) => html`<div class="frage"><h3 class="kern-title">Rückfrage</h3><p>${q.frage}</p>${q.antwort && html`<p><b>Antwort:</b> ${q.antwort}</p>`}</div>`)}</aside></div>`;
}

/** Prüft bei jedem Aufruf neu, ob eine Seite diesen Vorgang sehen darf. */
export const zuSehen = (a: Anfrage, s: Seite): boolean => s === 'kommune' || a.wer === ICH;

const anhaenge = (z: Zustand, wo: string, s: Seite) => html`<details class="anhaenge" id="anhaenge-${wo}" ${angehaengt(z, wo).length > 0 && new Html('open')}><summary>Datei anhängen</summary>
  <p class="neben">Im Beispiel gibt es nur vorbereitete Dateien. Echte Dateien nimmt die Seite nicht an.</p>${unterlagen(z, wo, DATEIEN[s])}</details>`;
const haken = (z: Zustand, id: string, text: string, an: boolean) =>
  html`<div class="kern-form-check"><input class="kern-form-check__checkbox" type="checkbox" id="${id}" name="${id}" ${(z.felder[id] ? z.felder[id] === 'ja' : an) && new Html('checked')}><label class="kern-label" for="${id}">${text}</label></div>`;

function videogespraech(z: Zustand, a: Anfrage, s: Seite, f: Fehler[]): Html {
  const buerger = s === 'buerger';
  const eigener = a.wer === ICH;
  const box = (titel: string, inhalt: Html) => html`<section class="aufgabe"><h2 class="kern-heading-medium">${titel}</h2>${inhalt}</section>`;
  const kachel = (name: string, klein: string, eigene = false) =>
    html`<li class="${eigene && 'ich'}"><span class="kopfbild" aria-hidden="true">${name.split(' ').map((w) => w[0]).join('')}</span><b>${name}</b><span>${klein}</span></li>`;
  switch (a.video) {
    case 'geplant': return buerger
      ? box('Videogespräch', html`<p class="kern-body">Sie brauchen nur diesen Browser. Es wird nichts aufgezeichnet. Im Beispiel können Sie schon jetzt hinein, Kamera und Mikrofon bleiben aus.</p><div class="knoepfe">${knopf('Warteraum betreten', 'warten')}</div>`)
      : wechsel('buerger', a.id, `${a.wer} betritt zum Termin den Warteraum. Danach lassen Sie ${a.wer} herein.`, eigener);
    case 'wartet': return buerger
      ? html`${box('Sie sind im Warteraum', html`<p class="kern-body">Das Bürgerbüro sieht, dass Sie da sind, und lässt Sie herein.</p><div class="knoepfe">${knopf('Warteraum verlassen', 'verlassen', 'secondary')}</div>`)}${wechsel('kommune', a.id, 'Das Bürgerbüro lässt Sie herein.', true)}`
      : box(`${a.wer} wartet`, html`<p class="kern-body">Ohne Ihr Zutun kommt niemand ins Gespräch. Wer hier wartet, hat sich mit dem eigenen Konto angemeldet.</p><div class="knoepfe">${knopf('Hereinlassen', 'hereinlassen')}</div>`);
    case 'laeuft': return html`<section class="gespraech" aria-labelledby="gespraech"><h2 class="kern-heading-medium" id="gespraech">Gespräch läuft</h2>
      <ul>${kachel(buerger ? NAMEN.amt : a.wer, buerger ? BUERO : 'per Video zugeschaltet')}${kachel(buerger ? a.wer : NAMEN.amt, 'Sie', true)}</ul>
      <p>Nachgestellt: Kamera und Mikrofon sind aus, es wird nichts übertragen.</p><div class="knoepfe">${knopf('Gespräch beenden', 'auflegen')}</div></section>
      ${wechsel(buerger ? 'kommune' : 'buerger', a.id, 'So sieht die andere Seite das Gespräch.', eigener)}`;
    case 'beendet': return buerger
      ? wechsel('kommune', a.id, 'Das Bürgerbüro schreibt auf, was Sie besprochen haben. Sie bekommen es als Nachricht.', true)
      : box('Ergebnis festhalten', html`${fehlerliste(f)}${feld(z, f, 'ergebnis', 'Was wurde besprochen?', { mehrzeilig: true, hilfe: `${a.wer} bekommt den Text als Nachricht.` })}<div class="knoepfe">${knopf('Ergebnis senden', 'festhalten')}</div>`);
    default: return html``;
  }
}

function anfrage(z: Zustand, a: Anfrage, s: Seite, f: Fehler[]): Html {
  const box = (titel: string, inhalt: Html) => html`<section class="aufgabe"><h2 class="kern-heading-medium">${titel}</h2>${inhalt}</section>`;
  const wer = (von: Seite) => (von === 'kommune' ? BUERO : a.wer);
  const buerger = s === 'buerger';
  const bis = antwortBis(a);
  const spaet = !!bis && bis < tagText(new Date());
  const fehlerIn = (...felder: string[]) => fehlerliste(f.filter((x) => felder.includes(x.feld)));
  const belegt = a.video === 'wartet' || a.video === 'laeuft' || a.video === 'beendet';
  return html`<p><a class="kern-link" href="#vorgaenge">Zurück zu den Vorgängen</a></p>
    ${kopf(a.thema, html`${buerger ? 'Frage ans Bürgerbüro' : `Frage von ${a.wer}`}, Aktenzeichen ${a.id.toUpperCase()}`, frageMarke(a))}
    <div class="schmal">
      ${a.termin && hinweis('success', terminText(a.termin), a.video === 'fertig' ? 'Das Videogespräch ist beendet. Das Ergebnis steht unten bei den Nachrichten.' : a.video ? (buerger ? 'Videogespräch mit dem Bürgerbüro. Der Zugang steht nur hier im Vorgang.' : `Videogespräch mit ${a.wer}`) : buerger ? `${BUERO}. Der Termin steht auch in Ihrer Übersicht.` : `Termin von ${a.wer}`)}
      ${a.status !== 'erledigt' && videogespraech(z, a, s, f)}
      <section><h2 class="kern-heading-medium">Nachrichten</h2><ol class="nachrichten">${a.nachrichten.map((n) => html`<li class="${n.von === s && 'eigene'}"><p>${n.text}</p>
        ${n.dateien.length > 0 && html`<ul class="dateien" aria-label="Anhänge">${n.dateien.map((d) => html`<li>${d}</li>`)}</ul>`}
        <small>${n.von === s && buerger ? 'Sie' : wer(n.von)}, ${kurz(n.am)}${n.von === s && (n.gelesen ? `, gelesen am ${kurz(n.gelesen)}` : ', noch nicht gelesen')}</small></li>`)}</ol></section>
      ${bis && (spaet ? hinweis('warning', buerger ? 'Die Antwort dauert länger als geplant' : 'Antwort ist überfällig', `Vorgesehen war sie bis ${datum(bis)}.`)
        : html`<p class="kern-body"><b>${buerger ? 'Antwort voraussichtlich bis' : 'Zu beantworten bis'} ${datum(bis)}.</b> Vorgesehen sind ${ANTWORT_WERKTAGE} Werktage.</p>`)}
      ${buerger && a.angebot.length > 0 && box('Termin wählen', html`${a.videoMoeglich && html`<fieldset class="kern-fieldset"><legend class="kern-label">Wie möchten Sie sprechen?</legend><div class="kern-fieldset__body">
        ${[['buero', 'Im Bürgerbüro'], ['video', 'Per Video']].map(([w, t]) => html`<div class="kern-form-check"><input class="kern-form-check__radio" type="radio" name="ort" id="ort-${w}" value="${w}" ${(z.felder['ort'] ?? 'buero') === w && new Html('checked')}><label class="kern-label" for="ort-${w}">${t}</label></div>`)}</div></fieldset>`}
        <ul class="termine">${a.angebot.map((t) => html`<li><button type="button" class="kern-btn kern-btn--secondary" data-tun="buchen" data-wert="${t}"><span class="kern-label">${terminText(t)}</span></button></li>`)}</ul><p class="neben">Sie brauchen keinen Termin? Dann schließen Sie die Frage unten ab.</p>`)}
      ${buerger && a.status === 'offen' && !belegt && wechsel('kommune', a.id, 'Das Bürgerbüro liest Ihre Frage und antwortet hier.', true)}
      ${buerger && a.status !== 'erledigt' && html`<section>${fehlerIn('nachricht')}${feld(z, f, 'nachricht', 'Weitere Nachricht schreiben', { mehrzeilig: true })}${anhaenge(z, a.id, s)}<div class="knoepfe">${knopf('Nachricht senden', 'schreiben', 'secondary')}${a.status === 'beantwortet' && !belegt && knopf('Frage ist geklärt', 'erledigen', 'tertiary')}</div></section>`}
      ${!buerger && a.status === 'offen' && box('Antworten', html`${fehlerIn('auskunft')}${feld(z, f, 'auskunft', 'Antwort des Bürgerbüros', { mehrzeilig: true, ...(BAUSTEINE[a.thema] ? { hilfe: 'Vorschlag aus den Textbausteinen der Stadt. Bitte prüfen und anpassen.' } : {}) })}
        ${anhaenge(z, a.id, s)}
        ${!a.termin && html`<div>${haken(z, 'mit-termin', 'Drei freie Termine anbieten', true)}${haken(z, 'mit-video', 'Termin auch per Video ermöglichen', false)}</div>`}
        <div class="knoepfe">${knopf('Antwort senden', 'auskunft')}</div>`)}
      ${!buerger && a.status === 'beantwortet' && !a.video && wechsel('buerger', a.id, a.angebot.length ? `${a.wer} wählt einen Termin.` : `${a.wer} kann nachfragen oder die Frage abschließen.`, a.wer === ICH)}
      ${!buerger && html`<section class="intern"><h2 class="kern-heading-medium">Interne Notizen</h2><p class="neben">Nur für die Verwaltung. ${a.wer} sieht das nicht.</p>
        ${a.notizen.length > 0 && html`<ul>${a.notizen.map((n) => html`<li><p>${n.text}</p><small>${n.wer}, ${kurz(n.am)}</small></li>`)}</ul>`}
        ${fehlerIn('notiz')}${feld(z, f, 'notiz', 'Neue Notiz', { mehrzeilig: true })}<div class="knoepfe">${knopf('Notiz speichern', 'notieren', 'secondary')}</div></section>`}
    </div>`;
}

/* ---------- Kommune ---------- */
function kommuneStart(z: Zustand): Html {
  const zeilen: Zeile[] = [
    ...z.anfragen.filter((a) => a.video === 'wartet').map((a) => ({ id: a.id, titel: `${a.thema}: Ins Videogespräch hereinlassen`, klein: `${a.wer} ist im Warteraum`, mitte: BUERO, rechts: '' })),
    ...z.anfragen.filter((a) => a.video === 'beendet').map((a) => ({ id: a.id, titel: `${a.thema}: Ergebnis festhalten`, klein: `Videogespräch mit ${a.wer}`, mitte: BUERO, rechts: '' })),
    ...z.anfragen.filter((a) => a.status === 'offen' && a.video !== 'wartet' && a.video !== 'beendet').map((a) => ({ id: a.id, titel: `${a.thema}: Frage beantworten`, klein: `${a.wer}, Antwort bis ${kurz(antwortBis(a)!)}`, mitte: BUERO, rechts: '' })),
    ...z.antraege.filter((a) => AUFGABE[a.status]).map((a) => ({ id: a.id, titel: `${a.zweck}: ${AUFGABE[a.status]![1]}`, klein: `${a.verein}, seit ${kurz(a.verlauf.at(-1)!.am)}`, mitte: `${AUFGABE[a.status]![2]}, ${NAMEN[AUFGABE[a.status]![0]]}`, rechts: '' })),
  ];
  const termine = z.anfragen.filter((a) => a.termin && a.video !== 'fertig' && a.status !== 'erledigt').sort((a, b) => a.termin!.localeCompare(b.termin!));
  return html`${kopf('Heute in Musterstadt', `${zeilen.length === 1 ? 'Eine Aufgabe wartet' : `${zeilen.length} Aufgaben warten`} auf die Verwaltung.`)}
    <section><h2 class="kern-heading-medium">Zu erledigen</h2>${zeilen.length ? html`<ul class="zutun breit">${zeilen.map((x) => html`<li><div><a class="kern-link" href="#${x.id}">${x.titel}</a><small>${x.klein}</small></div><span>${x.mitte}</span></li>`)}</ul>` : html`<p class="kern-body">Gerade liegt nichts an.</p>`}</section>
    <section><h2 class="kern-heading-medium">Gebuchte Termine</h2>${termine.length ? html`<ul class="zutun">${termine.map((a) => html`<li><b>${terminText(a.termin!)}</b><small>${a.wer}${a.video && ', per Video'}, <a class="kern-link" href="#${a.id}">${a.thema}</a></small></li>`)}</ul>` : html`<p class="kern-body">Noch keine. Sobald jemand einen angebotenen Termin wählt, steht er hier.</p>`}</section>`;
}
function kommuneVorgaenge(z: Zustand): Html {
  return html`${kopf('Vorgänge', 'Alle Fragen und Anträge an Musterstadt.')}
    ${gruppe('Fragen und Termine', neueste(z.anfragen).map(alsZeile('kommune')), 'Noch keine Fragen.')}
    ${gruppe('Zuschüsse für Vereine', neueste(z.antraege).map(alsZeile('kommune')), 'Noch keine Anträge.')}`;
}
function haushalt(z: Zustand): Html {
  const t = topf(z.antraege);
  const breite = (n: number) => html`data-breite="${(Math.max(0, n) / REGEL.topf) * 100}"`;
  const betraege = (s: Status[]) => z.antraege.filter((a) => s.includes(a.status)).map((a): Zeile => ({ id: a.id, titel: a.zweck, klein: a.verein, mitte: marke(a.status), rechts: euro(a.vorschlag?.betrag ?? 0) }));
  return html`${kopf('Vereinsförderung im Haushalt', 'So viel ist in diesem Jahr verplant.', knopf('Liste kopieren', 'kopieren', 'secondary'))}
    <section class="topf"><p class="zahl">${euro(t.frei)} <span>von ${euro(REGEL.topf)} noch frei</span></p>
      <div class="balken" aria-hidden="true"><i class="a" ${breite(t.ausgezahlt)}></i><i class="b" ${breite(t.bewilligt)}></i><i class="c" ${breite(t.beantragt)}></i></div>
      <dl class="zahlen"><div class="a"><dt>Ausgezahlt</dt><dd>${euro(t.ausgezahlt)}</dd></div><div class="b"><dt>Bewilligt, noch nicht ausgezahlt</dt><dd>${euro(t.bewilligt)}</dd></div><div class="c"><dt>Beantragt, noch offen</dt><dd>${euro(t.beantragt)}</dd></div></dl></section>
    ${gruppe('Auszuzahlen', betraege(['bewilligt']), 'Alle bewilligten Zuschüsse sind ausgezahlt.', 'Stand', 'Zuschuss', true)}
    ${gruppe('Ausgezahlt', betraege(['ausgezahlt', 'nachweis', 'abgeschlossen']), 'Noch keine Auszahlung.', 'Stand', 'Zuschuss', true)}`;
}

export function seite(z: Zustand, s: Seite, wo: string, f: Fehler[]): Html {
  const antrag = z.antraege.find((x) => x.id === wo);
  if (antrag && (s === 'kommune' || antrag.verein === EIGENER_VEREIN)) return vorgang(z, antrag, s, f);
  const frage = z.anfragen.find((x) => x.id === wo);
  if (frage && zuSehen(frage, s)) return anfrage(z, frage, s, f);
  if (s === 'kommune') return wo === 'vorgaenge' ? kommuneVorgaenge(z) : wo === 'haushalt' ? haushalt(z) : kommuneStart(z);
  switch (wo) {
    case 'anliegen': return anliegen(z);
    case 'frage': return frageNeu(z, f);
    case 'zuschuss': return vereinNeu(z, f);
    case 'vorgaenge': return html`${kopf('Meine Vorgänge', 'Ihre Fragen und die Anträge Ihres Vereins.')}${tabelle(meineVorgaenge(z).map(alsZeile('buerger')))}`;
    default: return buergerStart(z);
  }
}
/** Welcher Menüpunkt zu einer Unterseite gehört. */
export const bereich = (wo: string): string => (['frage', 'zuschuss'].includes(wo) ? 'anliegen' : /^(vf|fr)-/.test(wo) ? 'vorgaenge' : wo);
