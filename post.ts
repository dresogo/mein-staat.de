// Verschickt E-Mails über das eigene Postfach. Das Passwort steht nur in den
// Umgebungsvariablen des Servers, nie im Code.
import { createTransport } from 'nodemailer';
import type { Post } from './bewerbung.ts';

export function postfach(name: string, adresse: string, umgebung: NodeJS.ProcessEnv = process.env): { adresse: string; post: Post } | undefined {
  const passwort = umgebung['MAIL_PASSWORT'];
  if (!adresse || !passwort) return undefined;
  const versand = createTransport({
    host: umgebung['MAIL_SERVER'] ?? 'mail.your-server.de', port: Number(umgebung['MAIL_PORT'] ?? 587), requireTLS: true,
    auth: { user: adresse, pass: passwort },
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
  });
  return {
    adresse,
    post: async (n) => {
      await versand.sendMail({
        from: { name, address: adresse }, to: { name: '', address: n.an }, ...(n.antwortAn ? { replyTo: { name: '', address: n.antwortAn } } : {}),
        subject: n.betreff, text: n.text, headers: { 'Auto-Submitted': 'auto-generated' }, disableFileAccess: true, disableUrlAccess: true,
      });
    },
  };
}
