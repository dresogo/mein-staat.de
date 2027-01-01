// Gibt jede Datei an den Virenscanner des Rechners: unter Windows an den eingebauten Defender, unter Linux an ClamAV.
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export type Befund = 'sauber' | 'schadcode' | 'unbekannt';
export type Pruefer = (inhalt: Buffer) => Promise<Befund>;
interface Scanner { programm: string; aufruf: (datei: string) => string[]; lies: (code: number, text: string) => Befund }

function finde(): Scanner | undefined {
  if (process.platform === 'win32') {
    const wurzel = join(process.env['ProgramData'] ?? 'C:\\ProgramData', 'Microsoft', 'Windows Defender', 'Platform');
    const neueste = existsSync(wurzel) ? readdirSync(wurzel).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).reverse().map((v) => join(wurzel, v, 'MpCmdRun.exe')) : [];
    const programm = [...neueste, join(process.env['ProgramFiles'] ?? 'C:\\Program Files', 'Windows Defender', 'MpCmdRun.exe')].find((x) => existsSync(x));
    // Der Rückgabewert 2 heißt „gefunden“ oder „nicht gelaufen“. Erst der Text unterscheidet beides.
    return programm ? { programm, aufruf: (d) => ['-Scan', '-ScanType', '3', '-File', d, '-DisableRemediation'], lies: (code, text) => (code === 0 ? 'sauber' : code === 2 && /found [1-9]\d* threat|^Threat\s/im.test(text) ? 'schadcode' : 'unbekannt') } : undefined;
  }
  const programm = (process.env['PATH'] ?? '').split(':').concat('/usr/bin', '/usr/local/bin', '/opt/homebrew/bin').map((o) => join(o, 'clamdscan')).find((x) => existsSync(x));
  return programm ? { programm, aufruf: (d) => ['--fdpass', '--no-summary', d], lies: (code) => (code === 0 ? 'sauber' : code === 1 ? 'schadcode' : 'unbekannt') } : undefined;
}

/** `ordner`: für die kurze Zeit der Prüfung liegt die Datei dort auf der Festplatte. Ohne Scanner ist das Ergebnis immer „unbekannt“. */
export function virenpruefer(ordner: string, scanner = finde()): Pruefer & { da: boolean } {
  rmSync(ordner, { recursive: true, force: true }); // Reste nach einem Absturz
  const pruefe: Pruefer = async (inhalt) => {
    if (!scanner) return 'unbekannt';
    mkdirSync(ordner, { recursive: true, mode: 0o700 });
    const datei = join(ordner, `${randomBytes(12).toString('hex')}.bin`);
    try {
      writeFileSync(datei, inhalt, { mode: 0o600, flag: 'wx' });
      const [code, text] = await new Promise<[number, string]>((ok) => execFile(scanner.programm, scanner.aufruf(datei), { timeout: 60_000, windowsHide: true }, (f, aus) => ok([f ? (typeof f.code === 'number' ? f.code : -1) : 0, aus])));
      const befund = scanner.lies(code, text);
      if (befund === 'unbekannt') console.warn(`Der Virenscanner hat nicht geantwortet (${code}).`);
      // Der Wächter im Hintergrund räumt Schadcode manchmal schneller weg, als der Aufruf ihn findet.
      let noch: Buffer | undefined; try { noch = readFileSync(datei); } catch { /* weggeräumt oder gesperrt */ }
      return noch?.equals(inhalt) ? befund : 'schadcode';
    } catch { return 'unbekannt'; } finally { rmSync(datei, { force: true }); }
  };
  return Object.assign(pruefe, { da: !!scanner });
}
