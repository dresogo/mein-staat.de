// Zeigt dist/ unter http://localhost:8080 an. Nur für den eigenen Rechner.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const typ: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const port = Number(process.env['PORT'] ?? 8080);

createServer(async (anfrage, antwort) => {
  const pfad = normalize(decodeURIComponent(new URL(anfrage.url ?? '/', 'http://x').pathname));
  const datei = join(import.meta.dirname, 'dist', pfad.endsWith('/') ? `${pfad}index.html` : pfad);
  try {
    const inhalt = await readFile(datei);
    antwort.writeHead(200, { 'content-type': typ[extname(datei)] ?? 'application/octet-stream' }).end(inhalt);
  } catch {
    antwort.writeHead(404).end('Nicht gefunden');
  }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
