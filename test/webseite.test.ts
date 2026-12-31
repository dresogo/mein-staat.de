import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { bauen, fehlendeAngaben } from '../bauen.ts';
import { seite, type Seite } from '../seite.config.ts';

const leer: Seite = { ...seite, betreiber: { name: '', strasse: '', ort: '', email: '' }, hoster: { name: '', anschrift: '', standort: '', protokolleGeloeschtNach: '' }, bewerbung: { email: '', geloeschtNach: '' } };
const voll: Seite = {
  ...seite, adresse: 'https://beispiel.test',
  betreiber: { name: 'Kim <Beispiel>', strasse: 'Weg 1', ort: '12345 Musterstadt', email: 'kim@beispiel.test' },
  hoster: { name: 'Muster-Hoster', anschrift: 'Allee 2, 12345 Musterstadt', standort: 'Musterstadt', protokolleGeloeschtNach: '7 Tagen' },
  bewerbung: { email: 'mitmachen@beispiel.test', geloeschtNach: '3 Monaten' },
};
const baue = (s: Seite): string => { const z = join(mkdtempSync(join(tmpdir(), 'seite-')), 'dist'); bauen(z, s); return z; };
const seiten = (z: string): string[] => readdirSync(z).filter((d) => d.endsWith('.html')).concat('demo/index.html');

test('alle eigenen Links und Dateien gibt es, auch die Sprungmarken', () => {
  const z = baue(leer);
  for (const datei of seiten(z)) {
    const html = readFileSync(join(z, datei), 'utf8');
    for (const [, ziel = ''] of html.matchAll(/(?:href|src)="([^"]*)"/g)) {
      if (/^(https:|mailto:)/.test(ziel)) continue;
      const [pfad = '', marke] = ziel.split('#');
      const voller = pfad ? join(z, dirname(datei), pfad) : join(z, datei);
      assert.ok(existsSync(voller), `${datei}: ${ziel}`);
      if (marke && !pfad.startsWith('demo/')) assert.match(readFileSync(voller, 'utf8'), new RegExp(`id="${marke}"`), `${datei}: ${ziel}`);
    }
  }
});

test('keine Seite lädt etwas von fremden Servern', () => {
  const z = baue(voll);
  for (const datei of seiten(z)) assert.doesNotMatch(readFileSync(join(z, datei), 'utf8'), /<(?:script|img|iframe)[^>]*src="https?:|<link rel="(?:stylesheet|preload|icon)"[^>]*href="https?:/);
  for (const css of ['stil.css', 'kern/kern.min.css', 'kern/fira-sans.css']) assert.doesNotMatch(readFileSync(join(z, css), 'utf8'), /url\(["']?https?:|@import/);
});

test('fehlende Angaben sind sichtbar und halten Suchmaschinen fern', () => {
  const z = baue(leer);
  assert.equal(fehlendeAngaben(leer).length, 10);
  for (const d of ['index.html', 'impressum.html', 'datenschutz.html']) assert.match(readFileSync(join(z, d), 'utf8'), /noindex/);
  assert.match(readFileSync(join(z, 'impressum.html'), 'utf8'), /Name fehlt noch/);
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

test('der Knopf zum Bewerben schreibt an die Adresse aus der Konfiguration und fragt nur das Nötige', () => {
  const html = readFileSync(join(baue(voll), 'index.html'), 'utf8');
  const link = new URL((/href="(mailto:[^"]*)"[^>]*><span class="kern-label">Per E-Mail bewerben/.exec(html)?.[1] ?? '').replaceAll('&#38;', '&'));
  assert.equal(link.pathname, 'mitmachen@beispiel.test');
  assert.equal(link.searchParams.get('subject'), 'Mitarbeit bei mein-staat.de');
  assert.equal(link.searchParams.get('body')?.split('\r\n\r\n').length, 5);
  assert.match(readFileSync(join(baue(leer), 'index.html'), 'utf8'), /Adresse für Bewerbungen fehlt noch/);
});

test('nichts gibt sich als Behörde aus: Hinweis auf jeder Seite, keine staatliche Kopfzeile', () => {
  const z = baue(voll);
  for (const datei of seiten(z)) {
    const html = readFileSync(join(z, datei), 'utf8');
    assert.match(html, datei.startsWith('demo') ? /Keine echte Behörde/ : /kein Angebot einer Behörde/);
    assert.doesNotMatch(html, /kern-kopfzeile|Offizielle Website/);
  }
});
