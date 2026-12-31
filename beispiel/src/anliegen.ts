// Ansichten rund um den Wegweiser: Bürger suchen und buchen, die Kommune pflegt Seiten und Terminzeiten.
import { html, Html } from './html.ts';
import { alsDatum, datum, type Fehler } from './zuschuss.ts';
import { terminText, type Anfrage } from './anfrage.ts';
import { ARTEN, GRUPPEN, LAGEN, adressName, alleEintraege, amtlicheAdresse, artVon, ohneTreffer, passtZu, suche, veraltet, type Eintrag, type Gruppe } from './wegweiser.ts';
import { freieTage, TAGE, UHRZEITEN } from './termine.ts';
import { LEISTUNGEN, istLeistung } from './leistung.ts';
import { BETRIEB } from './konten.ts';
import { DATEI, belegt, fehlerliste, feld, hinweis, knopf, kopf, link, nichtGefunden, type Zustand } from './seiten.ts';

const zurueck = html`<p><a class="kern-link" href="#anliegen">Zurück zu allen Anliegen</a></p>`;
const zuEinstellungen = html`<p><a class="kern-link" href="#einstellungen">Zurück zu den Einstellungen</a></p>`;
const finde = (z: Zustand, id: string) => alleEintraege(z.geaendert).find((e) => e.id === id);
const absenden = (text: string) => html`<button type="submit" class="kern-btn kern-btn--primary"><span class="kern-label">${text}</span></button>`;

/* ---------- Bürger ---------- */
export const suchfeld = (z: Zustand): Html => html`<form id="suche" role="search" class="suche" novalidate>
  <label class="kern-label" for="suchwort">Wobei brauchen Sie Hilfe?</label>
  <div><input class="kern-form-input__input" id="suchwort" name="suchwort" type="search" maxlength="80" value="${z.felder['suchwort']}" autocomplete="off">${absenden('Suchen')}</div></form>`;

const liste = (eintraege: Eintrag[]) => html`<ul class="auswahl">${eintraege.map((e) => html`<li><div><a class="kern-link" href="#a-${e.id}">${e.was}</a><p>${e.kurz}</p></div><small class="art ${artVon(e)}">${ARTEN[artVon(e)]}</small></li>`)}</ul>`;
const legende = html`<dl class="legende"><div><dt class="art hier">${ARTEN.hier}</dt><dd>Antrag oder Meldung in dieser Webapp</dd></div><div><dt class="art termin">${ARTEN.termin}</dt><dd>Erledigt wird es im Bürgerbüro. Termin und Fragen gehen hier.</dd></div><div><dt class="art amt">${ARTEN.amt}</dt><dd>Erklärung und Link zur Behörde</dd></div><div><dt class="art info">${ARTEN.info}</dt><dd>Zuständigkeit und Hinweise</dd></div></dl>`;
const nichtDabei = () => html`<div class="weiter"><p><b>Nicht dabei?</b> Fragen Sie das Bürgerbüro, es nennt Ihnen die richtige Stelle.</p>${link('Frage stellen', 'frage', 'secondary')}</div>`;

/** Alle Lebenslagen, auch die noch leeren. Bürgern wird nichts vorenthalten. */
export const themen = (): Html => html`<ul class="themen">${Object.entries(LAGEN).map(([id, name]) => html`<li><a class="kern-link" href="#lage-${id}">${name}</a></li>`)}</ul>
  <p class="gruppen"><span>Außerdem:</span> <a class="kern-link" href="#gruppe-verein">Anliegen für Vereine</a> <a class="kern-link" href="#gruppe-firma">Anliegen für Unternehmen</a></p>`;
/** Was sich nur an diese Gruppe richtet, steht oben. */
export const fuerGruppe = (z: Zustand, g: Gruppe): Html => liste(alleEintraege(z.geaendert).filter((e) => passtZu(e, g)).sort((a, b) => (a.fuer?.length ?? 9) - (b.fuer?.length ?? 9)));
export const haeufig = (z: Zustand): Html => liste(alleEintraege(z.geaendert).filter((e) => passtZu(e, 'ich')).slice(0, 5));

export function anliegen(z: Zustand): Html {
  const alle = alleEintraege(z.geaendert);
  const gesucht = z.felder['gesucht'] ?? '';
  const treffer = gesucht ? suche(alle, gesucht, z.fuer) : [];
  return html`${kopf('Alle Anliegen', 'Hier steht, was Sie mitbringen, wer zuständig ist und was online geht.')}<div class="haupt">${suchfeld(z)}</div>
    ${gesucht && html`<section><h2 class="kern-heading-medium" id="treffer" tabindex="-1">${treffer.length > 1 ? 'Was möchten Sie tun?' : treffer.length ? 'Das passt dazu' : 'Nichts gefunden'}</h2>
      <p class="kern-body">${treffer.length ? `${treffer.length} Treffer für „${gesucht}“` : `Zu „${gesucht}“ gibt es noch keine Seite. Musterstadt sieht, dass danach gesucht wurde.`}</p>
      ${treffer.length > 0 && liste(treffer)}${nichtDabei()}
      <div class="knoepfe">${knopf('Alle Anliegen zeigen', 'suchezu', 'tertiary')}</div></section>`}
    ${!gesucht && html`<section><h2 class="kern-heading-medium">${z.fuer === 'verein' ? 'Für Vereine' : 'Am häufigsten'}</h2>${z.fuer === 'verein' ? fuerGruppe(z, 'verein') : haeufig(z)}</section>
    <section><h2 class="kern-heading-medium">Nach Themen</h2>${themen()}</section>${nichtDabei()}<section><h2 class="kern-heading-medium">Das bedeuten die Angaben</h2>${legende}</section>`}`;
}

export function lage(z: Zustand, id: string): Html {
  const name = Object.hasOwn(LAGEN, id) ? LAGEN[id] : undefined;
  if (!name) return nichtGefunden();
  const hier = alleEintraege(z.geaendert).filter((e) => e.lage === id);
  return html`${zurueck}${kopf(name, hier.length ? `${hier.length === 1 ? 'Ein Anliegen' : `${hier.length} Anliegen`} zu diesem Thema.` : 'Zu diesem Thema gibt es im Beispiel noch keine Seite.')}
    ${hier.length > 0 && liste(hier)}
    <section><h2 class="kern-heading-medium">Mehr zu diesem Thema</h2><p class="kern-body">Später soll hier alles stehen, was der amtliche Leistungskatalog kennt. Bis dahin hilft die <a class="kern-link" href="https://servicesuche.bund.de/" rel="noreferrer">Behördensuche des Bundes</a>.</p></section>${nichtDabei()}`;
}
export function gruppe(z: Zustand, id: string): Html {
  if (!Object.hasOwn(GRUPPEN, id)) return nichtGefunden();
  return html`${zurueck}${kopf(GRUPPEN[id as Gruppe], 'Diese Anliegen betreffen Sie am ehesten. Alle anderen finden Sie weiter über Suche und Themen.')}${fuerGruppe(z, id as Gruppe)}${nichtDabei()}`;
}

/** Womit ein Anliegen in dieser Webapp weitergeht. Der Zuschuss steht gesondert, weil ihn nur der Verein beantragt. */
function dorthin(antrag: string): [string, string][] {
  if (antrag === 'mangel') return [['Mangel melden', 'mangel'], ['Was schon gemeldet ist', 'meldungen']];
  if (antrag === 'fundsachen') return [['Abgegebene Sachen ansehen', 'fundsachen']];
  if (antrag === 'befragungen') return [['Befragungen ansehen', 'befragungen']];
  const l = antrag.split('-')[0]!;
  return istLeistung(l) ? [[LEISTUNGEN[l].titel, `antrag-${antrag}`]] : [];
}

export function anliegenSeite(z: Zustand, id: string): Html {
  const e = finde(z, id);
  if (!e) return nichtGefunden();
  const angefangen = z.felder['zweck'] || z.felder['kosten'];
  const adresse = e.adresse && amtlicheAdresse(e.adresse);
  return html`${zurueck}${kopf(e.was, e.kurz, html`<span class="art ${artVon(e)}">${ARTEN[artVon(e)]}</span>`)}<div class="spalten"><div>
      ${e.unterlagen.length > 0 && html`<section><h2 class="kern-heading-medium">Das brauchen Sie</h2><ul class="kern-list kern-list--bullet">${e.unterlagen.map((u) => html`<li>${u}</li>`)}</ul></section>`}
      ${e.gut && html`<section><h2 class="kern-heading-medium">Gut zu wissen</h2><p class="kern-body">${e.gut}</p></section>`}
      <p class="neben">${e.eigen ? `Von Musterstadt zuletzt geändert am ${datum(e.geprueft)}. Musterstadt ist erfunden.` : `Anhand öffentlicher Quellen geprüft am ${datum(e.geprueft)}. Im Einzelfall kann Ihre Gemeinde mehr verlangen.`}</p>
    </div><aside class="feld-blau"><h2 class="kern-heading-medium">Zuständig</h2><p>${e.stelle}</p>
      ${e.antrag && e.antrag !== 'zuschuss' ? dorthin(e.antrag).map(([name, ziel]) => link(name, ziel)) : e.antrag && (z.fuer === 'verein' ? link(angefangen ? 'Antrag fortsetzen' : 'Zuschuss beantragen', e.antrag) : html`<p>Den Antrag stellt ein Verein.${z.inhaber.verein && ` Sie dürfen für ${z.inhaber.verein} handeln.`}</p>${z.inhaber.verein && link('Für den Verein beantragen', `als-verein/${e.antrag}`)}`)}
      ${e.thema ? html`${link('Termin buchen', `termin-${e.id}`)}${link('Frage stellen', `frage-${e.id}`)}` : !e.antrag && html`<p class="hell">Musterstadt entscheidet darüber nicht und bietet dafür keine Termine an.</p>`}
      ${adresse && html`<a class="kern-btn kern-btn--primary" href="${adresse}" rel="noreferrer"><span class="kern-label">Weiter zu ${adressName(adresse)}</span></a><p class="hell">Der Link führt zu einer echten Seite des Staates.</p>`}</aside></div>`;
}

export function terminWahl(z: Zustand, id: string, heute: string): Html {
  const e = finde(z, id);
  if (!e?.thema) return anliegenSeite(z, id);
  const tage = freieTage(belegt(z), heute, z.zeiten, 5);
  return html`<p><a class="kern-link" href="#a-${e.id}">Zurück zu ${e.was}</a></p>${kopf('Termin im Bürgerbüro', html`Für: ${e.was}. Sie können vorher noch <a class="kern-link" href="#frage-${e.id}">eine Frage stellen</a>.`)}
    ${tage.length ? html`<div class="tage">${tage.map((t) => html`<section><h2 class="kern-heading-small">${alsDatum(t.tag).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</h2><ul>${t.frei.map((f) => html`<li><button type="button" class="kern-btn kern-btn--secondary" data-tun="termin" data-wert="${e.id}|${f}" aria-label="${terminText(f)} buchen"><span class="kern-label">${f.slice(11)} Uhr</span></button></li>`)}</ul></section>`)}</div>` : html`<p class="kern-body">Gerade ist kein Termin frei. Stellen Sie dem Bürgerbüro eine Frage.</p>`}
    ${e.unterlagen.length > 0 && html`<section><h2 class="kern-heading-medium">Das bringen Sie mit</h2><ul class="kern-list kern-list--bullet">${e.unterlagen.map((u) => html`<li>${u}</li>`)}</ul></section>`}`;
}

/* ---------- Kommune ---------- */
export function pflege(z: Zustand, heute: string): Html {
  const alle = alleEintraege(z.geaendert);
  const leer = ohneTreffer(alle, z.suchen);
  const haeufig = z.suchen.filter((s) => !leer.includes(s)).sort((a, b) => b.anzahl - a.anzahl).slice(0, 5);
  return html`${zuEinstellungen}${kopf('Anliegen', 'Was Bürger im Wegweiser lesen und wonach sie suchen.', link('Neue Seite', 'seite-neu', 'secondary'))}
    <section><h2 class="kern-heading-medium">Gesucht und nicht gefunden</h2>${leer.length ? html`<ul class="auswahl">${leer.map((s, i) => html`<li><div><b>${s.wort}</b><p>${s.anzahl} Mal gesucht</p></div>
      <form class="zuordnen" data-wort="${s.wort}" novalidate><label class="kern-label" for="ziel-${i}">Gehört zu</label><div class="kern-form-input__select-wrapper"><select class="kern-form-input__select" id="ziel-${i}" name="ziel-${i}"><option value="">Bitte wählen</option>${alle.map((e) => html`<option value="${e.id}">${e.was}</option>`)}<option value="neu">Neue Seite anlegen</option></select></div><button type="submit" class="kern-btn kern-btn--secondary" aria-label="${s.wort} zuordnen"><span class="kern-label">Zuordnen</span></button></form></li>`)}</ul>` : html`<p class="kern-body">Alle Suchwörter führen zu einer Seite.</p>`}</section>
    <section><h2 class="kern-heading-medium">Häufig gesucht</h2><ol class="zutun breit">${haeufig.map((s) => { const e = suche(alle, s.wort)[0]!; return html`<li><div><b>${s.wort}</b><small>${s.anzahl} Mal gesucht</small></div><a class="kern-link" href="#seite-${e.id}">${e.was}</a></li>`; })}</ol>
      <p class="neben">Gezählt wird nur das Wort, nicht wer gesucht hat. Eingaben mit Ziffern oder @ zählen nicht, weil sie persönlich sein können.</p></section>
    <section><h2 class="kern-heading-medium">Alle Seiten</h2><ul class="zutun breit">${alle.map((e) => html`<li><div><a class="kern-link" href="#seite-${e.id}">${e.was}</a><small>${e.stelle}</small></div><span>${veraltet(e, heute) ? 'Bitte prüfen, ' : ''}geprüft am ${datum(e.geprueft)}</span></li>`)}</ul></section>`;
}

export function pflegeSeite(z: Zustand, id: string, f: Fehler[]): Html {
  const e = finde(z, id);
  if (!e && id !== 'neu') return anliegenSeite(z, id);
  return html`${zurueck}${kopf(e ? e.was : 'Neue Seite', e ? 'Änderungen sehen Bürger sofort.' : 'Bürger finden die Seite, sobald Sie sie veröffentlichen.', e && !BETRIEB.echt ? html`<a class="kern-btn kern-btn--secondary" href="${DATEI.buerger}#als-ich/a-${e.id}"><span class="kern-label">Als Kim Beispiel ansehen</span></a>` : undefined)}
    ${fehlerliste(f)}<form id="seite" novalidate class="formular">
      ${feld(z, f, 'w-was', 'Name des Anliegens')}
      <div class="kern-form-input"><label class="kern-label" for="w-lage">Thema</label><div class="kern-form-input__select-wrapper"><select class="kern-form-input__select" id="w-lage" name="w-lage"><option value="">Bitte wählen</option>${Object.entries(LAGEN).map(([w, t]) => html`<option value="${w}" ${z.felder['w-lage'] === w && 'selected'}>${t}</option>`)}</select></div></div>
      ${feld(z, f, 'w-kurz', 'Kurz erklärt', { hilfe: 'Ein bis zwei Sätze, ohne Fachwörter.' })}
      ${feld(z, f, 'w-unterlagen', 'Unterlagen', { mehrzeilig: true, wahl: true, hilfe: 'Jede Unterlage in eine eigene Zeile.' })}
      ${feld(z, f, 'w-gut', 'Gut zu wissen', { mehrzeilig: true, wahl: true, hilfe: 'Zum Beispiel eine Frist.' })}
      ${feld(z, f, 'w-stelle', 'Wer zuständig ist')}
      ${feld(z, f, 'w-adresse', 'Link zum Onlinedienst', { wahl: true, modus: 'url', hilfe: 'Erlaubt sind nur geprüfte Behördenseiten, zum Beispiel auf bund.de. So kann niemand Bürger auf eine gefälschte Seite schicken.' })}
      ${feld(z, f, 'w-worte', 'Andere Suchwörter', { wahl: true, hilfe: 'Mit Komma getrennt, auch Umgangssprache.' })}
      ${absenden('Veröffentlichen')}</form>`;
}

export const gebucht = (termine: Anfrage[]): Html => (termine.length
  ? html`<ul class="zutun">${termine.map((a) => html`<li><b>${terminText(a.termin!)}</b><small>${a.wer}${a.video && ', per Video'}, <a class="kern-link" href="#${a.id}">${a.thema}</a></small></li>`)}</ul>`
  : html`<p class="kern-body">Noch keine. Sobald jemand einen Termin bucht, steht er hier.</p>`);
export const alleTermine = (z: Zustand): Anfrage[] => z.anfragen.filter((a) => a.termin && a.video !== 'fertig' && a.status !== 'erledigt').sort((a, b) => a.termin!.localeCompare(b.termin!));

export function termine(z: Zustand, heute: string, f: Fehler[]): Html {
  const frei = freieTage(belegt(z), heute, z.zeiten, 5).reduce((n, t) => n + t.frei.length, 0);
  const wahl = (name: string, wert: string, text: string, an: boolean) => html`<div class="kern-form-check"><input class="kern-form-check__checkbox" type="checkbox" name="${name}" id="${name}-${wert}" value="${wert}" ${an && new Html('checked')}><label class="kern-label" for="${name}-${wert}">${text}</label></div>`;
  return html`${zuEinstellungen}${kopf('Terminzeiten', `Bürger können in den nächsten fünf Öffnungstagen ${frei} freie Termine buchen.`)}
    <section><h2 class="kern-heading-medium">Zeiten festlegen</h2>${f.length > 0 && hinweis('danger', 'Zeiten nicht gespeichert', f[0]!.text, 'fehlerliste')}
      <form id="zeiten" class="formular" novalidate><fieldset class="kern-fieldset"><legend class="kern-label kern-label--large">Tage</legend><div class="kern-fieldset__body reihe">${TAGE.map(([n, t]) => wahl('tag', String(n), t, z.zeiten.tage.includes(n)))}</div></fieldset>
      <fieldset class="kern-fieldset"><legend class="kern-label kern-label--large">Uhrzeiten</legend><div class="kern-fieldset__body reihe">${UHRZEITEN.map((u) => wahl('uhr', u, `${u} Uhr`, z.zeiten.uhr.includes(u)))}</div></fieldset>
      <p class="neben">Schon gebuchte Termine bleiben bestehen. Wer sie gebucht hat, sieht nur das Bürgerbüro.</p>${absenden('Zeiten speichern')}</form></section>`;
}
