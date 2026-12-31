import { KRITIK, THEMEN, type Art, type KritikAnsicht } from '../kritik.ts';
import type { Seite } from '../seite.config.ts';
import { absenden, erster, feld, nichtVerschickt } from './bewerbung.ts';
import { rahmen, sicher } from './seiten.ts';

function inhalt(s: Seite, art: Art, a: KritikAnsicht | undefined): { titel: string; html: string } {
  if (!a) return { titel: 'Formular zurzeit nicht erreichbar', html: '<p>Bitte versuchen Sie es später noch einmal.</p>' };
  if (art === 'vorschlag') return vorschlag(s, a);
  if (a.schritt === 'fertig') return { titel: 'Danke, Ihre Nachricht ist angekommen', html: `<p>Haben Sie eine E-Mail-Adresse angegeben, bekommen Sie eine Antwort, wenn es etwas zu klären gibt.</p>
<p><a class="kern-link" href="index.html">Zurück zu ${sicher(s.name)}</a></p>` };
  const f = a.fehler;
  return { titel: 'Kritik und Vorschläge', html: `<p>Was fehlt Ihnen, was stört Sie, was sollte die Plattform können? Schreiben Sie es auf, auch ohne Namen.</p>
<p>Geht es Ihnen um Bürokratie und Behörden allgemein? Dafür gibt es <a class="kern-link" href="vorschlag">Vorschläge an den Staat</a>.</p>
<p>${sicher(s.name)} ist ein privates Projekt. Beschwerden über ein Amt oder einen laufenden Antrag schicken Sie bitte direkt an Ihre Gemeinde.</p>
${nichtVerschickt(f?.['senden'])}
${absenden('kritik', { marke: a.marke }, feld({ id: 'text', label: 'Ihre Nachricht', hinweis: `Bitte keine Daten über andere Personen. Höchstens ${KRITIK.text.toLocaleString('de-DE')} Zeichen.`, wert: a.text, fehler: f?.['text'], mehrzeilig: true, art: `rows="8" maxlength="${KRITIK.text}"${erster(f, 'text')}` })
  + feld({ id: 'adresse', label: 'E-Mail-Adresse (freiwillig)', hinweis: 'Nur, wenn Sie eine Antwort möchten.', wert: a.adresse, fehler: f?.['adresse'], freiwillig: true, art: `type="email" autocomplete="email" maxlength="254"${erster(f, 'adresse')}` }), 'Nachricht abschicken')}
<p class="klein">Ihre Nachricht wird nicht veröffentlicht. Was mit Ihren Angaben passiert, steht unter <a class="kern-link" href="datenschutz.html#kritik">Datenschutz</a>.</p>` };
}

function vorschlag(s: Seite, a: KritikAnsicht): { titel: string; html: string } {
  if (a.schritt === 'fertig') return { titel: 'Danke, Ihr Vorschlag ist angekommen', html: `<p>Er liegt jetzt beim Betreiber von ${sicher(s.name)}. Eine Antwort ist nicht möglich, weil wir nicht wissen, von wem er kommt.</p>
<p><a class="kern-link" href="vorschlag">Noch einen Vorschlag machen</a></p>` };
  const f = a.fehler;
  return { titel: 'Was soll der Staat einfacher machen?', html: `<p>Welches Formular ist überflüssig, welche Regel kostet nur Zeit, was ginge schneller? Machen Sie einen Vorschlag für weniger Bürokratie und einen besseren Staat.</p>
<div class="kern-alert kern-alert--info"><div class="kern-alert__header"><span class="kern-icon kern-icon--info" aria-hidden="true"></span><span class="kern-title">Ihr Vorschlag geht nicht an eine Behörde</span></div><div class="kern-alert__body"><p class="kern-body">${sicher(s.name)} ist ein privates Projekt. Vorschläge werden hier gesammelt, zurzeit aber nicht weitergeleitet und nicht veröffentlicht.</p></div></div>
${nichtVerschickt(f?.['senden'])}
${absenden('vorschlag', { marke: a.marke }, feld({ id: 'thema', label: 'Thema', wert: a.thema, fehler: f?.['thema'], auswahl: THEMEN, art: erster(f, 'thema').trim() })
  + feld({ id: 'text', label: 'Ihr Vorschlag', hinweis: `Was ist heute umständlich und wie ginge es besser? Höchstens ${KRITIK.text.toLocaleString('de-DE')} Zeichen.`, wert: a.text, fehler: f?.['text'], mehrzeilig: true, art: `rows="8" maxlength="${KRITIK.text}"${erster(f, 'text')}` }), 'Anonym abschicken')}
<h2 class="kern-heading-medium">Was heißt hier anonym?</h2>
<p>Wir fragen weder nach Namen noch nach E-Mail-Adresse, und Ihre IP-Adresse steht nicht in der Nachricht. Nennen Sie im Text selbst keine Namen, Aktenzeichen oder anderen Angaben, an denen man Sie oder andere erkennt.</p>
<p>Ganz spurlos ist kein Besuch im Internet: Beim Aufruf jeder Webseite erfährt der Server Ihre IP-Adresse, und der Anbieter kann Aufrufe mit Uhrzeit protokollieren. Einzelheiten stehen unter <a class="kern-link" href="datenschutz.html#vorschlag">Datenschutz</a>.</p>` };
}

export function kritikseite(s: Seite, fertig: boolean, art: Art, ansicht?: KritikAnsicht): string {
  const { titel, html } = inhalt(s, art, ansicht);
  const fehler = ansicht && 'fehler' in ansicht && ansicht.fehler;
  return rahmen(s, fertig, {
    datei: art, titel: `${fehler ? 'Fehler: ' : ''}${titel}, ${s.name}`, beschreibung: art === 'vorschlag' ? 'Anonym vorschlagen, was der Staat einfacher machen soll.' : `Kritik und Vorschläge zu ${s.name}, auch ohne Namen.`,
    inhalt: `<article class="breite lesen bewerbung">\n<h1 class="kern-heading-x-large">${titel}</h1>\n${html}\n</article>`,
  });
}
