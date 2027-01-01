// Alle Angaben, die sich je nach Betrieb ändern, stehen nur hier.
// Leere Felder erscheinen auf der Seite als „fehlt noch“. Solange etwas fehlt,
// bricht „npm run veroeffentlichen“ ab. Nur die Anschrift darf vorerst leer bleiben, Suchmaschinen sind dann gesperrt.

export type Seite = {
  name: string;
  adresse: string;
  code: string;
  stand: string;
  betreiber: { name: string; strasse: string; ort: string; email: string };
  hoster: { name: string; anschrift: string; standort: string; protokolleGeloeschtNach: string };
  bewerbung: { postfach: string; geloeschtNach: string };
};

export const seite: Seite = {
  name: 'mein-staat.de',
  adresse: 'https://mein-staat.de.dresogo.de',
  code: 'https://github.com/dresogo/mein-staat.de',
  stand: '1. Januar 2027',
  betreiber: {
    name: 'Sebastian Demharter',
    strasse: '', // fehlt noch, die Seite zeigt so lange einen Platzhalter
    ort: '', // fehlt noch
    email: 'mein-staat.de@dresogo.de',
  },
  hoster: {
    name: 'Hetzner Online GmbH',
    anschrift: 'Industriestr. 25, 91710 Gunzenhausen',
    standort: 'Nürnberg', // gilt für Webhosting, bei eigenen Servern in der Hetzner Console nachsehen
    protokolleGeloeschtNach: '30 Tagen', // muss zur Einstellung unter „Bereinigungsregeln“ in der konsoleH passen
  },
  bewerbung: {
    postfach: 'mein-staat.de@dresogo.de', // Verschickt die Codes und bekommt die Bewerbungen. Das Passwort steht nur auf dem Server.
    geloeschtNach: '3 Monaten', // Frist nach einer Absage
  },
};
