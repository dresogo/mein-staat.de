# mein-staat.de

Offene Webapp für Bürgerinnen, Bürger und Ämter: Anträge stellen, bearbeiten und entscheiden, alles im selben Vorgang.

**Privates Hobbyprojekt, kein Angebot einer Behörde.** Bisher gibt es eine Webseite und eine klickbare Demo mit erfundenen Daten. Anmeldung, Server und Datenbank fehlen noch.

## Starten

Gebraucht wird Node.js ab Version 22.18.

```
npm install
npm run ansehen
```

Danach läuft die Seite unter http://localhost:8080.

| Befehl | Was passiert |
| --- | --- |
| `npm run bauen` | baut die Seite nach `dist/`, auch wenn Angaben fehlen |
| `npm run veroeffentlichen` | baut nur, wenn Impressum und Datenschutz vollständig sind |
| `npm test` | prüft Typen, Links und die Regeln der Demo |
| `npm run klicktest` | prüft die Seite im Browser, auch auf Barrierefreiheit (braucht Playwright) |

## Aufbau

- `seite.config.ts`: Adresse, Betreiber und Hoster. Nur hier ändern.
- `webseite/`: Startseite, Impressum, Datenschutz
- `demo/`: klickbare Demo zum Vereinszuschuss

## Veröffentlichen bei Hetzner

Diese Schritte gelten für Webhosting mit der Verwaltung konsoleH. Bei einem eigenen Cloud-Server oder einer reinen Domain läuft es anders.

1. **Subdomain anlegen:** In der konsoleH die Domain auswählen, links auf `Subdomains`, Name `mein-staat-de` und als Zielverzeichnis zum Beispiel `mein-staat` eintragen. Das Verzeichnis entsteht unter `public_html`. Bis die Subdomain erreichbar ist, können 24 Stunden vergehen. ([Anleitung](https://docs.hetzner.com/de/managed/domain-and-dns/subdomain/))
2. **HTTPS einschalten:** Unter `SSL/HTTPS` bei der Subdomain ein kostenloses Zertifikat installieren. ([Anleitung](https://docs.hetzner.com/de/managed/ssl/ssl-guide/))
3. **Löschfrist für Protokolle setzen:** Hetzner speichert anonymisierte Zugriffsprotokolle beim Webhosting ohne Einstellung unbegrenzt, nicht anonymisierte löscht es nach sieben Tagen. Eine Frist lässt sich über die [Bereinigungsregeln](https://docs.hetzner.com/de/managed/administration-on-konsoleh/storage-cleanup) festlegen.
4. **Vertrag zur Auftragsverarbeitung abschließen:** Das geht online im [Kundenaccount](https://accounts.hetzner.com/account/dpa).
5. **Angaben eintragen:** In `seite.config.ts` Betreiber, Serverstandort und Löschfrist ausfüllen. Webhosting betreibt Hetzner [laut eigener Angabe](https://docs.hetzner.com/de/general/company-and-policy/data-protection-at-hetzner/) in Nürnberg.
6. **Bauen und hochladen:** `npm run veroeffentlichen` ausführen und den Inhalt von `dist/` per SFTP in das Zielverzeichnis laden. Ein Node-Server ist nicht nötig, es sind reine Dateien.

## Gestaltung

Die Seite nutzt [KERN](https://www.designsystem.gov.de/), den offenen Standard für die deutsche Verwaltung. Die [Kopfzeile](https://www.designsystem.gov.de/komponenten/kopfzeile) mit Flagge und „Offizielle Website“ ist Bund, Ländern und Kommunen vorbehalten und steht nicht unter einer offenen Lizenz. Sie darf hier nicht eingebaut werden, ein Test achtet darauf.

## Lizenz

Der eigene Code steht unter [AGPL-3.0](LICENSE). KERN steht unter der EUPL-1.2, die Schrift Fira Sans unter der SIL Open Font License 1.1.
