// Liefert dist/ aus und nimmt Bewerbungen (/bewerbung), Kritik (/kritik) und Vorschläge an den Staat (/vorschlag) entgegen.
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { isIP } from 'node:net';
import { extname, join, relative, sep } from 'node:path';
import { Bewerbungen, type Ansicht, type Post } from './bewerbung.ts';
import { Kritik, type Art, type KritikAnsicht } from './kritik.ts';
import type { Seite } from './seite.config.ts';
import { bewerbungsseite } from './webseite/bewerbung.ts';
import { kritikseite } from './webseite/kritik.ts';

export const TYP: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };
// Nur eigene Dateien, keine Skripte oder Stile im HTML. HTML aus Skripten geht nur durch die Regel „mein-staat“
// in beispiel/src/html.ts. Gilt für jede Antwort, auch für Fehler.
export const IMMER = {
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types mein-staat",
  'strict-transport-security': 'max-age=63072000',
  'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin',
  'cross-origin-opener-policy': 'same-origin', 'cross-origin-resource-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
};
const HOECHSTENS = 40_000; // Bytes je Anfrage
export const ANFRAGEN = { je: 15 * 60_000, formular: 60, merken: 10_000 }; // abgeschickte Formulare je Anschluss

/** Liest den Inhalt einer Anfrage und bricht ab, sobald er zu lang wird. */
export async function bytes(anfrage: IncomingMessage, hoechstens: number): Promise<Buffer | undefined> {
  const teile: Buffer[] = [];
  let laenge = 0;
  for await (const t of anfrage as AsyncIterable<Buffer>) {
    if ((laenge += t.length) > hoechstens) return undefined;
    teile.push(t);
  }
  return Buffer.concat(teile);
}
export const rumpf = async (anfrage: IncomingMessage, hoechstens: number): Promise<string | undefined> => (await bytes(anfrage, hoechstens))?.toString('utf8');

// Hinter einem Proxy auf demselben Rechner steht die echte Adresse am Ende von X-Forwarded-For.
// Alles davor kann der Absender selbst hineinschreiben.
export function anschluss(anfrage: IncomingMessage): string {
  const direkt = anfrage.socket.remoteAddress;
  if (direkt && !/^(::1$|(::ffff:)?127\.)/.test(direkt)) return netz(direkt);
  return netz(String(anfrage.headers['x-forwarded-for'] ?? '').split(',').at(-1)?.trim() || (direkt ?? ''));
}

// Bei IPv6 bekommt ein einzelner Anschluss in Deutschland oft ein ganzes /56-Netz, also 256 Netze
// mit je Milliarden Adressen. Deshalb zählt das /56 als ein Anschluss.
export function netz(ip: string): string {
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1] ?? ip;
  if (isIP(v4) === 4) return v4;
  if (isIP(ip) !== 6 || ip.includes('%')) return 'unbekannt';
  const [vorn = '', hinten] = new URL(`http://[${ip}]`).hostname.slice(1, -1).split('::');
  const a = vorn ? vorn.split(':') : [];
  const b = hinten ? hinten.split(':') : [];
  const alle = hinten === undefined ? a : [...a, ...Array<string>(8 - a.length - b.length).fill('0'), ...b];
  const viertes = (parseInt(alle[3]!, 16) & 0xff00).toString(16);
  return `${[...alle.slice(0, 3), viertes].join(':')}::/56`;
}

const vonHier = (anfrage: IncomingMessage, s: Seite): boolean => {
  if (!['same-origin', undefined].includes(anfrage.headers['sec-fetch-site'] as string | undefined)) return false;
  const herkunft = anfrage.headers.origin;
  if (!herkunft) return true;
  if (herkunft === new URL(s.adresse).origin) return true;
  // Sonst nur beim Ausprobieren auf dem eigenen Rechner. Der Host-Kopf allein beweist nichts: Jeder kann eine eigene Domain auf diesen Server zeigen lassen.
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(herkunft) && new URL(herkunft).host === anfrage.headers.host;
};

export function webserver(o: { ordner: string; seite: Seite; fertig: boolean; post?: { adresse: string; post: Post } | undefined; jetzt?: () => number }): Server {
  const mit = o.post && { post: o.post.post, postfach: o.post.adresse, name: o.seite.name, ...(o.jetzt ? { jetzt: o.jetzt } : {}) };
  const bewerbungen = mit && new Bewerbungen(mit);
  const kritiken = mit && { kritik: new Kritik({ ...mit, art: 'kritik' }), vorschlag: new Kritik({ ...mit, art: 'vorschlag' }) };
  if (mit) setInterval(() => { bewerbungen?.aufraeumen(); kritiken?.kritik.aufraeumen(); kritiken?.vorschlag.aufraeumen(); }, 60_000).unref();

  // Alle Dateien einmal beim Start lesen. Eine Anfrage kann danach nur noch bekannte Namen
  // nachschlagen und nie auf die Festplatte greifen.
  const dateien = new Map<string, Buffer>(readdirSync(o.ordner, { recursive: true, withFileTypes: true }).filter((d) => d.isFile()).map((d) => {
    const datei = join(d.parentPath, d.name);
    return [`/${relative(o.ordner, datei).split(sep).join('/')}`, readFileSync(datei)];
  }));

  const jetzt = o.jetzt ?? Date.now;
  let gezaehlt = new Map<string, number>();
  let seit = jetzt();
  setInterval(() => { if (jetzt() - seit >= ANFRAGEN.je - 60_000) { gezaehlt = new Map(); seit = jetzt(); } }, 60_000).unref(); // IP-Adressen auch ohne neue Anfragen vergessen
  const zuViele = (wer: string): boolean => {
    if (jetzt() - seit >= ANFRAGEN.je || gezaehlt.size >= ANFRAGEN.merken) { gezaehlt = new Map(); seit = jetzt(); }
    const n = (gezaehlt.get(wer) ?? 0) + 1;
    gezaehlt.set(wer, n);
    return n > ANFRAGEN.formular;
  };

  // Knappe Fristen, damit langsame oder hängende Verbindungen den Server nicht blockieren.
  const server = createServer({ headersTimeout: 10_000, requestTimeout: 20_000, keepAliveTimeout: 5_000, connectionsCheckingInterval: 5_000, maxHeaderSize: 16_384 }, (anfrage, antwort) => {
    const sende = (status: number, inhalt: string | Buffer, kopf: Record<string, string>): void => { antwort.writeHead(status, { ...IMMER, ...kopf }).end(anfrage.method === 'HEAD' ? undefined : inhalt); };
    const formular = (status: number, html: string): void => sende(status, html, { 'content-type': TYP['.html']!, 'cache-control': 'no-store' });
    const text = (status: number, t: string): void => sende(status, t, { 'content-type': 'text/plain; charset=utf-8', ...(status === 413 ? { connection: 'close' } : {}) });

    (async () => {
      let pfad: string;
      try { pfad = decodeURIComponent((anfrage.url ?? '/').split('?')[0]!); } catch { return text(400, 'Ungültige Adresse'); }
      if (!pfad.startsWith('/')) return text(400, 'Ungültige Adresse'); // „GET http://fremd.test/“ würde sonst unten zur Weiterleitung dorthin

      // Das Ziel steht in der Konfiguration, damit niemand über den Host-Kopf umleiten kann.
      if (anfrage.headers['x-forwarded-proto'] === 'http') {
        return sende(308, '', { location: new URL(encodeURI(pfad).replace(/^\/+/, '/'), o.seite.adresse).href });
      }

      const art: Art | undefined = pfad === '/kritik' ? 'kritik' : pfad === '/vorschlag' ? 'vorschlag' : undefined;
      if (pfad === '/bewerbung' || art) {
        const b = (status: number, a?: Ansicht): void => formular(status, bewerbungsseite(o.seite, o.fertig, a));
        const k = (status: number, a?: KritikAnsicht): void => formular(status, kritikseite(o.seite, o.fertig, art ?? 'kritik', a));
        if (!bewerbungen || !kritiken) return art ? k(503) : b(503);
        if (anfrage.method === 'GET' || anfrage.method === 'HEAD') return art ? k(200, kritiken[art].neu()) : b(200, { schritt: 'adresse' });
        if (anfrage.method !== 'POST') return text(405, 'Nicht erlaubt');
        if (!vonHier(anfrage, o.seite) || !anfrage.headers['content-type']?.startsWith('application/x-www-form-urlencoded')) return text(403, 'Bitte das Formular auf der Webseite benutzen.');
        const wer = anschluss(anfrage);
        if (zuViele(wer)) return text(429, 'Zu viele Versuche. Bitte warten Sie eine Viertelstunde.');
        const roh = await rumpf(anfrage, HOECHSTENS);
        if (roh === undefined) return text(413, 'Der Text ist zu lang.');
        const daten = new URLSearchParams(roh);
        const feld = (n: string): string => daten.get(n) ?? '';
        if (feld('kommentar')) return art ? k(200, { schritt: 'fertig' }) : b(200, { schritt: 'fertig' }); // unsichtbares Feld, füllen nur Programme aus
        const status = (a: Ansicht | KritikAnsicht): number => ('fehler' in a && a.fehler ? 422 : 200);
        if (art) { const a = await kritiken[art].senden(feld, wer); return k(status(a), a); }
        const a = await bewerbungen.bearbeiten(feld, wer);
        return b(status(a), a);
      }

      if (anfrage.method !== 'GET' && anfrage.method !== 'HEAD') return text(405, 'Nicht erlaubt');
      const datei = pfad.endsWith('/') ? `${pfad}index.html` : pfad;
      const inhalt = dateien.get(datei);
      if (!inhalt) return text(404, 'Nicht gefunden');
      sende(200, inhalt, { 'content-type': TYP[extname(datei)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
    })().catch((e: unknown) => {
      console.error('Anfrage fehlgeschlagen:', (e as { code?: string } | null)?.code ?? 'unbekannter Fehler');
      if (!antwort.headersSent) text(500, 'Das hat nicht geklappt. Bitte versuchen Sie es später noch einmal.');
      else antwort.destroy();
    });
  });
  server.maxConnections = 1_000;
  return server;
}
