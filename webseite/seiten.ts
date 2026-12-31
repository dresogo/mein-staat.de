import type { Seite } from '../seite.config.ts';

export const sicher = (t: string): string => t.replace(/[&<>"]/g, (z) => `&#${z.charCodeAt(0)};`);
const angabe = (t: string, was: string): string => (t.trim() ? sicher(t) : `<mark>${was} fehlt noch</mark>`);

/** Angemeldeter Bereich: gleicher Rahmen, eigenes Menü und eine Zeile, wer angemeldet ist. */
interface Konto { wer: string; menue: [string, string][]; andere: [string, string] }

export function rahmen(s: Seite, fertig: boolean, o: { datei: string; titel: string; beschreibung: string; inhalt: string; konto?: Konto }): string {
  const adresse = `${s.adresse.replace(/\/$/, '')}/${o.datei === 'index.html' ? '' : o.datei}`;
  const start = o.datei === 'index.html' ? '' : 'index.html';
  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${sicher(o.titel)}</title>
<meta name="description" content="${sicher(o.beschreibung)}">
${fertig ? `<link rel="canonical" href="${sicher(adresse)}">` : '<meta name="robots" content="noindex">'}
<meta property="og:title" content="${sicher(o.titel)}">
<meta property="og:description" content="${sicher(o.beschreibung)}">
<meta property="og:url" content="${sicher(adresse)}">
<meta property="og:locale" content="de_DE">
<link rel="icon" href="symbol.svg" type="image/svg+xml">
<link rel="stylesheet" href="kern/kern.min.css">
<link rel="stylesheet" href="kern/fira-sans.css">
<link rel="stylesheet" href="stil.css">${o.konto ? '\n<link rel="stylesheet" href="beispiel/konto.css">\n<script type="module" src="beispiel/app.js"></script>' : ''}
</head>
<body>
<a class="sprung kern-link" href="#inhalt">Zum Inhalt</a>
<aside class="privat" aria-label="Hinweis zum Betreiber"><p class="breite"><strong>Privates Hobbyprojekt, kein Angebot einer Behörde.</strong> Echte Anträge stellen Sie bei Ihrer Gemeinde.</p></aside>
<header class="kopf breite">
<a class="marke" href="${o.konto ? '#start' : 'index.html'}"><span>${sicher(s.name)}<small>nicht offiziell</small></span></a>
${o.konto ? `<nav id="kontomenue" aria-label="Menü im Beispielkonto">${o.konto.menue.map(([ziel, name]) => `<a href="#${ziel}">${name}</a>`).join('')}</nav>` : `<nav aria-label="Hauptmenü"><a href="${start}#beispiele">Beispiele</a><a href="${start}#idee">Idee</a><a href="${start}#ablauf">Ablauf</a><a href="${start}#stand">Stand</a><a href="vorschlag">Vorschläge</a><a href="${start}#mitmachen">Mitmachen</a><a href="${start}#fragen">Fragen</a></nav>`}
</header>${o.konto ? `
<section class="angemeldet" aria-label="Beispielkonto"><div class="breite"><p><b>Angemeldet als ${o.konto.wer}</b><span>Beispielkonto, Vorgänge sind erfunden</span></p>
<div id="schalter"></div>
<p><a href="${o.konto.andere[0]}">${o.konto.andere[1]}</a><button type="button" data-tun="neustart">Von vorn beginnen</button><a href="index.html">Beispiel verlassen</a></p></div></section>` : ''}
<main id="inhalt">
${o.inhalt}
</main>
<footer><div class="breite">
<p>${sicher(s.name)} ist ein privates Projekt. Code unter der Lizenz <a class="kern-link" href="${sicher(s.code)}/blob/main/LICENSE">AGPL-3.0</a>, Gestaltung mit <a class="kern-link" href="https://www.designsystem.gov.de/">KERN</a>.</p>
<nav aria-label="Rechtliches"><a class="kern-link" href="vorschlag">Vorschlag an den Staat</a><a class="kern-link" href="kritik">Kritik am Projekt</a><a class="kern-link" href="impressum.html">Impressum</a><a class="kern-link" href="datenschutz.html">Datenschutz</a></nav>
</div></footer>
</body>
</html>
`;
}

const konto = (datei: string, seite: string, titel: string, beschreibung: string, k: Konto) => (s: Seite, fertig: boolean): string => rahmen(s, fertig, {
  datei, titel: `${titel}, ${s.name}`, beschreibung, konto: k,
  inhalt: `<div class="konto breite" id="konto" data-seite="${seite}"><h1 class="kern-heading-large">${titel}</h1><noscript><p>Für das Beispiel muss JavaScript eingeschaltet sein. Die übrige Webseite geht auch ohne.</p></noscript></div>
<p id="meldung" role="status"></p>`,
});
export const beispielBuerger = konto('beispiel-buerger.html', 'buerger', 'Beispiel: angemeldet als Bürger', 'So sieht es aus, wenn jemand als Bürger angemeldet ist. Alle Daten sind erfunden.', {
  wer: 'Kim Beispiel', menue: [['anliegen', 'Anliegen'], ['vorgaenge', 'Meine Vorgänge'], ['hilfe', 'Hilfe']], andere: ['beispiel-kommune.html', 'Als Kommune ansehen'],
});
export const beispielKommune = konto('beispiel-kommune.html', 'kommune', 'Beispiel: angemeldet als Kommune', 'So sieht es aus, wenn eine Kommune angemeldet ist. Alle Daten sind erfunden.', {
  wer: 'Stadt Musterstadt', menue: [['start', 'Heute'], ['vorgaenge', 'Vorgänge']], andere: ['beispiel-buerger.html', 'Als Bürger ansehen'],
});

// Wer, was, und in welcher Beispielansicht man es sieht
const STATIONEN: [string, string, string][] = [
  ['Verein', 'stellt den Antrag und legt Unterlagen bei', 'buerger.html#als-verein/zuschuss'],
  ['Sachbearbeitung', 'prüft, fragt nach und schlägt eine Entscheidung vor', 'kommune.html#als-foerderung/vf-012'],
  ['Freigabe', 'entscheidet als zweite Person, dann geht der Bescheid raus', 'kommune.html#als-leitung/vf-013'],
  ['Kämmerei', 'zahlt den Zuschuss aus', 'kommune.html#als-kasse/start'],
  ['Verein', 'weist nach, wofür das Geld ausgegeben wurde', 'buerger.html#als-verein/vf-011'],
  ['Sachbearbeitung', 'prüft den Nachweis und schließt den Vorgang ab', 'kommune.html#als-foerderung/vorgaenge'],
];

const herkunft = (s: Seite): [string, string, string][] => [
  ['Gestaltung', 'KERN', 'Hamburg und Schleswig-Holstein'],
  ['Schrift', 'Fira Sans', 'In Berlin gezeichnet, im Auftrag von Mozilla aus den USA'],
  ['Server', angabe(s.hoster.name, 'Anbieter'), s.hoster.standort ? `Deutsches Unternehmen, Server in ${sicher(s.hoster.standort)}` : 'Deutsches Unternehmen, der Server soll in Deutschland stehen'],
  ['Programmiersprache', 'TypeScript', 'USA, von Microsoft, frei lizenziert'],
  ['Webserver', 'Node.js', 'USA, frei lizenziert, von einer Stiftung getragen'],
  ['Ablage des Codes', 'GitHub', 'USA, gehört zu Microsoft'],
];

const ROLLEN: [string, string, string][] = [
  ['Verwaltung', 'Abläufe, Begriffe und Vorlagen aus der Praxis prüfen', '1 bis 2 Stunden'],
  ['Sicherheit', 'Anmeldung, Rechte und Updates prüfen', '1 bis 2 Stunden'],
  ['Entwicklung', 'einzelne Aufgaben in TypeScript umsetzen, Code gegenlesen', '2 bis 5 Stunden'],
  ['Gestaltung und Texte', 'Barrierefreiheit, Anleitungen und einfache Sprache', '1 bis 3 Stunden'],
];

const frage = (was: string, antwort: string): string => `<details class="kern-accordion"><summary class="kern-accordion__header"><span class="kern-title">${was}</span></summary><section class="kern-accordion__body"><p class="kern-body">${antwort}</p></section></details>`;

const ansicht = (titel: string, text: string, bild: string, alt: string, knopf: string): string => `<div>
<img src="bilder/beispiel-${bild}.png" alt="${alt}" width="1500" height="960" loading="lazy">
<h3 class="kern-heading-medium">${titel}</h3>
<p>${text}</p>
<p><a class="kern-btn kern-btn--primary" href="beispiel-${bild}.html"><span class="kern-label">${knopf}</span></a></p>
</div>`;

export const start = (s: Seite, fertig: boolean): string => rahmen(s, fertig, {
  datei: 'index.html',
  titel: `${s.name}: offene Webapp für Bürger und Ämter`,
  beschreibung: 'Privates Open-Source-Projekt: eine Webapp, in der Bürgerinnen, Bürger und Ämter denselben Vorgang bearbeiten. Mit zwei Beispielkonten zum Ansehen.',
  inhalt: `<section class="auftakt"><div class="breite">
<div class="text" data-kern-theme="dark">
<h1 class="kern-heading-display">Vom Antrag bis zum Bescheid in einer Webapp</h1>
<p>${sicher(s.name)} ist der Versuch, Anträge an Gemeinden einfacher zu machen: eine offene Plattform, auf der Bürger und Ämter am selben Vorgang arbeiten.</p>
<p class="tun"><a class="kern-btn kern-btn--primary" href="beispiel-buerger.html"><span class="kern-label">Als Bürger ansehen</span></a><a class="kern-btn kern-btn--primary" href="beispiel-kommune.html"><span class="kern-label">Als Kommune ansehen</span></a></p>
</div>
</div></section>

<section class="breite leitsatz" aria-label="Leitsatz"><p>Wir wollen keinen anderen Staat, sondern einen besseren.</p></section>

<section class="breite geteilt" id="idee" aria-labelledby="idee-titel">
<h2 class="kern-heading-large" id="idee-titel">Worum es geht</h2>
<div class="gross">
<p>Die meisten kommen wegen weniger Dinge zum Amt: Auto, Ausweis, Führungszeugnis, Umzug. Oft ist schon unklar, wer zuständig ist und was man mitbringen muss.</p>
<p>Damit fängt diese Plattform an. Ein Wegweiser nennt Unterlagen, Zuständigkeit und den amtlichen Onlinedienst, wenn es einen gibt. Fragen, Termine und Anträge liegen am selben Ort. Beide Seiten sehen, wer gerade dran ist, und das Amt pflegt die Auskünfte selbst.</p>
</div>
</section>

<section class="breite zwei" id="beispiele" aria-labelledby="seiten">
<h2 class="kern-heading-large" id="seiten">Zwei Seiten, ein Vorgang</h2>
${ansicht('Als Bürger', 'Kim Beispiel findet alle Anliegen über Suche und Themen, bucht Termine, stellt Fragen und handelt auf Wunsch für den eigenen Verein.', 'buerger', 'Startseite von Kim Beispiel: oben die Suche nach einem Anliegen, darunter die Wahl eines Termins für den Ausweis.', 'Als Bürger ansehen')}
${ansicht('Als Kommune', 'Fünf Beschäftigte von Musterstadt zum Durchwechseln. Das Bürgerbüro sieht Fragen, die Kämmerei nur Zahlungen. Alles andere bleibt gesperrt.', 'kommune', 'Startseite von Alex Muster im Bürgerbüro: zwei Fragen warten auf eine Antwort.', 'Als Kommune ansehen')}
</section>

<section class="flaeche" id="ablauf" aria-labelledby="ablauf-titel"><div class="breite geteilt">
<div>
<h2 class="kern-heading-large" id="ablauf-titel">Der Weg eines Zuschusses</h2>
<p>So läuft ein größerer Antrag. Jeder Schritt führt in das passende Beispielkonto. Alle Daten darin sind erfunden.</p>
</div>
<div class="weg kern-task-list">
<ol class="kern-task-list__list">
${STATIONEN.map(([wer, tut, sicht], i) => `<li class="kern-task-list__item"><div class="kern-task-list__title"><a class="kern-link kern-link--stretched kern-task-list__content-wrapper" href="beispiel-${sicht}"><span class="kern-number">${i + 1}</span><span><b>${wer}</b> ${tut}</span></a></div></li>`).join('\n')}
</ol>
</div>
</div></section>

<section class="breite" id="stand" aria-labelledby="stand-titel">
<h2 class="kern-heading-large" id="stand-titel">So weit ist das Projekt</h2>
<p>Stand: ${sicher(s.stand)}. Bisher arbeitet keine Kommune mit der Plattform.</p>
<ol class="etappen">
<li><h3 class="kern-heading-medium">Fertig</h3><p>Zwei Beispielkonten, eines für Bürger und eines für die Kommune. Sie zeigen einen Wegweiser für 18 Anliegen nach Themen, getrennte Sichten für Privates, Verein und fünf Rollen in der Kommune, Fragen mit Nachrichten in beide Richtungen, Termine, ein nachgestelltes Videogespräch und den Vereinszuschuss.</p></li>
<li><h3 class="kern-heading-medium">Fehlt noch</h3><p>Anmeldung, Server und Datenbank. Erst damit lassen sich echte Anträge bearbeiten.</p></li>
<li><h3 class="kern-heading-medium">Später geplant</h3><p>Als Nächstes Mängel melden und der Bewohnerparkausweis, dann weitere Anträge, interne Abläufe der Ämter und Videogespräche. Irgendwann soll jede Kommune in Deutschland mitmachen können.</p></li>
</ol>
</section>

<section class="flaeche" id="mitmachen" aria-labelledby="mitmachen-titel"><div class="breite geteilt">
<div>
<h2 class="kern-heading-large" id="mitmachen-titel">Mitarbeiten</h2>
<p>Das Projekt sucht Leute, die regelmäßig ein paar Stunden Zeit haben. Die Mitarbeit ist ehrenamtlich. Einen Lebenslauf brauchen Sie nicht.</p>
<p class="tun"><a class="kern-btn kern-btn--primary" href="bewerbung"><span class="kern-label">Jetzt bewerben</span></a></p>
<p class="klein">Sie bestätigen Ihre E-Mail-Adresse und schreiben, warum Sie mitmachen möchten. Was mit Ihren Angaben passiert, steht unter <a class="kern-link" href="datenschutz.html#bewerbung">Datenschutz</a>.</p>
</div>
<div>
<div class="kern-table-responsive" tabindex="0" role="region" aria-label="Tabelle der Rollen"><table class="kern-table">
<thead class="kern-table__head"><tr class="kern-table__row"><th class="kern-table__header" scope="col">Rolle und Aufgabe</th><th class="kern-table__header" scope="col">Zeit pro Woche, geschätzt</th></tr></thead>
<tbody class="kern-table__body">
${ROLLEN.map(([rolle, aufgabe, zeit]) => `<tr class="kern-table__row"><th class="kern-table__header" scope="row">${rolle}<small>${aufgabe}</small></th><td class="kern-table__cell">${zeit}</td></tr>`).join('\n')}
</tbody></table></div>
<h3 class="kern-heading-medium">So geht es nach der Bewerbung weiter</h3>
<ol class="schritte">
<li>Sie bekommen innerhalb von zwei Wochen eine schriftliche Antwort, auch bei einer Absage.</li>
<li>Wenn es passt, übernehmen Sie eine kleine Probeaufgabe am offenen Code.</li>
<li>Nach etwa vier Wochen und zwei übernommenen Beiträgen gehören Sie zum Team.</li>
</ol>
<p>Fehler melden und Änderungen vorschlagen können Sie auch <a class="kern-link" href="${sicher(s.code)}">auf GitHub</a>, ganz ohne Bewerbung.</p>
</div>
</div></section>

<section class="breite geteilt" id="herkunft" aria-labelledby="herkunft-titel">
<div>
<h2 class="kern-heading-large" id="herkunft-titel">Aus Deutschland, soweit es geht</h2>
<p>Gibt es einen brauchbaren Baustein aus Deutschland, hat er Vorrang. Wo das bisher nicht klappt, steht es hier.</p>
</div>
<div class="kern-table-responsive" tabindex="0" role="region" aria-label="Tabelle der Bausteine"><table class="kern-table">
<thead class="kern-table__head"><tr class="kern-table__row"><th class="kern-table__header" scope="col">Baustein</th><th class="kern-table__header" scope="col">Herkunft</th></tr></thead>
<tbody class="kern-table__body">
${herkunft(s).map(([a, b, c]) => `<tr class="kern-table__row"><th class="kern-table__header" scope="row">${b}<small>${a}</small></th><td class="kern-table__cell">${c}</td></tr>`).join('\n')}
</tbody></table></div>
</section>

<section class="breite geteilt" id="fragen" aria-labelledby="fragen-titel">
<h2 class="kern-heading-large" id="fragen-titel">Häufige Fragen</h2>
<div>
${frage('Ist das eine Seite des Staates?', 'Nein. Dahinter steht eine Privatperson, keine Behörde. Wer das ist, steht im <a class="kern-link" href="impressum.html">Impressum</a>.')}
${frage('Kann ich hier einen echten Antrag stellen?', 'Nein. Die Beispielkonten verschicken nichts. Echte Anträge stellen Sie bei Ihrer Gemeinde.')}
${frage('Was passiert mit dem, was ich im Beispielkonto eingebe?', 'Es bleibt in Ihrem Browser und wird nicht übertragen. Mehr dazu steht unter <a class="kern-link" href="datenschutz.html">Datenschutz</a>.')}
${frage('Kann meine Gemeinde die Plattform schon nutzen?', 'Noch nicht. Es gibt weder eine Anmeldung noch einen Server für echte Daten. Das Beispielkonto zeigt aber, wie die Arbeit damit aussehen soll.')}
${frage('Verdient jemand Geld mit dem Projekt?', 'Zurzeit nicht. Später könnten Betrieb und Support für Kommunen Geld kosten. Der Code bleibt offen.')}
${frage('Kann ich mitarbeiten, wenn ich noch nicht 18 bin?', 'Ja, mit Zustimmung Ihrer Eltern. Schreiben Sie das bitte in die Begründung.')}
${frage('Was heißt offener Code?', `Alle können nachlesen, wie die Plattform funktioniert, und sie weiterentwickeln. Der Code steht unter der Lizenz AGPL-3.0: Wer ihn verändert und als Dienst anbietet, muss seine Änderungen offenlegen.`)}
</div>
</section>

<section class="breite geteilt" id="vorschlag" aria-labelledby="vorschlag-titel">
<h2 class="kern-heading-large" id="vorschlag-titel">Was soll der Staat einfacher machen?</h2>
<div>
<p>Zu viele Formulare, doppelte Nachweise, lange Wege: Schlagen Sie vor, was wegfallen oder besser laufen kann. Das geht anonym, ohne Namen und ohne E-Mail-Adresse. Wir sammeln die Vorschläge. An eine Behörde gehen sie zurzeit nicht.</p>
<p class="tun"><a class="kern-btn kern-btn--primary" href="vorschlag"><span class="kern-label">Vorschlag machen</span></a></p>
</div>
</section>

<section class="breite geteilt" id="kritik" aria-labelledby="kritik-titel">
<h2 class="kern-heading-large" id="kritik-titel">Kritik am Projekt</h2>
<div>
<p>Was fehlt auf dieser Seite oder in den Beispielkonten, was ist unverständlich? Schreiben Sie es uns, gern auch ohne Namen.</p>
<p class="tun"><a class="kern-btn kern-btn--secondary" href="kritik"><span class="kern-label">Kritik schreiben</span></a></p>
</div>
</section>

<section class="schluss"><div class="breite" data-kern-theme="dark">
<h2 class="kern-heading-large">Beide Seiten ansehen</h2>
<p>Stellen Sie als Kim Beispiel eine Frage und beantworten Sie sie danach als Musterstadt.</p>
<p class="tun"><a class="kern-btn kern-btn--primary" href="beispiel-buerger.html"><span class="kern-label">Als Bürger ansehen</span></a><a class="kern-btn kern-btn--primary" href="beispiel-kommune.html"><span class="kern-label">Als Kommune ansehen</span></a><a class="kern-btn kern-btn--secondary" href="${sicher(s.code)}"><span class="kern-label">Code auf GitHub ansehen</span></a><a class="kern-btn kern-btn--secondary" href="${sicher(s.code)}/issues"><span class="kern-label">Fehler oder Idee melden</span></a></p>
</div></section>`,
});

const anschrift = (s: Seite): string => `<address>${angabe(s.betreiber.name, 'Name')}<br>${angabe(s.betreiber.strasse, 'Straße und Hausnummer')}<br>${angabe(s.betreiber.ort, 'Postleitzahl und Ort')}</address>
<p>E-Mail: ${s.betreiber.email.trim() ? `<a class="kern-link" href="mailto:${sicher(s.betreiber.email)}">${sicher(s.betreiber.email)}</a>` : angabe('', 'E-Mail-Adresse')}</p>`;

export const impressum = (s: Seite, fertig: boolean): string => rahmen(s, fertig, {
  datei: 'impressum.html',
  titel: `Impressum, ${s.name}`,
  beschreibung: `Wer ${s.name} betreibt.`,
  inhalt: `<article class="breite lesen">
<h1 class="kern-heading-x-large">Impressum</h1>
${anschrift(s)}
<h2 class="kern-heading-medium">Kein Angebot einer Behörde</h2>
<p>${sicher(s.name)} ist ein privates Projekt. Es gehört zu keiner Behörde und handelt nicht in deren Auftrag.</p>
</article>`,
});

export const datenschutz = (s: Seite, fertig: boolean): string => rahmen(s, fertig, {
  datei: 'datenschutz.html',
  titel: `Datenschutz, ${s.name}`,
  beschreibung: `Welche Daten beim Besuch von ${s.name} anfallen.`,
  inhalt: `<article class="breite lesen">
<h1 class="kern-heading-x-large">Datenschutz</h1>
<p>Diese Webseite setzt keine Cookies, misst keine Besuche und lädt nichts von fremden Servern. Auch die Schriften liegen auf dem eigenen Server.</p>
<h2 class="kern-heading-medium">Verantwortlich</h2>
${anschrift(s)}
<h2 class="kern-heading-medium">Aufruf der Seite</h2>
<p>Beim Aufruf überträgt Ihr Browser technische Daten an den Server, darunter Ihre IP-Adresse, die Uhrzeit, die abgerufene Datei und die Kennung des Browsers. Ohne diese Übertragung kann die Seite nicht angezeigt werden. Der Server kann die Daten in Protokollen speichern, um Störungen und Angriffe zu erkennen. Rechtsgrundlage ist Artikel 6 Absatz 1 Buchstabe f der Datenschutz-Grundverordnung, das berechtigte Interesse an einem sicheren Betrieb.</p>
<p>Die Seite liegt auf einem Server der Firma ${angabe(s.hoster.name, 'Anbieter')}, ${angabe(s.hoster.anschrift, 'Anschrift des Anbieters')}. Standort des Servers: ${angabe(s.hoster.standort, 'Standort')}. Die Protokolle werden gelöscht nach: ${angabe(s.hoster.protokolleGeloeschtNach, 'Speicherdauer')}.</p>
<h2 class="kern-heading-medium">Beispielkonten</h2>
<p>Es gibt keine echte Anmeldung. Was Sie in den Beispielkonten eingeben, speichert Ihr Browser auf Ihrem Gerät (localStorage), damit beide Ansichten denselben Stand zeigen. Diese Eingaben werden nicht an den Server übertragen. Sie bleiben gespeichert, bis Sie die Daten dieser Webseite in Ihrem Browser löschen. Bitte geben Sie trotzdem keine echten Daten ein.</p>
<h2 class="kern-heading-medium">Links zu GitHub</h2>
<p>Der Code liegt bei GitHub. Daten gehen erst dorthin, wenn Sie einen Link anklicken. Dann gelten die Datenschutzregeln von GitHub.</p>
<h2 class="kern-heading-medium">E-Mail</h2>
<p>Wenn Sie eine E-Mail schreiben, werden Ihre Adresse und der Inhalt genutzt, um zu antworten. Rechtsgrundlage ist ebenfalls Artikel 6 Absatz 1 Buchstabe f. Die Nachricht wird gelöscht, sobald sie nicht mehr gebraucht wird und keine gesetzliche Pflicht entgegensteht.</p>
<h2 class="kern-heading-medium" id="bewerbung">Bewerbung zur Mitarbeit</h2>
<p>Für eine Bewerbung geben Sie Ihre E-Mail-Adresse, einen Namen oder ein Pseudonym und eine Begründung ein. An die Adresse geht zuerst ein Code. So kann niemand eine fremde Adresse benutzen. Bitte schreiben Sie nichts über Gesundheit, Religion oder politische Ansichten.</p>
<p>Adresse und Code liegen bis zum Abschicken nur im Arbeitsspeicher des Servers, längstens zwei Stunden. Damit niemand über das Formular massenhaft E-Mails verschickt, merkt sich der Server außerdem 24 Stunden lang, an welche E-Mail-Adresse und von welcher IP-Adresse aus ein Code angefordert wurde. Danach löscht er beides. Wie oft ein Anschluss das Formular abgeschickt hat, zählt er höchstens eine Viertelstunde lang.</p>
<p>Die fertige Bewerbung geht als E-Mail an ein Postfach bei der Firma ${angabe(s.hoster.name, 'Anbieter')} und dient nur dazu, über die Mitarbeit zu entscheiden und Ihnen zu antworten. Rechtsgrundlage ist Artikel 6 Absatz 1 Buchstabe f, das berechtigte Interesse, passende Mitwirkende zu finden und Missbrauch zu verhindern.</p>
<p>Nach einer Absage wird die Bewerbung gelöscht nach: ${angabe(s.bewerbung.geloeschtNach, 'Frist')}. Wenn Sie mitarbeiten, bleibt sie gespeichert, solange Sie zum Team gehören. Sie können sie jederzeit zurückziehen, dann wird sie gelöscht.</p>
<h2 class="kern-heading-medium" id="kritik">Kritik am Projekt</h2>
<p>Im Formular für Kritik und Vorschläge zum Projekt ist nur die Nachricht Pflicht. Eine E-Mail-Adresse geben Sie nur an, wenn Sie eine Antwort möchten. Die Nachricht geht als E-Mail an ein Postfach bei der Firma ${angabe(s.hoster.name, 'Anbieter')} und wird nicht veröffentlicht. Ihre IP-Adresse steht nicht darin.</p>
<p>Gegen massenhafte Nachrichten merkt sich der Server 24 Stunden lang im Arbeitsspeicher einen Prüfwert, der aus Ihrer IP-Adresse berechnet wird. Rechtsgrundlage ist Artikel 6 Absatz 1 Buchstabe f, das berechtigte Interesse, das Projekt zu verbessern und Missbrauch zu verhindern. Die Nachricht wird gelöscht, sobald sie nicht mehr gebraucht wird.</p>
<h2 class="kern-heading-medium" id="vorschlag">Vorschläge an den Staat</h2>
<p>Für einen Vorschlag wählen Sie ein Thema und schreiben einen Text. Nach Namen oder E-Mail-Adresse wird nicht gefragt. Thema und Text gehen als E-Mail an ein Postfach bei der Firma ${angabe(s.hoster.name, 'Anbieter')}. Sie werden zurzeit weder veröffentlicht noch an Behörden weitergegeben. Ihre IP-Adresse steht nicht in der Nachricht.</p>
<p>Um massenhafte Nachrichten abzuwehren, verarbeitet der Server Ihre IP-Adresse kurz und merkt sich dazu 24 Stunden lang einen Prüfwert im Arbeitsspeicher, getrennt vom Text. Die IP-Adresse selbst behält er dafür höchstens eine Viertelstunde. Zusätzlich gelten die Angaben unter „Aufruf der Seite“. Über die Uhrzeit ließe sich ein Protokoll theoretisch mit einer Nachricht in Verbindung bringen. Das tun wir nicht.</p>
<p>Schreiben Sie bitte nichts, woran man Sie oder andere erkennt. Tun Sie es doch, werden solche Stellen gelöscht. Rechtsgrundlage für die technische Verarbeitung ist Artikel 6 Absatz 1 Buchstabe f, das berechtigte Interesse, Vorschläge zu sammeln und Missbrauch zu verhindern. Weil der Betreiber Sie nicht kennt, kann er einen einzelnen Vorschlag nachträglich nicht Ihnen zuordnen.</p>
<h2 class="kern-heading-medium">Ihre Rechte</h2>
<p>Sie können Auskunft über Ihre Daten verlangen und sie berichtigen, löschen oder einschränken lassen. Der Verarbeitung auf Grundlage berechtigter Interessen können Sie widersprechen. Außerdem können Sie sich bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel an Ihrem Wohnort.</p>
</article>`,
});
