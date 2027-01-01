// npm run webapp: startet die Datenbank und die Webapp. Beides ist nur von diesem Rechner aus erreichbar.
process.env['TZ'] = 'Europe/Berlin'; // Fristen und Termine gelten nach deutscher Zeit
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { zuAlt } from '../laufzeit.ts';
import { fuelle } from './beispieldaten.ts';
import { oeffne } from './datenbank.ts';
import { starteDatenbank } from './postgres.ts';
import { dateien, webapp } from './server.ts';

const wurzel = join(import.meta.dirname, '..');
export function baueSkript(): void {
  rmSync(join(wurzel, 'webapp/dist'), { recursive: true, force: true });
  execFileSync(process.execPath, [join(wurzel, 'node_modules/typescript/bin/tsc'), '-p', join(wurzel, 'tsconfig.webapp.json')], { stdio: 'inherit' });
}

async function starte(): Promise<void> {
  const alt = zuAlt(process.version);
  if (alt) throw new Error(alt);
  const ordner = process.env['DATEN'] ?? join(wurzel, 'daten');
  const port = Number(process.env['PORT'] ?? 8090);
  baueSkript();
  const pg = await starteDatenbank(ordner, Number(process.env['DB_PORT'] ?? 54329));
  let zu = false;
  const beende = async (kode: number, db?: { schliesse: () => Promise<void> }) => { if (zu) return; zu = true; await db?.schliesse().catch(() => {}); await pg.stoppe(); process.exit(kode); };
  try {
    const zugaenge = join(ordner, 'zugaenge.txt');
    const db = await oeffne(pg.zugang, fuelle(zugaenge));
    const server = webapp({
      db, adressen: [`http://localhost:${port}`, `http://127.0.0.1:${port}`], dateien: dateien(wurzel),
      melder: { alarm: (t) => console.warn(`ALARM: ${t}`), zeigeCode: (k, c) => console.log(`Code für ${k}: ${c}`) },
    });
    server.on('error', (f: NodeJS.ErrnoException) => { console.error(f.code === 'EADDRINUSE' ? `Port ${port} ist schon belegt. Mit PORT=… lässt sich ein anderer wählen.` : 'Der Server ist ausgefallen.'); void beende(1, db); });
    server.listen(port, '127.0.0.1', () => console.log(`Die Webapp läuft: http://localhost:${port}\nZugänge: ${zugaenge}\nBeenden mit Strg+C`));
    for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => { server.close(); server.closeAllConnections(); void beende(0, db); });
  } catch (f) { await pg.stoppe(); throw f; }
}
if (import.meta.main ?? process.argv[1] === import.meta.filename) starte().catch((f: unknown) => { console.error(`Nicht gestartet. ${f instanceof Error ? f.message : ''}`); process.exit(1); });
