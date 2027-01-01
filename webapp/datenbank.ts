// Verbindungen zur Datenbank. Abfragen immer mit Platzhaltern (sql`… ${wert}`), nie aus Text zusammengesetzt.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import postgres, { type Sql, type TransactionSql } from 'postgres';
import type { Amtsrolle } from '../beispiel/src/konten.ts';
import type { Zugang } from './postgres.ts';

export type Tx = TransactionSql;
export const verbinde = (z: Zugang, username: 'besitzer' | 'tor' | 'app' | 'waechter', database = 'mein_staat', max = 8): Sql => postgres({
  host: '127.0.0.1', port: z.port, database, username, password: z[username], max, require_auth: 'scram-sha-256', connect_timeout: 10, onnotice: () => {},
  connection: { application_name: `mein-staat ${username}`, ...(username === 'besitzer' ? {} : { statement_timeout: 5_000, lock_timeout: 4_000, idle_in_transaction_session_timeout: 10_000 }) },
});

export interface Datenbank { tor: Sql; app: Sql; waechter: Sql; schliesse: () => Promise<void> }

/** Eine leere Datenbank, in die niemand außer „besitzer“ kommt. */
export async function neueDatenbank(verwaltung: Sql, name: string): Promise<void> {
  await verwaltung`create database ${verwaltung(name)} encoding 'UTF8' locale 'C' template template0`;
  await verwaltung`revoke all on database ${verwaltung(name)} from public`;
}

/** Legt Datenbank, Rollen und Tabellen an, wenn sie fehlen. `fuelle` läuft einmal, solange es noch keine Konten gibt. */
export async function oeffne(z: Zugang, fuelle?: (sql: Tx) => Promise<void>): Promise<Datenbank> {
  const verwaltung = verbinde(z, 'besitzer', 'postgres', 1);
  try {
    // Die Kennwörter sind selbst erzeugte Zahlen und Buchstaben. Platzhalter kennt „create role“ nicht, das Maskieren übernimmt format().
    for (const r of ['tor', 'app', 'waechter'] as const) {
      if ((await verwaltung`select from pg_roles where rolname = ${r}`).length) continue;
      const [{ befehl } = { befehl: '' }] = await verwaltung<{ befehl: string }[]>`select format('create role %I login password %L nosuperuser nocreatedb nocreaterole nobypassrls connection limit 10', ${r}::text, ${z[r]}::text) as befehl`;
      await verwaltung.unsafe(befehl);
    }
    if (!(await verwaltung`select from pg_database where datname = 'mein_staat'`).length) await neueDatenbank(verwaltung, 'mein_staat');
    await verwaltung`grant connect on database mein_staat to tor, app, waechter`;
  } finally { await verwaltung.end(); }

  const besitzer = verbinde(z, 'besitzer', 'mein_staat', 1);
  try {
    await besitzer`create table if not exists schema_stand (datei text primary key, am timestamptz not null default now())`;
    const da = new Set((await besitzer<{ datei: string }[]>`select datei from schema_stand`).map((x) => x.datei));
    const ordner = join(import.meta.dirname, 'datenbank');
    for (const datei of readdirSync(ordner).filter((x) => x.endsWith('.sql')).sort()) {
      if (!da.has(datei)) await besitzer.begin(async (sql) => { await sql.unsafe(readFileSync(join(ordner, datei), 'utf8')); await sql`insert into schema_stand (datei) values (${datei})`; });
    }
    if (fuelle && !(await besitzer`select from konten limit 1`).length) await besitzer.begin(fuelle);
  } finally { await besitzer.end(); }

  const [tor, app, waechter] = [verbinde(z, 'tor'), verbinde(z, 'app'), verbinde(z, 'waechter', 'mein_staat', 1)];
  return { tor, app, waechter, schliesse: async () => { await Promise.all([tor, app, waechter].map((x) => x.end({ timeout: 3 }))); } };
}

/** Für wen die Datenbank Zeilen herausgibt. Gilt nur bis zum Ende der Transaktion. */
export interface Kontext { inhaber: string[]; rolle?: Amtsrolle; konto?: number }
/** `schreibt`: Änderungen laufen nacheinander. So kann niemand denselben Termin doppelt buchen oder einen veralteten Stand überschreiben. */
// ponytail: eine Sperre für die ganze Kommune, je Vorgang sperren, wenn Änderungen spürbar warten.
export const als = <T>(app: Sql, k: Kontext, schreibt: boolean | 'ohneSperre', tun: (sql: Tx) => Promise<T>): Promise<T> => app.begin(schreibt ? 'read write' : 'read only', async (sql) => {
  await sql`select set_config('app.inhaber', ${k.inhaber.join(',')}, true), set_config('app.rolle', ${k.rolle ?? ''}, true), set_config('app.konto', ${String(k.konto ?? '')}, true)`;
  if (schreibt === true) await sql`select pg_advisory_xact_lock(1)`;
  return tun(sql);
}) as Promise<T>;
