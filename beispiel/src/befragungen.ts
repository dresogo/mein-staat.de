// Ansichten für Befragungen: mitmachen, Ergebnis lesen und als Stadt eine starten. Die Regeln stehen in befragung.ts.
import { html, Html } from './html.ts';
import { datum, type Fehler } from './zuschuss.ts';
import { ICH } from './anfrage.ts';
import { AB, EBENEN, MINDESTENS, anzahl, ergebnis, hatTeilgenommen, offen, type Befragung, type Ebene } from './befragung.ts';
import { ausweisBox, bestaetigt } from './ausweis.ts';
import { fehlerliste, feld, hinweis, knopf, kopf, kurz, link, paar, zeichen, type Zustand } from './seiten.ts';
import { nurPrivat } from './leistungen.ts';

const GEBIET: Record<Ebene, string> = { stadt: 'in Musterstadt', land: 'in diesem Land', bund: 'in Deutschland' };
const zahl = (n: number) => n.toLocaleString('de-DE');
const marke = (b: Befragung, heute: string) => zeichen(offen(b, heute) ? ['Läuft', 'info'] : ['Beendet', 'success']);
const liste = (alle: Befragung[], text: (b: Befragung) => string, rechts: (b: Befragung) => Html | string) =>
  html`<ul class="zutun breit">${alle.map((b) => html`<li><div><a class="kern-link" href="#${b.id}">${b.frage}</a><small>${text(b)}</small></div>${rechts(b)}</li>`)}</ul>`;

function auswertung(b: Befragung, z: Zustand, heute: string): Html {
  const e = ergebnis(b, z.stimmen, heute);
  if (!e) return html``;
  return html`<section><h2 class="kern-heading-medium">Ergebnis</h2><p class="kern-body">${e.gesamt === 1 ? 'Eine Person hat' : `${zahl(e.gesamt)} Personen haben`} mitgemacht.</p>
    ${e.antworten ? html`<ul class="ergebnis">${e.antworten.map((a) => html`<li><p><span>${a.text}</span><b>${Math.round(a.anteil)} %</b></p><div class="balken" aria-hidden="true"><i class="a" data-breite="${a.anteil}"></i></div><small>${zahl(a.anzahl)} Stimmen</small></li>`)}</ul>`
      : html`<p class="kern-body">Bei weniger als ${MINDESTENS} Stimmen zeigen wir keine Aufteilung. Sonst ließe sich erraten, wer was gewählt hat.</p>`}</section>`;
}
const eckdaten = (b: Befragung) => html`<dl class="kern-description-list">${paar('Wer fragt', EBENEN[b.ebene])}${paar('Laufzeit', `${datum(b.von)} bis ${datum(b.bis)}`)}${paar('Wer mitmachen kann', `Alle ab ${AB} Jahren mit Wohnsitz ${GEBIET[b.ebene]}`)}${paar('Was mit dem Ergebnis passiert', b.folge)}</dl>`;

/* ---------- Bürger ---------- */
export const offene = (z: Zustand, heute: string): Befragung[] => z.befragungen.filter((b) => offen(b, heute) && !hatTeilgenommen(z.stimmen, b.id, ICH));
export function befragungen(z: Zustand, heute: string): Html {
  const [laufend, zu] = [z.befragungen.filter((b) => offen(b, heute)), z.befragungen.filter((b) => !offen(b, heute))];
  return html`<p><a class="kern-link" href="#a-befragung">Zurück</a></p>${kopf('Befragungen', 'Stadt, Land und Bund wollen wissen, was Sie denken. Entschieden wird danach in Räten und Parlamenten.')}
    <section><h2 class="kern-heading-medium">Jetzt mitmachen</h2>${laufend.length ? liste(laufend, (b) => `${EBENEN[b.ebene]}, bis ${datum(b.bis)}`, (b) => z.fuer === 'ich' && hatTeilgenommen(z.stimmen, b.id, ICH) ? zeichen(['Mitgemacht', 'success']) : '') : html`<p class="kern-body">Gerade läuft keine Befragung.</p>`}</section>
    ${zu.length > 0 && html`<section><h2 class="kern-heading-medium">Ergebnisse</h2>${liste(zu, (b) => `${EBENEN[b.ebene]}, beendet`, () => '')}</section>`}`;
}
export function befragung(z: Zustand, b: Befragung, f: Fehler[], heute: string): Html {
  const dabei = z.fuer === 'ich' && hatTeilgenommen(z.stimmen, b.id, ICH);
  const falsch = f.find((x) => x.feld === 'b-wahl-0');
  const abstimmen = () => (z.fuer !== 'ich' ? nurPrivat(b.id, 'Mitmachen') : !bestaetigt(z, b.id) ? ausweisBox(z, b.id)
    : html`<form id="stimme" class="aufgabe formular" novalidate>${fehlerliste(f)}<fieldset class="kern-fieldset${falsch && ' kern-fieldset--error'}"><legend class="kern-label kern-label--large">Ihre Antwort</legend><div class="kern-fieldset__body">${b.optionen.map((o, i) => html`<div class="kern-form-check"><input class="kern-form-check__radio" type="radio" name="b-wahl" id="b-wahl-${i}" value="${i}" ${z.felder['b-wahl'] === String(i) && new Html('checked')}><label class="kern-label" for="b-wahl-${i}">${o}</label></div>`)}</div></fieldset>
        <p class="neben">Nach dem Absenden lässt sich die Antwort nicht mehr ändern. Gespeichert wird getrennt, dass Sie mitgemacht haben und welche Antwort eine Stimme mehr bekommt.</p>
        <button type="submit" class="kern-btn kern-btn--primary"><span class="kern-label">Antwort absenden</span></button></form>`);
  return html`<p><a class="kern-link" href="#befragungen">Zurück zu den Befragungen</a></p>${kopf(b.frage, `Befragung, ${EBENEN[b.ebene]}`, marke(b, heute))}
    <div class="schmal"><p class="kern-body">${b.text}</p>
      ${dabei && hinweis('success', 'Ihre Antwort ist gezählt', 'Was Sie gewählt haben, steht nirgends bei Ihrem Namen. Das Ergebnis erscheint hier nach dem Ende.')}
      ${offen(b, heute) && !dabei && abstimmen()}${auswertung(b, z, heute)}${eckdaten(b)}
      <p class="neben">Das ist eine unverbindliche Befragung, keine Wahl und kein Bürgerentscheid.</p></div>`;
}

/* ---------- Amt ---------- */
const stadt = (z: Zustand) => z.befragungen.filter((b) => b.ebene === 'stadt');
export function befragungenAmt(z: Zustand, heute: string): Html {
  const [laufend, zu] = [stadt(z).filter((b) => offen(b, heute)), stadt(z).filter((b) => !offen(b, heute))];
  const mit = (b: Befragung) => html`<span>${zahl(anzahl(z.stimmen, b.id))} haben mitgemacht</span>`;
  return html`${kopf('Befragungen', 'Was Musterstadt fragt. Befragungen von Land und Bund laufen auf demselben Weg, gehören aber nicht zu Ihrem Konto.', link('Neue Befragung', 'befragung-neu'))}
    <section><h2 class="kern-heading-medium">Läuft gerade</h2>${laufend.length ? liste(laufend, (b) => `bis ${kurz(b.bis)}`, mit) : html`<p class="kern-body">Gerade läuft keine Befragung.</p>`}</section>
    ${zu.length > 0 && html`<section><h2 class="kern-heading-medium">Beendet</h2>${liste(zu, (b) => (b.bis < heute ? `beendet am ${kurz(b.bis)}` : 'vorzeitig beendet'), mit)}</section>`}`;
}
export function befragungAmt(z: Zustand, b: Befragung, heute: string): Html {
  return html`<p><a class="kern-link" href="#start">Zurück zu den Befragungen</a></p>${kopf(b.frage, `Aktenzeichen ${b.id.toUpperCase()}`, marke(b, heute))}
    <div class="schmal"><p class="kern-body">${b.text}</p>
      ${offen(b, heute) && html`${hinweis('info', `${zahl(anzahl(z.stimmen, b.id))} haben bisher mitgemacht`, 'Ein Zwischenergebnis gibt es für niemanden, auch nicht für die Verwaltung. Es könnte die Befragung beeinflussen.')}
        <details class="aufgabe"><summary class="kern-title">Befragung vorzeitig beenden</summary><p class="kern-body">Danach ist das Ergebnis sofort für alle sichtbar. Wieder öffnen lässt sich die Befragung nicht.</p><div class="knoepfe">${knopf('Jetzt beenden', 'b-beenden', 'secondary')}</div></details>`}
      ${auswertung(b, z, heute)}${eckdaten(b)}<ul class="kern-list kern-list--bullet">${b.optionen.map((o) => html`<li>${o}</li>`)}</ul></div>`;
}
export const befragungNeu = (z: Zustand, f: Fehler[]): Html => html`<p><a class="kern-link" href="#start">Zurück zu den Befragungen</a></p>${kopf('Neue Befragung', 'Sie startet sofort und ist für alle sichtbar. Ändern lässt sie sich danach nicht mehr.')}
  ${fehlerliste(f)}<form id="befragung" class="formular" novalidate>${feld(z, f, 'b-frage', 'Frage', { hilfe: 'Kurz und neutral, ohne eine Antwort nahezulegen.' })}${feld(z, f, 'b-text', 'Worum geht es?', { mehrzeilig: true })}
    ${feld(z, f, 'b-optionen', 'Antworten', { mehrzeilig: true, hilfe: 'Zwei bis sechs, jede in einer eigenen Zeile.' })}${feld(z, f, 'b-folge', 'Was passiert mit dem Ergebnis?', { mehrzeilig: true, hilfe: 'Versprechen Sie nur, was die Stadt einhalten kann.' })}${feld(z, f, 'b-bis', 'Letzter Tag', { typ: 'date', hilfe: 'In 7 bis 90 Tagen.' })}
    <button type="submit" class="kern-btn kern-btn--primary"><span class="kern-label">Befragung starten</span></button></form>`;
