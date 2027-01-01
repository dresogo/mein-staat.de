// Richtet eine eigene PostgreSQL-Datenbank im Ordner daten/ ein und startet sie. Sie ist nur von diesem Rechner aus erreichbar.
import { execFile, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { delimiter, join } from 'node:path';
import { promisify } from 'node:util';

const EXE = process.platform === 'win32' ? '.exe' : '';
const MINDESTENS = 15;
const kennwort = (): string => randomBytes(24).toString('hex');
export interface Zugang { port: number; besitzer: string; tor: string; app: string; waechter: string }

/** Startet ein Programm von PostgreSQL, etwa pg_dump. Der Ordner steht nicht in den Argumenten, weil sie unter Windows an Umlauten scheitern können. */
export async function programm(z: Zugang, name: 'pg_dump' | 'pg_restore', was: string[], ordner: string): Promise<void> {
  const bin = findeProgramme();
  if (!bin) throw new Error('PostgreSQL ist nicht installiert');
  await promisify(execFile)(join(bin, `${name}${EXE}`), ['-h', '127.0.0.1', '-p', String(z.port), '-U', 'besitzer', '-w', ...was], { cwd: ordner, env: { ...process.env, PGPASSWORD: z.besitzer, PGREQUIREAUTH: 'scram-sha-256' }, windowsHide: true });
}

/** Sucht installierte Programme von PostgreSQL, die neueste Fassung zuerst. */
export function findeProgramme(): string | undefined {
  const unter = (wurzel: string, ...rest: string[]) => (existsSync(wurzel) ? readdirSync(wurzel).sort((a, b) => parseFloat(b.replace(/^\D*/, '')) - parseFloat(a.replace(/^\D*/, ''))).map((v) => join(wurzel, v, ...rest)) : []);
  const orte = [
    ...(process.env['PATH'] ?? '').split(delimiter),
    ...unter('/usr/lib/postgresql', 'bin'), // Debian, Ubuntu
    ...['/opt/homebrew/opt', '/usr/local/opt'].flatMap((w) => (existsSync(w) ? unter(w, 'bin').filter((x) => /postgresql@/.test(x)) : [])), // Mac mit Homebrew
    ...unter('/Applications/Postgres.app/Contents/Versions', 'bin'),
    ...unter('C:\\Program Files\\PostgreSQL', 'bin'),
  ];
  return orte.find((o) => o && existsSync(join(o, `initdb${EXE}`)) && existsSync(join(o, `postgres${EXE}`)) && version(o) >= MINDESTENS);
}
const version = (ort: string): number => { try { return Number(/(\d+)/.exec(execFileSync(join(ort, `postgres${EXE}`), ['--version'], { encoding: 'utf8' }))?.[1] ?? 0); } catch { return 0; } };

export const erreichbar = (port: number): Promise<boolean> => new Promise((ok) => {
  const c = connect(port, '127.0.0.1', () => { c.destroy(); ok(true); });
  c.on('error', () => ok(false));
});

export async function starteDatenbank(ordner: string, port: number): Promise<{ zugang: Zugang; stoppe: () => Promise<void> }> {
  if (process.getuid?.() === 0) throw new Error('PostgreSQL startet nicht als Administrator (root). Bitte mit einem normalen Benutzerkonto starten.');
  const bin = findeProgramme();
  if (!bin) throw new Error(`PostgreSQL ab Version ${MINDESTENS} fehlt auf diesem Rechner. Mac: brew install postgresql@18. Ubuntu und Debian: sudo apt install postgresql. Windows: webapp-starten.cmd doppelklicken, das holt alles Nötige.`);
  const cluster = join(ordner, 'datenbank');
  const geheim = join(ordner, 'schluessel.json');
  if (!existsSync(join(cluster, 'PG_VERSION'))) {
    mkdirSync(ordner, { recursive: true, mode: 0o700 });
    const z = { besitzer: kennwort(), tor: kennwort(), app: kennwort(), waechter: kennwort() };
    writeFileSync(geheim, JSON.stringify(z), { mode: 0o600 });
    const datei = join(ordner, 'anfang.txt');
    writeFileSync(datei, z.besitzer, { mode: 0o600 });
    // SQL_ASCII nur für die Verwaltung: Mit UTF8 scheitert initdb unter Windows an Umlauten im Benutzernamen. Die Datenbank der Webapp ist UTF8.
    try {
      execFileSync(join(bin, `initdb${EXE}`), ['-D', cluster, '-U', 'besitzer', '-A', 'scram-sha-256', `--pwfile=${datei}`, '-E', 'SQL_ASCII', '--locale=C', '--data-checksums'], { stdio: 'pipe' });
    } finally { rmSync(datei, { force: true }); }
  }
  const zugang: Zugang = { port, ...(JSON.parse(readFileSync(geheim, 'utf8')) as Omit<Zugang, 'port'>) };
  if (!zugang.waechter) { // Datenbanken aus der ersten Fassung kennen diese Rolle noch nicht
    zugang.waechter = kennwort();
    const { port: _, ...z } = zugang;
    writeFileSync(geheim, JSON.stringify(z), { mode: 0o600 });
  }

  // Nach einem Absturz kann die alte Datenbank noch laufen. Sie gehört zu genau diesem Ordner.
  // Ohne Ausgabekanal: Die Datenbank würde ihn erben, und der Aufruf käme nie zurück.
  const pgCtl = (was: string[]) => execFileSync(join(bin, `pg_ctl${EXE}`), ['-D', cluster, ...was], { stdio: 'ignore' });
  if (existsSync(join(cluster, 'postmaster.pid'))) { try { pgCtl(['stop', '-w', '-m', 'fast']); } catch { /* lief nicht mehr */ } }
  if (await erreichbar(port)) throw new Error(`Auf Port ${port} läuft schon etwas. Mit DB_PORT=… lässt sich ein anderer wählen.`);

  const einstellungen = {
    listen_addresses: '127.0.0.1', port: String(port), unix_socket_directories: '', max_connections: '30',
    // Keine Inhalte ins Protokoll, auch nicht bei Fehlern.
    log_statement: 'none', log_min_error_statement: 'panic', log_error_verbosity: 'terse', log_parameter_max_length: '0', log_parameter_max_length_on_error: '0',
  };
  // pg_ctl statt postgres: Unter Windows gibt es damit Administratorrechte ab, sonst verweigert PostgreSQL den Start.
  const protokoll = join(ordner, 'datenbank.log');
  rmSync(protokoll, { force: true });
  try {
    pgCtl(['start', '-w', '-l', protokoll, '-o', Object.entries(einstellungen).map(([k, w]) => `-c ${k}=${w}`).join(' ')]);
  } catch { throw new Error(`Die Datenbank startet nicht:\n${existsSync(protokoll) ? readFileSync(protokoll, 'utf8').slice(-2_000) : ''}`); }
  return { zugang, stoppe: async () => { try { pgCtl(['stop', '-w', '-m', 'fast']); } catch { /* lief nicht mehr, etwa nach Strg+C unter Windows */ } } };
}
