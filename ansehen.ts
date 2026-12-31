// Zeigt die Seite unter http://localhost:8080 an, nur für den eigenen Rechner.
// E-Mails werden nicht verschickt, sondern hier im Terminal ausgegeben.
import { join } from 'node:path';
import { fehlendeAngaben } from './bauen.ts';
import { seite } from './seite.config.ts';
import { webserver } from './server.ts';

const port = Number(process.env['PORT'] ?? 8080);
const post = async (n: object): Promise<void> => console.log('E-Mail (nicht verschickt):', JSON.stringify(n));
webserver({ ordner: join(import.meta.dirname, 'dist'), seite, fertig: fehlendeAngaben(seite).length === 0, post: { adresse: 'postfach@beispiel.test', post } })
  .listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
