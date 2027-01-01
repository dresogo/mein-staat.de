// Baut die Webseite in den Ordner ftp/, zum Hochladen auf einen Webspace ohne Node.js.
// Die drei Formulare brauchen Node.js. An ihrer Stelle stehen hier Hinweisseiten mit der E-Mail-Adresse.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bauen, verhindertVeroeffentlichung } from './bauen.ts';
import { seite as standard, type Seite } from './seite.config.ts';
import { IMMER } from './server.ts';
import { rahmen, sicher } from './webseite/seiten.ts';

// Dieselben Sicherheitsangaben wie in server.ts, für einen Apache-Webserver.
const HTACCESS = `# Weiterleitung auf HTTPS. Die Prüfdateien der Zertifikate bleiben ohne Umweg erreichbar.
RewriteEngine On
RewriteCond %{HTTPS} off
RewriteCond %{REQUEST_URI} !^/\\.well-known/(acme-challenge|pki-validation)/
RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [R=301,L]

AddType text/javascript .js
AddType font/woff2 .woff2
AddCharset utf-8 .html .css .js .txt .svg

<IfModule mod_headers.c>
${Object.entries(IMMER).map(([name, wert]) => `    Header always set ${name} "${wert}"`).join('\n')}
    Header set cache-control "no-cache"
</IfModule>
`;

export function ftpPaket(ziel: string, s: Seite = standard): void {
  bauen(ziel, s);
  const post = `<a class="kern-link" href="mailto:${sicher(s.betreiber.email)}">${sicher(s.betreiber.email)}</a>`;
  for (const [datei, titel, text] of [
    ['bewerbung', 'Bewerbung vorerst per E-Mail', `Das Formular ist noch nicht in Betrieb. Schreiben Sie bis dahin an ${post}, warum Sie mitmachen möchten. Ein Pseudonym reicht.`],
    ['kritik', 'Kritik vorerst per E-Mail', `Das Formular ist noch nicht in Betrieb. Schreiben Sie bis dahin an ${post}, was Ihnen fehlt oder was Sie stört.`],
    ['vorschlag', 'Vorschläge sind bald möglich', `Das Formular für anonyme Vorschläge ist noch nicht in Betrieb. Schreiben Sie an ${post}, wenn Sie nicht warten möchten. Eine E-Mail ist nicht anonym, denn sie zeigt Ihre Adresse.`],
  ] as const) {
    writeFileSync(join(ziel, `${datei}.html`), rahmen(s, false, {
      datei, titel: `${titel}, ${s.name}`, beschreibung: `${titel}.`,
      inhalt: `<article class="breite lesen bewerbung">\n<h1 class="kern-heading-x-large">${titel}</h1>\n<p>${text}</p>\n<p><a class="kern-link" href="index.html">Zurück zur Startseite</a></p>\n</article>`,
    }));
  }
  for (const datei of readdirSync(ziel).filter((n) => n.endsWith('.html'))) {
    const pfad = join(ziel, datei);
    writeFileSync(pfad, readFileSync(pfad, 'utf8').replace(/((?:href="|content="https:\/\/[^"/]+\/))(bewerbung|kritik|vorschlag)(?=["#])/g, '$1$2.html'));
  }
  writeFileSync(join(ziel, '.htaccess'), HTACCESS);
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const hindert = verhindertVeroeffentlichung(standard);
  if (hindert.length) {
    console.error(`Nicht gebaut. In seite.config.ts fehlt noch: ${hindert.join(', ')}`);
    process.exit(1);
  }
  ftpPaket(join(import.meta.dirname, 'ftp'));
  console.log(`Fertig: Den Inhalt von ftp/ in den Ordner von ${standard.adresse} laden, auch die versteckte Datei .htaccess.`);
}
