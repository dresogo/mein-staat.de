// Baut die fertige Webseite in den Ordner dist/.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { seite as standard, type Seite } from './seite.config.ts';
import { datenschutz, impressum, start } from './webseite/seiten.ts';

const hier = import.meta.dirname;

export function fehlendeAngaben(s: Seite): string[] {
  return (['betreiber', 'hoster', 'bewerbung'] as const).flatMap((teil) =>
    Object.entries(s[teil]).filter(([, wert]) => !wert.trim()).map(([feld]) => `${teil}.${feld}`));
}

export function bauen(ziel: string, s: Seite = standard): void {
  rmSync(ziel, { recursive: true, force: true });
  mkdirSync(ziel, { recursive: true });
  const fertig = fehlendeAngaben(s).length === 0;
  for (const [datei, inhalt] of [
    ['index.html', start(s, fertig)],
    ['impressum.html', impressum(s, fertig)],
    ['datenschutz.html', datenschutz(s, fertig)],
  ] as const) writeFileSync(join(ziel, datei), inhalt);
  for (const datei of ['stil.css', 'symbol.svg', 'kern', 'bilder']) cpSync(join(hier, 'webseite', datei), join(ziel, datei), { recursive: true });

  const kern = join(hier, 'node_modules/@kern-ux/native');
  cpSync(join(kern, 'dist/kern.min.css'), join(ziel, 'kern/kern.min.css'));
  cpSync(join(kern, 'LICENSE.md'), join(ziel, 'kern/KERN-LICENSE.md'));
  for (const schnitt of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    cpSync(join(kern, `dist/fonts/fira-sans/FiraSans-${schnitt}.woff2`), join(ziel, `kern/FiraSans-${schnitt}.woff2`));
  }

  mkdirSync(join(ziel, 'demo'));
  cpSync(join(hier, 'demo/index.html'), join(ziel, 'demo/index.html'));
  execFileSync(process.execPath, [join(hier, 'node_modules/typescript/bin/tsc'), '-p', join(hier, 'tsconfig.demo.json'), '--outDir', join(ziel, 'demo')], { stdio: 'inherit' });
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const fehlt = fehlendeAngaben(standard);
  if (fehlt.length && process.argv.includes('--veroeffentlichen')) {
    console.error(`Nicht gebaut. In seite.config.ts fehlt noch: ${fehlt.join(', ')}`);
    process.exit(1);
  }
  bauen(join(hier, 'dist'));
  console.log(`Fertig: dist/ für ${standard.adresse}`);
  if (fehlt.length) console.log(`Nur zur Ansicht. Es fehlt noch: ${fehlt.join(', ')}`);
}
