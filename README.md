# mein-staat.de

Eine offene Webapp, in der Bürgerinnen, Bürger und Ämter denselben Antrag bearbeiten: stellen, prüfen, nachfragen, entscheiden, auszahlen.

**Privates Hobbyprojekt, kein Angebot einer Behörde.** Bisher arbeitet keine Kommune damit.

| Angemeldet als Bürger | Angemeldet als Kommune |
| --- | --- |
| ![Angemeldet als Bürger: Übersicht mit offenen Aufgaben und Vorgängen](webseite/bilder/beispiel-buerger.png) | ![Angemeldet als Kommune: Fragen, die im Bürgerbüro auf eine Antwort warten](webseite/bilder/beispiel-kommune.png) |

## Worum es geht

Die meisten kommen wegen weniger Dinge zum Amt: Auto, Ausweis, Führungszeugnis, Umzug. Oft ist schon unklar, wer zuständig ist und was man mitbringen muss. Hier sollen Auskunft, Fragen, Termine und Anträge an einem Ort liegen, und beide Seiten sehen, wer gerade dran ist.

Die häufigsten Anliegen kommen zuerst. Wo es einen amtlichen Onlinedienst gibt, wird er verlinkt und nicht nachgebaut. Danach folgen Mängelmeldungen, der Bewohnerparkausweis und weitere Anträge, interne Abläufe der Ämter und Videogespräche.

## Stand

- **Fertig:** Webseite mit zwei Beispielkonten, eines für Bürger und eines für die Kommune. Sie zeigen einen Wegweiser für 19 Anliegen nach Themen, getrennte Sichten für Privates, Verein und neun Rollen in der Kommune, Fragen mit Nachrichten in beide Richtungen, Termine, ein nachgestelltes Videogespräch, Mängelmeldungen und den Vereinszuschuss. Es gibt keine echte Anmeldung. Personen, Vorgänge, Suchzahlen und Förderregeln sind erfunden, die Auskünfte im Wegweiser haben den Stand 31. Dezember 2026.
- **Fehlt noch:** Anmeldung, Server und Datenbank. Echte Anträge lassen sich noch nicht bearbeiten.

## Ausprobieren

Gebraucht wird [Node.js](https://nodejs.org/) ab Version 22.24 oder 24.24. Ältere haben bekannte Lücken.

```
git clone https://github.com/dresogo/mein-staat.de.git
cd mein-staat.de
npm ci
npm run ansehen
```

Danach läuft die Seite unter http://localhost:8080, die Beispielkonten unter http://localhost:8080/beispiel-buerger.html und http://localhost:8080/beispiel-kommune.html.

## Mitarbeiten

**Ohne Bewerbung** kannst du [Fehler und Ideen melden](https://github.com/dresogo/mein-staat.de/issues) oder einen Pull Request öffnen. Sprich größere Änderungen vorher in einem Issue ab.

Wer kein GitHub nutzt, schreibt über „Kritik am Projekt“ auf der Webseite, auch ohne Namen.

**Fürs feste Team** kannst du dich über den Knopf „Jetzt bewerben“ auf der Webseite bewerben. Du bestätigst deine E-Mail-Adresse mit einem Code und schreibst dann, warum du mitmachen möchtest. Die Mitarbeit ist ehrenamtlich. Gesucht wird Hilfe bei:

| Rolle | Aufgabe | Zeit pro Woche, geschätzt |
| --- | --- | --- |
| Verwaltung | Abläufe, Begriffe und Vorlagen aus der Praxis prüfen | 1 bis 2 Stunden |
| Sicherheit | Anmeldung, Rechte und Updates prüfen | 1 bis 2 Stunden |
| Entwicklung | einzelne Aufgaben in TypeScript umsetzen, Code gegenlesen | 2 bis 5 Stunden |
| Gestaltung und Texte | Barrierefreiheit, Anleitungen und einfache Sprache | 1 bis 3 Stunden |

Eine Antwort kommt innerhalb von zwei Wochen, auch bei einer Absage. Wenn es passt, folgt eine kleine Probeaufgabe. Nach etwa vier Wochen und zwei übernommenen Beiträgen gehörst du zum Team.

### Regeln für Beiträge

- Nur erfundene Daten verwenden, nie echte Anträge oder Namen.
- Nur Code, Bilder und Texte beisteuern, die du weitergeben darfst. Du behältst dein Urheberrecht und stellst den Beitrag unter die AGPL-3.0.
- Keine Wappen, Bundesadler oder andere Hoheitszeichen und keine Zugangsdaten.
- Bausteine aus Deutschland haben Vorrang, wenn es brauchbare gibt.
- Vor dem Pull Request `npm test` und `npm run angriffstest` ausführen, bei Änderungen an der Oberfläche auch `npm run klicktest`.

## Aufbau

- `beispiel/`: die beiden Beispielkonten. Die Regeln stehen in `beispiel/src/konten.ts` (wer was sieht), `beispiel/src/wegweiser.ts` (Anliegen, Suche, erlaubte Links), `beispiel/src/termine.ts` (freie Termine), `beispiel/src/anfrage.ts` (Fragen), `beispiel/src/mangel.ts` (Mängel, aufgebaut wie Open311 und Klarschiff) und `beispiel/src/zuschuss.ts` (Vereinszuschuss).
- `webseite/`: Startseite, Impressum, Datenschutz
- `bewerbung.ts`, `kritik.ts`: Ablauf und Grenzen der Formulare für Bewerbung, Kritik und Vorschläge an den Staat
- `server.ts`, `post.ts`: Webserver und E-Mail-Versand
- `SECURITY.md`: wie man Sicherheitslücken meldet
- `seite.config.ts`: Adresse, Betreiber, Hoster und Löschfristen
- `laufzeit.ts`: welche Versionen von Node.js sicher genug sind
- `betrieb/`: Vorlagen für einen eigenen Server
- `test/`: Prüfungen, darunter `test/angriffe.ts` mit nachgestellten Angriffen

| Befehl | Was passiert |
| --- | --- |
| `npm run ansehen` | baut die Seite und zeigt sie lokal an. E-Mails erscheinen im Terminal, statt verschickt zu werden. |
| `npm run bauen` | baut die Seite nach `dist/`, auch wenn Angaben fehlen |
| `npm run veroeffentlichen` | baut nur, wenn alle Angaben in `seite.config.ts` stehen |
| `npm start` | startet den Webserver mit echtem E-Mail-Versand |
| `npm test` | prüft Typen, Links, die Regeln der Beispielkonten und die Bewerbung |
| `npm run angriffstest` | probiert bekannte Angriffe auf dem eigenen Rechner aus |
| `npm run klicktest` | prüft die Seite im Browser, auch auf Barrierefreiheit (braucht Playwright) |

Wie die Seite auf den Server kommt, steht in der [Anleitung für Hetzner](docs/veroeffentlichen.md).

## Gestaltung

Die Seite nutzt [KERN](https://www.designsystem.gov.de/), den offenen Standard für die deutsche Verwaltung. Die [Kopfzeile](https://www.designsystem.gov.de/komponenten/kopfzeile) mit Flagge und „Offizielle Website“ ist Bund, Ländern und Kommunen vorbehalten und steht nicht unter einer offenen Lizenz. Sie und alle anderen Teile der [Digitalen Dachmarke](https://dachmarke.gov.de/) dürfen hier nicht eingebaut werden. Ein Test achtet auf die Kopfzeile.

## Lizenz

Der eigene Code steht unter [AGPL-3.0](LICENSE). Wer ihn verändert und als Dienst anbietet, muss seine Änderungen offenlegen. [KERN](https://www.npmjs.com/package/@kern-ux/native) wird unverändert eingebunden und steht unter der [EUPL-1.2](webseite/kern/KERN-LICENSE.md), die Schrift Fira Sans unter der [SIL Open Font License 1.1](webseite/kern/FiraSans-LICENSE.txt).
