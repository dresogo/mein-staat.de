// Ansichten für Mängel: melden, verfolgen und beheben. Fremde sehen nur, was oeffentlich() herausgibt.
import { html, Html } from './html.ts';
import { datum, type Fehler } from './zuschuss.ts';
import { ICH } from './anfrage.ts';
import { BETRIEB, FACHAMT_ZU, INHABER, ROLLEN, siehtMeldung, type Konto } from './konten.ts';
import { ARTEN, FOTOS, GRENZE, PRUEFEN_WERKTAGE, STELLEN, aehnliche, artName, faellig, oeffentlich, type Mangel, type Oeffentlich } from './mangel.ts';
import { belege, anhaenge, fehlerliste, feld, haken, hinweis, knopf, kopf, kurz, link, nichtGefunden, paar, stationen, wechsel, zeichen, type Zustand } from './seiten.ts';

const STAND: Record<Mangel['stand'], [string, string]> = {
  eingegangen: ['Wird geprüft', 'info'], rueckfrage: ['Rückfrage offen', 'warning'], inArbeit: ['In Arbeit', 'info'],
  behoben: ['Behoben', 'success'], nichtMoeglich: ['Nicht möglich', 'danger'], doppelt: ['Schon bekannt', 'info'],
};
export const standMarke = (m: Mangel): Html => zeichen(STAND[m.stand]);
const OEFFENTLICH = { IN_PROCESS: STAND.inArbeit, PROCESSED: STAND.behoben, REJECTED: STAND.nichtMoeglich };
const box = (titel: string, inhalt: Html) => html`<section class="aufgabe"><h2 class="kern-heading-medium">${titel}</h2>${inhalt}</section>`;
const auch = (n: number) => (n === 0 ? '' : n === 1 ? 'Eine weitere Person hat das auch gemeldet.' : `${n} weitere Personen haben das auch gemeldet.`);

export function auswahl(z: Zustand, f: Fehler[], id: string, name: string, optionen: [string, string][]): Html {
  const x = f.find((e) => e.feld === id);
  return html`<div class="kern-form-input${x && ' kern-form-input--error'}"><label class="kern-label" for="${id}">${name}</label>
    <div class="kern-form-input__select-wrapper"><select class="kern-form-input__select" id="${id}" name="${id}" ${x && new Html(`aria-invalid="true" aria-describedby="${id}-fehler"`)}><option value="">Bitte wählen</option>${optionen.map(([w, t]) => html`<option value="${w}" ${z.felder[id] === w && 'selected'}>${t}</option>`)}</select></div>
    ${x && html`<p class="kern-error" id="${id}-fehler"><span class="kern-icon kern-icon--danger" aria-hidden="true"></span><span class="kern-body">${x.text}</span></p>`}</div>`;
}

/* ---------- Für alle ---------- */
const veroeffentlicht = (z: Zustand): Oeffentlich[] =>
  z.maengel.map(oeffentlich).filter((o) => o !== null).sort((a, b) => b.updated_datetime.localeCompare(a.updated_datetime));
const liste = (alle: Oeffentlich[]) => html`<ul class="zutun breit">${alle.map((o) => html`<li><div><a class="kern-link" href="#${o.service_request_id}">${o.service_name}</a><small>${o.address}</small></div>${zeichen(OEFFENTLICH[o.extended_attributes.detailed_status])}</li>`)}</ul>`;

export function meldungen(z: Zustand): Html {
  const alle = veroeffentlicht(z);
  const [offen, zu] = [alle.filter((o) => o.status === 'open'), alle.filter((o) => o.status === 'closed')];
  return html`<p><a class="kern-link" href="#a-mangel">Zurück zu Mangel in der Stadt</a></p>${kopf('Gemeldete Mängel', 'Das hat das Amt schon geprüft. Namen stehen hier nie.', link('Mangel melden', 'mangel'))}
    <section><h2 class="kern-heading-medium">In Arbeit</h2>${offen.length ? liste(offen) : html`<p class="kern-body">Gerade ist nichts offen.</p>`}</section>
    ${zu.length > 0 && html`<section><h2 class="kern-heading-medium">Abgeschlossen</h2>${liste(zu)}</section>`}`;
}

export function meldungFuerAlle(z: Zustand, m: Mangel): Html {
  const o = oeffentlich(m);
  if (!o) return nichtGefunden();
  const dabei = m.auch.includes(z.inhaber[z.fuer]);
  const { votes, photo, detailed_status } = o.extended_attributes;
  return html`<p><a class="kern-link" href="#meldungen">Zurück zu den gemeldeten Mängeln</a></p>${kopf(o.service_name, o.address, zeichen(OEFFENTLICH[detailed_status]))}
    <div class="schmal"><p class="kern-body">${o.description}</p>
      ${o.status_notes && hinweis(detailed_status === 'PROCESSED' ? 'success' : 'info', `Stand vom ${datum(o.updated_datetime)}`, o.status_notes)}
      <dl class="kern-description-list">${paar('Zuständig', o.agency_responsible)}${paar('Gemeldet', datum(o.requested_datetime))}${paar('Foto', photo ? 'vorhanden, im Beispiel nicht zu sehen' : 'keines')}</dl>
      ${o.status === 'open' && box('Haben Sie das auch gesehen?', html`<p class="kern-body">${dabei ? `Sie sind dabei.${votes > 1 ? ` ${auch(votes - 1)}` : ''}` : `Dann brauchen Sie keine eigene Meldung. ${auch(votes)}`}</p>
        <div class="knoepfe">${knopf(dabei ? 'Zurücknehmen' : 'Ja, das sehe ich auch', 'm-mitmelden', dabei ? 'secondary' : 'primary')}</div>`)}</div>`;
}

/* ---------- Bürger ---------- */
export function mangelNeu(z: Zustand, f: Fehler[]): Html {
  const offen = veroeffentlicht(z).filter((o) => o.status === 'open').slice(0, 5);
  return html`<p><a class="kern-link" href="#a-mangel">Zurück zu Mangel in der Stadt</a></p>${kopf('Mangel melden', 'Das zuständige Amt prüft Ihre Meldung und schreibt Ihnen am Vorgang, wie es weitergeht.')}
    ${hinweis('warning', 'Ist jemand in Gefahr?', 'Dann rufen Sie sofort die 112 an. Diese Meldung liest das Amt nur zu den Arbeitszeiten.')}
    <div class="spalten"><div>${fehlerliste(f)}<form id="mangel" novalidate class="formular">
      ${auswahl(z, f, 'm-art', 'Was ist kaputt?', ARTEN.map((a) => [a.id, a.name]))}
      ${feld(z, f, 'm-ort', 'Wo ist es?', { hilfe: 'Straße und Hausnummer oder etwas Auffälliges in der Nähe. Bitte keinen echten Ort eingeben, das hier ist ein Beispiel.' })}
      ${feld(z, f, 'm-text', 'Was haben Sie gesehen?', { mehrzeilig: true, hilfe: `Höchstens ${GRENZE.text} Zeichen, bitte ohne Namen und Kennzeichen.` })}
      ${anhaenge(z, 'mangel', FOTOS, 'Foto anhängen')}
      <p class="neben">Nach der Prüfung veröffentlicht das Amt, was wo kaputt ist. Ihr Name erscheint nicht, auch das Amt bekommt ihn nicht zu sehen.</p>
      <button type="submit" class="kern-btn kern-btn--primary"><span class="kern-label">Meldung absenden</span></button></form></div>
    ${offen.length > 0 && html`<aside><h2 class="kern-heading-medium">Schon gemeldet?</h2><ul class="zutun">${offen.map((o) => html`<li><a class="kern-link" href="#${o.service_request_id}">${o.service_name}</a><small>${o.address}</small></li>`)}</ul><p><a class="kern-link" href="#meldungen">Alle gemeldeten Mängel</a></p></aside>`}</div>`;
}

const verlauf = (m: Mangel, s: Konto['seite']) => html`<section><h2 class="kern-heading-medium">Verlauf</h2><ol class="nachrichten">${m.verlauf.map((v) => html`<li class="${v.von === s && 'eigene'}"><p><b>${v.was}</b></p>${v.text && html`<p>${v.text}</p>`}<small>${v.von === s && s === 'buerger' ? 'Sie' : v.von === 'kommune' ? 'Musterstadt' : 'Meldende Person'}, ${kurz(v.am)}</small></li>`)}</ol></section>`;
const angaben = (z: Zustand, m: Mangel) => html`<section><h2 class="kern-heading-medium">Meldung</h2><p class="kern-body">${m.text}</p><dl class="kern-description-list">${paar('Ort', m.ort)}${paar('Zuständig', m.stelle)}${paar('Foto', !m.foto ? 'keines' : z.dateien ? belege(z, m.id, FOTOS) : 'angehängt')}</dl></section>`;
const zeile = (id: string) => html`Aktenzeichen ${id.toUpperCase()}`;

export function meldung(z: Zustand, m: Mangel, k: Konto, f: Fehler[], heute: string): Html {
  const weg = m.stand !== 'nichtMoeglich' && m.stand !== 'doppelt' && stationen(['Meldung', 'Prüfung', 'Arbeit', 'Behoben'], { eingegangen: 1, rueckfrage: 1, inArbeit: 2, behoben: 4 }[m.stand], 'Stand der Meldung');
  return html`<p><a class="kern-link" href="#vorgaenge">Zurück zu den Vorgängen</a></p>${kopf(artName(m.art), html`${m.ort}, ${zeile(m.id)}`, standMarke(m))}${weg}
    <div class="schmal">${k.seite === 'buerger' ? [fuerMelder(z, m, f), angaben(z, m)] : [angaben(z, m), fuersAmt(z, m, k, f, heute)]}${verlauf(m, k.seite)}</div>`;
}

function fuerMelder(z: Zustand, m: Mangel, f: Fehler[]): Html {
  const amt = FACHAMT_ZU[m.stelle];
  const letzter = m.verlauf.at(-1)!;
  const nachricht = (name: string, tun: string, text: string, art?: string) => html`${fehlerliste(f)}${feld(z, f, 'm-nachricht', name, { mehrzeilig: true })}<div class="knoepfe">${knopf(text, tun, art)}</div>`;
  switch (m.stand) {
    case 'eingegangen': return html`${wechsel('buerger', amt, m.id, `${m.stelle} prüft Ihre Meldung.`)}<p class="kern-body"><b>Rückmeldung voraussichtlich bis ${datum(faellig(m)!)}.</b> Vorgesehen sind ${PRUEFEN_WERKTAGE} Werktage.</p>`;
    case 'rueckfrage': return box('Rückfrage beantworten', html`<blockquote>${letzter.text}</blockquote>${nachricht('Ihre Antwort', 'm-antworten', 'Antwort senden')}`);
    case 'inArbeit': return html`${wechsel('buerger', amt, m.id, `${m.stelle} kümmert sich darum.`)}<p class="kern-body"><b>Nächste Nachricht spätestens am ${datum(faellig(m)!)}.</b> ${auch(m.auch.length)}</p>`;
    case 'behoben': return html`${hinweis('success', 'Behoben', letzter.text ?? '')}<details class="aufgabe" ${f.length > 0 && new Html('open')}><summary class="kern-title">Ist es noch nicht behoben?</summary>${nachricht('Was ist noch kaputt?', 'm-widersprechen', 'Ans Amt zurückgeben', 'secondary')}</details>`;
    case 'nichtMoeglich': return hinweis('warning', 'Musterstadt kann das nicht beheben', letzter.text ?? '');
    case 'doppelt': return html`${hinweis('info', 'Schon bekannt', 'Jemand hat denselben Mangel vor Ihnen gemeldet. Ihre Meldung zählt dort mit.')}<div class="knoepfe">${link('Stand ansehen', m.gehoertZu!)}</div>`;
  }
}

/* ---------- Fachamt ---------- */
function fuersAmt(z: Zustand, m: Mangel, k: Konto, f: Fehler[], heute: string): Html {
  const besitzer = m.wer === ICH ? 'ich' : m.wer === INHABER.verein ? 'verein' : undefined;
  const fehlerIn = (...felder: string[]) => fehlerliste(f.filter((x) => felder.includes(x.feld)));
  const klappe = (titel: string, felder: string, inhalt: Html) => html`<details class="aufgabe" ${f.some((x) => x.feld === felder) && new Html('open')}><summary class="kern-title">${titel}</summary>${fehlerIn(felder)}${inhalt}</details>`;
  const text = (id: string, name: string, tun: string, titel: string, hilfe = '') => html`${feld(z, f, id, name, { mehrzeilig: true, ...(hilfe ? { hilfe } : {}) })}<div class="knoepfe">${knopf(titel, tun, 'secondary')}</div>`;
  const abgeben = html`${klappe('An ein anderes Amt weitergeben', 'm-stelle', html`${auswahl(z, f, 'm-stelle', 'Zuständiges Amt', STELLEN.filter((s) => s !== m.stelle).map((s) => [s, s]))}<p class="neben">Danach sehen Sie die Meldung nicht mehr.</p><div class="knoepfe">${knopf('Weitergeben', 'm-weitergeben', 'secondary')}</div>`)}
    ${klappe('Musterstadt kann das nicht beheben', 'm-grund', text('m-grund', 'Begründung', 'm-ablehnen', 'Meldung schließen', m.frei ? 'Alle sehen diesen Text. Nennen Sie, wenn möglich, wer zuständig ist.' : 'Diesen Text sieht nur, wer gemeldet hat. Nennen Sie, wenn möglich, wer zuständig ist.'))}`;
  const bis = faellig(m);
  const frist = bis && (bis < heute ? hinweis('warning', m.stand === 'inArbeit' ? 'Ein Zwischenstand ist überfällig' : 'Die Prüfung ist überfällig', `Vorgesehen war das bis ${datum(bis)}.`) : html`<p class="kern-body"><b>${m.stand === 'inArbeit' ? 'Nächster Zwischenstand' : 'Zu prüfen'} bis ${datum(bis)}.</b> ${auch(m.auch.length)}</p>`);
  if (m.stand === 'eingegangen') {
    const gleich = aehnliche(z.maengel, m).filter((x) => siehtMeldung(x, k));
    return html`${frist}
      ${gleich.length > 0 && box('Schon gemeldet?', html`<p class="kern-body">Diese Meldungen derselben Art sind in Arbeit. Passt eine, läuft nur sie weiter.</p>${fehlerIn('m-original')}${auswahl(z, f, 'm-original', 'Gehört zu', gleich.map((x) => [x.id, `${x.id.toUpperCase()}, ${x.frei!.ort}`]))}<div class="knoepfe">${knopf('Zusammenlegen', 'm-zusammenlegen', 'secondary')}</div>`)}
      ${box('Prüfen und veröffentlichen', html`${fehlerIn('m-frei-ort', 'm-frei-text')}<p class="kern-body">Diese Fassung sehen alle. Streichen Sie Namen, Kennzeichen und alles, woran man Personen erkennt.</p>
        ${feld(z, f, 'm-frei-ort', 'Ort')}${feld(z, f, 'm-frei-text', 'Beschreibung', { mehrzeilig: true })}${m.foto && !BETRIEB.echt && haken(z, 'm-foto', 'Foto zeigen, es sind keine Gesichter und Kennzeichen darauf', false)}
        <div class="knoepfe">${knopf('Übernehmen und veröffentlichen', 'm-freigeben')}</div>`)}
      ${klappe('Rückfrage stellen', 'm-frage', text('m-frage', 'Ihre Frage', 'm-fragen', 'Rückfrage senden'))}${abgeben}`;
  }
  if (m.stand === 'inArbeit') return html`${frist}${box('Wie ist der Stand?', html`${fehlerIn('m-bericht')}${feld(z, f, 'm-bericht', 'Nachricht', { mehrzeilig: true, hilfe: 'Alle sehen diesen Text.' })}
    <div class="knoepfe">${knopf('Als behoben melden', 'm-beheben')}${knopf('Zwischenstand senden', 'm-berichten', 'secondary')}</div>`)}${abgeben}`;
  if (m.stand === 'rueckfrage') return besitzer ? wechsel('kommune', besitzer, m.id, 'Die meldende Person beantwortet Ihre Rückfrage.') : html`<p class="kern-body">Die meldende Person beantwortet Ihre Rückfrage.</p>`;
  if (m.stand === 'doppelt') return hinweis('info', 'Zusammengelegt', html`<p class="kern-body">Weiter geht es bei <a class="kern-link" href="#${m.gehoertZu}">${m.gehoertZu!.toUpperCase()}</a>.</p>`);
  return m.stand === 'behoben' && besitzer ? wechsel('kommune', besitzer, m.id, 'Ist der Mangel noch da, kommt die Meldung zu Ihnen zurück.') : html``;
}
