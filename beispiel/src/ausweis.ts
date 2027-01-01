// Bestätigung mit dem Online-Ausweis, nachgestellt. Eine PIN fragt diese Seite nie ab, sie gehört nur in die AusweisApp.
import { html, Html } from './html.ts';
import { BETRIEB } from './konten.ts';
import { hinweis, knopf, kopf, paar, type Zustand } from './seiten.ts';

/** Was der erfundene Ausweis von Kim Beispiel hergibt. */
export const PERSON = { geboren: '12. Mai 1991', anschrift: 'Gartenstraße 5, Musterstadt' };
const namentlich = (z: Zustand): [string, string][] => [['Vor- und Nachname', z.inhaber.ich], ['Geburtstag', z.person.geboren], ['Anschrift', z.person.anschrift]];
/** Für Befragungen genügt ein Ja oder Nein zu Alter und Wohnort. Den Namen bekommt die Befragung nicht. */
const NUR_JA: [string, string][] = [['Mindestens 16 Jahre alt', 'Ja'], ['Wohnort liegt im Gebiet der Befragung', 'Ja']];

const istBefragung = (zweck: string) => zweck.startsWith('bf-');
export const istZweck = (t: string): boolean => t === 'anmelden' || t === 'urkunde' || /^bf-\d+$/.test(t);
const daten = (z: Zustand, zweck: string) => (istBefragung(zweck) ? NUR_JA : namentlich(z));
export const bestaetigt = (z: Zustand, zweck: string): boolean => z.nachweis.includes(zweck);

/** Der Weg zur BundID. Ein einfaches Formular, damit er auch von der Anmeldeseite aus und ohne Skript geht. */
export const zurBundid = (zweck: string, wo: string, t: string): Html => html`<form method="post" action="/bundid"><input type="hidden" name="zweck" value="${zweck}"><input type="hidden" name="wo" value="${wo}"><button type="submit" class="kern-btn kern-btn--${zweck === 'anmelden' ? 'secondary' : 'primary'}"><span class="kern-label">${t}</span></button></form>
  ${BETRIEB.dienste.ausweis === 'test' && html`<p class="neben">Die BundID ist hier nachgestellt. Sie brauchen keinen Ausweis.</p>`}`;
function echteBox(z: Zustand, zweck: string, wo: string): Html {
  return html`<section class="aufgabe" id="ausweis"><h2 class="kern-heading-medium">Mit dem Ausweis bestätigen</h2>${BETRIEB.dienste.ausweis ? html`
    <p class="kern-body">${istBefragung(zweck) ? 'So macht jede Person nur einmal mit. Ihr Ausweis bestätigt:' : 'Musterstadt muss sicher sein, dass Sie es sind. Dafür bestätigt die BundID diese Angaben aus Ihrem Ausweis:'}</p><ul class="kern-list kern-list--bullet">${daten(z, zweck).map(([was]) => html`<li>${was}</li>`)}</ul>
    <p class="kern-body">${istBefragung(zweck) ? 'Die Webapp fragt dafür nur Geburtstag und Wohnort ab. Gespeichert wird beides nicht.' : 'Mehr wird nicht übertragen.'} Ihre PIN geben Sie nur in der AusweisApp ein, nie auf dieser Seite.</p>${zurBundid(zweck, wo, 'Weiter zur BundID')}`
    : html`<p class="kern-body">Der Online-Ausweis ist hier noch nicht angeschlossen. Bitte vereinbaren Sie einen Termin im Bürgerbüro.</p>`}</section>`;
}

/** Zwei Schritte: erst lesen, welche Daten hinausgehen, dann am nachgestellten Handy bestätigen. */
/** `wo`: die Seite, auf die es nach dem Ausweisen zurückgeht. */
export function ausweisBox(z: Zustand, zweck: string, wo = zweck): Html {
  if (BETRIEB.echt) return echteBox(z, zweck, wo);
  const amHandy = z.felder['ausweis'] === zweck;
  const liste = html`<ul class="kern-list kern-list--bullet">${daten(z, zweck).map(([was]) => html`<li>${was}</li>`)}</ul>`;
  return html`<section class="aufgabe" id="ausweis"><h2 class="kern-heading-medium">${amHandy ? 'Jetzt am Handy bestätigen' : 'Mit dem Ausweis bestätigen'}</h2>
    ${amHandy ? html`<div class="handy" role="group" aria-label="Nachgestelltes Handy"><p><b>Musterstadt möchte lesen:</b></p>${liste}<p>Halten Sie den Ausweis ans Handy und geben Sie Ihre PIN in der App ein.</p>
        <div class="knoepfe">${knopf('In der App bestätigen', 'a-ja')}${knopf('Abbrechen', 'a-nein', 'secondary')}</div></div>
        <p class="neben">Nachgestellt: Es wird kein Ausweis gelesen. Eine echte PIN geben Sie nur in der AusweisApp ein, nie auf einer Webseite.</p>`
      : html`<p class="kern-body">${istBefragung(zweck) ? 'So macht jede Person nur einmal mit. Ihr Ausweis bestätigt:' : 'Dafür liest Musterstadt diese Angaben aus Ihrem Ausweis:'}</p>${liste}
        <p class="kern-body">${istBefragung(zweck) ? 'Ihren Namen und Ihre Anschrift bekommt die Befragung nicht.' : 'Mehr wird nicht übertragen.'}</p>
        <div class="knoepfe"><button type="button" class="kern-btn kern-btn--primary" data-tun="a-start" data-wert="${zweck}"><span class="kern-label">Weiter mit dem Ausweis</span></button></div>
        <p class="neben">Im Beispiel ist dieser Schritt nachgestellt. Sie brauchen keinen Ausweis.</p>`}</section>`;
}
export const ausweisDaten = (z: Zustand, zweck: string): Html => html`<dl class="kern-description-list">${daten(z, zweck).map(([was, wert]) => paar(was, wert))}</dl>`;

const brauchen = html`<section><h2 class="kern-heading-medium">Was Sie dafür brauchen</h2><ul class="kern-list kern-list--bullet"><li>Personalausweis mit eingeschalteter Online-Funktion</li><li>Ihre sechsstellige PIN</li><li>Ein Handy mit der AusweisApp des Bundes</li></ul></section>
      <section><h2 class="kern-heading-medium">Ohne Online-Ausweis</h2><p class="kern-body">Alle Anliegen gehen auch im Bürgerbüro, mit Termin und Ausweis vor Ort. Wer die PIN vergessen hat, setzt sie dort neu.</p></section>`;
export function anmelden(z: Zustand): Html {
  if (BETRIEB.echt) return html`<p><a class="kern-link" href="#hilfe">Zurück zur Hilfe</a></p>${kopf('Mit dem Ausweis anmelden', 'Statt mit dem Passwort geht es auf der Anmeldeseite auch mit der BundID.')}<div class="schmal">
    <p class="kern-body">Haben Sie schon ein Konto mit Passwort, verbinden Sie es einmal unter <a class="kern-link" href="#konto">Mein Konto</a>.</p>${brauchen}</div>`;
  const an = bestaetigt(z, 'anmelden');
  return html`<p><a class="kern-link" href="#hilfe">Zurück zur Hilfe</a></p>${kopf('Mit dem Ausweis anmelden', 'So soll die Anmeldung später ablaufen. Im Beispiel sind Sie schon als Kim Beispiel angemeldet und können den Weg hier ausprobieren.')}
    <div class="schmal">${an ? html`${hinweis('success', 'Angemeldet', html`<p class="kern-body">Diese Angaben kamen aus dem nachgestellten Ausweis:</p>${ausweisDaten(z, 'anmelden')}`)}<div class="knoepfe">${knopf('Abmelden', 'a-ab', 'secondary')}</div>` : ausweisBox(z, 'anmelden')}
      ${brauchen}</div>`;
}
