import { KRITIK, type KritikAnsicht } from '../kritik.ts';
import type { Seite } from '../seite.config.ts';
import { absenden, erster, feld, nichtVerschickt } from './bewerbung.ts';
import { rahmen, sicher } from './seiten.ts';

function inhalt(s: Seite, a: KritikAnsicht | undefined): { titel: string; html: string } {
  if (!a) return { titel: 'Formular zurzeit nicht erreichbar', html: '<p>Bitte versuchen Sie es später noch einmal.</p>' };
  if (a.schritt === 'fertig') return { titel: 'Danke, Ihre Nachricht ist angekommen', html: `<p>Haben Sie eine E-Mail-Adresse angegeben, bekommen Sie eine Antwort, wenn es etwas zu klären gibt.</p>
<p><a class="kern-link" href="index.html">Zurück zu ${sicher(s.name)}</a></p>` };
  const f = a.fehler;
  return { titel: 'Kritik und Vorschläge', html: `<p>Was fehlt Ihnen, was stört Sie, was sollte die Plattform können? Schreiben Sie es auf, auch ohne Namen.</p>
<p>${sicher(s.name)} ist ein privates Projekt. Beschwerden über ein Amt oder einen laufenden Antrag schicken Sie bitte direkt an Ihre Gemeinde.</p>
${nichtVerschickt(f?.['senden'])}
${absenden('kritik', { marke: a.marke }, feld({ id: 'text', label: 'Ihre Nachricht', hinweis: `Bitte keine Daten über andere Personen. Höchstens ${KRITIK.text.toLocaleString('de-DE')} Zeichen.`, wert: a.text, fehler: f?.['text'], mehrzeilig: true, art: `rows="8" maxlength="${KRITIK.text}"${erster(f, 'text')}` })
  + feld({ id: 'adresse', label: 'E-Mail-Adresse (freiwillig)', hinweis: 'Nur, wenn Sie eine Antwort möchten.', wert: a.adresse, fehler: f?.['adresse'], freiwillig: true, art: `type="email" autocomplete="email" maxlength="254"${erster(f, 'adresse')}` }), 'Nachricht abschicken')}
<p class="klein">Ihre Nachricht wird nicht veröffentlicht. Was mit Ihren Angaben passiert, steht unter <a class="kern-link" href="datenschutz.html#kritik">Datenschutz</a>.</p>` };
}

export function kritikseite(s: Seite, fertig: boolean, ansicht?: KritikAnsicht): string {
  const { titel, html } = inhalt(s, ansicht);
  const fehler = ansicht && 'fehler' in ansicht && ansicht.fehler;
  return rahmen(s, fertig, {
    datei: 'kritik', titel: `${fehler ? 'Fehler: ' : ''}${titel}, ${s.name}`, beschreibung: `Kritik und Vorschläge zu ${s.name}, auch ohne Namen.`,
    inhalt: `<article class="breite lesen bewerbung">\n<h1 class="kern-heading-x-large">${titel}</h1>\n${html}\n</article>`,
  });
}
