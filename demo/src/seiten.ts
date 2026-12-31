// Alle Ansichten. Sie lesen nur den Zustand und geben HTML zurück.
import { html, Html } from './html.ts';
import {
  ANLAGEN, NAMEN, REGEL, EIGENER_VEREIN, alsDatum, datum, euro, hoechstens, leseEuro, nachweisFrist, pruefpunkte, topf, zuViel, darf,
  type Antrag, type Fehler, type Rolle, type Status,
} from './model.ts';

export interface Zustand {
  antraege: Antrag[];
  felder: Record<string, string>; // angefangene Eingaben, nach Feld-Id
  anlagen: string[]; // angehängte Beispieldateien als "neu:Name" oder "Aktenzeichen:Name"
}
export interface Ort { rolle: Rolle; seite: string }

export const ROLLEN: [Rolle, string, string][] = [
  ['verein', 'Verein', 'stellt den Antrag'],
  ['amt', 'Sachbearbeitung', 'prüft und schlägt vor'],
  ['freigabe', 'Freigabe', 'entscheidet als zweite Person'],
  ['kasse', 'Kämmerei', 'zahlt aus und behält den Überblick'],
];

const STATUS: Record<Status, [string, string]> = {
  eingereicht: ['In Prüfung', 'info'], rueckfrage: ['Rückfrage offen', 'warning'], freigabe: ['Wartet auf Freigabe', 'info'],
  bewilligt: ['Bewilligt', 'success'], abgelehnt: ['Abgelehnt', 'danger'], ausgezahlt: ['Ausgezahlt, Nachweis offen', 'warning'],
  nachweis: ['Nachweis in Prüfung', 'info'], abgeschlossen: ['Abgeschlossen', 'success'],
};
const marke = (s: Status) => html`<span class="kern-badge kern-badge--${STATUS[s][1]}"><span class="kern-label">${STATUS[s][0]}</span></span>`;

const WEG = ['Antrag', 'Prüfung', 'Freigabe', 'Bescheid', 'Auszahlung', 'Nachweis'];
const STAND: Record<Status, number> = { eingereicht: 1, rueckfrage: 1, freigabe: 2, bewilligt: 4, abgelehnt: 4, ausgezahlt: 5, nachweis: 5, abgeschlossen: 6 };
function weg(a: Antrag): Html {
  const jetzt = STAND[a.status];
  const schritte = a.status === 'abgelehnt' ? WEG.slice(0, 4) : WEG;
  return html`<ol class="weg" aria-label="Stand des Antrags">${schritte.map((w, i) =>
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

function tabelle(antraege: Antrag[], rolle: Rolle, zeige: 'betrag' | 'bewilligt' = 'betrag'): Html {
  return html`<table class="kern-table liste"><thead class="kern-table__head"><tr class="kern-table__row">
    <th class="kern-table__header" scope="col">Vorhaben</th><th class="kern-table__header" scope="col">Stand</th><th class="kern-table__header kern-table__header--numeric" scope="col">${zeige === 'betrag' ? 'Beantragt' : 'Zuschuss'}</th></tr></thead>
    <tbody class="kern-table__body">${antraege.map((a) => html`<tr class="kern-table__row">
      <td class="kern-table__cell"><a class="kern-link" href="#${rolle}-${a.id}">${a.zweck}</a><small>${rolle === 'verein' ? `Eingereicht am ${datum(a.verlauf[0]!.am)}` : a.verein}</small></td>
      <td class="kern-table__cell">${marke(a.status)}</td>
      <td class="kern-table__cell kern-table__cell--numeric">${euro(zeige === 'betrag' ? a.betrag : a.vorschlag?.betrag ?? 0)}</td></tr>`)}</tbody></table>`;
}

const kopf = (titel: string, text: string | Html, rechts?: Html) =>
  html`<div class="kopf"><div><h1 class="kern-heading-large" tabindex="-1">${titel}</h1><p class="kern-body">${text}</p></div>${rechts}</div>`;

/* ---------- Verein ---------- */
function vereinStart(z: Zustand): Html {
  const meine = z.antraege.filter((a) => a.verein === EIGENER_VEREIN).reverse();
  const offen = meine.filter((a) => a.status === 'rueckfrage' || a.status === 'ausgezahlt');
  const angefangen = z.felder['zweck'] || z.felder['kosten'];
  return html`${kopf('Zuschüsse für Ihren Verein', `Angemeldet als ${NAMEN.verein}, ${EIGENER_VEREIN}`)}
    <div class="spalten"><section>
      ${offen.map((a) => hinweis('warning', a.status === 'rueckfrage' ? 'Das Amt hat eine Frage' : 'Verwendungsnachweis fehlt noch',
        html`<p class="kern-body">${a.zweck}${a.status === 'ausgezahlt' && `, Frist ${datum(nachweisFrist(a))}`}</p><p><a class="kern-link" href="#verein-${a.id}">${a.status === 'rueckfrage' ? 'Frage beantworten' : 'Nachweis einreichen'}</a></p>`))}
      <h2 class="kern-heading-medium">Meine Anträge</h2>${tabelle(meine, 'verein')}
    </section><aside class="feld-blau">
      <h2 class="kern-heading-medium">Neuer Zuschuss</h2>
      <p class="gross">bis ${euro(REGEL.hoechstbetrag).replace(',00', '')}</p>
      <ul class="kern-list kern-list--bullet"><li>höchstens ${REGEL.anteil} % der Kosten</li><li>Antrag ${REGEL.vorlaufWochen} Wochen vor Beginn</li><li>Nachweis ${REGEL.nachweisMonate} Monate nach dem Ende</li></ul>
      ${link(angefangen ? 'Antrag fortsetzen' : 'Antrag stellen', 'verein-neu')}
    </aside></div>`;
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
  return html`<p><a class="kern-link" href="#verein-start">Zurück zur Übersicht</a></p>
    ${kopf('Zuschuss beantragen', `Für ${EIGENER_VEREIN} Ihre Eingaben bleiben erhalten, bis Sie den Antrag absenden.`, knopf('Mit Beispiel ausfüllen', 'beispiel', 'secondary'))}
    ${fehlerliste(f)}
    <form id="antrag" novalidate class="formular">
      <fieldset class="kern-fieldset"><legend class="kern-label kern-label--large">Vorhaben</legend><div class="kern-fieldset__body">
        ${feld(z, f, 'zweck', 'Wofür brauchen Sie den Zuschuss?', { hilfe: 'Eine kurze Überschrift genügt.' })}
        ${feld(z, f, 'beschreibung', 'Was haben Sie vor?', { mehrzeilig: true, hilfe: 'Wer hat etwas davon, und was wird angeschafft oder veranstaltet?' })}
        <div class="zwei">${feld(z, f, 'beginn', 'Beginn', { typ: 'date' })}${feld(z, f, 'ende', 'Ende', { typ: 'date' })}</div></div></fieldset>
      <fieldset class="kern-fieldset"><legend class="kern-label kern-label--large">Geld</legend><div class="kern-fieldset__body">
        <div class="zwei">${feld(z, f, 'kosten', 'Gesamtkosten in Euro', { modus: 'decimal' })}${feld(z, f, 'betrag', 'Gewünschter Zuschuss in Euro', { modus: 'decimal' })}</div>
        <p class="kern-body" id="grenze" aria-live="polite">${grenzeText(z)}</p></div></fieldset>
      <fieldset class="kern-fieldset"><legend class="kern-label kern-label--large">Unterlagen</legend><div class="kern-fieldset__body">
        <p class="kern-body">In der Demo hängen Sie nur Beispieldateien an. Fehlt etwas, fragt das Amt nach.</p>${unterlagen(z, 'neu', ANLAGEN)}</div></fieldset>
      <button type="submit" class="kern-btn kern-btn--primary"><span class="kern-label">Antrag absenden</span></button>
    </form>`;
}

/* ---------- Vorgang ---------- */
function bescheid(a: Antrag): Html {
  const ja = a.status !== 'abgelehnt' && a.vorschlag?.art === 'bewilligen';
  return html`<article class="bescheid" aria-label="Bescheid"><p class="stempel">Demo, kein gültiger Bescheid</p>
    <p>Gemeinde Musterstadt<br>Vereinsförderung</p><p>An ${a.verein}<br>${a.kontakt}</p>
    <p class="rechts">${a.bescheidAm ? datum(a.bescheidAm) : 'Entwurf'}<br>Aktenzeichen ${a.id.toUpperCase()}</p>
    <h3>${ja ? 'Bewilligung' : 'Ablehnung'} Ihres Antrags „${a.zweck}“</h3>
    ${ja ? html`<p>Sie erhalten einen Zuschuss von <b>${euro(a.vorschlag!.betrag)}</b> für das genannte Vorhaben.</p>` : html`<p>Ihrem Antrag auf einen Zuschuss von ${euro(a.betrag)} können wir nicht entsprechen.</p>`}
    <p>Begründung: ${a.vorschlag?.begruendung}</p>
    ${ja && html`<p>Bitte weisen Sie die Verwendung bis zum <b>${datum(nachweisFrist(a))}</b> nach. Fallen die Kosten niedriger aus, sinkt der Zuschuss entsprechend.</p>`}
    <p class="klein">Vorbereitet von ${a.vorschlag?.von}${a.bescheidAm && `, freigegeben von ${NAMEN.freigabe}`}. Im echten Betrieb steht hier die Rechtsbehelfsbelehrung.</p></article>`;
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
    return html`${box('Automatische Vorprüfung', html`<ul class="punkte">${punkte.map((p) => html`<li><span class="kern-icon kern-icon--${p.ok ? 'success' : 'warning'}" role="img" aria-label="${p.ok ? 'In Ordnung' : 'Bitte prüfen'}"></span><span>${p.text}</span></li>`)}</ul><p class="klein">Die Entscheidung trifft immer ein Mensch.</p>`)}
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
  if (darf(a, r, 'auszahlen')) return box('Zuschuss auszahlen', html`<p class="kern-body">Der Bescheid ist zugestellt. Im echten Betrieb geht die Zahlung an das Kassenprogramm der Gemeinde.</p><p class="gross">${euro(a.vorschlag!.betrag)}</p><div class="knoepfe">${knopf('Als ausgezahlt vermerken', 'auszahlen')}</div>`);
  if (darf(a, r, 'abschliessen')) {
    const z_ = zuViel(a);
    return box('Nachweis prüfen', html`<dl class="kern-description-list">${paar('Geplante Kosten', euro(a.kosten))}${paar('Tatsächliche Kosten', euro(a.nachweis!.ausgaben))}${paar('Bericht', a.nachweis!.bericht)}${paar('Belege', a.nachweis!.belege ? 'liegen vor' : 'fehlen')}</dl>
      ${z_ > 0 ? hinweis('warning', `${euro(z_)} zu viel gezahlt`, `Die Kosten waren niedriger als geplant. Der Zuschuss sinkt auf ${euro(a.vorschlag!.betrag - z_)}.`) : html`<p class="kern-body">Der Zuschuss bleibt innerhalb der Richtlinie.</p>`}
      <div class="knoepfe">${knopf(z_ > 0 ? 'Abschließen und zurückfordern' : 'Nachweis anerkennen', 'abschliessen')}</div>`);
  }
  return html``;
}

const NAECHSTE: Partial<Record<Status, [Rolle, string]>> = {
  eingereicht: ['amt', 'Die Sachbearbeitung prüft den Antrag.'], rueckfrage: ['verein', 'Der Verein beantwortet die Rückfrage.'],
  freigabe: ['freigabe', 'Eine zweite Person gibt den Bescheid frei.'], bewilligt: ['kasse', 'Die Kämmerei zahlt den Zuschuss aus.'],
  ausgezahlt: ['verein', 'Der Verein reicht den Verwendungsnachweis ein.'], nachweis: ['amt', 'Die Sachbearbeitung prüft den Nachweis.'],
};
function vorgang(z: Zustand, a: Antrag, r: Rolle, f: Fehler[]): Html {
  const n = NAECHSTE[a.status];
  const dran = n?.[0] === r;
  return html`<p><a class="kern-link" href="#${r}-start">Zurück zur Übersicht</a></p>
    ${kopf(a.zweck, html`${a.verein}, Aktenzeichen ${a.id.toUpperCase()}`, marke(a.status))}${weg(a)}
    <div class="spalten"><div>
      ${n && !dran && html`<div class="weiter"><p><b>So geht es weiter:</b> ${n[1]}</p>${link(`Als ${ROLLEN.find((x) => x[0] === n[0])![1]} ansehen`, `${n[0]}-${a.id}`)}</div>`}
      ${a.status === 'abgeschlossen' && hinweis('success', 'Vorgang abgeschlossen', a.rueckzahlung ? `${euro(a.rueckzahlung)} werden zurückgefordert.` : 'Der Nachweis ist anerkannt.')}
      ${aufgabe(z, a, r, f)}
      ${a.bescheidAm && html`<section><h2 class="kern-heading-medium">Bescheid</h2>${bescheid(a)}</section>`}
      <section><h2 class="kern-heading-medium">Antrag</h2><p class="kern-body">${a.beschreibung}</p>
        <dl class="kern-description-list">${paar('Zeitraum', `${datum(a.beginn)} bis ${datum(a.ende)}`)}${paar('Gesamtkosten', euro(a.kosten))}${paar('Beantragt', euro(a.betrag))}${paar('Unterlagen', a.anlagen.join(', ') || 'keine')}</dl></section>
    </div><aside><h2 class="kern-heading-small">Verlauf</h2><ol class="verlauf">${[...a.verlauf].reverse().map((e) => html`<li><b>${e.was}</b><small>${e.wer}, ${alsDatum(e.am).toLocaleDateString('de-DE')}</small></li>`)}</ol>
      ${a.rueckfragen.map((q) => html`<div class="frage"><h3 class="kern-title">Rückfrage</h3><p>${q.frage}</p>${q.antwort && html`<p><b>Antwort:</b> ${q.antwort}</p>`}</div>`)}</aside></div>`;
}

/* ---------- Ämter ---------- */
const gruppe = (titel: string, liste: Antrag[], r: Rolle, leer: string, spalte: 'betrag' | 'bewilligt' = 'betrag') =>
  html`<section><h2 class="kern-heading-medium">${titel}</h2>${liste.length ? tabelle(liste, r, spalte) : html`<p class="kern-body leer">${leer}</p>`}</section>`;
function amtStart(z: Zustand): Html {
  const mit = (...s: Status[]) => z.antraege.filter((a) => s.includes(a.status));
  return html`${kopf('Eingang Vereinsförderung', `Angemeldet als ${NAMEN.amt}, Sachbearbeitung`)}
    ${gruppe('Für Sie zu tun', mit('eingereicht', 'nachweis'), 'amt', 'Gerade liegt nichts an.')}
    ${gruppe('Wartet auf andere', mit('rueckfrage', 'freigabe', 'bewilligt', 'ausgezahlt'), 'amt', 'Nichts offen.')}
    ${mit('abgeschlossen', 'abgelehnt').length > 0 && gruppe('Erledigt', mit('abgeschlossen', 'abgelehnt'), 'amt', '')}`;
}
function freigabeStart(z: Zustand): Html {
  return html`${kopf('Freigaben', `Angemeldet als ${NAMEN.freigabe}, zweite Person im Vier-Augen-Prinzip`)}
    ${gruppe('Warten auf Ihre Freigabe', z.antraege.filter((a) => a.status === 'freigabe'), 'freigabe', 'Gerade wartet kein Bescheid.', 'bewilligt')}
    ${gruppe('Bereits entschieden', z.antraege.filter((a) => a.bescheidAm), 'freigabe', 'Noch keine Entscheidung.', 'bewilligt')}`;
}
function kasseStart(z: Zustand): Html {
  const t = topf(z.antraege);
  const breite = (n: number) => new Html(`style="width:${(Math.max(0, n) / REGEL.topf) * 100}%"`);
  return html`${kopf('Vereinsförderung im Haushalt', `Angemeldet als ${NAMEN.kasse}, Kämmerei`, knopf('Liste kopieren', 'kopieren', 'secondary'))}
    <section class="topf"><p class="gross">${euro(t.frei)} <span>von ${euro(REGEL.topf)} noch frei</span></p>
      <div class="balken" aria-hidden="true"><i class="a" ${breite(t.ausgezahlt)}></i><i class="b" ${breite(t.bewilligt)}></i><i class="c" ${breite(t.beantragt)}></i></div>
      <dl class="zahlen"><div class="a"><dt>Ausgezahlt</dt><dd>${euro(t.ausgezahlt)}</dd></div><div class="b"><dt>Bewilligt, noch nicht ausgezahlt</dt><dd>${euro(t.bewilligt)}</dd></div><div class="c"><dt>Beantragt, noch offen</dt><dd>${euro(t.beantragt)}</dd></div></dl></section>
    ${gruppe('Auszuzahlen', z.antraege.filter((a) => a.status === 'bewilligt'), 'kasse', 'Alle bewilligten Zuschüsse sind ausgezahlt.', 'bewilligt')}
    ${gruppe('Ausgezahlt', z.antraege.filter((a) => ['ausgezahlt', 'nachweis', 'abgeschlossen'].includes(a.status)), 'kasse', 'Noch keine Auszahlung.', 'bewilligt')}`;
}

export function seite(z: Zustand, o: Ort, f: Fehler[]): Html {
  const a = z.antraege.find((x) => x.id === o.seite);
  if (a && (o.rolle !== 'verein' || a.verein === EIGENER_VEREIN)) return vorgang(z, a, o.rolle, f);
  if (o.rolle === 'verein') return o.seite === 'neu' ? vereinNeu(z, f) : vereinStart(z);
  return o.rolle === 'amt' ? amtStart(z) : o.rolle === 'freigabe' ? freigabeStart(z) : kasseStart(z);
}
