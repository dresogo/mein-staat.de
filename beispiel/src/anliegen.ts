// Ansichten rund um den Wegweiser: Bürger suchen und buchen, die Kommune pflegt Seiten und Terminzeiten.
import { html, Html } from './html.ts';
import { alsDatum, datum, euro, REGEL, type Fehler } from './zuschuss.ts';
import { terminText, type Anfrage } from './anfrage.ts';
import { adressName, alleEintraege, amtlicheAdresse, ohneTreffer, suche, veraltet, type Eintrag } from './wegweiser.ts';
import { freieTage, TAGE, UHRZEITEN } from './termine.ts';
import { DATEI, fehlerliste, feld, hinweis, knopf, kopf, link, type Zustand } from './seiten.ts';

const zurueck = html`<p><a class="kern-link" href="#anliegen">Zurück zu den Anliegen</a></p>`;
const finde = (z: Zustand, id: string) => alleEintraege(z.geaendert).find((e) => e.id === id);
const absenden = (text: string) => html`<button type="submit" class="kern-btn kern-btn--primary"><span class="kern-label">${text}</span></button>`;

/* ---------- Bürger ---------- */
export const suchfeld = (z: Zustand): Html => html`<form id="suche" role="search" class="suche" novalidate>
  <label class="kern-label" for="suchwort">Wobei brauchen Sie Hilfe?</label>
  <div><input class="kern-form-input__input" id="suchwort" name="suchwort" type="search" maxlength="80" value="${z.felder['suchwort']}" autocomplete="off">${absenden('Suchen')}</div></form>`;

const liste = (eintraege: Eintrag[]) => html`<ul class="auswahl">${eintraege.map((e) => html`<li><div><a class="kern-link" href="#a-${e.id}">${e.was}</a><p>${e.kurz}</p></div><small>${e.stelle}</small></li>`)}</ul>`;

export function anliegen(z: Zustand): Html {
  const alle = alleEintraege(z.geaendert);
  const gesucht = z.felder['gesucht'] ?? '';
  const treffer = gesucht ? suche(alle, gesucht) : [];
  const angefangen = z.felder['zweck'] || z.felder['kosten'];
  return html`${kopf('Anliegen', 'Hier steht, was Sie mitbringen, wer zuständig ist und was online geht.')}${suchfeld(z)}
    ${gesucht && html`<section><h2 class="kern-heading-medium" id="treffer" tabindex="-1">${treffer.length ? `${treffer.length} Treffer` : 'Nichts gefunden'} für „${gesucht}“</h2>
      ${treffer.length ? liste(treffer) : html`<p class="kern-body">Dazu gibt es noch keine Seite. Musterstadt sieht, dass danach gesucht wurde. Fragen Sie so lange das Bürgerbüro.</p><div class="knoepfe">${link('Frage stellen', 'frage')}</div>`}
      <div class="knoepfe">${knopf('Alle Anliegen zeigen', 'suchezu', 'tertiary')}</div></section>`}
    ${!gesucht && html`<section><h2 class="kern-heading-medium">Häufige Anliegen</h2>${liste(alle)}</section>
    <section><h2 class="kern-heading-medium">Direkt an Musterstadt</h2><ul class="auswahl">
      <li><div><b>Frage ans Bürgerbüro</b><p>Die Antwort kommt am Vorgang an, auf Wunsch mit einem Termin.</p></div>${link('Frage stellen', 'frage')}</li>
      <li><div><b>Zuschuss für einen Verein</b><p>Bis ${euro(REGEL.hoechstbetrag).replace(',00', '')}, höchstens ${REGEL.anteil} % der Kosten. Antrag ${REGEL.vorlaufWochen} Wochen vor Beginn.</p></div>${link(angefangen ? 'Antrag fortsetzen' : 'Zuschuss beantragen', 'zuschuss', 'secondary')}</li></ul></section>`}`;
}

export function anliegenSeite(z: Zustand, id: string): Html {
  const e = finde(z, id);
  if (!e) return html`${zurueck}${kopf('Seite nicht gefunden', 'Dieses Anliegen gibt es nicht oder nicht mehr.')}`;
  const adresse = e.adresse && amtlicheAdresse(e.adresse);
  return html`${zurueck}${kopf(e.was, e.kurz)}<div class="spalten"><div>
      ${e.unterlagen.length > 0 && html`<section><h2 class="kern-heading-medium">Das brauchen Sie</h2><ul class="kern-list kern-list--bullet">${e.unterlagen.map((u) => html`<li>${u}</li>`)}</ul></section>`}
      ${e.gut && html`<section><h2 class="kern-heading-medium">Gut zu wissen</h2><p class="kern-body">${e.gut}</p></section>`}
      <p class="neben">${e.eigen ? `Von Musterstadt zuletzt geändert am ${datum(e.geprueft)}. Musterstadt ist erfunden.` : `Anhand öffentlicher Quellen geprüft am ${datum(e.geprueft)}. Im Einzelfall kann Ihre Gemeinde mehr verlangen.`}</p>
    </div><aside class="feld-blau"><h2 class="kern-heading-medium">Zuständig</h2><p>${e.stelle}</p>
      ${adresse && html`<a class="kern-btn kern-btn--primary" href="${adresse}" rel="noreferrer"><span class="kern-label">${adressName(adresse)}</span></a><p class="hell">Der Link führt zu einer echten Seite des Staates.</p>`}
      ${e.thema ? html`${link('Termin buchen', `termin-${e.id}`)}${link('Frage stellen', `frage-${e.id}`)}` : html`<p class="hell">Musterstadt entscheidet darüber nicht und bietet dafür keine Termine an.</p>`}</aside></div>`;
}

export function terminWahl(z: Zustand, id: string, heute: string): Html {
  const e = finde(z, id);
  if (!e?.thema) return anliegenSeite(z, id);
  const tage = freieTage(z.anfragen, heute, z.zeiten, 5);
  return html`<p><a class="kern-link" href="#a-${e.id}">Zurück zu ${e.was}</a></p>${kopf('Termin im Bürgerbüro', html`Für: ${e.was}. Sie können vorher noch <a class="kern-link" href="#frage-${e.id}">eine Frage stellen</a>.`)}
    ${tage.length ? html`<div class="tage">${tage.map((t) => html`<section><h2 class="kern-heading-small">${alsDatum(t.tag).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</h2><ul>${t.frei.map((f) => html`<li><button type="button" class="kern-btn kern-btn--secondary" data-tun="termin" data-wert="${e.id}|${f}" aria-label="${terminText(f)} buchen"><span class="kern-label">${f.slice(11)} Uhr</span></button></li>`)}</ul></section>`)}</div>` : html`<p class="kern-body">Gerade ist kein Termin frei. Stellen Sie dem Bürgerbüro eine Frage.</p>`}
    ${e.unterlagen.length > 0 && html`<section><h2 class="kern-heading-medium">Das bringen Sie mit</h2><ul class="kern-list kern-list--bullet">${e.unterlagen.map((u) => html`<li>${u}</li>`)}</ul></section>`}`;
}

/* ---------- Kommune ---------- */
export function pflege(z: Zustand, heute: string): Html {
  const alle = alleEintraege(z.geaendert);
  const leer = ohneTreffer(alle, z.suchen);
  const haeufig = z.suchen.filter((s) => !leer.includes(s)).sort((a, b) => b.anzahl - a.anzahl).slice(0, 5);
  return html`${kopf('Anliegen', 'Was Bürger im Wegweiser lesen und wonach sie suchen.', link('Neue Seite', 'seite-neu', 'secondary'))}
    <section><h2 class="kern-heading-medium">Gesucht und nicht gefunden</h2>${leer.length ? html`<ul class="auswahl">${leer.map((s, i) => html`<li><div><b>${s.wort}</b><p>${s.anzahl} Mal gesucht</p></div>
      <form class="zuordnen" data-wort="${s.wort}" novalidate><label class="kern-label" for="ziel-${i}">Gehört zu</label><div class="kern-form-input__select-wrapper"><select class="kern-form-input__select" id="ziel-${i}" name="ziel-${i}"><option value="">Bitte wählen</option>${alle.map((e) => html`<option value="${e.id}">${e.was}</option>`)}<option value="neu">Neue Seite anlegen</option></select></div><button type="submit" class="kern-btn kern-btn--secondary" aria-label="${s.wort} zuordnen"><span class="kern-label">Zuordnen</span></button></form></li>`)}</ul>` : html`<p class="kern-body">Alle Suchwörter führen zu einer Seite.</p>`}</section>
    <section><h2 class="kern-heading-medium">Häufig gesucht</h2><ol class="zutun breit">${haeufig.map((s) => { const e = suche(alle, s.wort)[0]!; return html`<li><div><b>${s.wort}</b><small>${s.anzahl} Mal gesucht</small></div><a class="kern-link" href="#seite-${e.id}">${e.was}</a></li>`; })}</ol>
      <p class="neben">Gezählt wird nur das Wort, nicht wer gesucht hat. Eingaben mit Ziffern oder @ zählen nicht, weil sie persönlich sein können.</p></section>
    <section><h2 class="kern-heading-medium">Alle Seiten</h2><ul class="zutun breit">${alle.map((e) => html`<li><div><a class="kern-link" href="#seite-${e.id}">${e.was}</a><small>${e.stelle}</small></div><span>${veraltet(e, heute) ? 'Bitte prüfen, ' : ''}geprüft am ${datum(e.geprueft)}</span></li>`)}</ul></section>`;
}

export function pflegeSeite(z: Zustand, id: string, f: Fehler[]): Html {
  const e = finde(z, id);
  if (!e && id !== 'neu') return anliegenSeite(z, id);
  return html`${zurueck}${kopf(e ? e.was : 'Neue Seite', e ? 'Änderungen sehen Bürger sofort.' : 'Bürger finden die Seite, sobald Sie sie veröffentlichen.', e && html`<a class="kern-btn kern-btn--secondary" href="${DATEI.buerger}#a-${e.id}"><span class="kern-label">Als Kim Beispiel ansehen</span></a>`)}
    ${fehlerliste(f)}<form id="seite" novalidate class="formular">
      ${feld(z, f, 'w-was', 'Name des Anliegens')}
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
  const frei = freieTage(z.anfragen, heute, z.zeiten, 5).reduce((n, t) => n + t.frei.length, 0);
  const wahl = (name: string, wert: string, text: string, an: boolean) => html`<div class="kern-form-check"><input class="kern-form-check__checkbox" type="checkbox" name="${name}" id="${name}-${wert}" value="${wert}" ${an && new Html('checked')}><label class="kern-label" for="${name}-${wert}">${text}</label></div>`;
  return html`${kopf('Termine', `Bürger können in den nächsten fünf Öffnungstagen ${frei} freie Termine buchen.`)}
    <section><h2 class="kern-heading-medium">Gebucht</h2>${gebucht(alleTermine(z))}</section>
    <section><h2 class="kern-heading-medium">Zeiten festlegen</h2>${f.length > 0 && hinweis('danger', 'Zeiten nicht gespeichert', f[0]!.text, 'fehlerliste')}
      <form id="zeiten" class="formular" novalidate><fieldset class="kern-fieldset"><legend class="kern-label kern-label--large">Tage</legend><div class="kern-fieldset__body reihe">${TAGE.map(([n, t]) => wahl('tag', String(n), t, z.zeiten.tage.includes(n)))}</div></fieldset>
      <fieldset class="kern-fieldset"><legend class="kern-label kern-label--large">Uhrzeiten</legend><div class="kern-fieldset__body reihe">${UHRZEITEN.map((u) => wahl('uhr', u, `${u} Uhr`, z.zeiten.uhr.includes(u)))}</div></fieldset>
      <p class="neben">Schon gebuchte Termine bleiben bestehen.</p>${absenden('Zeiten speichern')}</form></section>`;
}
