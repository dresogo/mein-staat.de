// Holt eine Sicherung zurück: webapp-wiederherstellen.cmd unter Windows, sonst npm run webapp-wiederherstellen.
// Die bisherige Datenbank bleibt unter anderem Namen liegen. Alle müssen sich danach neu anmelden.
import { existsSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { oeffne, verbinde } from './datenbank.ts';
import { leseEinstellungen } from './einstellungen.ts';
import { erreichbar, starteDatenbank, type Zugang } from './postgres.ts';
import { Protokoll } from './protokoll.ts';
import { PRIVAT, entschluessle, privaterSchluessel, sicherungen, spieleEin } from './sicherung.ts';

const NEU = 'mein_staat_neu';
export async function stelleWiederHer(z: Zugang, ordner: string, protokoll: string, datei: string, schluessel: string): Promise<string> {
  const abzug = 'wiederherstellung.tmp';
  try {
    await entschluessle(datei, join(ordner, abzug), privaterSchluessel(schluessel));
    await (await oeffne(z)).schliesse(); // Rollen und Datenbank anlegen, falls dieser Rechner neu ist
    await spieleEin(z, NEU, ordner, abzug);
  } finally { rmSync(join(ordner, abzug), { force: true }); }
  const neu = verbinde(z, 'besitzer', NEU, 1);
  let nr = 0;
  try {
    nr = Number((await neu<{ nr: string | null }[]>`select max(nr) as nr from protokoll`)[0]?.nr ?? 0);
    await neu`delete from sitzungen`; // wer damals angemeldet war, ist es heute nicht mehr
  } finally { await neu.end(); }
  const alt = `mein_staat_alt_${new Date().toISOString().slice(0, 19).replace(/\D/g, '')}`;
  const v = verbinde(z, 'besitzer', 'postgres', 1);
  try {
    // Aufgehoben wird nur die letzte abgelöste Datenbank, sonst bleiben alte Daten für immer liegen.
    for (const { datname } of await v<{ datname: string }[]>`select datname from pg_database where datname like 'mein\\_staat\\_alt\\_%'`) await v`drop database ${v(datname)} with (force)`;
    await v`revoke all on database mein_staat from tor, app, waechter`;
    await v.begin(async (t) => { await t`alter database mein_staat rename to ${t(alt)}`; await t`alter database ${t(NEU)} rename to mein_staat`; });
  } finally { await v.end(); }
  Protokoll.vermerke(protokoll, basename(datei), nr);
  await (await oeffne(z)).schliesse(); // Rechte setzen und Tabellen auf den Stand dieser Fassung bringen
  return alt;
}

async function starte(): Promise<void> {
  const ordner = process.env['DATEN'] ?? join(import.meta.dirname, '..', 'daten');
  const e = leseEinstellungen(ordner);
  if (await erreichbar(Number(process.env['PORT'] ?? 8090))) throw new Error('Die Webapp läuft noch. Bitte zuerst ihr Fenster schließen.');
  const alle = [join(ordner, 'sicherungen'), ...e.sicherungen].flatMap((o) => sicherungen(o).map((n) => join(o, n))).sort((a, b) => basename(b).localeCompare(basename(a)));
  if (!alle.length) throw new Error(`Es gibt keine Sicherung in ${join(ordner, 'sicherungen')}`);
  const frage = createInterface({ input: process.stdin, output: process.stdout });
  const zeilen = frage[Symbol.asyncIterator]();
  const lies = async (t: string): Promise<string> => { process.stdout.write(t); return String((await zeilen.next()).value ?? '').trim(); };
  try {
    console.log(`Vorhandene Sicherungen, die neueste zuerst (Uhrzeit in UTC):\n${alle.map((x, i) => `${i + 1}  ${x}`).join('\n')}`);
    const datei = alle[Number(await lies('Welche Nummer soll zurückgeholt werden? ')) - 1];
    if (!datei) throw new Error('Diese Nummer gibt es nicht. Es wurde nichts verändert.');
    let schluessel = join(ordner, PRIVAT);
    if (!existsSync(schluessel)) schluessel = (await lies(`Bitte die Datei ${PRIVAT} in dieses Fenster ziehen und Enter drücken: `)).replace(/^["']|["']$/g, '');
    if (!existsSync(schluessel)) throw new Error('Diese Schlüsseldatei gibt es nicht. Es wurde nichts verändert.');
    if ((await lies('Alles, was nach dieser Sicherung geschah, fehlt danach. Fortfahren? Bitte „ja“ eingeben: ')).toLowerCase() !== 'ja') throw new Error('Abgebrochen. Es wurde nichts verändert.');
    const pg = await starteDatenbank(ordner, Number(process.env['DB_PORT'] ?? 54329));
    try { console.log(`Fertig. Die Sicherung ist zurückgeholt. Die bisherige Datenbank bleibt als ${await stelleWiederHer(pg.zugang, ordner, e.protokoll, datei, schluessel)} liegen.\nDie Webapp kann wieder starten. Alle müssen sich neu anmelden.`); } finally { await pg.stoppe(); }
  } finally { frage.close(); }
}
if (import.meta.main ?? process.argv[1] === import.meta.filename) starte().then(() => process.exit(0), (f: unknown) => { console.error(`Nicht wiederhergestellt. ${f instanceof Error ? f.message : ''}`); process.exit(1); });
