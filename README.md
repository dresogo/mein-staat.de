<img src="docs/bilder/kopf.svg" width="100%" alt="mein-staat.de: Wir wollen keinen anderen Staat, sondern einen besseren.">

Eine offene Webapp, in der Bürgerinnen, Bürger und Ämter denselben Vorgang bearbeiten: fragen, Termin buchen, beantragen, prüfen, entscheiden, auszahlen.

[Ausprobieren](#ausprobieren) · [Stand](#stand) · [Mitarbeiten](#mitarbeiten) · [Aufbau](#aufbau) · [Sicherheit](#sicherheit) · [Lizenz](#lizenz)

> [!IMPORTANT]
> **Privates Hobbyprojekt, kein Angebot einer Behörde.** Bisher arbeitet keine Kommune damit. Echte Anträge stellst du bei deiner Gemeinde.

| Angemeldet als Bürger | Angemeldet als Kommune |
| --- | --- |
| ![Startseite von Kim Beispiel: oben die Suche nach einem Anliegen, darunter die nächste Aufgabe, einen Termin für den Ausweis zu wählen](webseite/bilder/beispiel-buerger.png) | ![Startseite des Bürgerbüros: Fragen, ein Parkausweis und eine Fundsache warten](webseite/bilder/beispiel-kommune.png) |

## Worum es geht

Die meisten kommen wegen weniger Dinge zum Amt: Auto, Ausweis, Führungszeugnis, Umzug. Oft ist schon unklar, wer zuständig ist und was man mitbringen muss. Hier sollen Auskunft, Fragen, Termine und Anträge an einem Ort liegen, und beide Seiten sehen, wer gerade dran ist.

Die häufigsten Anliegen kommen zuerst. Wo es einen amtlichen Onlinedienst gibt, wird er verlinkt und nicht nachgebaut.

So läuft zum Beispiel ein Zuschuss für einen Verein:

```mermaid
sequenceDiagram
    participant V as Verein
    participant S as Sachbearbeitung
    participant L as Leitung
    participant K as Kämmerei
    V->>S: Antrag mit Unterlagen
    S-->>V: Rückfrage, wenn etwas fehlt
    V-->>S: Antwort
    S->>L: Vorschlag zur Entscheidung
    L->>V: Bescheid (hier: bewilligt)
    L->>K: Freigabe der Zahlung
    K->>V: Auszahlung
    V->>S: Nachweis über die Ausgaben
    S->>V: Abschluss
```

## Stand

Seit dem 1. Januar 2027 ist die Webseite online: [mein-staat.de.dresogo.de](https://mein-staat.de.dresogo.de). Die Beispielkonten lassen sich dort ausprobieren. Die Formulare für Bewerbung, Kritik und Vorschläge sind noch nicht in Betrieb.

| In den Beispielkonten fertig | Was es gibt |
| --- | --- |
| Wegweiser | Auskunft zu 25 Anliegen, mit Suche und Themen |
| Fragen | Nachrichten zwischen Bürgern und Amt, in beide Richtungen |
| Termine | buchen und verwalten, Videogespräch nur nachgestellt |
| Mängel melden | jede Meldung geht an das zuständige von vier Fachämtern |
| Anträge | Bewohnerparkausweis, Sperrmüll, Hundesteuer und Urkunden, vom Antrag bis zum Bescheid |
| Fundsachen | Fund melden, Liste ansehen, Verlorenes zurückholen |
| Befragungen | mitmachen, Ergebnis lesen, als Stadt eine starten |
| Vereinszuschuss | vom Antrag bis zum Nachweis |
| Eigene Ansichten | Privatperson oder Verein, dazu zwölf Beschäftigte der Kommune |

Dieselben Abläufe gibt es auch [als Webapp mit Anmeldung, Server und Datenbank](#webapp-mit-datenbank). Sie läuft bisher nur auf dem eigenen Rechner und nur mit erfundenen Daten.

| In der Webapp dazu | Was es gibt |
| --- | --- |
| Konto | Passwort ändern, bekannte Geräte, Warnung bei einer Anmeldung von einem neuen Gerät |
| Dateianhänge | echte Dateien bis 10 MB, geprüft nach Inhalt und, wo vorhanden, mit dem Virenscanner des Rechners |
| Sicherungen | täglich, verschlüsselt und jedes Mal mit Probe, dazu ein Protokoll außerhalb der Datenbank |
| BundID, Zahlungen, Videogespräche | Anbindung fertig, aber [nur mit nachgestellten Gegenstellen ausprobiert](#echte-anbieter-anschließen) |

**Fehlt noch, bevor echte Anträge hineindürfen:** Verträge und Zugänge für BundID, Bezahldienst und OpenTalk, ein zertifiziertes Rechenzentrum und eine Prüfung durch eine unabhängige Firma.

**Geplant:** weitere Anträge und interne Abläufe der Ämter.

Die Beispielkonten laufen im Browser und verschicken nichts. Ausweis und Zahlungen sind nachgestellt. Personen, Vorgänge, Suchzahlen, Gebühren und Förderregeln darin sind erfunden. Die Auskünfte im Wegweiser haben den Stand 31. Dezember 2026.

## Ausprobieren

Gebraucht wird [Node.js](https://nodejs.org/) ab Version 22.24, 24.24 oder 26.15. Ältere haben bekannte Lücken.

```sh
git clone https://github.com/dresogo/mein-staat.de.git
cd mein-staat.de
npm ci
npm run ansehen
```

Danach laufen auf deinem Rechner:

- die Startseite: http://localhost:8080
- das Beispielkonto für Bürger: http://localhost:8080/beispiel-buerger.html
- das Beispielkonto für die Kommune: http://localhost:8080/beispiel-kommune.html

Stell als Kim Beispiel eine Frage und beantworte sie danach als Musterstadt. Beide Konten teilen sich den Stand im selben Browser.

### Webapp mit Datenbank

#### Windows

1. [Code als ZIP herunterladen](https://github.com/dresogo/mein-staat.de/archive/refs/heads/main.zip).
2. ZIP-Datei mit der rechten Maustaste anklicken und „Alle extrahieren“ wählen.
3. Im entpackten Ordner `webapp-starten.cmd` doppelklicken. Der Ordner mit dieser Datei kann eine Ebene tiefer liegen.

Beim ersten Mal lädt die Datei Node.js und PostgreSQL herunter und vergleicht beide mit ihrer Prüfsumme. Das sind rund 430 MB und dauert ein paar Minuten, später geht es in Sekunden. Danach öffnen sich die Webapp im Browser und die Zugänge im Editor. Zum Beenden schließt du das schwarze Fenster.

- Meldet Windows „Der Computer wurde durch Windows geschützt“, klick auf „Weitere Informationen“ und „Trotzdem ausführen“. Die Datei ist nicht signiert, deshalb warnt Windows.
- Gebraucht wird Windows 10 oder 11. In Windows wird nichts installiert, Administratorrechte sind nicht nötig.
- Programme und Daten liegen in `%LOCALAPPDATA%\mein-staat`. Löschst du dort den Ordner `daten`, beginnt die Webapp von vorn. Löschst du den ganzen Ordner, ist alles wieder weg.

#### Mac und Linux

Zusätzlich gebraucht wird [PostgreSQL](https://www.postgresql.org/download/) ab Version 15, auf dem Mac etwa mit `brew install postgresql@18`, unter Ubuntu mit `sudo apt install postgresql`. Einrichten musst du darin nichts.

```sh
npm run webapp
```

Beim ersten Start entsteht im Ordner `daten/` eine eigene Datenbank mit erfundenen Vorgängen. Danach läuft die Webapp unter http://localhost:8090. Von vorn beginnst du, wenn du die Webapp mit Strg+C beendest und den Ordner `daten/` löschst.

#### Anmelden

Datenbank und Webapp sind nur von deinem Rechner aus erreichbar.

- **Zugänge:** Benutzernamen und Passwörter stehen in `zugaenge.txt` im Ordner mit den Daten. Sie werden bei jeder neuen Datenbank ausgewürfelt.
- **Als Amt anmelden:** Nach dem Passwort fragt die Seite nach einem Code. Er erscheint im Terminal, unter Windows im schwarzen Fenster.
- **Mit der BundID:** Der Knopf auf der Anmeldeseite führt zu einer nachgestellten BundID auf deinem Rechner. Dort wählst du eine erfundene Person.
- **Beide Seiten gleichzeitig:** Öffne für das zweite Konto ein privates Fenster oder einen anderen Browser.

#### Sicherungen

Im Ordner mit den Daten (unter Windows `%LOCALAPPDATA%\mein-staat\daten`, sonst `daten/`) entsteht beim Start und danach jeden Tag eine verschlüsselte Sicherung. Jede wird zur Probe eingespielt. Aufgehoben werden sieben tägliche, vier wöchentliche und zwölf monatliche.

- **Schlüssel wegbringen:** Verschieb `sicherung-schluessel.txt` auf einen USB-Stick. Ohne diese Datei lässt sich keine Sicherung öffnen, auch nicht von dir.
- **Zurückholen:** Beende die Webapp und doppelklick unter Windows `webapp-wiederherstellen.cmd`, sonst `npm run webapp-wiederherstellen`. Die ersetzte Datenbank bleibt als `mein_staat_alt_…` erhalten.
- **Startet die Datenbank gar nicht mehr:** Lösch im Ordner mit den Daten nur den Ordner `datenbank` und hol danach eine Sicherung zurück.
- **Zweiter Ort:** Leg eine Kopie von [einstellungen.beispiel.json](betrieb/einstellungen.beispiel.json) als `einstellungen.json` in den Ordner mit den Daten. Lösch darin `bundid`, `zahlung` und `video` und trag die Ordner für Sicherungen und Protokoll ein, am besten auf einer anderen Festplatte.

#### Echte Anbieter anschließen

Ohne Einstellungen startet die Webapp eine nachgestellte BundID, einen nachgestellten Bezahldienst und einen nachgestellten Videodienst auf deinem Rechner. Dort fließt kein Geld, und niemand fragt nach Ausweis, PIN oder Kontodaten. Mit den echten Anbietern wurde noch nichts ausprobiert.

| Dienst | Anbindung | Was eine Kommune dafür braucht |
| --- | --- | --- |
| BundID | SAML 2.0 nach den Vorgaben der BundID | Anmeldung im Verwaltungsportal der BundID. Dort wird die Datei unter `/bundid/metadaten` hochgeladen. |
| Zahlungen | Standard XBezahldienste 1.2 | Vertrag mit einem Bezahldienst, der ihn anbietet |
| Videogespräche | OpenTalk ab Version 26 | eigenen oder gemieteten OpenTalk-Server mit einem Dienstkonto |

Die Zugänge stehen in `einstellungen.json`, nie im Repository. Jeder Dienst lässt sich einzeln eintragen, die übrigen bleiben nachgestellt.

## Mitarbeiten

**Ohne Bewerbung** kannst du [Fehler und Ideen melden](https://github.com/dresogo/mein-staat.de/issues) oder einen Pull Request öffnen. Sprich größere Änderungen vorher in einem Issue ab.

Sobald die Formulare der Webseite in Betrieb sind, geht Kritik am Projekt dort auch ohne GitHub und ohne Namen. Vorschläge an den Staat haben ein eigenes Formular. Sie werden gesammelt, gehen zurzeit aber an keine Behörde.

**Fürs feste Team** kannst du dich über den Knopf „Jetzt bewerben“ auf der Webseite bewerben, sobald das Formular in Betrieb ist. Du bestätigst deine E-Mail-Adresse mit einem Code und schreibst dann, warum du mitmachen möchtest. Bis dahin reicht eine E-Mail an mein-staat.de@dresogo.de. Die Mitarbeit ist ehrenamtlich. Gesucht wird Hilfe bei:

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
- Vor dem Pull Request `npm test` und `npm run angriffstest` ausführen, bei Änderungen an der Oberfläche auch `npm run klicktest` und `npm run webapp-klicktest`.

## Aufbau

| Ort | Inhalt |
| --- | --- |
| `beispiel/` | die beiden Beispielkonten |
| `webapp/` | Anmeldung, Server und Datenbank. Die Abläufe selbst kommen aus `beispiel/src/`. |
| `webseite/` | Startseite, Impressum, Datenschutz und die Texte der Formulare |
| `server.ts`, `post.ts` | Webserver und E-Mail-Versand |
| `bewerbung.ts`, `kritik.ts` | Ablauf und Grenzen der Formulare für Bewerbung, Kritik und Vorschläge an den Staat |
| `seite.config.ts` | Adresse, Betreiber, Hoster und Löschfristen |
| `laufzeit.ts` | welche Versionen von Node.js sicher genug sind |
| `betrieb/` | Vorlagen für einen eigenen Server |
| `test/` | Prüfungen, darunter `test/angriffe.ts` mit nachgestellten Angriffen |

<details>
<summary>Wo die Regeln der Beispielkonten stehen</summary>

| Datei in `beispiel/src/` | Regelt |
| --- | --- |
| `konten.ts` | wer was sieht |
| `ablauf.ts` | was jeder Klick und jedes Formular bewirkt, im Beispiel und in der Webapp |
| `wegweiser.ts` | Anliegen, Suche, erlaubte Links |
| `anfrage.ts` | Fragen und Nachrichten |
| `termine.ts` | freie Termine |
| `mangel.ts` | Mängel, aufgebaut wie Open311 und Klarschiff |
| `leistung.ts` | Parkausweis, Sperrmüll, Hundesteuer, Urkunden und Fundsachen |
| `befragung.ts` | Befragungen, Stimmen und Ergebnisse |
| `ausweis.ts` | nachgestellter Online-Ausweis |
| `zuschuss.ts` | Vereinszuschuss |

</details>

<details>
<summary>Wie die Webapp aufgebaut ist</summary>

| Datei in `webapp/` | Aufgabe |
| --- | --- |
| `start.ts`, `postgres.ts` | startet die Datenbank und danach den Server |
| `server.ts` | prüft Herkunft, Anmeldung und Form jeder Eingabe |
| `anmeldung.ts` | Passwörter, Codes, Sitzungen und Sperre nach Fehlversuchen |
| `vorgaenge.ts` | lädt nur, was das Konto sehen darf, und speichert Änderungen |
| `anhaenge.ts`, `dateipruefung.ts`, `virenpruefung.ts` | prüft Dateien und gibt sie nur an Beteiligte heraus |
| `bundid.ts` | Anmeldung und Nachweis über die BundID |
| `zahlung.ts` | fragt beim Bezahldienst nach, ob wirklich bezahlt ist |
| `video.ts` | legt für jedes Gespräch einen Raum an und löscht ihn danach |
| `testdienste.ts` | stellt diese drei Dienste auf dem eigenen Rechner nach |
| `sicherung.ts`, `wiederherstellen.ts` | Sicherungen anlegen, erproben und zurückholen |
| `protokoll.ts` | Protokoll außerhalb der Datenbank, das Änderungen bemerkt |
| `einstellungen.ts` | liest `einstellungen.json` und lehnt Unbekanntes ab |
| `datenbank/` | Tabellen und Rechte. Die Datenbank prüft jeden Zugriff noch einmal selbst. |
| `browser.ts` | zeigt an, was der Server schickt |
| `beispieldaten.ts` | erfundene Personen und Vorgänge für den ersten Start |

</details>

<details>
<summary>Alle Befehle</summary>

| Befehl | Was passiert |
| --- | --- |
| `npm run ansehen` | baut die Seite und zeigt sie lokal an. E-Mails erscheinen im Terminal, statt verschickt zu werden. |
| `npm run bauen` | baut die Seite nach `dist/`, auch wenn Angaben fehlen |
| `npm run veroeffentlichen` | baut nur, wenn alle Angaben in `seite.config.ts` stehen |
| `npm start` | startet den Webserver mit echtem E-Mail-Versand |
| `npm run webapp` | startet die Webapp mit Datenbank auf dem eigenen Rechner |
| `npm run webapp-wiederherstellen` | holt eine Sicherung der Webapp zurück |
| `npm test` | prüft Typen, Links, die Regeln der Beispielkonten, die Bewerbung und die Webapp (dieser Teil braucht PostgreSQL) |
| `npm run angriffstest` | probiert bekannte Angriffe auf dem eigenen Rechner aus |
| `npm run klicktest` | prüft die Seite im Browser, auch auf Barrierefreiheit (braucht Playwright) |
| `npm run webapp-klicktest` | dasselbe für die Webapp (braucht Playwright und PostgreSQL) |

</details>

Wie die Seite auf den Server kommt, steht in der [Anleitung für Hetzner](docs/veroeffentlichen.md).

## Sicherheit

Bitte melde Sicherheitslücken nicht als öffentliches Issue, sondern so, wie es in [SECURITY.md](SECURITY.md) steht. Dort stehen auch die Regeln für neuen Code.

Bei jedem Pull Request und einmal am Tag prüft GitHub den Code. Dabei laufen die Tests, die nachgestellten Angriffe und ein Abgleich der Paketsignaturen.

## Gestaltung

Die Seite nutzt [KERN](https://www.designsystem.gov.de/), den offenen Standard für die deutsche Verwaltung. Die [Kopfzeile](https://www.designsystem.gov.de/komponenten/kopfzeile) mit Flagge und „Offizielle Website“ ist Bund, Ländern und Kommunen vorbehalten und steht nicht unter einer offenen Lizenz. Sie und alle anderen Teile der [Digitalen Dachmarke](https://dachmarke.gov.de/) dürfen hier nicht eingebaut werden. Ein Test achtet auf die Kopfzeile.

## Lizenz

Der eigene Code steht unter [AGPL-3.0](LICENSE). Wer ihn verändert und als Dienst anbietet, muss seine Änderungen offenlegen. [KERN](https://www.npmjs.com/package/@kern-ux/native) wird unverändert eingebunden und steht unter der [EUPL-1.2](webseite/kern/KERN-LICENSE.md), die Schrift Fira Sans unter der [SIL Open Font License 1.1](webseite/kern/FiraSans-LICENSE.txt).
