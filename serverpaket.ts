// Baut server/mein-staat/: alles, was ein Server mit Node.js braucht, ohne weitere Installation.
// Zum Hochladen per SFTP ins Home-Verzeichnis, nicht nach public_html.
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bauen, verhindertVeroeffentlichung } from './bauen.ts';
import { seite } from './seite.config.ts';

const hier = import.meta.dirname;
const PROGRAMM = ['start.ts', 'laufzeit.ts', 'post.ts', 'server.ts', 'bewerbung.ts', 'kritik.ts', 'bauen.ts', 'seite.config.ts'];

export function serverPaket(ziel: string): void {
  rmSync(ziel, { recursive: true, force: true });
  mkdirSync(join(ziel, 'webseite'), { recursive: true });
  bauen(join(ziel, 'dist'));
  for (const datei of PROGRAMM) cpSync(join(hier, datei), join(ziel, datei));
  for (const datei of readdirSync(join(hier, 'webseite')).filter((n) => n.endsWith('.ts'))) cpSync(join(hier, 'webseite', datei), join(ziel, 'webseite', datei));
  cpSync(join(hier, 'node_modules/nodemailer'), join(ziel, 'node_modules/nodemailer'), { recursive: true }); // hat selbst keine Abhängigkeiten
  writeFileSync(join(ziel, 'package.json'), '{ "name": "mein-staat", "private": true, "type": "module" }\n');
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const hindert = verhindertVeroeffentlichung(seite);
  if (hindert.length) {
    console.error(`Nicht gebaut. In seite.config.ts fehlt noch: ${hindert.join(', ')}`);
    process.exit(1);
  }
  serverPaket(join(hier, 'server/mein-staat'));
  console.log('Fertig: Den Ordner server/mein-staat per SFTP ins Home-Verzeichnis laden, nicht nach public_html.');
}
