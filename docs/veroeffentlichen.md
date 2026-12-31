# Veröffentlichen bei Hetzner

Die Seite braucht Node.js, weil das Bewerbungsformular Codes per E-Mail verschickt. Beim Hetzner-Webhosting gibt es Node.js [ab dem Tarif L](https://docs.hetzner.com/de/managed/administration-on-konsoleh/nodejs/). Auf einem eigenen Server mit Node.js ab Version 22.18 läuft sie auch, dann entfallen die Schritte in der konsoleH.

**Noch nicht bei Hetzner ausprobiert.** Die Schritte folgen der Anleitung von Hetzner.

1. **Adresse anlegen:** `mein-staat-de.dresogo.de` in der konsoleH als eigene [Domain](https://docs.hetzner.com/de/managed/domain-and-dns/order-domain) anlegen, nicht als Subdomain. Für Subdomains lässt sich Node.js [laut Hetzner](https://docs.hetzner.com/de/managed/domain-and-dns/subdomain/) nicht einschalten.
2. **Postfach anlegen:** `mein-staat-de@dresogo.de` als Postfach anlegen. Bei einer anderen Adresse `bewerbung.postfach` in `seite.config.ts` ändern. Von dort gehen die Codes raus, dort kommen Bewerbungen an. Das Passwort gehört weder ins Repository noch in einen Chat.
3. **HTTPS einschalten:** Unter `SSL/HTTPS` ein kostenloses Zertifikat installieren. ([Anleitung](https://docs.hetzner.com/de/managed/ssl/ssl-guide/))
4. **Löschfrist für Protokolle setzen:** Hetzner speichert anonymisierte Zugriffsprotokolle beim Webhosting ohne Einstellung unbegrenzt, nicht anonymisierte löscht es nach sieben Tagen. Eine Frist lässt sich über die [Bereinigungsregeln](https://docs.hetzner.com/de/managed/administration-on-konsoleh/storage-cleanup) festlegen.
5. **Vertrag zur Auftragsverarbeitung abschließen:** Das geht online im [Kundenaccount](https://accounts.hetzner.com/account/dpa).
6. **Angaben eintragen:** In `seite.config.ts` Betreiber, Serverstandort und Löschfristen ausfüllen. Die Anschrift darf vorerst leer bleiben. Das Impressum ist dann unvollständig und kann abgemahnt werden, die Seite ist so lange für Suchmaschinen gesperrt. Webhosting betreibt Hetzner [laut eigener Angabe](https://docs.hetzner.com/de/general/company-and-policy/data-protection-at-hetzner/) in Nürnberg.
7. **Bauen und hochladen:** `npm install` und `npm run veroeffentlichen` ausführen. Dann `dist/`, `webseite/`, alle `.ts`-Dateien aus dem Hauptordner, `package.json` und `package-lock.json` per SFTP in einen Ordner `mein-staat` im Home-Verzeichnis laden, nicht in `public_html`. Dort per SSH `NODEVERSION=24 npm ci --omit=dev --ignore-scripts` ausführen.
8. **Node.js einschalten:** In der konsoleH unter `Node.js` als Arbeitsverzeichnis `mein-staat`, als Skriptpfad `start.ts` und Version 24 eintragen. Dazu diese Umgebungsvariablen:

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
3. **E-Mail absichern:** Für `dresogo.de` SPF, DKIM und DMARC einrichten. Sonst kann jemand Codes und Antworten im Namen der Seite fälschen.
4. **Echte IP-Adresse prüfen:** Nach dem Start von zwei Anschlüssen aus je einen Code anfordern. Klappt nach zehn Codes vom ersten Anschluss auch der zweite nicht mehr, sieht der Server nur die Adresse des Proxys. Dann muss `anschluss` in `server.ts` angepasst werden.
5. **Aktuell bleiben:** Node.js und Pakete zeitnah erneuern. Dependabot meldet Lücken in Paketen, sobald es im Repository eingeschaltet ist.

Beim Webhosting teilen sich mehrere Kunden einen Rechner. Für eine Seite, die gezielt angegriffen wird, ist ein eigener Server die bessere Wahl. Dort die Variable `HOST` auf `127.0.0.1` setzen, damit der Server nur über den Proxy erreichbar ist, und ihn unter einem eigenen Benutzer ohne weitere Rechte starten.

## Schutz des Formulars

Das Formular verschickt E-Mails an eingegebene Adressen. Damit es niemand für Spam nutzt, gelten Grenzen, die in `bewerbung.ts` stehen: 3 Codes pro E-Mail-Adresse, 10 pro IP-Adresse und 100 insgesamt in 24 Stunden, dazu höchstens 30 in einer Stunde. Bei IPv6 zählt das ganze /64-Netz als eine Adresse. Wer das Formular in einer Viertelstunde öfter als 60-mal abschickt, wird abgewiesen. Ein Code gilt 15 Minuten und höchstens fünf Versuche lang. 

Die Formulare für Kritik am Projekt und für Vorschläge an den Staat verschicken nur E-Mails an das eigene Postfach, nie an eingegebene Adressen. Dort gelten je Formular 5 Nachrichten pro IP-Adresse und 100 insgesamt in 24 Stunden, höchstens 20 in einer Stunde und höchstens drei Links je Nachricht. Eine unterschriebene Marke im Formular sorgt dafür, dass es erst geladen und mindestens drei Sekunden offen sein muss. Die Werte stehen in `kritik.ts`.

Die Zähler liegen im Arbeitsspeicher und beginnen nach einem Neustart bei null, deshalb darf der Server nur in einem Prozess laufen.
