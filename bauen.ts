// Baut die fertige Webseite in den Ordner dist/.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { seite as standard, type Seite } from './seite.config.ts';
import { beispielBuerger, beispielKommune, datenschutz, impressum, start } from './webseite/seiten.ts';

const hier = import.meta.dirname;

export function fehlendeAngaben(s: Seite): string[] {
  return (['betreiber', 'hoster', 'bewerbung'] as const).flatMap((teil) =>
    Object.entries(s[teil]).filter(([, wert]) => !wert.trim()).map(([feld]) => `${teil}.${feld}`));
}

/** Die Anschrift darf vorerst fehlen. Die Seite zeigt es an und bleibt so lange für Suchmaschinen gesperrt. */
export const verhindertVeroeffentlichung = (s: Seite): string[] =>
  fehlendeAngaben(s).filter((x) => x !== 'betreiber.strasse' && x !== 'betreiber.ort');

export function bauen(ziel: string, s: Seite = standard): void {
  rmSync(ziel, { recursive: true, force: true });
  mkdirSync(ziel, { recursive: true });
  const fertig = fehlendeAngaben(s).length === 0;
  for (const [datei, inhalt] of [
    ['index.html', start(s, fertig)],
    ['impressum.html', impressum(s, fertig)],
    ['datenschutz.html', datenschutz(s, fertig)],
    ['beispiel-buerger.html', beispielBuerger(s, fertig)],
    ['beispiel-kommune.html', beispielKommune(s, fertig)],
  ] as const) writeFileSync(join(ziel, datei), inhalt);
  for (const datei of ['stil.css', 'symbol.svg', 'kern', 'bilder']) cpSync(join(hier, 'webseite', datei), join(ziel, datei), { recursive: true });

  // Wohin man Sicherheitslücken meldet (RFC 9116). Läuft nach einem Jahr ab und wird bei jedem Bauen erneuert.
  if (s.betreiber.email.trim()) {
    mkdirSync(join(ziel, '.well-known'));
    const ablauf = new Date(Date.now() + 360 * 24 * 60 * 60_000).toISOString().slice(0, 10);
    writeFileSync(join(ziel, '.well-known/security.txt'), `Contact: mailto:${s.betreiber.email}\nExpires: ${ablauf}T00:00:00Z\nPreferred-Languages: de, en\nCanonical: ${s.adresse.replace(/\/$/, '')}/.well-known/security.txt\nPolicy: ${s.code}/blob/main/SECURITY.md\n`);
  }

  const kern = join(hier, 'node_modules/@kern-ux/native');
  cpSync(join(kern, 'dist/kern.min.css'), join(ziel, 'kern/kern.min.css'));
  for (const schnitt of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    cpSync(join(kern, `dist/fonts/fira-sans/FiraSans-${schnitt}.woff2`), join(ziel, `kern/FiraSans-${schnitt}.woff2`));
  }

  mkdirSync(join(ziel, 'beispiel'));
  cpSync(join(hier, 'beispiel/konto.css'), join(ziel, 'beispiel/konto.css'));
  execFileSync(process.execPath, [join(hier, 'node_modules/typescript/bin/tsc'), '-p', join(hier, 'tsconfig.beispiel.json'), '--outDir', join(ziel, 'beispiel')], { stdio: 'inherit' });
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const fehlt = fehlendeAngaben(standard);
  const hindert = verhindertVeroeffentlichung(standard);
  if (hindert.length && process.argv.includes('--veroeffentlichen')) {
    console.error(`Nicht gebaut. In seite.config.ts fehlt noch: ${hindert.join(', ')}`);
    process.exit(1);
  }
  bauen(join(hier, 'dist'));
  console.log(`Fertig: dist/ für ${standard.adresse}`);
  if (fehlt.length) console.log(`${hindert.length ? 'Nur zur Ansicht. ' : 'Suchmaschinen bleiben gesperrt. '}Es fehlt noch: ${fehlt.join(', ')}`);
}
