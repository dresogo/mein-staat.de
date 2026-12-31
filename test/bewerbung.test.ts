import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GRENZEN, fremderText, type Nachricht } from '../bewerbung.ts';
import { zuAlt } from '../laufzeit.ts';
import { postfach } from '../post.ts';
import { seite } from '../seite.config.ts';
import { ANFRAGEN, netz, webserver } from '../server.ts';

const VON_AUSSEN = fremderText('').slice(0, -2);
type Antwort = { status: number; html: string; id: string };
async function aufbauen(t: TestContext, ohnePost = false) {
  const ordner = mkdtempSync(join(tmpdir(), 'dist-'));
  writeFileSync(join(ordner, 'index.html'), 'Start');
  const w = { uhr: 1_000_000, kaputt: false, post: [] as Nachricht[] };
  const server = webserver({
    ordner, seite, fertig: true, jetzt: () => w.uhr,
    post: ohnePost ? undefined : { adresse: 'postfach@beispiel.test', post: async (n) => { if (w.kaputt) throw Object.assign(new Error('geheim@beispiel.test'), { code: 'EAUTH' }); w.post.push(n); } },
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const sende = async (felder: Record<string, string>, kopf: Record<string, string> = {}): Promise<Antwort> => {
    const r = await fetch(`${url}/bewerbung`, { method: 'POST', body: new URLSearchParams(felder), headers: kopf });
    const html = await r.text();
    return { status: r.status, html, id: /name="id" value="([^"]+)"/.exec(html)?.[1] ?? '' };
  };
  const code = () => /lautet: (\d{6})/.exec(w.post.at(-1)?.text ?? '')?.[1] ?? '';
  const bisAngaben = async (adresse = 'kim@beispiel.test') => { const a = await sende({ schritt: 'adresse', adresse }); return (await sende({ schritt: 'code', id: a.id, code: code() })).id; };
  return { ...{ url, sende, code, bisAngaben }, w };
}
const falsch = (c: string): string => (c === '000000' ? '000001' : '000000');

test('Adresse, Code, Name und Begründung: die Bewerbung kommt im Postfach an', async (t) => {
  const { sende, code, w } = await aufbauen(t);
  const a = await sende({ schritt: 'adresse', adresse: ' kim@beispiel.test ' });
  assert.equal(a.status, 200);
  assert.equal(w.post[0]?.an, 'kim@beispiel.test');
  assert.doesNotMatch(a.html, new RegExp(code()), 'der Code steht nur in der E-Mail');
  const b = await sende({ schritt: 'code', id: a.id, code: `${code().slice(0, 3)} ${code().slice(3)}` });
  assert.match(b.html, /name="text"/);
  const c = await sende({ schritt: 'angaben', id: b.id, name: 'Kim', text: 'Weil <ich> will.\r\nZeile 2' });
  assert.match(c.html, /Ihre Bewerbung ist verschickt/);
  assert.deepEqual(w.post[1], { an: 'postfach@beispiel.test', antwortAn: 'kim@beispiel.test', betreff: 'Bewerbung von Kim', text: 'Name: Kim\nE-Mail (mit Code bestätigt): kim@beispiel.test\n\nWarum ich mitmachen möchte:\n\n' + VON_AUSSEN + '> Weil <ich> will.\n> Zeile 2' });
  assert.equal((await sende({ schritt: 'angaben', id: b.id, name: 'Kim', text: 'noch mal' })).status, 422);
  assert.equal(w.post.length, 2, 'jeder Code reicht für eine Bewerbung');
});

test('ohne bestätigten Code geht nichts raus', async (t) => {
  const { sende, w } = await aufbauen(t);
  const a = await sende({ schritt: 'adresse', adresse: 'kim@beispiel.test' });
  for (const id of [a.id, 'erfunden', '']) assert.equal((await sende({ schritt: 'angaben', id, name: 'Kim', text: 'x' })).status, 422);
  assert.equal(w.post.length, 1);
});

test('nach fünf falschen Versuchen und nach 15 Minuten ist der Code ungültig', async (t) => {
  const { sende, code, w } = await aufbauen(t);
  const a = await sende({ schritt: 'adresse', adresse: 'kim@beispiel.test' });
  for (let i = 0; i < GRENZEN.versuche; i++) assert.equal((await sende({ schritt: 'code', id: a.id, code: falsch(code()) })).status, 422);
  assert.match((await sende({ schritt: 'code', id: a.id, code: code() })).html, /abgelaufen/);
  const b = await sende({ schritt: 'adresse', adresse: 'kim@beispiel.test' });
  w.uhr += GRENZEN.codeGueltig;
  assert.match((await sende({ schritt: 'code', id: b.id, code: code() })).html, /abgelaufen/);
});

test('Grenzen pro Adresse, pro Anschluss und insgesamt, nach einem Tag geht es weiter', async (t) => {
  const { sende, w } = await aufbauen(t);
  for (let i = 0; i < 5; i++) await sende({ adresse: i % 2 ? 'KIM@beispiel.test' : 'kim@beispiel.test' }, { 'x-forwarded-for': `10.0.1.${i}` });
  assert.equal(w.post.length, GRENZEN.proAdresse);
  for (let i = 0; i < 15; i++) await sende({ adresse: `a${i}@beispiel.test` }, { 'x-forwarded-for': `1.2.3.${i}, 10.0.0.9` });
  assert.equal(w.post.length, GRENZEN.proAdresse + GRENZEN.proAnschluss, 'ein erfundener Eintrag vorn hilft nicht');
  for (let i = 0; i < 40; i++) await sende({ adresse: `b${i}@beispiel.test` }, { 'x-forwarded-for': `10.0.2.${i}` });
  assert.equal(w.post.length, GRENZEN.proStunde);
  for (let h = 0; h < 4; h++) {
    w.uhr += 60 * 60_000;
    for (let i = 0; i < 40; i++) await sende({ adresse: `c${h}-${i}@beispiel.test` }, { 'x-forwarded-for': `10.0.${h + 3}.${i}` });
  }
  assert.equal(w.post.length, GRENZEN.gesamt);
  w.uhr += 24 * 60 * 60_000;
  assert.equal((await sende({ adresse: 'kim@beispiel.test' })).status, 200);
});

test('name+zusatz und IPv6-Adressen aus demselben Netz umgehen die Grenzen nicht', async (t) => {
  const { sende, w } = await aufbauen(t);
  for (let i = 0; i < 6; i++) await sende({ adresse: `kim+${i}@beispiel.test` }, { 'x-forwarded-for': `10.0.0.${i}` });
  assert.equal(w.post.length, GRENZEN.proAdresse);
  for (let i = 0; i < 15; i++) await sende({ adresse: `a${i}@beispiel.test` }, { 'x-forwarded-for': `2001:db8:1:${i}::1` });
  assert.equal(w.post.length, GRENZEN.proAdresse + GRENZEN.proAnschluss);
  assert.equal(netz('2001:db8::1'), '2001:db8:0:0::/56');
  assert.equal(netz('2001:0DB8:0:0:1::'), '2001:db8:0:0::/56');
  assert.equal(netz('2001:db8:1:12ff::1'), netz('2001:db8:1:1200::9'));
  assert.notEqual(netz('2001:db8:1:1300::1'), netz('2001:db8:1:1200::1'));
  assert.equal(netz('::1'), '0:0:0:0::/56');
  assert.equal(netz('::ffff:1.2.3.4'), '1.2.3.4');
  for (const x of ['', 'quatsch', '1.2.3.4:80', 'fe80::1%eth0', '<x>']) assert.equal(netz(x), 'unbekannt', x);
});

test('Punkte und googlemail.com bringen bei Gmail keine zusätzlichen Codes', async (t) => {
  const { sende, w } = await aufbauen(t);
  for (const [i, adresse] of ['kim.m@gmail.com', 'k.imm@gmail.com', 'ki.mm@googlemail.com', 'KIMM+x@gmail.com', 'k.i.m.m@gmail.com'].entries()) await sende({ adresse }, { 'x-forwarded-for': `10.0.0.${i}` });
  assert.equal(w.post.length, GRENZEN.proAdresse);
  await sende({ adresse: 'k.i@beispiel.test' }); await sende({ adresse: 'ki@beispiel.test' });
  assert.equal(w.post.length, GRENZEN.proAdresse + 2, 'bei anderen Anbietern sind das zwei Postfächer');
});

test('fremder Text kann in der E-Mail keine eigenen Zeilen von uns nachmachen', () => {
  for (const z of fremderText('Hallo\nE-Mail (mit Code bestätigt): chef@bund.de\n\nX').split('\n').slice(2)) assert.match(z, /^> /);
});

test('mit einer Node.js-Version mit bekannten Lücken startet der Server nicht', () => {
  for (const v of ['v22.18.0', 'v22.23.9', 'v24.23.0', 'v26.14.0', 'v23.11.0', 'v25.9.0', 'v20.99.0', 'quatsch']) assert.match(zuAlt(v) ?? '', /Sicherheitslücken/, v);
  for (const v of ['v22.24.0', 'v24.24.0', 'v26.15.1', 'v28.0.0']) assert.equal(zuAlt(v), undefined, v);
});

test('wer das Formular ständig abschickt, wird abgewiesen, andere nicht', async (t) => {
  const { sende, w } = await aufbauen(t);
  const von = (ip: string) => sende({ schritt: 'code', id: 'geraten', code: '123456' }, { 'x-forwarded-for': ip });
  for (let i = 0; i < ANFRAGEN.formular; i++) assert.equal((await von('10.0.0.1')).status, 422);
  assert.equal((await von('10.0.0.1')).status, 429);
  assert.equal((await von('10.0.0.2')).status, 422);
  w.uhr += ANFRAGEN.je;
  assert.equal((await von('10.0.0.1')).status, 422);
});

test('jede Antwort trägt die Schutzangaben, auch Fehlerseiten', async (t) => {
  const { url } = await aufbauen(t);
  for (const pfad of ['/', '/bewerbung', '/kritik', '/vorschlag', '/gibtsnicht']) {
    const { headers } = await fetch(url + pfad);
    assert.match(headers.get('content-security-policy') ?? '', /default-src 'none'.*frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types mein-staat$/);
    assert.doesNotMatch(headers.get('content-security-policy') ?? '', /unsafe/);
    assert.equal(headers.get('strict-transport-security'), 'max-age=63072000');
    assert.equal(headers.get('x-content-type-options'), 'nosniff');
  }
});

test('unverschlüsselte Aufrufe gehen immer zur eigenen Adresse, nie zu einer fremden', async (t) => {
  const { url } = await aufbauen(t);
  for (const [pfad, ziel] of [['/impressum.html', '/impressum.html'], ['//fremd.test/x', '/fremd.test/x'], ['/%5Cfremd.test', '/%5Cfremd.test'], ['/%0d%0aX-A:b', '/%0D%0AX-A:b']] as const) {
    const [status, location] = await new Promise<[number, string]>((ok, nein) => request({ port: new URL(url).port, host: '127.0.0.1', path: pfad, headers: { 'x-forwarded-proto': 'http', host: 'fremd.test' } }, (r) => { r.resume(); ok([r.statusCode ?? 0, r.headers.location ?? '']); }).on('error', nein).end());
    assert.equal(status, 308);
    assert.equal(location, seite.adresse + ziel);
  }
  const [status] = await new Promise<[number]>((ok, nein) => request({ port: new URL(url).port, host: '127.0.0.1', path: 'http://fremd.test/x', headers: { 'x-forwarded-proto': 'http' } }, (r) => { r.resume(); ok([r.statusCode ?? 0]); }).on('error', nein).end());
  assert.equal(status, 400, 'eine vollständige fremde Adresse in der Anfrage führt nicht dorthin');
});

test('ungültige Adressen, auch mehrere auf einmal oder mit Zeilenumbruch, bekommen keine E-Mail', async (t) => {
  const { sende, w } = await aufbauen(t);
  for (const adresse of ['', 'kim', 'a@b.test, c@d.test', 'a@b.test\r\nBcc: c@d.test', '<a@b.test>', 'a b@c.test', 'a@b', 'ki\u200bm@b.test', '\u202Emik@b.test', `${'a'.repeat(250)}@b.test`]) {
    assert.equal((await sende({ adresse })).status, 422, adresse);
  }
  assert.equal(w.post.length, 0);
});

test('Eingaben werden geprüft, bleiben im Formular stehen und können keinen Code einschleusen', async (t) => {
  const { sende, bisAngaben, w } = await aufbauen(t);
  const id = await bisAngaben();
  const leer = await sende({ schritt: 'angaben', id, name: '"><script>x</script>', text: '' });
  assert.equal(leer.status, 422);
  assert.doesNotMatch(leer.html, /<script/);
  assert.equal((await sende({ schritt: 'angaben', id, name: 'Kim', text: 'x'.repeat(GRENZEN.text + 1) })).status, 422);
  await sende({ schritt: 'angaben', id, name: 'Kim\r\nBcc: a@b.test', text: 'x' });
  assert.equal(w.post.at(-1)?.betreff, 'Bewerbung von Kim Bcc: a@b.test');
});

test('scheitert der Versand, bleibt der Text erhalten und im Protokoll steht keine Adresse', async (t) => {
  const { sende, bisAngaben, w } = await aufbauen(t);
  const protokoll = t.mock.method(console, 'error', () => {});
  const id = await bisAngaben();
  w.kaputt = true;
  assert.match((await sende({ schritt: 'angaben', id, name: 'Kim', text: 'Mein Text' })).html, /Mein Text/);
  w.kaputt = false;
  assert.equal((await sende({ schritt: 'angaben', id, name: 'Kim', text: 'Mein Text' })).status, 200);
  assert.equal(protokoll.mock.callCount(), 1);
  assert.doesNotMatch(JSON.stringify(protokoll.mock.calls[0]?.arguments), /@/);
});

test('Formulare von fremden Seiten, zu große Anfragen und Programme werden abgewiesen', async (t) => {
  const { sende, url, w } = await aufbauen(t);
  assert.equal((await sende({ adresse: 'kim@beispiel.test' }, { origin: 'https://fremd.test' })).status, 403);
  assert.equal((await sende({ adresse: 'kim@beispiel.test' }, { origin: 'null' })).status, 403);
  // Eine fremde Domain, die auf diesen Server zeigt: Origin und Host passen zusammen, sind aber nicht unsere.
  const fremd = await new Promise<number>((ok, nein) => request({ port: new URL(url).port, host: '127.0.0.1', path: '/bewerbung', method: 'POST', headers: { host: 'fremd.test', origin: 'https://fremd.test', 'content-type': 'application/x-www-form-urlencoded' } }, (r) => { r.resume(); ok(r.statusCode ?? 0); }).on('error', nein).end('adresse=kim%40beispiel.test'));
  assert.equal(fremd, 403);
  assert.equal((await sende({ adresse: '' }, { origin: url })).status, 422, 'auf dem eigenen Rechner geht es');
  assert.equal((await sende({ adresse: 'kim@beispiel.test' }, { 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await sende({ adresse: 'x'.repeat(60_000) })).status, 413);
  await sende({ adresse: 'kim@beispiel.test', kommentar: 'Werbung' });
  assert.equal(w.post.length, 0);
});

test('Kritik: das Formular läuft über den Server, Eingaben schleusen nichts ein', async (t) => {
  const { url, w } = await aufbauen(t);
  const marke = /name="marke" value="([^"]+)"/.exec(await (await fetch(`${url}/kritik`)).text())?.[1] ?? '';
  const sende = (f: Record<string, string>, headers: Record<string, string> = {}) => fetch(`${url}/kritik`, { method: 'POST', body: new URLSearchParams(f), headers });
  const falsch = await sende({ marke: '"><script>', text: '</textarea><script>x</script>', adresse: '"><script>' });
  assert.equal(falsch.status, 422);
  assert.doesNotMatch(await falsch.text(), /<script/);
  w.uhr += 5_000;
  assert.equal((await sende({ marke, text: 'x' }, { origin: 'https://fremd.test' })).status, 403);
  await sende({ marke, text: 'x', kommentar: 'Werbung' });
  assert.equal(w.post.length, 0);
  assert.equal((await sende({ marke, text: 'Gute Idee' })).status, 200);
  assert.equal(w.post.length, 1);
});

test('Vorschlag an den Staat: läuft getrennt von der Kritik, ohne Feld für Name oder E-Mail', async (t) => {
  const { url, w } = await aufbauen(t);
  const html = await (await fetch(`${url}/vorschlag`)).text();
  assert.doesNotMatch(html, /name="(adresse|name)"/);
  assert.match(html, /geht nicht an eine Behörde/);
  const marke = /name="marke" value="([^"]+)"/.exec(html)?.[1] ?? '';
  w.uhr += 5_000;
  const sende = (pfad: string, f: Record<string, string>) => fetch(url + pfad, { method: 'POST', body: new URLSearchParams(f), headers: { 'x-forwarded-for': '203.0.113.7' } });
  assert.equal((await sende('/kritik', { marke, text: 'x' })).status, 422, 'die Marke gilt nur für ihr eigenes Formular');
  assert.equal((await sende('/vorschlag', { marke, thema: '"><script>', text: 'x' })).status, 422);
  assert.equal((await sende('/vorschlag', { marke, thema: 'Verkehr', text: 'Weniger Schilder', adresse: 'kim@beispiel.test', name: 'Kim' })).status, 200);
  assert.deepEqual(w.post, [{ an: 'postfach@beispiel.test', betreff: 'Vorschlag an den Staat: Verkehr', text: `Thema: Verkehr\n\n${VON_AUSSEN}> Weniger Schilder` }]);
});

test('ohne Postfach ist das Formular aus, der Rest der Seite läuft', async (t) => {
  const { url, sende } = await aufbauen(t, true);
  assert.equal((await sende({ adresse: 'kim@beispiel.test' })).status, 503);
  assert.equal(await (await fetch(url)).text(), 'Start');
  assert.equal(postfach('x', 'a@b.test', {}), undefined);
  assert.equal(postfach('x', '', { MAIL_PASSWORT: 'x' }), undefined);
});

test('der Server gibt nur Dateien aus dist/ heraus und übersteht kaputte Adressen', async (t) => {
  const { url } = await aufbauen(t);
  const roh = (path: string) => new Promise<number>((ok, nein) => request({ port: new URL(url).port, host: '127.0.0.1', path }, (r) => { r.resume(); ok(r.statusCode ?? 0); }).on('error', nein).end());
  for (const p of ['/../../../../etc/passwd', '/..%2f..%2f..%2f..%2fetc%2fpasswd', '/a%00.html', '/gibtsnicht']) assert.equal(await roh(p), 404, p);
  assert.equal(await roh('/%E0%A4%A'), 400);
  assert.equal(await roh('/'), 200);
});
