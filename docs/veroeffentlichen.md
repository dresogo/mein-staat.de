# Veröffentlichen bei Hetzner

Vollständig läuft die Seite nur mit Node.js, weil die Formulare E-Mails verschicken. Beim Hetzner-Webhosting gibt es Node.js [ab dem Tarif L](https://docs.hetzner.com/de/managed/administration-on-konsoleh/nodejs/). Auf einem eigenen Server mit Node.js ab Version 22.24 oder 24.24 läuft sie auch, dann entfallen die Schritte in der konsoleH.

Der Weg nur mit FTP ist seit dem 1. Januar 2027 in Betrieb. **Der vollständige Weg mit Node.js ist bei Hetzner noch nicht ausprobiert**, die Schritte folgen der Anleitung von Hetzner.

## Nur mit FTP, ohne Formulare

Ohne Node.js laufen Startseite, Beispielkonten, Impressum und Datenschutz. Bewerben geht per E-Mail mit einer Vorlage. An der Stelle von Kritik und Vorschlägen stehen Hinweisseiten mit der E-Mail-Adresse.

1. In der konsoleH Adresse, Postfach, HTTPS und Löschfrist einrichten, siehe unten Schritte 1 bis 4. Für die Adresse reicht hier auch eine Subdomain. Die Frist in `seite.config.ts` (30 Tage) muss zur Einstellung passen.
2. `npm ci` und `npm run ftp` ausführen.
3. Den Inhalt von `ftp/` per SFTP (Port 22) in den Ordner der Adresse unter `public_html` laden, auch die versteckte Datei `.htaccess`. Zugangsdaten stehen in der konsoleH unter [`(S)FTP/SSH`](https://docs.hetzner.com/de/managed/administration-on-konsoleh/access-details/ftp-sftp/). Einfaches FTP überträgt das Passwort unverschlüsselt.

## Vollständig, mit Formularen

1. **Adresse anlegen:** `mein-staat.de.dresogo.de` in der konsoleH als eigene [Domain](https://docs.hetzner.com/de/managed/domain-and-dns/order-domain) anlegen, nicht als Subdomain. Für Subdomains lässt sich Node.js [laut Hetzner](https://docs.hetzner.com/de/managed/domain-and-dns/subdomain/) nicht einschalten.
2. **Postfach anlegen:** `mein-staat.de@dresogo.de` als Postfach anlegen. Bei einer anderen Adresse `bewerbung.postfach` in `seite.config.ts` ändern. Von dort gehen die Codes raus, dort kommen Bewerbungen an. Das Passwort gehört weder ins Repository noch in einen Chat.
3. **HTTPS einschalten:** Unter `SSL/HTTPS` ein kostenloses Zertifikat installieren. ([Anleitung](https://docs.hetzner.com/de/managed/ssl/ssl-guide/))
4. **Löschfrist für Protokolle setzen:** Hetzner speichert anonymisierte Zugriffsprotokolle beim Webhosting ohne Einstellung unbegrenzt, nicht anonymisierte löscht es nach sieben Tagen. Eine Frist lässt sich über die [Bereinigungsregeln](https://docs.hetzner.com/de/managed/administration-on-konsoleh/storage-cleanup) festlegen.
5. **Vertrag zur Auftragsverarbeitung abschließen:** Das geht online im [Kundenaccount](https://accounts.hetzner.com/account/dpa).
6. **Angaben eintragen:** In `seite.config.ts` Betreiber, Serverstandort und Löschfristen ausfüllen. Die Anschrift darf vorerst leer bleiben. Das Impressum ist dann unvollständig und kann abgemahnt werden, die Seite ist so lange für Suchmaschinen gesperrt. Webhosting betreibt Hetzner [laut eigener Angabe](https://docs.hetzner.com/de/general/company-and-policy/data-protection-at-hetzner/) in Nürnberg.
7. **Bauen und hochladen:** `npm ci` und `npm run serverpaket` ausführen. Den Ordner `server/mein-staat` per SFTP ins Home-Verzeichnis laden, also neben `public_html`, nicht hinein. SSH ist nicht nötig, das Mailprogramm `nodemailer` liegt bei.
8. **Node.js einschalten:** In der konsoleH die Domain auswählen und unter `Node.js` als Arbeitsverzeichnis `mein-staat`, als Skriptpfad `start.ts` und Version 24 eintragen. Solange Node.js an ist, liefert Hetzner die Dateien aus `public_html` für diese Domain nicht aus. Schaltet man es ab, ist die FTP-Fassung wieder da. Ist die Version älter als 24.24.0, startet die Seite nicht: Darunter hat Node.js bekannte Lücken. Dann Hetzner nach einer neueren fragen oder einen eigenen Server nehmen. Dazu diese Umgebungsvariablen:

| Variable | Inhalt |
| --- | --- |
| `MAIL_PASSWORT` | Passwort des Postfachs |
| `MAIL_SERVER`, `MAIL_PORT` | nur nötig, wenn es nicht `mail.your-server.de` und `587` sind |

9. **Ausprobieren:** Einmal selbst bewerben und prüfen, ob Code und Bewerbung ankommen.

Fehlt das Passwort, läuft die Seite trotzdem. Das Formular zeigt dann, dass es gerade nicht erreichbar ist.

## Absichern

Der Code allein reicht nicht. Vor dem Start gehört dazu:

1. **Konten schützen:** Bei Hetzner und GitHub die Anmeldung in zwei Schritten einschalten, für das Postfach ein langes, eigenes Passwort nehmen. SSH nur mit Schlüssel.
2. **`main` schützen:** In den GitHub-Einstellungen festlegen, dass Änderungen nur über Pull Requests kommen und niemand den Verlauf überschreibt.
3. **E-Mail absichern:** Für `dresogo.de` SPF, DKIM und DMARC einrichten. Sonst kann jemand Codes und Antworten im Namen der Seite fälschen. Bei DMARC mit `p=none` beginnen, die Berichte ansehen und dann auf `p=reject` stellen.
4. **Echte IP-Adresse prüfen:** Nach dem Start von zwei Anschlüssen aus je einen Code anfordern. Klappt nach zehn Codes vom ersten Anschluss auch der zweite nicht mehr, sieht der Server nur die Adresse des Proxys. Dann muss `anschluss` in `server.ts` angepasst werden.
5. **Aktuell bleiben:** Node.js und Pakete zeitnah erneuern. Dependabot meldet Lücken in Paketen, sobald es im Repository eingeschaltet ist.
6. **Zertifikate festlegen:** Im DNS von `dresogo.de` einen CAA-Eintrag für die Zertifizierungsstelle setzen, die das Zertifikat ausstellt. Andere Stellen dürfen dann keines ausstellen. Wenn der Anbieter DNSSEC anbietet, einschalten.
7. **Angriffe ausprobieren:** Nach dem Start und nach jeder Änderung `npm run angriffstest -- https://mein-staat.de.dresogo.de` ausführen. Der Befehl nimmt nur diese Adresse und den eigenen Rechner an, denn fremde Seiten so zu prüfen kann strafbar sein.

Beim Webhosting teilen sich mehrere Kunden einen Rechner. Für eine Seite, die gezielt angegriffen wird, ist ein eigener Server die bessere Wahl. Vorlagen dafür liegen in `betrieb/`:

- `nginx.conf` und `mein-staat-weiter.conf` begrenzen Anfragen je Anschluss, weisen fremde Domains ab und kürzen IP-Adressen im Protokoll.
- `mein-staat.service` startet die Seite unter einem eigenen Benutzer. Sie darf nichts schreiben, keine Programme starten und nur ihren eigenen Ordner lesen.

Beide Vorlagen sind nachgestellt getestet, noch nicht auf einem echten Server. Ungetestet sind IPv6 und der E-Mail-Versand unter diesen Einschränkungen.

Eine große Überlastung (DDoS) füllt die Leitung, bevor der Server etwas abweisen kann. Dagegen hilft nur der Schutz des Rechenzentrums.

## Schutz des Formulars

Das Formular verschickt E-Mails an eingegebene Adressen. Damit es niemand für Spam nutzt, gelten Grenzen, die in `bewerbung.ts` stehen: 3 Codes pro E-Mail-Adresse, 10 pro IP-Adresse und 100 insgesamt in 24 Stunden, dazu höchstens 30 in einer Stunde. Bei IPv6 zählt das ganze /56-Netz als eine Adresse, weil viele Anschlüsse so viele Adressen bekommen. Wer das Formular in einer Viertelstunde öfter als 60-mal abschickt, wird abgewiesen. Bei Gmail zählen Schreibweisen mit und ohne Punkte als dasselbe Postfach. Ein Code gilt 15 Minuten und höchstens fünf Versuche lang. 

Die Formulare für Kritik am Projekt und für Vorschläge an den Staat verschicken nur E-Mails an das eigene Postfach, nie an eingegebene Adressen. Dort gelten je Formular 5 Nachrichten pro IP-Adresse und 100 insgesamt in 24 Stunden, höchstens 20 in einer Stunde und höchstens drei Links je Nachricht. Eine unterschriebene Marke im Formular sorgt dafür, dass es erst geladen und mindestens drei Sekunden offen sein muss. Die Werte stehen in `kritik.ts`.

Die Zähler liegen im Arbeitsspeicher und beginnen nach einem Neustart bei null, deshalb darf der Server nur in einem Prozess laufen.
