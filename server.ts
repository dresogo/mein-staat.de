// Liefert dist/ aus und nimmt Bewerbungen unter /bewerbung entgegen.
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { Bewerbungen, type Post } from './bewerbung.ts';
import type { Seite } from './seite.config.ts';
import { bewerbungsseite } from './webseite/bewerbung.ts';

const TYP: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };
const IMMER = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin' };
const CSP = "default-src 'none'; img-src 'self' data:; font-src 'self'; base-uri 'none'; frame-ancestors 'none'; ";
const HOECHSTENS = 40_000; // Bytes je Anfrage

async function lies(anfrage: IncomingMessage): Promise<URLSearchParams | undefined> {
  const teile: Buffer[] = [];
  let laenge = 0;
  for await (const t of anfrage as AsyncIterable<Buffer>) {
    if ((laenge += t.length) > HOECHSTENS) return undefined;
    teile.push(t);
  }
  return new URLSearchParams(Buffer.concat(teile).toString('utf8'));
}

// Hinter einem Proxy auf demselben Rechner steht die echte Adresse am Ende von X-Forwarded-For.
// Alles davor kann der Absender selbst hineinschreiben.
export function anschluss(anfrage: IncomingMessage): string {
  const direkt = anfrage.socket.remoteAddress;
  if (direkt && !/^(::1|(::ffff:)?127\.)/.test(direkt)) return direkt;
  return String(anfrage.headers['x-forwarded-for'] ?? '').split(',').at(-1)?.trim() || (direkt ?? 'unbekannt');
}

const vonHier = (anfrage: IncomingMessage, s: Seite): boolean => {
  const herkunft = anfrage.headers.origin;
  if (!herkunft) return true;
  return herkunft === new URL(s.adresse).origin || (URL.canParse(herkunft) && new URL(herkunft).host === anfrage.headers.host);
};

export function webserver(o: { ordner: string; seite: Seite; fertig: boolean; post?: { adresse: string; post: Post } | undefined; jetzt?: () => number }): Server {
  const bewerbungen = o.post && new Bewerbungen({ post: o.post.post, postfach: o.post.adresse, name: o.seite.name, ...(o.jetzt ? { jetzt: o.jetzt } : {}) });
  if (bewerbungen) setInterval(() => bewerbungen.aufraeumen(), 60_000).unref();

  return createServer((anfrage, antwort) => {
    const sende = (status: number, inhalt: string | Buffer, kopf: Record<string, string>): void => { antwort.writeHead(status, { ...IMMER, ...kopf }).end(anfrage.method === 'HEAD' ? undefined : inhalt); };
    const formular = (status: number, ansicht?: Parameters<typeof bewerbungsseite>[2]): void => sende(status, bewerbungsseite(o.seite, o.fertig, ansicht), {
      'content-type': TYP['.html']!, 'cache-control': 'no-store', 'content-security-policy': `${CSP}style-src 'self'; form-action 'self'`,
    });
    const text = (status: number, t: string): void => sende(status, t, { 'content-type': 'text/plain; charset=utf-8', ...(status === 413 ? { connection: 'close' } : {}) });

    (async () => {
      let pfad: string;
      try { pfad = decodeURIComponent((anfrage.url ?? '/').split('?')[0]!); } catch { return text(400, 'Ungültige Adresse'); }

      if (pfad === '/bewerbung') {
        if (!bewerbungen) return formular(503);
        if (anfrage.method === 'GET' || anfrage.method === 'HEAD') return formular(200, { schritt: 'adresse' });
        if (anfrage.method !== 'POST') return text(405, 'Nicht erlaubt');
        if (!vonHier(anfrage, o.seite) || !anfrage.headers['content-type']?.startsWith('application/x-www-form-urlencoded')) return text(403, 'Bitte das Formular auf der Webseite benutzen.');
        const daten = await lies(anfrage);
        if (!daten) return text(413, 'Der Text ist zu lang.');
        if (daten.get('kommentar')) return formular(200, { schritt: 'fertig' }); // unsichtbares Feld, füllen nur Programme aus
        const ansicht = await bewerbungen.bearbeiten((n) => daten.get(n) ?? '', anschluss(anfrage));
        return formular('fehler' in ansicht && ansicht.fehler ? 422 : 200, ansicht);
      }

      if (anfrage.method !== 'GET' && anfrage.method !== 'HEAD') return text(405, 'Nicht erlaubt');
      const wurzel = normalize(o.ordner + sep);
      const datei = join(wurzel, pfad.endsWith('/') ? `${pfad}index.html` : pfad);
      if (!datei.startsWith(wurzel) || datei.includes('\0')) return text(404, 'Nicht gefunden');
      let inhalt: Buffer;
      try { inhalt = await readFile(datei); } catch { return text(404, 'Nicht gefunden'); }
      sende(200, inhalt, {
        'content-type': TYP[extname(datei)] ?? 'application/octet-stream', 'cache-control': 'no-cache',
        'content-security-policy': `${CSP}style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; form-action 'self'`,
      });
    })().catch((e: unknown) => {
      console.error('Anfrage fehlgeschlagen:', (e as { code?: string } | null)?.code ?? 'unbekannter Fehler');
      if (!antwort.headersSent) text(500, 'Das hat nicht geklappt. Bitte versuchen Sie es später noch einmal.');
      else antwort.destroy();
    });
  });
}
