// Alle Ansichten. Sie lesen nur den Zustand und geben HTML zurück.
import { html, Html } from './html.ts';
import {
  ANLAGEN, NAMEN, REGEL, EIGENER_VEREIN, alsDatum, datum, euro, grenzeText, hoechstens, nachweisFrist, pruefpunkte, topf, zuViel, darf,
  type Antrag, type Fehler, type Rolle, type Status,
} from './zuschuss.ts';
import { ANTWORT_WERKTAGE, BAUSTEINE, BUERO, BUERO_PERSON, DATEIEN, ICH, THEMEN, antwortBis, imGespraech, terminText, ungelesen, type Anfrage, type Seite } from './anfrage.ts';
import { artName, faellig, amtDran, type Mangel } from './mangel.ts';
import { mangelNeu, meldung, meldungen, meldungFuerAlle, standMarke } from './meldungen.ts';
import { AMT_ZU, BETRIEB, INHABER, ROLLEN, darfBereich, rolleImAntrag, istFachamt, siehtAnfrage, siehtAntrag, siehtAuftrag, siehtMeldung, type Amtsrolle, type Fuer, type Konto } from './konten.ts';
import { alleEintraege, ohneTreffer, type Eintrag, type Suche } from './wegweiser.ts';
import type { Belegt, Zeiten } from './termine.ts';
import type { Auftrag, Fund } from './leistung.ts';
import type { Befragung, Stimmen } from './befragung.ts';
import { amtsAufgaben, antragNeu, auftrag, auftragFertig, auftragZeile, auftragsListe, fundbuero, fundsachen, zuErledigen } from './leistungen.ts';
import { befragung, befragungAmt, befragungNeu, befragungen, befragungenAmt, offene } from './befragungen.ts';
import { anmelden } from './ausweis.ts';
import { alleTermine, anliegen, anliegenSeite, fuerGruppe, gebucht, gruppe as gruppenSeite, haeufig, lage, pflege, pflegeSeite, suchfeld, terminWahl, termine, themen } from './anliegen.ts';

/** Eine hochgeladene Datei. Ohne `vorgang` wartet sie noch am Formular `platz`. `art` ist die verlangte Unterlage, bei Nachrichten leer. */
export interface Datei { id: string; vorgang: string | null; platz: string; art: string; name: string; groesse: number; geprueft: boolean }
export interface Zustand {
  antraege: Antrag[];
  anfragen: Anfrage[];
  maengel: Mangel[];
  auftraege: Auftrag[]; // Parkausweis, Sperrmüll, Hundesteuer, Urkunden und Fundsachen
  funde: Fund[];
  befragungen: Befragung[];
  stimmen: Stimmen;
  zahlung?: 'offen' | 'bezahlt' | 'gescheitert' | 'abgebrochen'; // wie die letzte Zahlung zum offenen Vorgang steht, nur in der Webapp
  raum?: string; // Link zum laufenden Videogespräch, nur in der Webapp
  nachweis: string[]; // wofür der nachgestellte Ausweis gerade bestätigt ist, je Vorgang neu
  felder: Record<string, string>; // angefangene Eingaben, nach Feld-Id
  anlagen: string[]; // angehängte Dateien als "neu:Name" oder "Aktenzeichen:Name"
  dateien?: Datei[]; // echte Dateien, nur in der Webapp
  geaendert: Eintrag[]; // von der Kommune geänderte oder neue Seiten im Wegweiser
  suchen: Suche[];
  zeiten: Zeiten;
  fuer: Fuer; // für wen Kim Beispiel gerade handelt
  rolle: Amtsrolle; // wer in Musterstadt gerade angemeldet ist
  ausgeblendet: string[]; // Vorschläge, die niemand mehr sehen will
  inhaber: Record<Fuer, string>; // Name der angemeldeten Person und ihres Vereins, leer ohne Verein
  person: { geboren: string; anschrift: string }; // was der nachgestellte Ausweis hergibt
  belegt?: string[]; // vergebene Zeiten, wenn der Server fremde Vorgänge nicht mitschickt
}
export const kontoVon = (z: Zustand, s: Seite): Konto => (s === 'buerger' ? { seite: s, fuer: z.fuer, wer: z.inhaber[z.fuer] } : { seite: s, rolle: z.rolle });
export const belegt = (z: Zustand): Belegt => (z.belegt ? [{ angebot: z.belegt }] : z.anfragen);
export const DATEI: Record<Seite, string> = { buerger: 'beispiel-buerger.html', kommune: 'beispiel-kommune.html' };

const AUFGABE: Partial<Record<Status, [Exclude<Rolle, 'verein'>, string, string]>> = {
  eingereicht: ['amt', 'Antrag prüfen', 'Sachbearbeitung'], nachweis: ['amt', 'Nachweis prüfen', 'Sachbearbeitung'],
  freigabe: ['freigabe', 'Bescheid freigeben', 'Freigabe'], bewilligt: ['kasse', 'Zuschuss auszahlen', 'Kämmerei'],
};
const STATUS: Record<Status, [string, string]> = {
  eingereicht: ['In Prüfung', 'info'], rueckfrage: ['Rückfrage offen', 'warning'], freigabe: ['Wartet auf Freigabe', 'info'],
  bewilligt: ['Bewilligt', 'success'], abgelehnt: ['Abgelehnt', 'danger'], ausgezahlt: ['Ausgezahlt, Nachweis offen', 'warning'],
  nachweis: ['Nachweis in Prüfung', 'info'], abgeschlossen: ['Abgeschlossen', 'success'],
};
export const zeichen = ([text, art]: [string, string]) => html`<span class="kern-badge kern-badge--${art}"><span class="kern-label">${text}</span></span>`;
const marke = (s: Status) => zeichen(STATUS[s]);
const frageMarke = (a: Anfrage): Html => zeichen(a.status === 'erledigt' ? ['Erledigt', 'success'] : a.video === 'wartet' || a.video === 'laeuft' ? ['Im Videogespräch', 'warning'] : a.angebot.length ? ['Termin wählen', 'warning'] : a.termin && a.video !== 'fertig' ? ['Termin steht', 'success'] : a.status === 'offen' ? ['Wartet auf Antwort', 'info'] : ['Beantwortet', 'success']);

const WEG = ['Antrag', 'Prüfung', 'Freigabe', 'Bescheid', 'Auszahlung', 'Nachweis'];
/** Wo ein Vorgang gerade steht. Liegt `jetzt` hinter dem letzten Schritt, sind alle erledigt. */
export const stationen = (schritte: string[], jetzt: number, name: string): Html => html`<ol class="stationen" aria-label="${name}">${schritte.map((w, i) =>
  html`<li class="${i < jetzt ? 'fertig' : i === jetzt ? 'jetzt' : ''}" ${i === jetzt ? new Html('aria-current="step"') : ''}><span>${w}</span><small>${i < jetzt ? 'erledigt' : i === jetzt ? 'jetzt' : 'folgt'}</small></li>`)}</ol>`;
const STAND: Record<Status, number> = { eingereicht: 1, rueckfrage: 1, freigabe: 2, bewilligt: 4, abgelehnt: 4, ausgezahlt: 5, nachweis: 5, abgeschlossen: 6 };
const weg = (a: Antrag): Html => stationen(a.status === 'abgelehnt' ? WEG.slice(0, 4) : WEG, STAND[a.status], 'Stand des Antrags');

export const knopf = (text: string, was: string, art = 'primary') =>
  html`<button type="button" class="kern-btn kern-btn--${art}" data-tun="${was}"><span class="kern-label">${text}</span></button>`;
export const link = (text: string, ziel: string, art = 'primary') =>
  html`<a class="kern-btn kern-btn--${art}" href="#${ziel}"><span class="kern-label">${text}</span></a>`;
export const hinweis = (art: 'info' | 'success' | 'warning' | 'danger', titel: string, text: Html | string, id = '') =>
  html`<div class="kern-alert kern-alert--${art}" ${id && new Html(`id="${id}" tabindex="-1"`)}><div class="kern-alert__header"><span class="kern-icon kern-icon--${art}" aria-hidden="true"></span><span class="kern-title">${titel}</span></div><div class="kern-alert__body">${text instanceof Html ? text : html`<p class="kern-body">${text}</p>`}</div></div>`;

interface FeldArt { hilfe?: string; mehrzeilig?: boolean; typ?: string; modus?: string; wahl?: boolean }
export function feld(z: Zustand, fehler: Fehler[], id: string, name: string, o: FeldArt = {}): Html {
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
export const fehlerliste = (fehler: Fehler[]) => fehler.length > 0 && hinweis('danger', `Bitte ${fehler.length === 1 ? 'eine Angabe' : `${fehler.length} Angaben`} prüfen`,
  html`<ul class="kern-list kern-list--bullet">${fehler.map((f) => html`<li><a class="kern-link" href="#${f.feld}" data-zu="${f.feld}">${f.text}</a></li>`)}</ul>`, 'fehlerliste');

export const paar = (k: string, w: string | Html) => html`<div class="kern-description-list-item"><dt class="kern-description-list-item__key">${k}</dt><dd class="kern-description-list-item__value">${w}</dd></div>`;

export interface Zeile { id: string; titel: string; klein: string; mitte: Html | string; rechts: string }
const tabelle = (zeilen: Zeile[], mitte = 'Stand', rechts = 'Letzte Änderung', zahl = false): Html => html`<table class="kern-table liste"><thead class="kern-table__head"><tr class="kern-table__row">
    <th class="kern-table__header" scope="col">Vorgang</th><th class="kern-table__header" scope="col">${mitte}</th><th class="kern-table__header${zahl && ' kern-table__header--numeric'}" scope="col">${rechts}</th></tr></thead>
    <tbody class="kern-table__body">${zeilen.map((x) => html`<tr class="kern-table__row"><td class="kern-table__cell"><a class="kern-link" href="#${x.id}">${x.titel}</a><small>${x.klein}</small></td>
      <td class="kern-table__cell">${x.mitte}</td><td class="kern-table__cell${zahl && ' kern-table__cell--numeric'}">${x.rechts}</td></tr>`)}</tbody></table>`;
export const gruppe = (titel: string, zeilen: Zeile[], leer: string, ...spalten: [string?, string?, boolean?]) =>
  html`<section><h2 class="kern-heading-medium">${titel}</h2>${zeilen.length ? tabelle(zeilen, ...spalten) : html`<p class="kern-body">${leer}</p>`}</section>`;
export const kurz = (t: string) => alsDatum(t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
type Vorgang = Antrag | Anfrage | Mangel | Auftrag;
const alsZeile = (s: Seite) => (v: Vorgang): Zeile => ('leistung' in v ? auftragZeile(v, s === 'buerger') : 'thema' in v
  ? { id: v.id, titel: v.thema, klein: s === 'buerger' ? 'Frage ans Bürgerbüro' : v.wer, mitte: frageMarke(v), rechts: kurz(v.nachrichten.at(-1)!.am) }
  : 'ort' in v ? { id: v.id, titel: artName(v.art), klein: v.ort, mitte: standMarke(v), rechts: kurz(v.verlauf.at(-1)!.am) }
  : { id: v.id, titel: v.zweck, klein: s === 'buerger' ? 'Zuschuss für Ihren Verein' : v.verein, mitte: marke(v.status), rechts: kurz(v.verlauf.at(-1)!.am) });
const neueste = (v: Vorgang[]) => { const am = (x: Vorgang) => ('thema' in x ? x.nachrichten : x.verlauf).at(-1)!.am; return [...v].sort((a, b) => am(b).localeCompare(am(a))); };

export const kopf = (titel: string, text: string | Html, rechts?: Html) =>
  html`<div class="titel"><div><h1 class="kern-heading-large" tabindex="-1">${titel}</h1><p class="kern-body">${text}</p></div>${rechts}</div>`;

/** Gesperrt und nicht vorhanden klingen absichtlich gleich. Sonst verrät die Meldung, dass es einen Vorgang gibt. */
export const nichtGefunden = (): Html => html`${kopf('Nicht gefunden', 'Diese Seite gibt es nicht, oder sie gehört nicht zu Ihrem Konto.')}<p><a class="kern-link" href="#start">Zur Startseite</a></p>`;

/* ---------- Bürger ---------- */
const meineVorgaenge = (z: Zustand, fuer: Fuer = z.fuer) => {
  const k: Konto = { seite: 'buerger', fuer, wer: z.inhaber[fuer] };
  return neueste([...z.anfragen.filter((a) => siehtAnfrage(a, k)), ...z.antraege.filter((a) => siehtAntrag(a, k)), ...z.maengel.filter((m) => siehtMeldung(m, k)), ...z.auftraege.filter((a) => siehtAuftrag(a, k))]);
};
const fertig = (v: Vorgang) => ('leistung' in v ? auftragFertig(v) : ['erledigt', 'abgeschlossen', 'abgelehnt', 'behoben', 'nichtMoeglich', 'doppelt'].includes('ort' in v ? v.stand : v.status));
const zuTun = (alle: Vorgang[]) => alle.flatMap((v): [string, string, string][] => {
  if ('leistung' in v) return zuErledigen(v);
  if ('thema' in v) {
    if (v.angebot.length) return [[v.id, `${v.thema}: Termin wählen`, `Das Bürgerbüro bietet ${v.angebot.length} Termine an.`]];
    return ungelesen(v, 'buerger') ? [[v.id, `${v.thema}: Antwort lesen`, 'Das Bürgerbüro hat Ihnen geschrieben.']] : [];
  }
  if ('ort' in v) return v.stand === 'rueckfrage' ? [[v.id, `${artName(v.art)}: Frage beantworten`, `${v.stelle} braucht noch eine Angabe.`]] : [];
  if (v.status === 'rueckfrage') return [[v.id, `${v.zweck}: Frage beantworten`, 'Das Amt braucht noch eine Angabe.']];
  return v.status === 'ausgezahlt' ? [[v.id, `${v.zweck}: Nachweis einreichen`, `Frist ${datum(nachweisFrist(v))}`]] : [];
});
/** Vorschläge folgen nur aus eigenen Vorgängen und nennen ihren Grund. Sozialleistungen, Gesundheit und Notlagen kommen hier nie hinein. */
const VORSCHLAEGE = [{ thema: 'Umzug', id: 'parken', grund: 'Weil Sie nach einem Umzug gefragt haben.' }];
const SCHNELL: Record<Fuer, [string, string][]> = {
  ich: [['a-ausweis', 'Ausweis'], ['a-umzug', 'Umzug'], ['a-kfz', 'Auto'], ['a-fuehrungszeugnis', 'Führungszeugnis'], ['a-hund-an', 'Hund'], ['a-sperrmuell', 'Sperrmüll'], ['mangel', 'Mangel melden']],
  verein: [['a-zuschuss', 'Zuschuss'], ['a-veranstaltung', 'Veranstaltung'], ['a-fuehrungszeugnis', 'Führungszeugnis']],
};
function buergerStart(z: Zustand, heute: string): Html {
  const verein = z.fuer === 'verein';
  const alle = meineVorgaenge(z);
  const tun = zuTun(alle);
  const laeuft = alle.filter((v) => !fertig(v) && !tun.some(([id]) => id === v.id));
  const termine = z.anfragen.filter((a) => siehtAnfrage(a, kontoVon(z, 'buerger')) && a.termin && a.video !== 'fertig' && a.status !== 'erledigt');
  const seiten = alleEintraege(z.geaendert);
  const tipp = verein ? undefined : VORSCHLAEGE.find((v) => !z.ausgeblendet.includes(v.id) && alle.some((a) => 'thema' in a && a.thema === v.thema));
  const tippSeite = tipp && seiten.find((e) => e.id === tipp.id);
  const dort: Fuer = verein ? 'ich' : 'verein';
  const umfrage = verein ? undefined : offene(z, heute)[0];
  const dortZuTun = zuTun(meineVorgaenge(z, dort)).length;
  return html`${kopf(verein ? z.inhaber.verein : `Guten Tag, ${z.inhaber.ich}`, verein ? 'Sie handeln für den Verein. Ihre privaten Vorgänge stehen hier nicht.' : 'Alles, was Sie in Musterstadt klären und erledigen können.')}
    <div class="haupt">${suchfeld(z)}<p>${SCHNELL[z.fuer].map(([ziel, name]) => html`<a class="kern-link" href="#${ziel}">${name}</a> `)}<a class="kern-link" href="#anliegen">Alle Anliegen</a></p></div>
    <div class="spalten"><div>
      <section><h2 class="kern-heading-medium">${verein ? 'Für den Verein zu tun' : 'Für Sie zu tun'}</h2>${tun.length
        ? html`<ul class="zutun">${tun.map(([id, titel, text]) => html`<li><a class="kern-link" href="#${id}">${titel}</a><small>${text}</small></li>`)}</ul>`
        : html`<p class="kern-body">Gerade nichts. Sie sehen hier, sobald das Amt etwas von Ihnen braucht.</p>`}</section>
      ${laeuft.length > 0 && html`<section><h2 class="kern-heading-medium">Läuft gerade</h2><ul class="zutun breit">${laeuft.map(alsZeile('buerger')).map((v) => html`<li><div><a class="kern-link" href="#${v.id}">${v.titel}</a><small>${v.klein}</small></div>${v.mitte}</li>`)}</ul></section>`}
      ${alle.length > 0 && html`<p><a class="kern-link" href="#vorgaenge">Alle Vorgänge ansehen</a></p>`}
    </div><aside>
      ${termine.length > 0 && html`<section><h2 class="kern-heading-medium">Ihre Termine</h2><ul class="zutun">${termine.map((a) => html`<li><b>${terminText(a.termin!)}</b><small>${a.video ? 'Videogespräch' : BUERO}, <a class="kern-link" href="#${a.id}">${a.thema}</a></small></li>`)}</ul></section>`}
      ${tippSeite && html`<section><h2 class="kern-heading-medium">Passt dazu</h2><ul class="zutun"><li><a class="kern-link" href="#a-${tippSeite.id}">${tippSeite.was}</a><small>${tipp.grund}</small><button type="button" class="alslink" data-tun="ausblenden" data-wert="${tippSeite.id}" aria-label="Vorschlag ${tippSeite.was} ausblenden">Ausblenden</button></li></ul></section>`}
      ${umfrage && html`<section><h2 class="kern-heading-medium">Mitmachen</h2><ul class="zutun"><li><a class="kern-link" href="#${umfrage.id}">${umfrage.frage}</a><small>Befragung bis ${datum(umfrage.bis)}, <a class="kern-link" href="#befragungen">alle Befragungen</a></small></li></ul></section>`}
      ${verein && !BETRIEB.echt && html`<section><h2 class="kern-heading-medium">Wer mitarbeitet</h2><ul class="zutun"><li><b>${ICH}</b><small>darf absenden</small></li><li><b>Sam Muster</b><small>darf ausfüllen</small></li></ul></section>`}
      ${z.inhaber.verein && html`<section><h2 class="kern-heading-medium">${verein ? 'Privat' : 'Ihr Verein'}</h2><ul class="zutun"><li><a class="kern-link" href="#als-${dort}/start">${verein ? 'Für mich selbst handeln' : z.inhaber.verein}</a><small>${dortZuTun === 0 ? 'Gerade nichts zu tun' : dortZuTun === 1 ? 'Eine Aufgabe wartet' : `${dortZuTun} Aufgaben warten`}</small></li></ul></section>`}
    </aside></div>
    <section><h2 class="kern-heading-medium">${verein ? 'Anliegen für Vereine' : 'Häufige Anliegen'}</h2>${verein ? fuerGruppe(z, 'verein') : haeufig(z)}</section>
    <section><h2 class="kern-heading-medium">Alle Themen</h2>${themen()}</section>`;
}

function hilfe(): Html {
  return html`${kopf('Hilfe', 'Die wichtigsten Fragen zu dieser Webapp.')}<div class="schmal">
    <section><h2 class="kern-heading-medium">Wie finde ich mein Anliegen?</h2><p class="kern-body">Schreiben Sie in die Suche, worum es geht, zum Beispiel „Hund“ oder „Perso verloren“. Oder wählen Sie unter <a class="kern-link" href="#anliegen">Alle Anliegen</a> ein Thema.</p></section>
    <section><h2 class="kern-heading-medium">Was heißt „Ich handle für“?</h2><p class="kern-body">Damit wechseln Sie zwischen Privatem und Ihrem Verein. Vorgänge des Vereins gehören dem Verein. Wechselt der Vorstand, bleiben sie dort.</p></section>
    <section><h2 class="kern-heading-medium">Wer sieht meine Vorgänge?</h2><p class="kern-body">Nur das zuständige Amt. Das Bürgerbüro sieht keine Zuschüsse, die Kämmerei keine Nachrichten, und Ihre Hundesteuer kennt nur das Steueramt. Von einem gemeldeten Mangel veröffentlicht das Amt eine geprüfte Fassung ohne Ihren Namen.</p></section>
    <section><h2 class="kern-heading-medium">Wie melde ich mich später an?</h2><p class="kern-body">Mit dem Personalausweis, den Sie ans Handy halten. Im Beispiel können Sie den Weg <a class="kern-link" href="#ausweis">schon ausprobieren</a>, ohne echten Ausweis.</p></section>
    <section><h2 class="kern-heading-medium">Ich komme nicht weiter</h2><p class="kern-body">Schreiben Sie dem Bürgerbüro. Die Antwort kommt in „Meine Vorgänge“ an.</p><div class="knoepfe">${link('Frage stellen', 'frage')}</div></section></div>`;
}

function frageNeu(z: Zustand, f: Fehler[]): Html {
  const falsch = f.some((x) => x.feld === 'thema');
  return html`<p><a class="kern-link" href="#anliegen">Zurück zu allen Anliegen</a></p>${kopf('Frage ans Bürgerbüro', 'Die Antwort kommt an diesem Vorgang an. Ist ein Termin nötig, bietet das Bürgerbüro gleich welche an.')}${fehlerliste(f)}
    <form id="frage" novalidate class="formular"><div class="kern-form-input${falsch && ' kern-form-input--error'}"><label class="kern-label" for="thema">Thema</label>
      ${falsch && html`<p class="kern-error" id="thema-fehler"><span class="kern-icon kern-icon--danger" aria-hidden="true"></span><span class="kern-body">Wählen Sie ein Thema aus.</span></p>`}
      <div class="kern-form-input__select-wrapper"><select class="kern-form-input__select" id="thema" name="thema" ${falsch && new Html('aria-invalid="true" aria-describedby="thema-fehler"')}><option value="">Bitte wählen</option>${THEMEN.map((t) => html`<option ${z.felder['thema'] === t && 'selected'}>${t}</option>`)}</select></div></div>
      ${feld(z, f, 'nachricht', 'Ihre Frage', { mehrzeilig: true, hilfe: 'Bitte keine echten Daten eingeben, das hier ist ein Beispiel.' })}
      ${anhaenge(z, 'frage', DATEIEN.buerger)}
      <button type="submit" class="kern-btn kern-btn--primary"><span class="kern-label">Frage absenden</span></button></form>`;
}

export const angehaengt = (z: Zustand, wo: string): string[] =>
  z.anlagen.filter((x) => x.startsWith(`${wo}:`)).map((x) => x.slice(wo.length + 1));
const gross = (n: number) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`);
const dateiZeile = (d: Datei, entfernen = false) => html`<li><a class="kern-link" href="/anhang/${d.id}" download>${d.name}</a> <small>${gross(d.groesse)}${!d.geprueft && ', nicht auf Viren geprüft'}</small>${entfernen && html` <button type="button" class="alslink" data-tun="anhang-weg" data-wert="${d.id}" aria-label="Entfernen: ${d.name}">Entfernen</button>`}</li>`;
/** Dateien an einer Nachricht. Im Beispiel gibt es nur die Namen. */
const dateiListe = (z: Zustand, vorgang: string, namen: string[]) => namen.length > 0 && html`<ul class="dateien" aria-label="Anhänge">${namen.map((n) => { const d = z.dateien?.find((x) => x.vorgang === vorgang && x.name === n); return d ? dateiZeile(d) : html`<li>${n}</li>`; })}</ul>`;
/** Verlangte Unterlagen an einem Vorgang, in der Webapp mit den Dateien dazu. */
export const belege = (z: Zustand, vorgang: string, arten: string[], leer = 'keine'): Html | string => (!arten.length ? leer : !z.dateien ? arten.join(', ') : html`<ul class="dateien">${arten.map((a) => { const d = z.dateien!.filter((x) => x.vorgang === vorgang && x.art === a); return html`<li>${a.replace(/\.jpg$/, '')}${d.length > 0 && html`<ul>${d.map((x) => dateiZeile(x))}</ul>`}</li>`; })}</ul>`);
const wartend = (z: Zustand, wo: string, art: string) => z.dateien?.filter((d) => !d.vorgang && d.platz === wo && d.art === art) ?? [];
const waehler = (wo: string, art: string) => html`<label class="kern-btn kern-btn--secondary kern-btn--small datei"><span class="kern-label">Datei wählen</span><input type="file" id="datei-${wo}-${art.replace(/\W/g, '-')}" data-platz="${wo}" data-art="${art}" accept="${/\.jpg$/.test(art) ? 'image/jpeg,image/png' : 'application/pdf,image/jpeg,image/png'}" multiple aria-label="Datei wählen${art && `: ${art.replace(/\.jpg$/, '')}`}"></label>`;
export const dateiHinweis = (): string => (BETRIEB.echt ? 'PDF, JPEG oder PNG, höchstens 10 MB je Datei. Aufnahmeort und Kameradaten werden aus Bildern entfernt. Fehlt etwas, fragt das Amt nach.' : 'Hier hängen Sie nur Beispieldateien an. Fehlt etwas, fragt das Amt nach.');
export function unterlagen(z: Zustand, wo: string, liste: string[]): Html {
  if (BETRIEB.echt) return html`<ul class="unterlagen">${liste.map((x) => { const da = wartend(z, wo, x); return html`<li><div><b>${x.replace(/\.jpg$/, '')}</b>${da.length ? html`<ul class="dateien">${da.map((d) => dateiZeile(d, true))}</ul>` : html`<small>noch nicht angehängt</small>`}</div>${waehler(wo, x)}</li>`; })}</ul>`;
  const dabei = angehaengt(z, wo);
  return html`<ul class="unterlagen">${liste.map((x) => html`<li><span><b>${x}</b><small>${dabei.includes(x) ? 'Beispieldatei angehängt' : 'noch nicht angehängt'}</small></span>
    <button type="button" class="kern-btn kern-btn--secondary kern-btn--small" data-tun="anlage" data-wert="${wo}:${x}" aria-label="${dabei.includes(x) ? 'Entfernen' : 'Beispieldatei anhängen'}: ${x}"><span class="kern-label">${dabei.includes(x) ? 'Entfernen' : 'Beispieldatei anhängen'}</span></button></li>`)}</ul>`;
}
function vereinNeu(z: Zustand, f: Fehler[]): Html {
  return html`<p><a class="kern-link" href="#anliegen">Zurück zu allen Anliegen</a></p>
    ${kopf('Zuschuss beantragen', `Für: ${z.inhaber.verein}. ${BETRIEB.echt ? 'Beim Neuladen oder Abmelden gehen angefangene Eingaben verloren.' : 'Ihre Eingaben bleiben erhalten, bis Sie den Antrag absenden.'}`, knopf('Mit Beispiel ausfüllen', 'beispiel', 'secondary'))}
    ${fehlerliste(f)}
    <form id="antrag" novalidate class="formular">
      <fieldset class="kern-fieldset"><legend class="kern-label kern-label--large">Vorhaben</legend><div class="kern-fieldset__body">
        ${feld(z, f, 'zweck', 'Wofür brauchen Sie den Zuschuss?', { hilfe: 'Eine kurze Überschrift genügt.' })}
        ${feld(z, f, 'beschreibung', 'Was haben Sie vor?', { mehrzeilig: true, hilfe: 'Wer hat etwas davon, und was wird angeschafft oder veranstaltet?' })}
        <div class="nebeneinander">${feld(z, f, 'beginn', 'Beginn', { typ: 'date' })}${feld(z, f, 'ende', 'Ende', { typ: 'date' })}</div></div></fieldset>
      <fieldset class="kern-fieldset"><legend class="kern-label kern-label--large">Geld</legend><div class="kern-fieldset__body">
        <div class="nebeneinander">${feld(z, f, 'kosten', 'Gesamtkosten in Euro', { modus: 'decimal' })}${feld(z, f, 'betrag', 'Gewünschter Zuschuss in Euro', { modus: 'decimal' })}</div>
        <p class="kern-body" id="grenze" aria-live="polite">${grenzeText(z.felder['kosten'] ?? '')}</p></div></fieldset>
      <fieldset class="kern-fieldset"><legend class="kern-label kern-label--large">Unterlagen</legend><div class="kern-fieldset__body">
        <p class="kern-body">${dateiHinweis()}</p>${unterlagen(z, 'neu', ANLAGEN)}</div></fieldset>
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
    <p class="neben">Vorbereitet von ${a.vorschlag?.von}${a.bescheidAm && `, freigegeben von ${a.bescheidVon ?? NAMEN.freigabe}`}. Im echten Betrieb steht hier die Rechtsbehelfsbelehrung.</p></article>`;
}

function aufgabe(z: Zustand, a: Antrag, r: Rolle, f: Fehler[]): Html {
  const box = (titel: string, inhalt: Html, art = '') => html`<section class="aufgabe ${art}"><h2 class="kern-heading-medium">${titel}</h2>${inhalt}</section>`;
  if (darf(a, r, 'antworten')) return box('Rückfrage beantworten', html`<blockquote>${a.rueckfragen.at(-1)!.frage}</blockquote>${fehlerliste(f)}
    ${feld(z, f, 'antwort', 'Ihre Antwort', { mehrzeilig: true })}${ANLAGEN.some((x) => !a.anlagen.includes(x)) && html`<p class="kern-body"><b>Fehlende Unterlagen</b></p>${unterlagen(z, a.id, ANLAGEN.filter((x) => !a.anlagen.includes(x)))}`}
    <div class="knoepfe">${knopf('Antwort senden', 'antworten')}</div>`);
  if (darf(a, r, 'nachweisen')) return box('Verwendungsnachweis einreichen', html`<p class="kern-body">Frist: ${datum(nachweisFrist(a))}. Geplant waren Kosten von ${euro(a.kosten)}.</p>${fehlerliste(f)}
    ${feld(z, f, 'ausgaben', 'Tatsächliche Kosten in Euro', { modus: 'decimal' })}${feld(z, f, 'bericht', 'Was wurde erreicht?', { mehrzeilig: true, hilfe: 'Zwei bis drei Sätze genügen.' })}
    ${unterlagen(z, a.id, ['Rechnungen und Belege'])}<div class="knoepfe">${knopf('Nachweis einreichen', 'nachweisen')}</div>`);
  if (darf(a, r, 'vorschlagen')) {
    const art = z.felder['art'] ?? 'bewilligen';
    const punkte = pruefpunkte(a);
    const fehlt = punkte.some((p) => !p.ok);
    const entscheiden = box('Entscheidung vorschlagen', html`${fehlerliste(f.filter((x) => x.feld !== 'frage'))}<fieldset class="kern-fieldset"><legend class="kern-label">Vorschlag</legend><div class="kern-fieldset__body">
        ${[['bewilligen', 'Bewilligen'], ['ablehnen', 'Ablehnen']].map(([w, t]) => html`<div class="kern-form-check"><input class="kern-form-check__radio" type="radio" name="art" id="art-${w}" value="${w}" ${art === w && new Html('checked')}><label class="kern-label" for="art-${w}">${t}</label></div>`)}</div></fieldset>
        <div id="nur-ja" ${art === 'ablehnen' && new Html('hidden')}>${feld(z, f, 'bewilligt', 'Zuschuss in Euro', { modus: 'decimal', hilfe: `Beantragt ${euro(a.betrag)}, möglich ${euro(hoechstens(a.kosten))}` })}</div>
        ${feld(z, f, 'begruendung', 'Begründung für den Bescheid', { mehrzeilig: true })}<div class="knoepfe">${knopf('Zur Freigabe geben', 'vorschlagen')}</div>`);
    const nachfragen = html`<details class="aufgabe" ${(f.some((x) => x.feld === 'frage') || !!z.felder['frage'] || fehlt) && new Html('open')}><summary class="kern-title">Rückfrage an den Verein stellen</summary>${fehlerliste(f.filter((x) => x.feld === 'frage'))}
        ${feld(z, f, 'frage', 'Ihre Frage', { mehrzeilig: true })}<div class="knoepfe">${knopf('Rückfrage senden', 'fragen', 'secondary')}</div></details>`;
    return html`${box('Automatische Vorprüfung', html`<ul class="punkte">${punkte.map((p) => html`<li><span class="kern-icon kern-icon--${p.ok ? 'success' : 'warning'}" role="img" aria-label="${p.ok ? 'In Ordnung' : 'Bitte prüfen'}"></span><span>${p.text}</span></li>`)}</ul><p class="neben">Die Entscheidung trifft immer ein Mensch.</p>`, 'ruhig')}
      ${a.zurueck && hinweis('warning', 'Zurück von der Freigabe', a.zurueck)}
      ${fehlt ? [nachfragen, entscheiden] : [entscheiden, nachfragen]}`;
  }
  if (darf(a, r, 'freigeben')) return box('Bescheid freigeben', html`<p class="kern-body">Vorbereitet von ${a.vorschlag!.von}. Erst mit Ihrer Freigabe geht der Bescheid an den Verein.</p>${bescheid(a)}${fehlerliste(f)}
    <div class="knoepfe">${knopf('Freigeben und zustellen', 'freigeben')}</div>
    <details ${!!f.length && new Html('open')}><summary class="kern-title">Nicht einverstanden?</summary>${feld(z, f, 'hinweis', 'Hinweis an die Sachbearbeitung', { mehrzeilig: true })}<div class="knoepfe">${knopf('Zurückgeben', 'zurueckgeben', 'secondary')}</div></details>`);
  if (darf(a, r, 'abschliessen')) {
    const z_ = zuViel(a);
    return box('Nachweis prüfen', html`<dl class="kern-description-list">${paar('Geplante Kosten', euro(a.kosten))}${paar('Tatsächliche Kosten', euro(a.nachweis!.ausgaben))}${paar('Bericht', a.nachweis!.bericht)}${paar('Belege', !a.nachweis!.belege ? 'fehlen' : z.dateien ? belege(z, a.id, ['Rechnungen und Belege']) : 'liegen vor')}</dl>
      ${z_ > 0 ? hinweis('warning', `${euro(z_)} zu viel gezahlt`, `Die Kosten waren niedriger als geplant. Der Zuschuss sinkt auf ${euro(a.vorschlag!.betrag - z_)}.`) : html`<p class="kern-body">Der Zuschuss bleibt innerhalb der Richtlinie.</p>`}
      <div class="knoepfe">${knopf(z_ > 0 ? 'Abschließen und zurückfordern' : 'Nachweis anerkennen', 'abschliessen')}</div>`);
  }
  return html``;
}

const NAECHSTE: Partial<Record<Status, [Rolle, string]>> = {
  eingereicht: ['amt', `${NAMEN.amt} aus der Vereinsförderung prüft den Antrag.`], rueckfrage: ['verein', 'Der Verein beantwortet die Rückfrage.'],
  freigabe: ['freigabe', `${NAMEN.freigabe} gibt den Bescheid als zweite Person frei.`], bewilligt: ['kasse', `${NAMEN.kasse} aus der Kämmerei zahlt den Zuschuss aus.`],
  ausgezahlt: ['verein', 'Der Verein reicht den Verwendungsnachweis ein.'], nachweis: ['amt', `${NAMEN.amt} aus der Vereinsförderung prüft den Nachweis.`],
};
/** Führt in das Konto, das als Nächstes dran ist. Innerhalb der Kommune steht dort der Name der Person. */
export function wechsel(von: Seite, als: Fuer | Amtsrolle, id: string, text: string, zeigen = true): Html {
  const s: Seite = als in ROLLEN ? 'kommune' : 'buerger';
  const name = s === 'buerger' ? ICH : von === 'buerger' ? 'Musterstadt' : ROLLEN[als as Amtsrolle].name;
  return html`<div class="weiter"><p><b>So geht es weiter:</b> ${text}</p>${zeigen && !BETRIEB.echt && html`<a class="kern-btn kern-btn--secondary" href="${s === von ? '' : DATEI[s]}#als-${als}/${id}"><span class="kern-label">Als ${name} ansehen</span></a>`}</div>`;
}

function vorgang(z: Zustand, a: Antrag, k: Konto, f: Fehler[]): Html {
  const n = NAECHSTE[a.status];
  const r = rolleImAntrag(k);
  if (!r) return nichtGefunden();
  if (r === 'kasse') return auszahlung(a);
  const antrag = html`<section><h2 class="kern-heading-medium">Antrag</h2><p class="kern-body">${a.beschreibung}</p>
        <dl class="kern-description-list">${paar('Zeitraum', `${datum(a.beginn)} bis ${datum(a.ende)}`)}${paar('Gesamtkosten', euro(a.kosten))}${paar('Beantragt', euro(a.betrag))}${paar('Unterlagen', belege(z, a.id, a.anlagen))}</dl></section>`;
  return html`<p><a class="kern-link" href="#vorgaenge">Zurück zu den Vorgängen</a></p>
    ${kopf(a.zweck, html`${a.verein}, Aktenzeichen ${a.id.toUpperCase()}`, marke(a.status))}${weg(a)}
    <div class="spalten"><div>
      ${n && n[0] !== r && wechsel(k.seite, n[0] === 'verein' ? 'verein' : AMT_ZU[n[0]], a.id, n[1], n[0] !== 'verein' || a.verein === EIGENER_VEREIN)}
      ${a.status === 'abgeschlossen' && hinweis('success', 'Vorgang abgeschlossen', a.rueckzahlung ? `${euro(a.rueckzahlung)} werden zurückgefordert.` : 'Der Nachweis ist anerkannt.')}
      ${r !== 'verein' && antrag /* Das Amt liest erst den Antrag und entscheidet dann. */}
      ${aufgabe(z, a, r, f)}
      ${a.bescheidAm && html`<section><h2 class="kern-heading-medium">Bescheid</h2>${bescheid(a)}</section>`}
      ${r === 'verein' && antrag}
    </div><aside><h2 class="kern-heading-small">Verlauf</h2><ol class="verlauf">${[...a.verlauf].reverse().map((e) => html`<li><b>${e.was}</b><small>${e.wer}, ${kurz(e.am)}</small></li>`)}</ol>
      ${a.rueckfragen.map((q) => html`<div class="frage"><h3 class="kern-title">Rückfrage</h3><p>${q.frage}</p>${q.antwort && html`<p><b>Antwort:</b> ${q.antwort}</p>`}</div>`)}</aside></div>`;
}
const zahlTitel = (a: Antrag) => `Zuschuss ${a.id.toUpperCase()}`;
/** Die Kämmerei bekommt nur, was sie zum Auszahlen braucht. */
function auszahlung(a: Antrag): Html {
  const n = NAECHSTE[a.status];
  return html`<p><a class="kern-link" href="#vorgaenge">Zurück zu den Vorgängen</a></p>${kopf(zahlTitel(a), a.verein, marke(a.status))}
    <div class="schmal">${n && n[0] !== 'kasse' && wechsel('kommune', n[0] === 'verein' ? 'verein' : AMT_ZU[n[0]], a.id, n[1], n[0] !== 'verein' || a.verein === EIGENER_VEREIN)}
      <dl class="kern-description-list">${paar('Empfänger', a.verein)}${paar('Betrag', euro(a.vorschlag?.betrag ?? 0))}${paar('Freigegeben', a.bescheidAm ? `${a.bescheidVon ?? NAMEN.freigabe}, ${datum(a.bescheidAm)}` : 'noch nicht')}${a.rueckzahlung ? paar('Zurückzufordern', euro(a.rueckzahlung)) : ''}</dl>
      ${darf(a, 'kasse', 'auszahlen') && html`<section class="aufgabe"><h2 class="kern-heading-medium">Zuschuss auszahlen</h2><p class="kern-body">Der Bescheid ist zugestellt. Im echten Betrieb geht die Zahlung an das Kassenprogramm der Stadt.</p><div class="knoepfe">${knopf('Als ausgezahlt vermerken', 'auszahlen')}</div></section>`}
      <p class="neben">Antrag, Rückfragen und Unterlagen bleiben in der Vereinsförderung.</p></div>`;
}

export const anhaenge = (z: Zustand, wo: string, dateien: string[], titel = 'Datei anhängen') => html`<details class="anhaenge" id="anhaenge-${wo}" ${angehaengt(z, wo).length > 0 && new Html('open')}><summary>${titel}</summary>
  ${BETRIEB.echt ? html`<p class="neben">PDF, JPEG oder PNG, höchstens 10 MB je Datei. Aufnahmeort und Kameradaten werden aus Bildern entfernt.</p>${wo === 'mangel' ? unterlagen(z, wo, dateien) : html`<ul class="dateien">${wartend(z, wo, '').map((d) => dateiZeile(d, true))}</ul>${waehler(wo, '')}`}`
    : html`<p class="neben">Im Beispiel gibt es nur vorbereitete Dateien. Echte Dateien nimmt die Seite nicht an.</p>${unterlagen(z, wo, dateien)}`}</details>`;
export const haken = (z: Zustand, id: string, text: string, an: boolean) =>
  html`<div class="kern-form-check"><input class="kern-form-check__checkbox" type="checkbox" id="${id}" name="${id}" ${(z.felder[id] ? z.felder[id] === 'ja' : an) && new Html('checked')}><label class="kern-label" for="${id}">${text}</label></div>`;

function videogespraech(z: Zustand, a: Anfrage, s: Seite, f: Fehler[]): Html {
  const buerger = s === 'buerger';
  const besitzer: Fuer | undefined = (['ich', 'verein'] as const).find((x) => INHABER[x] === a.wer);
  const eigener = !!besitzer;
  const dort = besitzer ?? 'ich';
  const box = (titel: string, inhalt: Html) => html`<section class="aufgabe"><h2 class="kern-heading-medium">${titel}</h2>${inhalt}</section>`;
  const kachel = (name: string, klein: string, eigene = false) =>
    html`<li class="${eigene && 'ich'}"><span class="kopfbild" aria-hidden="true">${name.split(' ').slice(0, 2).map((w) => w[0]).join('')}</span><b>${name}</b><span>${klein}</span></li>`;
  switch (a.video) {
    case 'geplant': return buerger
      ? box('Videogespräch', html`<p class="kern-body">Sie brauchen nur diesen Browser. Es wird nichts aufgezeichnet. ${BETRIEB.dienste.video ? 'Zum Gespräch öffnet sich ein eigenes Fenster bei OpenTalk. Den Zugang dazu gibt es erst, wenn das Bürgerbüro Sie hereinlässt.' : 'Im Beispiel können Sie schon jetzt hinein, Kamera und Mikrofon bleiben aus.'}</p><div class="knoepfe">${knopf('Warteraum betreten', 'warten')}</div>`)
      : wechsel(s, dort, a.id, `${a.wer} betritt zum Termin den Warteraum. Danach lassen Sie ${a.wer} herein.`, eigener);
    case 'wartet': return buerger
      ? html`${box('Sie sind im Warteraum', html`<p class="kern-body">Das Bürgerbüro sieht, dass Sie da sind, und lässt Sie herein.</p><div class="knoepfe">${knopf('Warteraum verlassen', 'verlassen', 'secondary')}</div>`)}${wechsel(s, 'buero', a.id, 'Das Bürgerbüro lässt Sie herein.')}`
      : box(`${a.wer} wartet`, html`<p class="kern-body">Ohne Ihr Zutun kommt niemand ins Gespräch. Wer hier wartet, hat sich mit dem eigenen Konto angemeldet.</p><div class="knoepfe">${knopf('Hereinlassen', 'hereinlassen')}</div>`);
    case 'laeuft': return html`<section class="gespraech" aria-labelledby="gespraech"><h2 class="kern-heading-medium" id="gespraech">Gespräch läuft</h2>
      <ul>${kachel(buerger ? BUERO_PERSON : a.wer, buerger ? BUERO : 'per Video zugeschaltet')}${kachel(buerger ? a.wer : BUERO_PERSON, 'Sie', true)}</ul>
      ${!BETRIEB.dienste.video ? html`<p>Nachgestellt: Kamera und Mikrofon sind aus, es wird nichts übertragen.</p>`
        : z.raum ? html`<p>${BETRIEB.dienste.video === 'test' ? 'Der Videodienst ist hier nachgestellt: Kamera und Mikrofon bleiben aus.' : 'Das Gespräch öffnet sich in einem neuen Fenster bei OpenTalk. Geben Sie den Link niemandem weiter.'}</p>`
        : html`<p>Der Videodienst antwortet gerade nicht. Diese Seite versucht es gleich noch einmal. Sonst rufen Sie bitte an oder verschieben Sie den Termin.</p>`}
      <div class="knoepfe">${z.raum && html`<a class="kern-btn kern-btn--primary" href="${z.raum}" target="_blank" rel="noopener noreferrer"><span class="kern-label">Videofenster öffnen</span></a>`}${knopf('Gespräch beenden', 'auflegen')}</div></section>
      ${!BETRIEB.echt && wechsel(s, buerger ? 'buero' : dort, a.id, 'So sieht die andere Seite das Gespräch.', eigener)}`;
    case 'beendet': return buerger
      ? wechsel(s, 'buero', a.id, 'Das Bürgerbüro schreibt auf, was Sie besprochen haben. Sie bekommen es als Nachricht.')
      : box('Ergebnis festhalten', html`${fehlerliste(f)}${feld(z, f, 'ergebnis', 'Was wurde besprochen?', { mehrzeilig: true, hilfe: `${a.wer} bekommt den Text als Nachricht.` })}<div class="knoepfe">${knopf('Ergebnis senden', 'festhalten')}</div>`);
    default: return html``;
  }
}

function anfrage(z: Zustand, a: Anfrage, s: Seite, f: Fehler[], heute: string): Html {
  const box = (titel: string, inhalt: Html) => html`<section class="aufgabe"><h2 class="kern-heading-medium">${titel}</h2>${inhalt}</section>`;
  const wer = (von: Seite) => (von === 'kommune' ? BUERO : a.wer);
  const buerger = s === 'buerger';
  const bis = antwortBis(a);
  const spaet = !!bis && bis < heute;
  const fehlerIn = (...felder: string[]) => fehlerliste(f.filter((x) => felder.includes(x.feld)));
  const belegt = imGespraech(a);
  return html`<p><a class="kern-link" href="#vorgaenge">Zurück zu den Vorgängen</a></p>
    ${kopf(a.thema, html`${buerger ? 'Frage ans Bürgerbüro' : `Frage von ${a.wer}`}, Aktenzeichen ${a.id.toUpperCase()}`, frageMarke(a))}
    <div class="schmal">
      ${a.termin && hinweis('success', terminText(a.termin), a.video === 'fertig' ? 'Das Videogespräch ist beendet. Das Ergebnis steht unten bei den Nachrichten.' : a.video ? (buerger ? 'Videogespräch mit dem Bürgerbüro. Der Zugang steht nur hier im Vorgang.' : `Videogespräch mit ${a.wer}`) : buerger ? `${BUERO}. Der Termin steht auch in Ihrer Übersicht.` : `Termin von ${a.wer}`)}
      ${a.status !== 'erledigt' && videogespraech(z, a, s, f)}
      ${a.termin && a.status !== 'erledigt' && !belegt && a.video !== 'fertig' && html`<details class="aufgabe" ${f.some((x) => x.feld === 'absage') && new Html('open')}><summary class="kern-title">Termin absagen oder verschieben</summary>${fehlerIn('absage')}
        ${feld(z, f, 'absage', buerger ? 'Grund' : 'Grund für die Absage', { wahl: buerger, hilfe: buerger ? 'Danach können Sie gleich einen neuen Termin wählen.' : `${a.wer} liest den Grund und bekommt drei neue Termine angeboten.` })}<div class="knoepfe">${knopf('Termin absagen', 'absagen', 'secondary')}</div></details>`}
      <section><h2 class="kern-heading-medium">Nachrichten</h2><ol class="nachrichten">${a.nachrichten.map((n) => html`<li class="${n.von === s && 'eigene'}"><p>${n.text}</p>
        ${dateiListe(z, a.id, n.dateien)}
        <small>${n.von === s && buerger ? 'Sie' : wer(n.von)}, ${kurz(n.am)}${n.von === s && (n.gelesen ? `, gelesen am ${kurz(n.gelesen)}` : ', noch nicht gelesen')}</small></li>`)}</ol></section>
      ${bis && (spaet ? hinweis('warning', buerger ? 'Die Antwort dauert länger als geplant' : 'Antwort ist überfällig', `Vorgesehen war sie bis ${datum(bis)}.`)
        : html`<p class="kern-body"><b>${buerger ? 'Antwort voraussichtlich bis' : 'Zu beantworten bis'} ${datum(bis)}.</b> Vorgesehen sind ${ANTWORT_WERKTAGE} Werktage.</p>`)}
      ${buerger && a.angebot.length > 0 && box('Termin wählen', html`${a.videoMoeglich && html`<fieldset class="kern-fieldset"><legend class="kern-label">Wie möchten Sie sprechen?</legend><div class="kern-fieldset__body">
        ${[['buero', 'Im Bürgerbüro'], ['video', 'Per Video']].map(([w, t]) => html`<div class="kern-form-check"><input class="kern-form-check__radio" type="radio" name="ort" id="ort-${w}" value="${w}" ${(z.felder['ort'] ?? 'buero') === w && new Html('checked')}><label class="kern-label" for="ort-${w}">${t}</label></div>`)}</div></fieldset>`}
        <ul class="termine">${a.angebot.map((t) => html`<li><button type="button" class="kern-btn kern-btn--secondary" data-tun="buchen" data-wert="${t}"><span class="kern-label">${terminText(t)}</span></button></li>`)}</ul><p class="neben">Sie brauchen keinen Termin? Dann schließen Sie die Frage unten ab.</p>`)}
      ${buerger && a.status === 'offen' && !belegt && wechsel(s, 'buero', a.id, 'Das Bürgerbüro liest Ihre Frage und antwortet hier.')}
      ${buerger && a.status !== 'erledigt' && html`<section>${fehlerIn('nachricht')}${feld(z, f, 'nachricht', 'Weitere Nachricht schreiben', { mehrzeilig: true })}${anhaenge(z, a.id, DATEIEN[s])}<div class="knoepfe">${knopf('Nachricht senden', 'schreiben', 'secondary')}${a.status === 'beantwortet' && !belegt && knopf('Frage ist geklärt', 'erledigen', 'tertiary')}</div></section>`}
      ${!buerger && a.status === 'offen' && box('Antworten', html`${fehlerIn('auskunft')}${feld(z, f, 'auskunft', 'Antwort des Bürgerbüros', { mehrzeilig: true, ...(BAUSTEINE[a.thema] ? { hilfe: 'Vorschlag aus den Textbausteinen der Stadt. Bitte prüfen und anpassen.' } : {}) })}
        ${anhaenge(z, a.id, DATEIEN[s])}
        ${!a.termin && html`<div>${haken(z, 'mit-termin', 'Drei freie Termine anbieten', true)}${haken(z, 'mit-video', 'Termin auch per Video ermöglichen', false)}</div>`}
        <div class="knoepfe">${knopf('Antwort senden', 'auskunft')}</div>`)}
      ${!buerger && a.status === 'beantwortet' && !a.video && wechsel(s, a.wer === EIGENER_VEREIN ? 'verein' : 'ich', a.id, a.angebot.length ? `${a.wer} wählt einen Termin.` : `${a.wer} kann nachfragen oder die Frage abschließen.`, a.wer === ICH || a.wer === EIGENER_VEREIN)}
      ${!buerger && html`<section class="intern"><h2 class="kern-heading-medium">Interne Notizen</h2><p class="neben">Nur für die Verwaltung. ${a.wer} sieht das nicht.</p>
        ${a.notizen.length > 0 && html`<ul>${a.notizen.map((n) => html`<li><p>${n.text}</p><small>${n.wer}, ${kurz(n.am)}</small></li>`)}</ul>`}
        ${fehlerIn('notiz')}${feld(z, f, 'notiz', 'Neue Notiz', { mehrzeilig: true })}<div class="knoepfe">${knopf('Notiz speichern', 'notieren', 'secondary')}</div></section>`}
    </div>`;
}

/* ---------- Kommune ---------- */
const anzahl = (n: number, eins: string, viele: string) => (n === 0 ? 'Gerade liegt nichts an.' : n === 1 ? eins : viele.replace('#', String(n)));
export const aufgaben = (zeilen: Zeile[], leer = 'Gerade liegt nichts an.') => (zeilen.length ? html`<ul class="zutun breit">${zeilen.map((x) => html`<li><div><a class="kern-link" href="#${x.id}">${x.titel}</a><small>${x.klein}</small></div><b>${x.rechts}</b></li>`)}</ul>` : html`<p class="kern-body">${leer}</p>`);
function kommuneStart(z: Zustand, k: Konto, heute: string): Html {
  if (z.rolle === 'beteiligung') return befragungenAmt(z, heute);
  const auftraege = amtsAufgaben(z, k);
  if (z.rolle === 'steuer' || z.rolle === 'standesamt') return html`${kopf('Heute', anzahl(auftraege.length, 'Eine Aufgabe wartet auf Sie.', '# Aufgaben warten auf Sie.'))}
    <section><h2 class="kern-heading-medium">Zu erledigen</h2>${aufgaben(auftraege)}</section>`;
  if (istFachamt(z.rolle)) {
    const dran = z.maengel.filter((m) => siehtMeldung(m, k) && amtDran(m, heute));
    const laufend = z.maengel.filter((m) => siehtMeldung(m, k) && m.stand === 'inArbeit' && !amtDran(m, heute));
    const zeile = (m: Mangel, titel: string): Zeile => ({ id: m.id, titel, klein: m.ort, mitte: '', rechts: `bis ${kurz(faellig(m)!)}` });
    return html`${kopf('Heute', anzahl(dran.length + auftraege.length, 'Eine Aufgabe wartet auf Sie.', '# Aufgaben warten auf Sie.'))}
      <section><h2 class="kern-heading-medium">Zu erledigen</h2>${aufgaben([...dran.map((m) => zeile(m, `${artName(m.art)}: ${m.stand === 'inArbeit' ? 'Zwischenstand geben' : 'Meldung prüfen'}`)), ...auftraege])}</section>
      ${laufend.length > 0 && html`<section><h2 class="kern-heading-medium">In Arbeit</h2>${aufgaben(laufend.map((m) => zeile(m, artName(m.art))))}</section>`}`;
  }
  if (z.rolle === 'buero') {
    const zeilen = z.anfragen.filter((a) => siehtAnfrage(a, k)).flatMap((a): Zeile[] => {
      const zeile = (titel: string, klein: string, rechts: string): Zeile[] => [{ id: a.id, titel: `${a.thema}: ${titel}`, klein, mitte: '', rechts }];
      if (a.video === 'wartet') return zeile('Ins Videogespräch hereinlassen', `${a.wer} ist im Warteraum`, 'jetzt');
      if (a.video === 'beendet') return zeile('Ergebnis festhalten', `Videogespräch mit ${a.wer}`, 'jetzt');
      return a.status === 'offen' ? zeile('Frage beantworten', a.wer, `bis ${kurz(antwortBis(a)!)}`) : [];
    });
    return html`${kopf('Heute', anzahl(zeilen.length + auftraege.length, 'Eine Aufgabe wartet auf Sie.', '# Aufgaben warten auf Sie.'))}
      <section><h2 class="kern-heading-medium">Zu erledigen</h2>${aufgaben([...zeilen, ...auftraege])}</section>
      <section><h2 class="kern-heading-medium">Gebuchte Termine</h2>${gebucht(alleTermine(z))}</section>`;
  }
  const r = rolleImAntrag(k);
  const dran = z.antraege.filter((a) => siehtAntrag(a, k) && AUFGABE[a.status]?.[0] === r);
  if (z.rolle === 'kasse') return html`${kopf('Heute', anzahl(dran.length, 'Eine Zahlung wartet auf Sie.', '# Zahlungen warten auf Sie.'))}
    <section><h2 class="kern-heading-medium">Auszuzahlen</h2>${aufgaben(dran.map((a) => ({ id: a.id, titel: zahlTitel(a), klein: `${a.verein}, freigegeben am ${kurz(a.bescheidAm!)}`, mitte: '', rechts: euro(a.vorschlag!.betrag) })), 'Alle bewilligten Zuschüsse sind ausgezahlt.')}</section>`;
  return html`${kopf('Heute', anzahl(dran.length, 'Eine Aufgabe wartet auf Sie.', '# Aufgaben warten auf Sie.'))}
    <section><h2 class="kern-heading-medium">${z.rolle === 'leitung' ? 'Freizugeben' : 'Zu erledigen'}</h2>${aufgaben(dran.map((a) => ({ id: a.id, titel: `${a.zweck}: ${AUFGABE[a.status]![1]}`, klein: a.verein, mitte: '', rechts: `seit ${kurz(a.verlauf.at(-1)!.am)}` })))}</section>`;
}
function kommuneVorgaenge(z: Zustand, k: Konto): Html {
  if (istFachamt(z.rolle)) return html`${kopf('Vorgänge', `Gemeldete Mängel, für die ${ROLLEN[z.rolle].stelle} zuständig ist.`)}${gruppe('Mängel', neueste(z.maengel.filter((m) => siehtMeldung(m, k))).map(alsZeile('kommune')), 'Noch keine Meldungen.')}${z.rolle === 'bauhof' && auftragsListe(z, k, 'Sperrmüll')}`;
  if (z.rolle === 'steuer') return html`${kopf('Vorgänge', 'An- und Abmeldungen von Hunden. Kein anderes Amt sieht sie.')}${auftragsListe(z, k, 'Hundesteuer')}`;
  if (z.rolle === 'standesamt') return html`${kopf('Vorgänge', 'Bestellte Geburts-, Ehe- und Sterbeurkunden.')}${auftragsListe(z, k, 'Urkunden')}`;
  if (z.rolle === 'buero') return html`${kopf('Vorgänge', 'Alles, was im Bürgerbüro und im Fundbüro läuft.')}${gruppe('Fragen und Termine', neueste(z.anfragen.filter((a) => siehtAnfrage(a, k))).map(alsZeile('kommune')), 'Noch keine Fragen.')}${auftragsListe(z, k, 'Parkausweise und Fundsachen')}${fundbuero(z)}`;
  const antraege = z.antraege.filter((a) => siehtAntrag(a, k));
  if (z.rolle === 'kasse') return html`${kopf('Vorgänge', 'Bewilligte Zuschüsse. Den Antrag dazu sieht nur die Vereinsförderung.')}${gruppe('Zahlungen', antraege.map(alsZahlung), 'Noch keine Zahlungen.', 'Stand', 'Zuschuss', true)}`;
  return html`${kopf('Vorgänge', 'Alle Zuschüsse für Vereine.')}${gruppe('Zuschüsse', neueste(antraege).map(alsZeile('kommune')), 'Noch keine Anträge.')}`;
}
const alsZahlung = (a: Antrag): Zeile => ({ id: a.id, titel: zahlTitel(a), klein: a.verein, mitte: marke(a.status), rechts: euro(a.vorschlag?.betrag ?? 0) });

function einstellungen(z: Zustand): Html {
  const leer = ohneTreffer(alleEintraege(z.geaendert), z.suchen).length;
  return html`${kopf('Einstellungen', 'Sie pflegen die Plattform. Vorgänge von Bürgern und Vereinen sehen Sie nicht.')}
    <section><h2 class="kern-heading-medium">Pflegen</h2><ul class="zutun">
      <li><a class="kern-link" href="#anliegen">Auskunftsseiten</a><small>${leer === 0 ? 'Alle Suchwörter führen zu einer Seite.' : leer === 1 ? 'Ein Suchwort führt noch zu keiner Seite.' : `${leer} Suchwörter führen noch zu keiner Seite.`}</small></li>
      <li><a class="kern-link" href="#termine">Terminzeiten</a><small>Wann das Bürgerbüro Termine anbietet</small></li></ul></section>
    <section><h2 class="kern-heading-medium">Wer was sieht</h2><p class="kern-body">Was hier nicht steht, ist gesperrt.</p><ul class="auswahl">${Object.values(ROLLEN).map((x) => html`<li><div><b>${x.stelle}</b><p>${x.sieht}</p></div><small>${x.name}</small></li>`)}</ul></section>`;
}
function haushalt(z: Zustand, k: Konto): Html {
  const t = topf(z.antraege);
  const breite = (n: number) => html`data-breite="${(Math.max(0, n) / REGEL.topf) * 100}"`;
  const betraege = (s: Status[]) => z.antraege.filter((a) => siehtAntrag(a, k) && s.includes(a.status)).map((a): Zeile => ({ ...alsZahlung(a), ...(z.rolle === 'kasse' ? {} : { titel: a.zweck }) }));
  return html`${kopf('Vereinsförderung im Haushalt', 'So viel ist in diesem Jahr verplant.', knopf('Liste kopieren', 'kopieren', 'secondary'))}
    <section class="topf"><p class="zahl">${euro(t.frei)} <span>von ${euro(REGEL.topf)} noch frei</span></p>
      <div class="balken" aria-hidden="true"><i class="a" ${breite(t.ausgezahlt)}></i><i class="b" ${breite(t.bewilligt)}></i><i class="c" ${breite(t.beantragt)}></i></div>
      <dl class="zahlen"><div class="a"><dt>Ausgezahlt</dt><dd>${euro(t.ausgezahlt)}</dd></div><div class="b"><dt>Bewilligt, noch nicht ausgezahlt</dt><dd>${euro(t.bewilligt)}</dd></div><div class="c"><dt>Beantragt, noch offen</dt><dd>${euro(t.beantragt)}</dd></div></dl></section>
    ${gruppe('Auszuzahlen', betraege(['bewilligt']), 'Alle bewilligten Zuschüsse sind ausgezahlt.', 'Stand', 'Zuschuss', true)}
    ${gruppe('Ausgezahlt', betraege(['ausgezahlt', 'nachweis', 'abgeschlossen']), 'Noch keine Auszahlung.', 'Stand', 'Zuschuss', true)}`;
}

export function seite(z: Zustand, s: Seite, wo: string, f: Fehler[], heute: string): Html {
  const k = kontoVon(z, s);
  const antrag = z.antraege.find((x) => x.id === wo);
  if (antrag && siehtAntrag(antrag, k)) return vorgang(z, antrag, k, f);
  const frage = z.anfragen.find((x) => x.id === wo);
  if (frage && siehtAnfrage(frage, k)) return anfrage(z, frage, s, f, heute);
  const mangel = z.maengel.find((x) => x.id === wo);
  if (mangel) return siehtMeldung(mangel, k) ? meldung(z, mangel, k, f, heute) : s === 'buerger' ? meldungFuerAlle(z, mangel) : nichtGefunden();
  const auf = z.auftraege.find((x) => x.id === wo);
  if (auf && siehtAuftrag(auf, k)) return auftrag(z, auf, k, f, heute);
  const umfrage = z.befragungen.find((x) => x.id === wo);
  if (umfrage && k.seite === 'buerger') return befragung(z, umfrage, f, heute);
  if (umfrage?.ebene === 'stadt' && k.seite === 'kommune' && k.rolle === 'beteiligung') return befragungAmt(z, umfrage, heute);
  const [art, id] = [wo.split('-')[0]!, wo.slice(wo.indexOf('-') + 1)];
  if (k.seite === 'kommune') {
    if (art === 'start' && !darfBereich(k.rolle, 'start')) return einstellungen(z);
    if (!darfBereich(k.rolle, art)) return nichtGefunden();
    switch (art) {
      case 'start': return kommuneStart(z, k, heute);
      case 'vorgaenge': return kommuneVorgaenge(z, k);
      case 'haushalt': return haushalt(z, k);
      case 'einstellungen': return einstellungen(z);
      case 'termine': return termine(z, heute, f);
      case 'anliegen': return pflege(z, heute);
      case 'seite': return pflegeSeite(z, id, f);
      case 'befragung': return id === 'neu' ? befragungNeu(z, f) : nichtGefunden();
      default: return nichtGefunden();
    }
  }
  switch (art) {
    case 'start': return buergerStart(z, heute);
    case 'a': return anliegenSeite(z, id);
    case 'lage': return lage(z, id);
    case 'gruppe': return gruppenSeite(z, id);
    case 'termin': return terminWahl(z, id, heute);
    case 'anliegen': return anliegen(z);
    case 'frage': return frageNeu(z, f);
    case 'zuschuss': return k.fuer === 'verein' ? vereinNeu(z, f) : anliegenSeite(z, 'zuschuss');
    case 'mangel': return mangelNeu(z, f);
    case 'meldungen': return meldungen(z);
    case 'antrag': return antragNeu(z, wo, f, heute);
    case 'fundsachen': return fundsachen(z);
    case 'befragungen': return befragungen(z, heute);
    case 'ausweis': return anmelden(z);
    case 'hilfe': return hilfe();
    case 'vorgaenge': { const alle = meineVorgaenge(z); return html`${kopf('Meine Vorgänge', k.fuer === 'verein' ? `Alles, was für den Verein ${z.inhaber.verein} läuft.` : 'Ihre privaten Anträge, Fragen, Termine und Meldungen. Die Vorgänge Ihres Vereins sehen Sie, wenn Sie für ihn handeln.')}${alle.length ? tabelle(alle.map(alsZeile('buerger'))) : html`<p class="kern-body">Noch keine Vorgänge.</p>`}`; }
    default: return nichtGefunden();
  }
}
/** Menü und Schalter in der Kopfzeile. Punkte ohne Zugriff fehlen ganz. */
export const menue = (z: Zustand, s: Seite): [string, string][] => (s === 'kommune' ? ROLLEN[z.rolle].menue : [['start', 'Start'], ['anliegen', 'Anliegen'], ['vorgaenge', 'Meine Vorgänge'], ['hilfe', 'Hilfe']]);
export function schalter(z: Zustand, s: Seite, wo: string): Html {
  if (BETRIEB.echt && (s === 'kommune' || !z.inhaber.verein)) return html``;
  const wahl: [string, string][] = s === 'buerger' ? [['ich', 'mich selbst'], ['verein', z.inhaber.verein]] : Object.entries(ROLLEN).map(([r, x]) => [r, `${x.name}, ${x.stelle}`]);
  const an = s === 'buerger' ? z.fuer : z.rolle;
  // Auskunftsseiten sind für alle gleich, dort bleibt man beim Wechseln.
  const ziel = s === 'buerger' && /^(anliegen|hilfe|vorgaenge|meldungen|fundsachen|befragungen|(a|lage|gruppe)-)/.test(wo) ? wo : 'start';
  return html`<span id="schalter-name">${s === 'buerger' ? 'Ich handle für' : 'Ich arbeite als'}</span><details class="schalter"><summary aria-describedby="schalter-name">${wahl.find(([x]) => x === an)![1]}</summary><ul>${wahl.map(([x, name]) => html`<li><a href="#als-${x}/${ziel}" ${x === an && new Html('aria-current="true"')}>${name}</a></li>`)}</ul></details>`;
}
/** Welcher Menüpunkt zu einer Unterseite gehört. */
export function bereich(wo: string, s: Seite): string {
  if (/^(vf|fr|mm|an)-/.test(wo)) return 'vorgaenge';
  if (s === 'kommune') return /^(anliegen|termine|seite-)/.test(wo) ? 'einstellungen' : /^(bf-|befragung-)/.test(wo) ? 'start' : wo;
  if (wo === 'ausweis') return 'hilfe';
  return /^(frage|zuschuss|mangel|meldungen|fundsachen|befragungen|(antrag|bf|a|termin|lage|gruppe)-)/.test(wo) ? 'anliegen' : wo;
}
