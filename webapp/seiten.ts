// Anmeldeseite, Rahmen der Webapp und die Seite „Mein Konto“. Alles andere kommt aus beispiel/src/seiten.ts.
import { html, Html } from '../beispiel/src/html.ts';
import { hinweis, kopf, link } from '../beispiel/src/seiten.ts';
import { zurBundid } from '../beispiel/src/ausweis.ts';
import { BETRIEB, ROLLEN } from '../beispiel/src/konten.ts';
import { GRENZEN, type Wer } from './anmeldung.ts';

const NAME = 'mein-staat.de';
export const rahmen = (titel: string, inhalt: Html, o: { oben?: Html; skript?: boolean; weiter?: string } = {}): string => html`<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${titel}, ${NAME}</title><meta name="robots" content="noindex">${o.weiter && html`<meta http-equiv="refresh" content="0; url=${o.weiter}">`}
<link rel="icon" href="/symbol.svg" type="image/svg+xml"><link rel="stylesheet" href="/kern/kern.min.css"><link rel="stylesheet" href="/kern/fira-sans.css"><link rel="stylesheet" href="/stil.css"><link rel="stylesheet" href="/konto.css">${o.skript && html`<script type="module" src="/skript/webapp/browser.js"></script>`}</head>
<body><a class="sprung kern-link" href="#inhalt">Zum Inhalt</a>
<aside class="privat" aria-label="Hinweis zum Betreiber"><p class="breite"><strong>Privates Hobbyprojekt, kein Angebot einer Behörde.</strong> Diese Fassung läuft nur auf diesem Rechner. Bitte nur erfundene Daten eingeben.</p></aside>
<header class="kopf breite"><a class="marke" href="${o.skript ? '#start' : '/'}"><span>${NAME}<small>nicht offiziell</small></span></a>${o.skript && html`<nav id="kontomenue" aria-label="Menü"></nav>`}</header>${o.oben}
<main id="inhalt">${inhalt}</main></body></html>
`.text;

const feld = (id: string, name: string, o: { typ?: string; auto: string; hilfe?: string; modus?: string }): Html => html`<div class="kern-form-input"><label class="kern-label" for="${id}">${name}</label>${o.hilfe && html`<div class="kern-hint" id="${id}-hilfe">${o.hilfe}</div>`}
  <input class="kern-form-input__input" id="${id}" name="${id}" type="${o.typ ?? 'text'}" autocomplete="${o.auto}" required ${o.modus && new Html(`inputmode="${o.modus}"`)} ${o.hilfe && new Html(`aria-describedby="${id}-hilfe"`)}></div>`;
const absenden = (t: string) => html`<button type="submit" class="kern-btn kern-btn--primary"><span class="kern-label">${t}</span></button>`;
const fehler = (t?: string) => t && html`<div role="alert">${hinweis('danger', 'Das hat nicht geklappt', t)}</div>`;

export const anmeldeseite = (meldung?: string): string => rahmen('Anmelden', html`<div class="konto breite"><div class="schmal">${kopf('Anmelden', 'Für Bürger, Vereine und Beschäftigte der Stadt Musterstadt.')}${fehler(meldung)}
  <form class="formular" method="post" action="/anmelden">${feld('kennung', 'Benutzername', { auto: 'username' })}${feld('passwort', 'Passwort', { typ: 'password', auto: 'current-password' })}${absenden('Anmelden')}</form>
  ${BETRIEB.dienste.ausweis && html`<section><h2 class="kern-heading-medium">Ohne Passwort</h2><p class="kern-body">Mit der BundID weisen Sie sich aus, zum Beispiel mit dem Personalausweis. Wer hier noch kein Konto hat, bekommt dabei eins.</p>${zurBundid('anmelden', 'start', 'Mit BundID anmelden')}</section>`}
  <p class="neben">Die Zugänge zum Ausprobieren stehen auf diesem Rechner in der Datei daten/zugaenge.txt.</p></div></div>`);
export const codeseite = (meldung?: string): string => rahmen('Code eingeben', html`<div class="konto breite"><div class="schmal">${kopf('Code eingeben', 'Konten der Verwaltung brauchen zusätzlich zum Passwort einen Code.')}${fehler(meldung)}
  <form class="formular" method="post" action="/code">${feld('code', 'Sechsstelliger Code', { auto: 'one-time-code', modus: 'numeric', hilfe: 'Er steht im Terminal, in dem die Webapp läuft, und gilt höchstens 90 Sekunden und nur einmal.' })}${absenden('Weiter')}</form>
  <form method="post" action="/abmelden"><button type="submit" class="alslink">Abbrechen</button></form></div></div>`);

export const passwortseite = (meldung?: string): string => rahmen('Passwort ändern', html`<div class="konto breite"><div class="schmal">${kopf('Passwort ändern', 'Danach sind alle anderen Geräte abgemeldet.')}${fehler(meldung)}
  <form class="formular" method="post" action="/passwort">${feld('alt', 'Bisheriges Passwort', { typ: 'password', auto: 'current-password' })}${feld('neu', 'Neues Passwort', { typ: 'password', auto: 'new-password', hilfe: `Mindestens ${GRENZEN.passwort.mindestens} Zeichen. Gut sind vier Wörter, die nichts miteinander zu tun haben.` })}${feld('neu2', 'Neues Passwort noch einmal', { typ: 'password', auto: 'new-password' })}${absenden('Passwort ändern')}</form>
  <p class="neben">In der Datei daten/zugaenge.txt steht danach weiter das alte Passwort.</p><p><a class="kern-link" href="/#konto">Zurück zu Mein Konto</a></p></div></div>`);
/** Schickt den Browser zu einem anderen Dienst oder von dort zurück. Der Link ist für den Fall da, dass das nicht von selbst geht. */
export const weiterleiten = (titel: string, ziel: string): string => rahmen(titel, html`<div class="konto breite"><div class="schmal">${kopf(titel, 'Einen Moment, es geht gleich weiter.')}<p><a class="kern-link" href="${ziel}">Weiter</a></p></div></div>`, { weiter: ziel });
/** Eine Seite nur mit einer Nachricht und einem Weg zurück. */
export const nachricht = (titel: string, text: string, ziel = '/', wort = 'Weiter'): string => rahmen(titel, html`<div class="konto breite"><div class="schmal">${kopf(titel, text)}<p><a class="kern-link" href="${ziel}">${wort}</a></p></div></div>`);

const antwortKnopf = (id: number, antwort: string, t: string, art = 'secondary') => html`<form method="post" action="/geraet"><input type="hidden" name="id" value="${id}"><button type="submit" name="antwort" value="${antwort}" class="kern-btn kern-btn--${art}"><span class="kern-label">${t}</span></button></form>`;
/** Steht auf jeder Seite oben, bis jemand geantwortet hat. */
export const warnung = (neu: { id: number; name: string; erstellt: Date }[], passwort: boolean): Html => html`${neu.map((g) => html`<div class="breite geraetwarnung">${hinweis('warning', 'Anmeldung von einem neuen Gerät', html`<p>${g.name}, am ${zeit(g.erstellt)}. Waren Sie das?</p><div class="knoepfe">${antwortKnopf(g.id, 'ja', 'Ja, das war ich')}${antwortKnopf(g.id, 'nein', passwort ? 'Nein, abmelden und Passwort ändern' : 'Nein, abmelden')}</div>`)}</div>`)}`;

export const huelle = (w: Wer): string => rahmen('Start', html`<div class="konto breite" id="konto" data-seite="${w.rolle ? 'kommune' : 'buerger'}"><h1 class="kern-heading-large">Einen Moment</h1><noscript><p>Dafür muss JavaScript eingeschaltet sein.</p></noscript></div><p id="meldung" role="status"></p>`, {
  skript: true, oben: html`<section class="angemeldet" aria-label="Ihr Konto"><div class="breite"><p><b>Angemeldet als ${w.name}</b><span>${w.rolle ? `${ROLLEN[w.rolle].stelle}, Stadt Musterstadt` : 'Bürgerkonto'}</span></p><div id="schalter"></div>
  <form method="post" action="/abmelden"><a href="#konto">Mein Konto</a><button type="submit">Abmelden</button></form></div></section><div id="warnung" role="alert"></div>`,
});

const zeit = (d: Date) => d.toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'long', timeStyle: 'short' });
export function kontoseite(w: Wer, u: { davor: Date | null; fehler: number; bundid: boolean; sitzungen: { erstellt: Date; zuletzt: Date; diese: boolean; name: string | null }[]; geraete: { id: number; name: string; eigenes: boolean; zuletzt: Date; dieses: boolean }[] }): Html {
  const minuten = (w.rolle ? GRENZEN.ruhe.amt : GRENZEN.ruhe.buerger) / 60_000;
  return html`${kopf('Mein Konto', `Angemeldet als ${w.name}.`)}<div class="schmal">
    ${u.fehler > 0 && hinweis('warning', 'Falsche Anmeldeversuche', `Vor Ihrer letzten Anmeldung ${u.fehler === 1 ? 'hat jemand einmal ein falsches Passwort oder einen falschen Code eingegeben' : `gab es ${u.fehler} falsche Eingaben von Passwort oder Code`}. Waren Sie das nicht, ändern Sie bitte Ihr Passwort.`)}
    ${w.passwort && html`<section><h2 class="kern-heading-medium">Passwort</h2><p class="kern-body">Ändern Sie es, sobald jemand anderes es kennen könnte.</p><p><a class="kern-link" href="/passwort">Passwort ändern</a></p></section>`}
    ${!w.rolle && BETRIEB.dienste.ausweis && html`<section><h2 class="kern-heading-medium">BundID</h2>${u.bundid ? html`<p class="kern-body">Ihr Konto ist verbunden. Sie können sich damit anmelden und mit dem Ausweis bestätigen, dass Sie es sind.</p>` : html`<p class="kern-body">Verbinden Sie Ihr Konto, dann geht die Anmeldung auch ohne Passwort. Name und Geburtstag müssen übereinstimmen.</p>${zurBundid('verbinden', 'konto', 'Mit BundID verbinden')}`}</section>`}
    <section><h2 class="kern-heading-medium">Letzte Anmeldung davor</h2><p class="kern-body">${u.davor ? zeit(u.davor) : 'Das ist Ihre erste Anmeldung.'}</p></section>
    <section><h2 class="kern-heading-medium">Hier sind Sie angemeldet</h2><ul class="zutun">${u.sitzungen.map((s) => html`<li><b>${s.diese ? 'Dieser Browser' : s.name ?? 'Ein anderes Gerät'}</b><small>seit ${zeit(s.erstellt)}, zuletzt benutzt ${zeit(s.zuletzt)}</small></li>`)}</ul>
      <form method="post" action="/ueberall-abmelden"><button type="submit" class="kern-btn kern-btn--secondary"><span class="kern-label">Überall abmelden</span></button></form>
      <p class="neben">Ohne Ihr Zutun werden Sie nach ${minuten} Minuten abgemeldet, spätestens nach ${GRENZEN.laengstens / 3_600_000} Stunden.</p></section>
    <section><h2 class="kern-heading-medium">Bekannte Geräte</h2><ul class="zutun">${u.geraete.map((g) => html`<li><b>${g.name}${g.dieses && ' (dieses Gerät)'}</b><small>zuletzt angemeldet ${zeit(g.zuletzt)}${!g.eigenes && ', noch nicht bestätigt'}</small>${!g.dieses && w.eigenes && antwortKnopf(g.id, 'weg', `${g.name} entfernen`)}</li>`)}</ul>
      <p class="neben">${w.eigenes ? 'Meldet sich jemand von einem anderen Gerät an, steht hier oben auf jeder Seite eine Warnung. Eine E-Mail gibt es dazu nicht, weil mein-staat.de keine Adressen speichert.' : 'Dieses Gerät ist neu. Bestätigen können Sie es auf einem Gerät, das Sie schon länger benutzen. Haben Sie keins mehr, ändern Sie hier Ihr Passwort.'}</p></section>
    <div class="knoepfe">${link('Zur Startseite', 'start', 'secondary')}</div></div>`;
}
