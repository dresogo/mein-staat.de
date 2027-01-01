// Startet unter Windows die echte Startdatei wie nach einem Doppelklick, auch mit Leerzeichen und Umlaut im Pfad.
// Aufruf: node test/windows.ts. Lädt beim ersten Mal Node.js und PostgreSQL. Läuft in der Prüfung auf GitHub.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const adresse = 'http://localhost:8090';
const ablage = join(process.env['LOCALAPPDATA']!, 'mein-staat');
const start = join(import.meta.dirname, '..', 'webapp-starten.cmd');

function doppelklick() {
  const p = spawn('cmd.exe', ['/d', '/s', '/c', `""${start}""`], { windowsVerbatimArguments: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let text = '';
  for (const s of [p.stdout, p.stderr]) s.setEncoding('utf8').on('data', (t: string) => { text += t; process.stdout.write(t); });
  const ende = new Promise<number | null>((ok) => p.once('exit', ok));
  const warte = async (was: string) => {
    for (let n = 0; !text.includes(was); n++) { assert.ok(p.exitCode === null && n < 2_400, `kam nicht: ${was}`); await new Promise((r) => setTimeout(r, 250)); }
  };
  return { warte, ende, text: () => text, toete: async () => { execFileSync('taskkill', ['/T', '/F', '/PID', String(p.pid)], { stdio: 'ignore' }); await ende; } };
}
async function anmelden(kennung: string): Promise<void> {
  const passwort = new RegExp(`^${kennung} +(\\S+)`, 'm').exec(readFileSync(join(ablage, 'daten', 'zugaenge.txt'), 'utf8'))![1]!;
  const a = await fetch(`${adresse}/anmelden`, { method: 'POST', redirect: 'manual', headers: { origin: adresse, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ kennung, passwort }).toString() });
  const keks = a.headers.get('set-cookie')?.split(';')[0];
  assert.ok(keks, `keine Anmeldung: ${a.status}`);
  const antwort = await fetch(`${adresse}/app`, { method: 'POST', headers: { origin: adresse, cookie: keks, 'content-type': 'application/json' }, body: JSON.stringify({ wo: 'start', fuer: 'ich', felder: {}, anlagen: [], sichtbar: true }) });
  assert.equal(antwort.status, 200, await antwort.clone().text());
  assert.match(await antwort.text(), /Mina/);
}

const erster = doppelklick();
await erster.warte('Die Webapp läuft');
await anmelden('mina');
console.log('— Erster Start und Anmeldung: in Ordnung');

const zweiter = doppelklick();
assert.notEqual(await zweiter.ende, 0);
assert.match(zweiter.text(), /läuft schon etwas/);
assert.doesNotMatch(zweiter.text(), /wird geladen/);
await anmelden('mina');
console.log('— Zweiter Doppelklick stört die laufende Webapp nicht: in Ordnung');

await erster.toete(); // der schlechteste Fall: kein sauberes Ende
const dritter = doppelklick();
await dritter.warte('Die Webapp läuft');
await anmelden('mina');
await dritter.toete();
console.log('— Neustart nach hartem Abbruch mit denselben Daten: in Ordnung');
process.exit(0);
