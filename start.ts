// Startet den Webserver. dist/ muss vorher gebaut sein.
import { join } from 'node:path';
import { fehlendeAngaben } from './bauen.ts';
import { zuAlt } from './laufzeit.ts';
import { postfach } from './post.ts';
import { seite } from './seite.config.ts';
import { webserver } from './server.ts';

const alt = zuAlt(process.version);
if (alt) { console.error(`Nicht gestartet. ${alt}`); process.exit(1); }

const post = postfach(seite.name, seite.bewerbung.postfach);
delete process.env['MAIL_PASSWORT']; // danach steht es in keinem Fehlerbericht und keinem Unterprogramm
if (!post) console.log('Bewerbungen sind aus: MAIL_PASSWORT fehlt.');
const port = process.env['PORT'];
webserver({ ordner: join(import.meta.dirname, 'dist'), seite, fertig: fehlendeAngaben(seite).length === 0, post })
  .listen({ port: port ? Number(port) : 0, ...(process.env['HOST'] ? { host: process.env['HOST'] } : {}) }, () => console.log('Der Webserver läuft.'));
