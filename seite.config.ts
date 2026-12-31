// Alle Angaben, die sich je nach Betrieb ändern, stehen nur hier.
// Leere Felder erscheinen auf der Seite als „fehlt noch“. Solange etwas fehlt,
// bricht „npm run veroeffentlichen“ ab.

export type Seite = {
  name: string;
  adresse: string;
  code: string;
  stand: string;
  betreiber: { name: string; strasse: string; ort: string; email: string };
  hoster: { name: string; anschrift: string; standort: string; protokolleGeloeschtNach: string };
  bewerbung: { email: string; geloeschtNach: string };
};

export const seite: Seite = {
  name: 'mein-staat.de',
  adresse: 'https://mein-staat-de.dresogo.de',
  code: 'https://github.com/dresogo/mein-staat.de',
  stand: '31. Dezember 2026',
  betreiber: {
    name: '',
    strasse: '',
    ort: '',
    email: '',
  },
  hoster: {
    name: 'Hetzner Online GmbH',
    anschrift: 'Industriestr. 25, 91710 Gunzenhausen',
    standort: '', // Webhosting läuft laut Hetzner in Nürnberg, bei eigenen Servern in der Hetzner Console nachsehen
    protokolleGeloeschtNach: '', // zum Beispiel „7 Tagen“, muss zur Einstellung bei Hetzner passen
  },
  bewerbung: {
    email: '', // eigene Adresse nur für Bewerbungen, sie steht öffentlich auf der Seite
    geloeschtNach: '3 Monaten', // Frist nach einer Absage
  },
};
