# Veröffentlichen bei Hetzner

Diese Schritte gelten für Webhosting mit der Verwaltung konsoleH. Bei einem eigenen Cloud-Server oder einer reinen Domain läuft es anders.

1. **Subdomain anlegen:** In der konsoleH die Domain auswählen, links auf `Subdomains`, Name `mein-staat-de` und als Zielverzeichnis zum Beispiel `mein-staat` eintragen. Das Verzeichnis entsteht unter `public_html`. Bis die Subdomain erreichbar ist, können 24 Stunden vergehen. ([Anleitung](https://docs.hetzner.com/de/managed/domain-and-dns/subdomain/))
2. **HTTPS einschalten:** Unter `SSL/HTTPS` bei der Subdomain ein kostenloses Zertifikat installieren. ([Anleitung](https://docs.hetzner.com/de/managed/ssl/ssl-guide/))
3. **Löschfrist für Protokolle setzen:** Hetzner speichert anonymisierte Zugriffsprotokolle beim Webhosting ohne Einstellung unbegrenzt, nicht anonymisierte löscht es nach sieben Tagen. Eine Frist lässt sich über die [Bereinigungsregeln](https://docs.hetzner.com/de/managed/administration-on-konsoleh/storage-cleanup) festlegen.
4. **Vertrag zur Auftragsverarbeitung abschließen:** Das geht online im [Kundenaccount](https://accounts.hetzner.com/account/dpa).
5. **Angaben eintragen:** In `seite.config.ts` Betreiber, Serverstandort, Löschfrist und die Adresse für Bewerbungen ausfüllen. Webhosting betreibt Hetzner [laut eigener Angabe](https://docs.hetzner.com/de/general/company-and-policy/data-protection-at-hetzner/) in Nürnberg.
6. **Bauen und hochladen:** `npm run veroeffentlichen` ausführen und den Inhalt von `dist/` per SFTP in das Zielverzeichnis laden. Ein Node-Server ist nicht nötig, es sind reine Dateien.
