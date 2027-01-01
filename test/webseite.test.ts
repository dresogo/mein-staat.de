import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { bauen, fehlendeAngaben, verhindertVeroeffentlichung } from '../bauen.ts';
import { EINTRAEGE } from '../beispiel/src/wegweiser.ts';
import { ROLLEN } from '../beispiel/src/konten.ts';
import { ftpPaket } from '../ftp.ts';
import { seite, type Seite } from '../seite.config.ts';
import { IMMER } from '../server.ts';

const leer: Seite = { ...seite, betreiber: { name: '', strasse: '', ort: '', email: '' }, hoster: { name: '', anschrift: '', standort: '', protokolleGeloeschtNach: '' }, bewerbung: { postfach: '', geloeschtNach: '' } };
const voll: Seite = {
  ...seite, adresse: 'https://beispiel.test',
  betreiber: { name: 'Kim <Beispiel>', strasse: 'Weg 1', ort: '12345 Musterstadt', email: 'kim@beispiel.test' },
  hoster: { name: 'Muster-Hoster', anschrift: 'Allee 2, 12345 Musterstadt', standort: 'Musterstadt', protokolleGeloeschtNach: '7 Tagen' },
  bewerbung: { postfach: 'mitmachen@beispiel.test', geloeschtNach: '3 Monaten' },
};
const baue = (s: Seite): string => { const z = join(mkdtempSync(join(tmpdir(), 'seite-')), 'dist'); bauen(z, s); return z; };
const seiten = (z: string): string[] => readdirSync(z).filter((d) => d.endsWith('.html'));

test('alle eigenen Links und Dateien gibt es, auch die Sprungmarken', () => {
  const z = baue(leer);
  for (const datei of seiten(z)) {
    const html = readFileSync(join(z, datei), 'utf8');
    for (const [, ziel = ''] of html.matchAll(/(?:href|src)="([^"]*)"/g)) {
      if (/^(https:|mailto:)/.test(ziel) || ['bewerbung', 'kritik', 'vorschlag'].includes(ziel)) continue; // Formular, siehe bewerbung.test.ts
      const [pfad = '', marke] = ziel.split('#');
      const voller = pfad ? join(z, dirname(datei), pfad) : join(z, datei);
      assert.ok(existsSync(voller), `${datei}: ${ziel}`);
      if (marke && !`${pfad || datei}`.startsWith('beispiel-')) // dort setzt app.js die Ansicht
        assert.match(readFileSync(voller, 'utf8'), new RegExp(`id="${marke}"`), `${datei}: ${ziel}`);
    }
  }
});

test('keine Seite lädt etwas von fremden Servern', () => {
  const z = baue(voll);
  for (const datei of seiten(z)) assert.doesNotMatch(readFileSync(join(z, datei), 'utf8'), /<(?:script|img|iframe)[^>]*src="https?:|<link rel="(?:stylesheet|preload|icon)"[^>]*href="https?:/);
  for (const css of ['stil.css', 'beispiel/konto.css', 'kern/kern.min.css', 'kern/fira-sans.css']) assert.doesNotMatch(readFileSync(join(z, css), 'utf8'), /url\(["']?https?:|@import/);
});

test('kein Skript und kein Stil steht direkt im HTML, sonst würde der Server es blockieren', () => {
  const z = baue(voll);
  for (const datei of seiten(z)) assert.doesNotMatch(readFileSync(join(z, datei), 'utf8'), /<style|<script(?![^>]*src=)|\sstyle=|\son[a-z]+=/);
  assert.match(readFileSync(join(z, '.well-known/security.txt'), 'utf8'), /^Contact: mailto:kim@beispiel\.test\nExpires: \d{4}-/);
});

test('fehlende Angaben sind sichtbar und halten Suchmaschinen fern', () => {
  const z = baue(leer);
  assert.equal(fehlendeAngaben(leer).length, 10);
  for (const d of ['index.html', 'impressum.html', 'datenschutz.html']) assert.match(readFileSync(join(z, d), 'utf8'), /noindex/);
  assert.match(readFileSync(join(z, 'impressum.html'), 'utf8'), /Name fehlt noch/);
});

test('nur die Anschrift darf beim Veröffentlichen fehlen, dann bleiben Suchmaschinen gesperrt', () => {
  const ohne: Seite = { ...voll, betreiber: { ...voll.betreiber, strasse: '', ort: '' } };
  assert.deepEqual(verhindertVeroeffentlichung(ohne), []);
  assert.deepEqual(verhindertVeroeffentlichung({ ...ohne, hoster: { ...ohne.hoster, standort: '' } }), ['hoster.standort']);
  assert.match(readFileSync(join(baue(ohne), 'index.html'), 'utf8'), /noindex/);
});

test('mit allen Angaben ist die Seite fertig, die Adresse kommt aus der Konfiguration', () => {
  const z = baue(voll);
  assert.deepEqual(fehlendeAngaben(voll), []);
  for (const d of ['index.html', 'impressum.html', 'datenschutz.html']) {
    const html = readFileSync(join(z, d), 'utf8');
    assert.doesNotMatch(html, /noindex|fehlt noch</);
    assert.match(html, /rel="canonical" href="https:\/\/beispiel\.test\//);
    assert.doesNotMatch(html, /dresogo\.de/);
  }
  assert.match(readFileSync(join(z, 'impressum.html'), 'utf8'), /Kim &#60;Beispiel&#62;/);
});

test('nichts gibt sich als Behörde aus: Hinweis auf jeder Seite, keine staatliche Kopfzeile', () => {
  const z = baue(voll);
  for (const datei of seiten(z)) {
    const html = readFileSync(join(z, datei), 'utf8');
    assert.match(html, /Privates Hobbyprojekt, kein Angebot einer Behörde/);
    assert.doesNotMatch(html, /kern-kopfzeile|Offizielle Website/);
  }
});

test('beide Beispielkonten sind Teil der Webseite und als Beispiel erkennbar', () => {
  const z = baue(voll);
  for (const [datei, wer] of [['beispiel-buerger.html', 'Kim Beispiel'], ['beispiel-kommune.html', 'Stadt Musterstadt']] as const) {
    const html = readFileSync(join(z, datei), 'utf8');
    assert.match(html, new RegExp(`Angemeldet als ${wer}</b><span>Beispielkonto, Vorgänge sind erfunden`));
    assert.match(html, /<a class="marke" href="#start"/);
  }
});

test('die Zahlen auf der Startseite stimmen mit den Beispielkonten überein', () => {
  const html = readFileSync(join(baue(voll), 'index.html'), 'utf8');
  assert.match(html, new RegExp(`Auskunft zu ${EINTRAEGE.length} Anliegen`));
  assert.equal(Object.keys(ROLLEN).length, 12, 'Startseite und README nennen zwölf Beschäftigte');
  assert.match(html, /Zwölf Beschäftigte/); assert.match(html, /für zwölf Beschäftigte/);
});

test('das Paket für FTP kommt ohne Node.js aus und behält die Sicherheitsangaben', () => {
  const z = join(mkdtempSync(join(tmpdir(), 'ftp-')), 'ftp');
  ftpPaket(z, voll);
  const htaccess = readFileSync(join(z, '.htaccess'), 'utf8');
  for (const [name, wert] of Object.entries(IMMER)) assert.ok(htaccess.includes(`Header always set ${name} "${wert}"`), name);
  for (const datei of ['bewerbung.html', 'kritik.html', 'vorschlag.html']) assert.match(readFileSync(join(z, datei), 'utf8'), /mailto:kim@beispiel\.test/);
  for (const datei of seiten(z)) {
    const html = readFileSync(join(z, datei), 'utf8');
    assert.doesNotMatch(html, /<form[^>]*action=|<script(?![^>]*src=)/, datei);
    for (const [, ziel = ''] of html.matchAll(/(?:href|src)="([^"#]+)/g)) if (!/^(https:|mailto:)/.test(ziel)) assert.ok(existsSync(join(z, ziel)), `${datei}: ${ziel}`);
  }
});
