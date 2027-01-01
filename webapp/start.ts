// npm run webapp: startet die Datenbank und die Webapp. Beides ist nur von diesem Rechner aus erreichbar.
process.env['TZ'] = 'Europe/Berlin'; // Fristen und Termine gelten nach deutscher Zeit
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { zuAlt } from '../laufzeit.ts';
import { fuelle } from './beispieldaten.ts';
import { oeffne } from './datenbank.ts';
import { leseEinstellungen } from './einstellungen.ts';
import { erreichbar, starteDatenbank } from './postgres.ts';
import { Protokoll } from './protokoll.ts';
import { dateien, webapp } from './server.ts';
import { PRIVAT, sichereTaeglich } from './sicherung.ts';
import { testdienste, verknuepfe } from './testdienste.ts';
import { virenpruefer } from './virenpruefung.ts';

const wurzel = join(import.meta.dirname, '..');
export function baueSkript(): void {
  rmSync(join(wurzel, 'webapp/dist'), { recursive: true, force: true });
  execFileSync(process.execPath, [join(wurzel, 'node_modules/typescript/bin/tsc'), '-p', join(wurzel, 'tsconfig.webapp.json')], { stdio: 'inherit' });
}

/** Öffnet unter Windows die Seite und die Zugänge, damit niemand danach suchen muss. */
function zeige(adresse: string, zugaenge: string): void {
  const windows = process.env['SystemRoot'];
  if (process.platform !== 'win32' || !windows || !process.argv.includes('--oeffnen')) return;
  execFile(join(windows, 'explorer.exe'), [adresse], () => {});
  if (zugaenge) execFile(join(windows, 'System32', 'notepad.exe'), [zugaenge], () => {});
}

async function starte(): Promise<void> {
  const alt = zuAlt(process.version);
  if (alt) throw new Error(alt);
  const ordner = process.env['DATEN'] ?? join(wurzel, 'daten');
  const einstellungen = leseEinstellungen(ordner);
  const port = Number(process.env['PORT'] ?? 8090);
  // Vor der Datenbank prüfen: Ein zweiter Start würde sonst die des ersten beenden.
  if (await erreichbar(port)) { zeige(`http://localhost:${port}`, ''); throw new Error(`Auf Port ${port} läuft schon etwas, vielleicht die Webapp selbst: http://localhost:${port}\nMit PORT=… lässt sich ein anderer wählen.`); }
  if (await erreichbar(port + 1)) throw new Error(`Port ${port + 1} ist belegt. Die Webapp braucht ihn für die nachgestellten Dienste. Mit PORT=… lässt sich ein anderes Paar wählen.`);
  baueSkript();
  const pg = await starteDatenbank(ordner, Number(process.env['DB_PORT'] ?? 54329));
  let zu = false;
  const aufraeumen: (() => unknown)[] = [() => pg.stoppe()]; // in umgekehrter Reihenfolge
  const beende = async (kode: number) => { if (zu) return; zu = true; for (const tun of aufraeumen.reverse()) try { await tun(); } catch { /* das Nächste trotzdem */ } process.exit(kode); };
  try {
    const zugaenge = join(ordner, 'zugaenge.txt');
    const db = await oeffne(pg.zugang, fuelle(zugaenge));
    aufraeumen.push(() => db.schliesse());
    const protokoll = new Protokoll(einstellungen.protokoll, db.waechter, (t) => console.warn(`ALARM: ${t}`));
    const alarm = (t: string): void => protokoll.alarm(t);
    await protokoll.starte();
    aufraeumen.push(() => protokoll.stoppe());
    const pruefer = virenpruefer(join(ordner, 'pruefung'));
    if (!pruefer.da) console.log('Kein Virenscanner gefunden. Dateien werden angenommen, aber als nicht geprüft angezeigt.');
    const adressen = [`http://localhost:${port}`, `http://127.0.0.1:${port}`];
    const alle = dateien(wurzel);
    // Was in einstellungen.json fehlt, ist nachgestellt. Das geht nur hier, weil diese Webapp nur von diesem Rechner aus erreichbar ist.
    const nachgestellt = testdienste(`http://127.0.0.1:${port + 1}`, adressen, alle);
    nachgestellt.server.on('error', () => alarm('Die nachgestellten Dienste sind ausgefallen.')).listen(port + 1, '127.0.0.1');
    aufraeumen.push(() => { nachgestellt.server.close(); nachgestellt.server.closeAllConnections(); });
    if (!einstellungen.bundid) await verknuepfe(pg.zugang);
    const server = webapp({
      db, adressen, dateien: alle, pruefer, bundid: einstellungen.bundid ?? nachgestellt.bundid, zahlung: einstellungen.zahlung ?? nachgestellt.zahlung, video: einstellungen.video ?? nachgestellt.video,
      melder: { alarm, zeigeCode: (k, c) => console.log(`Code für ${k}: ${c}`) },
    });
    server.on('error', (f: NodeJS.ErrnoException) => { console.error(f.code === 'EADDRINUSE' ? `Port ${port} ist schon belegt. Mit PORT=… lässt sich ein anderer wählen.` : 'Der Server ist ausgefallen.'); void beende(1); });
    server.listen(port, '127.0.0.1', () => { console.log(`Die Webapp läuft: http://localhost:${port}\nZugänge: ${zugaenge}\nBeenden mit Strg+C`); zeige(`http://localhost:${port}`, zugaenge); });
    const sicherung = sichereTaeglich(pg.zugang, ordner, einstellungen.sicherungen, (t) => console.log(t), alarm);
    aufraeumen.push(() => sicherung.stoppe());
    if (existsSync(join(ordner, PRIVAT))) console.log(`Bitte verschieben: ${join(ordner, PRIVAT)} öffnet die Sicherungen und gehört auf einen USB-Stick, nicht auf diesen Rechner.`);
    // SIGHUP kommt, wenn jemand einfach das Fenster schließt.
    for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(s, () => { server.close(); server.closeAllConnections(); void beende(0); });
  } catch (f) { await pg.stoppe(); throw f; }
}
if (import.meta.main ?? process.argv[1] === import.meta.filename) starte().catch((f: unknown) => { console.error(`Nicht gestartet. ${f instanceof Error ? f.message : ''}`); process.exit(1); });
