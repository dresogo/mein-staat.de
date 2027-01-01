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

/** Zwei Schritte: erst lesen, welche Daten hinausgehen, dann am nachgestellten Handy bestätigen. */
export function ausweisBox(z: Zustand, zweck: string): Html {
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

export function anmelden(z: Zustand): Html {
  const an = bestaetigt(z, 'anmelden');
  return html`<p><a class="kern-link" href="#hilfe">Zurück zur Hilfe</a></p>${kopf('Mit dem Ausweis anmelden', `So soll die Anmeldung später ablaufen. ${BETRIEB.echt ? 'Sie sind schon mit Ihrem Passwort angemeldet' : 'Im Beispiel sind Sie schon als Kim Beispiel angemeldet'} und können den Weg hier ausprobieren.`)}
    <div class="schmal">${an ? html`${hinweis('success', 'Angemeldet', html`<p class="kern-body">Diese Angaben kamen aus dem nachgestellten Ausweis:</p>${ausweisDaten(z, 'anmelden')}`)}<div class="knoepfe">${knopf('Abmelden', 'a-ab', 'secondary')}</div>` : ausweisBox(z, 'anmelden')}
      <section><h2 class="kern-heading-medium">Was Sie später brauchen</h2><ul class="kern-list kern-list--bullet"><li>Personalausweis mit eingeschalteter Online-Funktion</li><li>Ihre sechsstellige PIN</li><li>Ein Handy mit der AusweisApp des Bundes</li></ul></section>
      <section><h2 class="kern-heading-medium">Ohne Online-Ausweis</h2><p class="kern-body">Alle Anliegen gehen auch im Bürgerbüro, mit Termin und Ausweis vor Ort. Wer die PIN vergessen hat, setzt sie dort neu.</p></section></div>`;
}
