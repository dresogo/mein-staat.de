// Greift die eigene Webseite an und meldet, was durchkommt. Die Nummern gehören zur Prüfliste der Angriffswege.
//   npm run angriffstest                                         startet die Seite auf diesem Rechner und prüft sie
//   npm run angriffstest -- https://mein-staat-de.dresogo.de     prüft die laufende Seite, ohne E-Mails auszulösen oder Last zu erzeugen
// Andere Adressen lehnt das Programm ab. Fremde Seiten ohne Erlaubnis zu prüfen kann strafbar sein.
import { execFile } from 'node:child_process';
import { resolveCaa, resolveNs, resolveTxt } from 'node:dns/promises';
import { readFileSync, readdirSync } from 'node:fs';
import { connect as offen, type AddressInfo } from 'node:net';
import { join } from 'node:path';
import { connect as verschluesselt, type TLSSocket } from 'node:tls';
import { fehlendeAngaben } from '../bauen.ts';
import type { Nachricht } from '../bewerbung.ts';
import { zuAlt } from '../laufzeit.ts';
import { seite } from '../seite.config.ts';
import { webserver } from '../server.ts';
import { hindernis } from './webapp-hilfe.ts';

const wurzel = join(import.meta.dirname, '..');
const eigene = new URL(seite.adresse);
const gewuenscht = process.argv[2];
if (gewuenscht && (!URL.canParse(gewuenscht) || new URL(gewuenscht).origin !== eigene.origin)) {
  console.error(`Nur ${eigene.origin} darf geprüft werden.`);
  process.exit(2);
}
const live = !!gewuenscht;
const post: Nachricht[] = [];
const server = live ? undefined : webserver({ ordner: join(wurzel, 'dist'), seite, fertig: fehlendeAngaben(seite).length === 0, post: { adresse: 'postfach@beispiel.test', post: async (n) => { post.push(n); } } });
if (server) await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const url = server ? new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}`) : eigene;
const port = Number(url.port) || 443;

/** Schickt Bytes so, wie sie dastehen. Browser und fetch würden die Angriffe vorher glattziehen. */
const roh = (text: string, frist = 5_000): Promise<string> => new Promise((ok, nein) => {
  const c = live ? verschluesselt({ host: url.hostname, port, servername: url.hostname }) : offen(port, url.hostname);
  let da = '';
  const ende = setTimeout(() => { c.destroy(); ok(da); }, frist);
  c.on('data', (d) => { da += d.toString('latin1'); });
  c.on('close', () => { clearTimeout(ende); ok(da); });
  c.on('error', (e) => (da ? ok(da) : 'code' in e && e.code === 'ECONNRESET' ? ok('') : nein(e)));
  c.on(live ? 'secureConnect' : 'connect', () => c.write(text));
});
/** Bremst der vorgeschaltete Server (429), warten und noch einmal versuchen. Sonst misst die Prüfung nur die Bremse. */
async function hole(pfad: string, o: RequestInit): Promise<Response> {
  for (let i = 0; ; i++) {
    const r = await fetch(new URL(pfad, url), { ...o, redirect: 'manual' });
    if (r.status !== 429 || !live || i === 4) return r;
    await r.body?.cancel(); await new Promise((ok) => setTimeout(ok, 4_000));
  }
}
const frage = (pfad: string, kopf: Record<string, string> = {}): Promise<Response> => hole(pfad, { headers: kopf });
const sende = (pfad: string, felder: Record<string, string>, kopf: Record<string, string> = {}): Promise<Response> => hole(pfad, { method: 'POST', body: new URLSearchParams(felder), headers: kopf });

type Ergebnis = string[] | { nichtGeprueft: string };
const nur = (wann: 'live' | 'hier'): { nichtGeprueft: string } | undefined => ((wann === 'live') === live ? undefined : { nichtGeprueft: wann === 'live' ? 'geht nur mit der laufenden Seite' : 'geht nur auf dem eigenen Rechner' });
const stand = (antwort: string): number => Number(/^HTTP\/1\.1 (\d+)/.exec(antwort)?.[1] ?? 0);

const pruefungen: [nr: number, was: string, pruefe: () => Promise<Ergebnis>][] = [
  [1, 'Überlastung: hängende Verbindungen werden getrennt', async () => {
    const start = Date.now();
    const da = await roh(`GET / HTTP/1.1\r\nHost: ${url.host}\r\nX-Langsam:`, 70_000);
    return Date.now() - start < 65_000 && stand(da) !== 200 ? [] : ['Eine halbe Anfrage hält die Verbindung länger als eine Minute offen.'];
  }],
  [2, 'Weiterleitung auf fremde Seiten', async () => {
    const f: string[] = [];
    for (const ziel of ['http://fremd.test/x', '//fremd.test/x', '/%5C%5Cfremd.test', '/?weiter=https://fremd.test', '/\\fremd.test']) {
      const ort = /^location: *(.*)$/im.exec((await roh(`GET ${ziel} HTTP/1.1\r\nHost: fremd.test\r\nX-Forwarded-Host: fremd.test\r\nX-Forwarded-Proto: http\r\nConnection: close\r\n\r\n`)).split('\r\n\r\n')[0]!)?.[1]?.trim();
      if (ort && new URL(ort, seite.adresse).host !== eigene.host) f.push(`${ziel} führt zu ${ort}`);
    }
    return f;
  }],
  [3, 'Eingeschleuster Code', async () => {
    const f: string[] = [];
    const boese = '"><script>alert(1)</script><img src=x onerror=alert(1)></textarea>';
    for (const [pfad, felder] of [['/kritik', { text: boese, adresse: boese, marke: boese }], ['/vorschlag', { text: boese, thema: boese, marke: boese }], ['/bewerbung', { schritt: 'code', id: boese, code: boese }], ['/bewerbung', { adresse: boese }]] as const) {
      if (/<script>alert|<img src=x/.test(await (await sende(pfad, felder)).text())) f.push(`${pfad} gibt Eingaben ungefiltert zurück`);
    }
    if (/<script>alert/i.test(await (await frage('/<script>alert(1)</script>')).text())) f.push('Die Fehlerseite gibt die Adresse ungefiltert zurück');
    for (const pfad of ['/', '/gibtsnicht', '/kritik']) {
      const csp = (await frage(pfad)).headers.get('content-security-policy') ?? '';
      if (!/default-src 'none'/.test(csp) || !/require-trusted-types-for 'script'/.test(csp) || /unsafe-|\*/.test(csp)) f.push(`${pfad}: Schutzregel (CSP) fehlt oder ist zu weich`);
    }
    return f;
  }],
  [4, 'Einbetten in eine fremde Seite', async () => {
    const h = (await frage('/kritik')).headers;
    return /frame-ancestors 'none'/.test(h.get('content-security-policy') ?? '') && h.get('x-frame-options') === 'DENY' ? [] : ['Die Seite lässt sich einrahmen.'];
  }],
  [5, 'Formular von einer fremden Seite abschicken', async () => {
    const f: string[] = [];
    for (const kopf of [{ origin: 'https://fremd.test' }, { origin: 'null' }, { origin: `https://${eigene.host}.fremd.test` }, { 'sec-fetch-site': 'cross-site' }] as Record<string, string>[]) {
      for (const pfad of ['/kritik', '/vorschlag', '/bewerbung']) if ((await sende(pfad, { text: 'x' }, kopf)).status !== 403) f.push(`${pfad} nimmt ${JSON.stringify(kopf)} an`);
    }
    // Eine fremde Domain, die jemand auf unseren Server zeigen lässt: Host und Origin passen dann zusammen.
    const da = await roh('POST /kritik HTTP/1.1\r\nHost: fremd.test\r\nOrigin: https://fremd.test\r\nContent-Type: application/x-www-form-urlencoded\r\nContent-Length: 6\r\nConnection: close\r\n\r\ntext=x');
    if ([200, 422].includes(stand(da))) f.push('Eine fremde Domain, die auf den Server zeigt, darf Formulare abschicken');
    return f;
  }],
  [6, 'Geheime und interne Dateien abrufen', async () => {
    const pfade = ['/.env', '/.git/HEAD', '/.git/config', '/.npmrc', '/package.json', '/package-lock.json', '/server.ts', '/seite.config.ts', '/node_modules/nodemailer/package.json', '/backup.zip', '/dump.sql', '/server-status', '/admin', '/..%2f..%2f..%2fetc%2fpasswd', '/%2e%2e/%2e%2e/etc/passwd', '/__proto__', '/index.html%00.txt'];
    const da = await Promise.all(pfade.map(async (p) => [p, stand(await roh(`GET ${p} HTTP/1.1\r\nHost: ${url.host}\r\nConnection: close\r\n\r\n`))] as const));
    return da.filter(([, s]) => s === 200).map(([p]) => `${p} ist abrufbar`);
  }],
  [7, 'Formular als Spamschleuder', async () => {
    const nein = nur('hier'); if (nein) return nein;
    const f: string[] = [];
    for (const a of ['kim.m@gmail.com', 'k.imm@gmail.com', 'ki.mm+1@gmail.com', 'KIMM@googlemail.com', 'kimm+2@gmail.com']) await sende('/bewerbung', { adresse: a }, { 'x-forwarded-for': `192.0.2.${a.length}` });
    if (post.length > 3) f.push(`${post.length} E-Mails an dasselbe Postfach statt höchstens 3`);
    const vorher = post.length;
    for (let i = 0; i < 14; i++) await sende('/bewerbung', { adresse: `a${i}@beispiel.test` }, { 'x-forwarded-for': `198.51.100.${i}, 2001:db8:1:${i}::1` });
    if (post.length - vorher > 10) f.push(`${post.length - vorher} Codes von einem Anschluss statt höchstens 10`);
    for (const a of ['a@b.test\r\nBcc: c@d.test', 'a@b.test,c@d.test']) if ((await sende('/bewerbung', { adresse: a }, { 'x-forwarded-for': '192.0.2.200' })).status !== 422) f.push('Mehrere Empfänger auf einmal sind möglich');
    return f;
  }],
  [8, 'Codes erraten', async () => {
    const nein = nur('hier'); if (nein) return nein;
    const kopf = { 'x-forwarded-for': '203.0.113.9' };
    const id = /name="id" value="([^"]+)"/.exec(await (await sende('/bewerbung', { adresse: 'raten@beispiel.test' }, kopf)).text())?.[1] ?? '';
    const code = /lautet: (\d{6})/.exec(post.at(-1)?.text ?? '')?.[1] ?? '';
    for (let i = 0; i < 5; i++) await sende('/bewerbung', { schritt: 'code', id, code: code === '000000' ? '000001' : '000000' }, kopf);
    return id && /name="text"/.test(await (await sende('/bewerbung', { schritt: 'code', id, code }, kopf)).text()) ? ['Nach fünf falschen Versuchen gilt der Code noch.'] : [];
  }],
  [9, 'Untergeschobene Anfragen', async () => {
    const f: string[] = [];
    const h = `POST /kritik HTTP/1.1\r\nHost: ${url.host}\r\nContent-Type: application/x-www-form-urlencoded\r\n`;
    for (const [was, text] of [['Länge doppelt', `${h}Content-Length: 4\r\nContent-Length: 5\r\n\r\nabcde`], ['Länge und Stücke', `${h}Content-Length: 4\r\nTransfer-Encoding: chunked\r\n\r\n0\r\n\r\nGET /geheim HTTP/1.1\r\nHost: x\r\n\r\n`], ['kaputte Stücke', `${h}Transfer-Encoding: xchunked\r\n\r\n0\r\n\r\n`]] as const) {
      const da = await roh(text);
      if ((da.match(/HTTP\/1\.1 \d/g) ?? []).length > 1 || (stand(da) > 0 && stand(da) < 400)) f.push(`${was} wird angenommen`);
    }
    return f;
  }],
  [10, 'Mitlesen der Verbindung', async () => {
    const nein = nur('live'); if (nein) return nein;
    const f: string[] = [];
    const ort = (await fetch(`http://${eigene.host}/`, { redirect: 'manual' })).headers.get('location');
    if (!ort || new URL(ort).origin !== eigene.origin) f.push('http:// leitet nicht auf https:// weiter');
    if (!/max-age=\d{8}/.test((await frage('/')).headers.get('strict-transport-security') ?? '')) f.push('Browser merken sich https nicht (HSTS fehlt)');
    const tls = (o: object): Promise<TLSSocket | undefined> => new Promise((ok) => { const c = verschluesselt({ host: eigene.hostname, port: 443, servername: eigene.hostname, ...o }, () => ok(c)); c.on('error', () => ok(undefined)); });
    const alt = await tls({ minVersion: 'TLSv1', maxVersion: 'TLSv1.1', ciphers: 'DEFAULT@SECLEVEL=0' });
    if (alt) { f.push('Veraltete Verschlüsselung (TLS 1.0 oder 1.1) ist noch an'); alt.destroy(); }
    const neu = await tls({});
    if (!neu) f.push('Das Zertifikat ist ungültig');
    else { const tage = (Date.parse(neu.getPeerCertificate().valid_to) - Date.now()) / 864e5; if (tage < 14) f.push(`Das Zertifikat läuft in ${Math.floor(tage)} Tagen ab`); neu.destroy(); }
    if (await dnsGeht() && !(await caaVon(eigene.hostname))) f.push('CAA fehlt: Jede Zertifikatsstelle darf ein Zertifikat für die Adresse ausstellen');
    return f;
  }],
  [11, 'Bekannte Lücken in Node.js und Paketen', async () => {
    const f: string[] = [];
    const alt = zuAlt(process.version); if (alt) f.push(alt);
    const verrat = (await frage('/')).headers; if (/\d/.test(`${verrat.get('server') ?? ''}${verrat.get('x-powered-by') ?? ''}`)) f.push('Der Server verrät seine Version');
    const da = await new Promise<string>((ok) => { execFile('npm', ['audit', '--json'], { cwd: wurzel, timeout: 20_000 }, (_, aus) => ok(aus)); });
    try {
      const n = (JSON.parse(da) as { metadata?: { vulnerabilities?: { total: number } } }).metadata?.vulnerabilities?.total;
      if (n === undefined) return f.length ? f : { nichtGeprueft: 'npm hat keine Auskunft gegeben' };
      if (n) f.push(`${n} Pakete mit bekannten Lücken, Einzelheiten zeigt „npm audit“`);
    } catch { return f.length ? f : { nichtGeprueft: 'npm hat keine Auskunft gegeben' }; }
    return f;
  }],
  [12, 'Manipulierte Programmpakete', async () => {
    const f: string[] = [];
    const lies = (d: string): string => readFileSync(join(wurzel, d), 'utf8');
    const { packages } = JSON.parse(lies('package-lock.json')) as { packages: Record<string, { resolved?: string; integrity?: string; hasInstallScript?: boolean }> };
    for (const [name, p] of Object.entries(packages)) {
      if (!name) continue;
      if (!p.resolved?.startsWith('https://registry.npmjs.org/') || !p.integrity?.startsWith('sha512-')) f.push(`${name}: fremde Quelle oder keine Prüfsumme`);
      if (p.hasInstallScript) f.push(`${name} will beim Installieren ein Programm starten`);
    }
    const { dependencies = {}, devDependencies = {} } = JSON.parse(lies('package.json')) as Record<string, Record<string, string> | undefined>;
    for (const [n, v] of Object.entries({ ...dependencies, ...devDependencies })) if (!/^\d+\.\d+\.\d+$/.test(v)) f.push(`${n}: keine feste Version (${v})`);
    for (const zeile of ['ignore-scripts=true', 'allow-git=none', 'allow-remote=none', 'min-release-age=7']) if (!lies('.npmrc').split('\n').includes(zeile)) f.push(`In .npmrc fehlt ${zeile}`);
    return f;
  }],
  [13, 'Meldeweg für Sicherheitslücken', async () => {
    const t = await (await frage('/.well-known/security.txt')).text();
    const bis = Date.parse(/^Expires: (.+)$/m.exec(t)?.[1] ?? '');
    return /^Contact: /m.test(t) && bis > Date.now() + 14 * 864e5 ? [] : ['security.txt fehlt oder läuft in zwei Wochen ab. Neu bauen und hochladen.'];
  }],
  [16, 'E-Mails im Namen der Seite fälschen', async () => {
    const nein = nur('live'); if (nein) return nein;
    if (!(await dnsGeht())) return { nichtGeprueft: 'abgebrochen: keine Auskunft vom Namensdienst (DNS)' };
    const f: string[] = [];
    const domain = seite.betreiber.email.split('@')[1]!;
    const txt = async (n: string): Promise<string[]> => (await resolveTxt(n).catch((e: NodeJS.ErrnoException) => { if (['ENOTFOUND', 'ENODATA'].includes(e.code ?? '')) return []; throw e; })).map((x) => x.join(''));
    if (!(await txt(domain)).some((x) => /^v=spf1 .*[-~]all$/.test(x))) f.push(`SPF fehlt oder ist zu weich für ${domain}`);
    if (!(await txt(`_dmarc.${domain}`)).some((x) => /^v=DMARC1;.*\bp=(quarantine|reject)/.test(x))) f.push(`DMARC fehlt oder lässt Fälschungen durch für ${domain}`);
    return f;
  }],
];
// Die Webapp prüfen ihre eigenen Tests. Hier zählt nur, welche Nummer der Liste sie dort in eckigen Klammern tragen.
let webapp: Promise<string> | undefined;
const imWebapptest = (nr: number, was: string): (typeof pruefungen)[number] => [nr, `Webapp: ${was}`, async () => {
  const nein = nur('hier'); if (nein) return nein;
  if (hindernis) return { nichtGeprueft: hindernis };
  webapp ??= new Promise((ok) => { execFile(process.execPath, ['--test', '--test-reporter=tap', ...readdirSync(join(wurzel, 'test')).filter((d) => /^webapp.*\.test\.ts$/.test(d)).map((d) => `test/${d}`)], { cwd: wurzel, timeout: 400_000, maxBuffer: 1e7 }, (_, aus) => ok(aus)); });
  const zeilen = (await webapp).split('\n').filter((z) => new RegExp(`^ *(not )?ok .*\\[${nr}\\]`).test(z));
  return zeilen.length ? zeilen.filter((z) => /^ *not ok/.test(z)).map((z) => z.replace(/^.*? - /, 'Durchgefallen: ')) : ['Dafür lief keine Prüfung.'];
}];
for (const [nr, was] of [[19, 'Fremde Vorgänge öffnen'], [20, 'Sich mehr Rechte verschaffen'], [21, 'Ausweis und BundID umgehen'], [22, 'Gestohlene Passwörter und Sitzungen'], [23, 'Schadcode in Anhängen'], [24, 'Datenbank über Eingaben auslesen'], [25, 'Den Server fremde Adressen aufrufen lassen'], [26, 'Termine wegschnappen'], [27, 'Abstimmung manipulieren'], [28, 'Sicherungen lesen oder verfälschen'], [30, 'Vorgänge ohne Grund lesen'], [31, 'Durchprobieren ohne Alarm'], [33, 'Gemeinsam genutztes Gerät']] as const) pruefungen.push(imWebapptest(nr, was));

/** Ohne diese Gegenprobe sähe ein gestörter Namensdienst aus wie ein fehlender Eintrag. */
const dnsGeht = (): Promise<boolean> => resolveNs(seite.betreiber.email.split('@')[1]!).then((n) => n.length > 0, () => false);
/** CAA gilt auch, wenn es an einer übergeordneten Domain steht. */
async function caaVon(name: string): Promise<unknown[] | undefined> {
  for (let n = name; n.includes('.'); n = n.slice(n.indexOf('.') + 1)) {
    const da = await resolveCaa(n).catch(() => []);
    if (da.length) return da;
  }
  return undefined;
}

console.log(`Angriffstest gegen ${live ? url.origin : 'die Seite auf diesem Rechner'}\n`);
// Die langsame Prüfung 1 läuft nebenher, der Rest nacheinander, damit sich die Zähler nicht stören.
const lauf = async ([nr, was, pruefe]: (typeof pruefungen)[number]): Promise<{ nr: number; was: string; e: Ergebnis }> => ({ nr, was, e: await pruefe().catch((x: Error) => ({ nichtGeprueft: `abgebrochen: ${x.message}` })) });
const erste = lauf(pruefungen[0]!);
const rest = [];
for (const p of pruefungen.slice(1)) rest.push(await lauf(p));
let durch = 0; let offenGeblieben = 0;
for (const { nr, was, e } of [await erste, ...rest]) {
  const zeichen = Array.isArray(e) ? (e.length ? 'LÜCKE ' : 'ok    ') : 'offen ';
  console.log(`${zeichen} ${String(nr).padStart(2)}  ${was}${Array.isArray(e) ? '' : `: ${e.nichtGeprueft}`}`);
  if (Array.isArray(e)) { durch += e.length ? 1 : 0; for (const x of e) console.log(`           ${x}`); } else if (e.nichtGeprueft.startsWith('abgebrochen') || e.nichtGeprueft.startsWith('npm')) offenGeblieben++;
}
console.log(`\n${durch ? `${durch} Angriffe kommen durch.` : 'Kein geprüfter Angriff kommt durch.'}${offenGeblieben ? ` ${offenGeblieben} Prüfungen liefen nicht zu Ende.` : ''} Die übrigen Nummern der Liste brauchen eine Prüfung von Hand.`);
server?.closeAllConnections(); server?.close();
process.exit(durch || offenGeblieben ? 1 : 0);
