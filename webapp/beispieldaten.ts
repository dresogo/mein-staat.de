// Füllt eine leere Datenbank mit denselben erfundenen Personen und Vorgängen wie die Beispielkonten und legt Zugänge zum Ausprobieren an.
import { randomBytes, randomInt } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import type postgres from 'postgres';
import { beispielAnfragen } from '../beispiel/src/anfrage.ts';
import { PERSON } from '../beispiel/src/ausweis.ts';
import { beispielBefragungen, beispielStimmen } from '../beispiel/src/befragung.ts';
import { INHABER, ROLLEN, type Amtsrolle } from '../beispiel/src/konten.ts';
import { beispielAuftraege, beispielFunde } from '../beispiel/src/leistung.ts';
import { beispielMaengel } from '../beispiel/src/mangel.ts';
import { standardZeiten } from '../beispiel/src/termine.ts';
import { beispielSuchen } from '../beispiel/src/wegweiser.ts';
import { beispiele, tagText } from '../beispiel/src/zuschuss.ts';
import { verschluessle } from './anmeldung.ts';
import type { Tx } from './datenbank.ts';
import { ablage, amtVon, inhaberVon, standVon, type Vorgang } from './vorgaenge.ts';

type J = postgres.JSONValue;
const PERSONEN: { kennung: string; name: string; geboren: string; anschrift: string; verein?: true }[] = [
  { kennung: 'kim', name: INHABER.ich, ...PERSON, verein: true },
  { kennung: 'mina', name: 'Mina Musterkind', geboren: '3. März 1987', anschrift: 'Bahnhofstraße 12, Musterstadt' },
  { kennung: 'sascha', name: 'Sascha Umzugskiste', geboren: '21. August 1979', anschrift: 'Lindenstraße 8, Musterstadt' },
  { kennung: 'toni', name: 'Toni Beispiel', geboren: '14. Mai 1988', anschrift: 'Musterweg 3, Musterstadt' },
];
/** 16 Zeichen ohne verwechselbare, das sind rund 79 Bit. */
const passwort = (): string => Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(31)]).join('')).join('-');

export const fuelle = (datei: string) => async (sql: Tx): Promise<void> => {
  const heute = tagText(new Date());
  const antraege = beispiele(heute);
  const vereine = [...new Set([INHABER.verein, ...antraege.map((a) => a.verein)])];
  const id = new Map([...PERSONEN.map((p, i): [string, string] => [p.name, `p${i + 1}`]), ...vereine.map((v, i): [string, string] => [v, `v${i + 1}`])]);
  const kennungVon = (name: string): string => { const x = id.get(name); if (!x) throw new Error('Unbekannte Person in den Beispieldaten'); return x; };

  for (const p of PERSONEN) await sql`insert into inhaber values (${kennungVon(p.name)}, ${p.name}, ${p.geboren}, ${p.anschrift})`;
  for (const v of vereine) await sql`insert into inhaber (id, name) values (${kennungVon(v)}, ${v})`;

  const zeilen: string[] = [];
  for (const p of PERSONEN) {
    const pw = passwort();
    const [k] = await sql<{ id: number }[]>`insert into konten (kennung, name, inhaber, passwort) values (${p.kennung}, ${p.name}, ${kennungVon(p.name)}, ${await verschluessle(pw)}) returning id`;
    if (p.verein) await sql`insert into vertretungen values (${k!.id}, 'v1')`;
    zeilen.push(`${p.kennung.padEnd(12)} ${pw}   ${p.name}${p.verein ? `, auch für ${INHABER.verein}` : ''}`);
  }
  zeilen.push('', 'Verwaltung (der Code für den zweiten Schritt erscheint im Terminal):');
  for (const r of Object.keys(ROLLEN) as Amtsrolle[]) {
    const pw = passwort();
    await sql`insert into konten (kennung, name, rolle, passwort, totp) values (${r}, ${ROLLEN[r].name}, ${r}, ${await verschluessle(pw)}, ${randomBytes(20)})`;
    zeilen.push(`${r.padEnd(12)} ${pw}   ${ROLLEN[r].name}, ${ROLLEN[r].stelle}`);
  }

  const maengel = beispielMaengel(heute);
  const vorgaenge: Vorgang[] = [
    ...beispielAnfragen(heute).map((x) => ({ ...x, wer: kennungVon(x.wer) })), ...beispielAuftraege(heute).map((x) => ({ ...x, wer: kennungVon(x.wer) })),
    ...maengel.map((x) => ({ ...x, wer: kennungVon(x.wer) })), ...antraege.map((x) => ({ ...x, verein: kennungVon(x.verein) })),
  ];
  for (const v of vorgaenge) await sql`insert into vorgaenge (id, inhaber, amt, stand, daten, erstellt) values (${v.id}, ${inhaberVon(v)}, ${amtVon(v)}, ${standVon(v)}, ${sql.json(ablage(v))}, now() - interval '2 days')`;
  for (const m of maengel) for (const x of m.auch) await sql`insert into mitgemeldet values (${m.id}, ${kennungVon(x)})`;
  const funde = beispielFunde(heute);
  for (const f of funde) await sql`insert into funde values (${f.id}, ${sql.json(f as unknown as J)})`;
  const befragungen = beispielBefragungen(heute);
  const { urne } = beispielStimmen();
  for (const b of befragungen) {
    await sql`insert into befragungen values (${b.id}, ${b.ebene}, ${sql.json(b as unknown as J)})`;
    for (const [nr, anzahl] of urne[b.id]!.entries()) await sql`insert into urne values (${b.id}, ${nr}, ${anzahl})`;
  }
  for (const s of beispielSuchen()) await sql`insert into suchwoerter values (${s.wort}, ${s.anzahl})`;
  await sql`insert into plattform values ('zeiten', ${sql.json(standardZeiten() as unknown as J)})`;
  for (const art of ['fr', 'vf', 'mm', 'an', 'fs', 'bf']) {
    const hoechste = Math.max(...[...vorgaenge, ...funde, ...befragungen].filter((x) => x.id.startsWith(art)).map((x) => Number(x.id.slice(3))));
    await sql`select setval(${`nr_${art}`}::regclass, ${hoechste})`;
  }
  writeFileSync(datei, `Zugänge zum Ausprobieren. Alle Personen sind erfunden.\nDiese Datei bleibt auf diesem Rechner und gehört nicht ins Repository.\n\nBürger:\n${zeilen.join('\n')}\n`, { mode: 0o600 });
};
