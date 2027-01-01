# Sicherheitslücken melden

Bitte melde Sicherheitslücken **nicht als öffentliches Issue**, sondern per E-Mail an mein-staat.de@dresogo.de. Schreib dazu, wo die Lücke ist und wie man sie nachstellt.

- Teste nur auf deinem eigenen Rechner mit `npm run ansehen` oder `npm run webapp`, nicht mit Last oder automatischen Scannern auf der laufenden Seite.
- Lies oder verändere keine Daten anderer Menschen.
- Veröffentliche die Lücke erst, wenn sie behoben ist.

## Regeln für neuen Code

- Der Server prüft bei jedem Zugriff, ob dieses Konto diesen Vorgang sehen oder ändern darf. Was die Oberfläche ausblendet, zählt nicht als Schutz.
- Neue Tabellen bekommen eigene Zugriffsregeln (Row Level Security). Die Datenbank gibt ohne passende Regel nichts heraus, auch wenn im Code eine Bedingung fehlt.
- In die Webapp kommen nur erfundene Daten, bis eine unabhängige Firma sie geprüft hat.
- Fremder Text kommt nur über `html` und `setze` aus `beispiel/src/html.ts` in die Seite.
- Datenbankabfragen nur mit Platzhaltern, nie aus Text zusammengesetzt.
- Der Server ruft keine Adressen auf, die jemand eingegeben hat. Angeschlossene Dienste stehen in den Einstellungen und werden nur über `webapp/holen.ts` aufgerufen.
- Was ein Browser von BundID, Bezahldienst oder Videodienst mitbringt, zählt erst, wenn die Unterschrift stimmt oder der Server selbst nachgefragt hat.
- Angeschlossene Dienste erfahren nur, was sie brauchen. Der Bezahldienst bekommt Betrag und Aktenzeichen, der Videodienst nichts über den Vorgang.
- Anhänge werden nach Inhalt geprüft, auf Schadcode untersucht, unter eigenem Namen abgelegt und nur zum Herunterladen angeboten.
- Keine Passwörter, Codes, Nachrichten oder Adressen in Protokolle schreiben.
- Jede geschlossene Lücke bekommt einen Test, der ohne die Korrektur scheitert.
- Die Startdatei für Windows lädt nur feste Versionen und vergleicht sie mit der Prüfsumme. Nach einem Sicherheitsupdate von Node.js oder PostgreSQL beides in `betrieb/windows.ps1` ändern.

[Danach richtet sich der Betrieb](docs/veroeffentlichen.md#absichern).
