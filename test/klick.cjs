// Öffnet dist/ im Browser, spielt beide Beispielkonten durch und prüft Breite und Barrierefreiheit.
// Aufruf: node test/klick.cjs [Ordner für Bilder] [Größe]. Braucht Playwright.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const path = require('node:path');
const axe = require('node:fs').readFileSync(require.resolve('axe-core'), 'utf8');
const [, , bilder, nur] = process.argv; // nur: eine einzelne Größe, etwa „handy“
const port = String(8181 + ['pc', 'tablet', 'handy', 'dunkel'].indexOf(nur) + 1);
const url = `http://localhost:${port}/`;
const server = spawn(process.execPath, [path.join(__dirname, '../ansehen.ts')], { env: { ...process.env, PORT: port } });
let schlecht = 0;
const beanstande = (...t) => { schlecht++; console.log(...t); };

(async () => {
  await new Promise((r) => server.stdout.once('data', r));
  const b = await chromium.launch();
  // Alle Größen gleichzeitig, das spart Zeit.
  await Promise.all([['pc', 1280, 860], ['tablet', 820, 1100], ['handy', 360, 780], ['dunkel', 1280, 860]].filter(([n]) => !nur || n === nur).map(async ([name, width, height]) => {
    let beanstandeStatus = true; // aus bei absichtlichen Eingabefehlern, sie antworten mit 422
    const p = await b.newPage({ viewport: { width, height }, colorScheme: name === 'dunkel' ? 'dark' : 'light' });
    p.setDefaultTimeout(10_000);
    p.on('pageerror', (e) => beanstande(name, e.message));
    p.on('console', (m) => m.text().includes('Content Security Policy') && beanstande(name, m.text()));
    p.on('requestfailed', (r) => beanstande(name, r.url()));
    p.on('response', (r) => r.status() >= 400 && beanstandeStatus && beanstande(name, r.status(), r.url()));
    p.on('request', (r) => !r.url().startsWith(url) && beanstande(name, 'fremder Server', r.url()));
    const pruefe = async (was) => {
      await p.evaluate(async () => { await document.fonts.ready; for (const i of document.images) { i.loading = 'eager'; await i.decode(); } });
      if (bilder) await p.screenshot({ path: `${bilder}/${name}-${was}.png`, fullPage: true });
      if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) beanstande(name, was, 'zu breit');
      await p.evaluate(axe);
      for (const v of (await p.evaluate(() => axe.run())).violations) beanstande(name, was, v.id, v.nodes.map((n) => n.target).join(' | '));
    };
    await p.goto(url); await pruefe('start');
    await p.getByText('Ist das eine Seite des Staates?').click(); await p.getByText('Dahinter steht eine Privatperson').waitFor();
    await p.getByRole('link', { name: 'Kämmerei zahlt' }).click();
    await p.getByRole('heading', { name: 'Auszuzahlen' }).waitFor(); await pruefe('kaemmerei-heute');
    await p.locator('#kontomenue').getByText('Auswertung').click(); await p.getByRole('heading', { name: 'Vereinsförderung im Haushalt' }).waitFor(); await pruefe('kaemmerei-auswertung');
    for (const s of ['impressum', 'datenschutz']) { await p.goto(`${url}${s}.html`); await pruefe(s); }
    await p.goto(url); await p.getByRole('link', { name: 'Jetzt bewerben' }).click();
    await p.getByRole('heading', { name: 'Zur Mitarbeit bewerben' }).waitFor(); await pruefe('bewerbung-1');
    const erwartet = beanstandeStatus; beanstandeStatus = false; // Eingabefehler antworten mit 422
    await p.getByLabel('E-Mail-Adresse').fill('kim'); await p.getByRole('button', { name: 'Code zuschicken' }).click();
    await p.getByText('Geben Sie eine vollständige').waitFor(); await pruefe('bewerbung-1-fehler');
    beanstandeStatus = erwartet;
    const mail = new Promise((r) => server.stdout.on('data', (d) => { const c = new RegExp(`"an":"${name}@.*?lautet: (\\d{6})`).exec(d); if (c) r(c[1]); }));
    await p.getByLabel('E-Mail-Adresse').fill(`${name}@beispiel.test`); await p.keyboard.press('Enter');
    await p.getByRole('heading', { name: 'Code eingeben' }).waitFor(); await pruefe('bewerbung-2');
    await p.getByLabel('Code aus der E-Mail').fill(await mail); await p.getByRole('button', { name: 'Code prüfen' }).click();
    await p.getByRole('heading', { name: 'Warum möchten Sie mitmachen?' }).waitFor(); await pruefe('bewerbung-3');
    await p.getByRole('textbox', { name: 'Name' }).fill('Kim Beispiel'); await p.getByLabel('Begründung').fill('Ich arbeite in einer Verwaltung und will es besser machen.');
    await p.getByRole('button', { name: 'Bewerbung abschicken' }).click();
    await p.getByRole('heading', { name: 'Ihre Bewerbung ist verschickt' }).waitFor(); await pruefe('bewerbung-4');
    await p.goto(url); await p.getByRole('link', { name: 'Vorschlag machen' }).click();
    await p.getByRole('heading', { name: 'Was soll der Staat' }).waitFor(); await pruefe('vorschlag');
    beanstandeStatus = false; await p.getByRole('button', { name: 'Anonym abschicken' }).click();
    await p.getByText('Wählen Sie ein Thema aus').waitFor(); await pruefe('vorschlag-fehler'); beanstandeStatus = true;
    await p.getByLabel('Thema').selectOption('Verkehr'); await p.getByLabel('Ihr Vorschlag').fill('Weniger doppelte Nachweise.'); await p.waitForTimeout(3200);
    await p.getByRole('button', { name: 'Anonym abschicken' }).click();
    await p.getByRole('heading', { name: 'Danke, Ihr Vorschlag' }).waitFor(); await pruefe('vorschlag-fertig');
    await p.goto(url); await p.getByRole('link', { name: 'Kritik schreiben' }).click();
    await p.getByRole('heading', { name: 'Kritik am Projekt' }).waitFor(); await pruefe('kritik');
    beanstandeStatus = false; await p.getByRole('button', { name: 'Nachricht abschicken' }).click();
    await p.getByText('Schreiben Sie, was Sie stört').waitFor(); await pruefe('kritik-fehler'); beanstandeStatus = true;
    await p.getByLabel('Ihre Nachricht').fill('Bitte auch Anträge für Hallenzeiten.'); await p.waitForTimeout(3200);
    await p.getByRole('button', { name: 'Nachricht abschicken' }).click();
    await p.getByRole('heading', { name: 'Danke, Ihre Nachricht' }).waitFor(); await pruefe('kritik-fertig');
    const h1 = (t) => p.getByRole('heading', { level: 1, name: t }).waitFor();
    const knopf = (t) => p.getByRole('button', { name: t }).click();
    await p.goto(url); await p.getByRole('link', { name: 'Als Bürger ansehen' }).first().click(); await h1('Guten Tag'); await pruefe('buerger-start');
    if (await p.locator('.themen li').count() !== 19) beanstande(name, 'Themen fehlen auf der Startseite');
    await p.getByRole('link', { name: 'Familie', exact: false }).first().click(); await p.getByRole('heading', { name: 'Mehr zu diesem Thema' }).waitFor(); await pruefe('buerger-thema');
    await p.locator('#kontomenue').getByText('Hilfe').click(); await h1('Hilfe'); if (await p.title() !== 'Hilfe, mein-staat.de') beanstande(name, 'Seitentitel', await p.title()); await pruefe('buerger-hilfe');
    // Schalter: Privates und Verein sind getrennt
    const wechsle = async (von, zu) => { await p.locator('.schalter summary', { hasText: von }).click(); await pruefe(`schalter-${zu.split(' ')[0]}`); await p.locator('.schalter a', { hasText: zu }).click(); await p.locator('.schalter summary', { hasText: zu }).waitFor(); };
    await wechsle('mich selbst', 'SV Blau-Weiß Musterstadt e. V.'); await pruefe('buerger-hilfe-verein'); await p.locator('.marke').click(); await h1('SV Blau-Weiß Musterstadt e. V.'); await pruefe('verein-start');
    if (await p.getByText('Ausweis: ').count()) beanstande(name, 'Privates steht beim Verein');
    await p.goto(`${url}beispiel-buerger.html#fr-041`); await h1('Nicht gefunden'); await pruefe('gesperrt');
    await p.goto(`${url}beispiel-buerger.html#als-ich/start`); await h1('Guten Tag');
    // Frage stellen, als Kommune beantworten, als Bürger den Termin buchen
    await p.locator('#kontomenue').getByText('Anliegen').click(); await h1('Alle Anliegen'); await pruefe('buerger-anliegen');
    // Suchen ohne Treffer, als Kommune zuordnen und eine Seite anlegen, dann als Bürger finden und Termin buchen
    await p.getByLabel('Wobei brauchen Sie Hilfe?').fill('Grünschnitt'); await knopf('Suchen');
    await p.getByRole('heading', { name: 'Nichts gefunden' }).waitFor(); await pruefe('buerger-suche-leer');
    await p.goto(`${url}beispiel-kommune.html#anliegen`); await h1('Nicht gefunden'); await p.goto(`${url}beispiel-kommune.html#als-betreuung/start`); await h1('Einstellungen'); await pruefe('kommune-einstellungen');
    await p.getByRole('link', { name: 'Auskunftsseiten' }).click(); await h1('Anliegen'); await p.getByText('24 Mal gesucht').waitFor(); await pruefe('kommune-anliegen');
    await p.locator('[data-wort=nummernschild] select').selectOption('kfz'); await knopf('nummernschild zuordnen'); await p.locator('[data-wort=nummernschild]').waitFor({ state: 'detached' });
    await p.locator('[data-wort="grünschnitt"] select').selectOption('neu'); await knopf('grünschnitt zuordnen'); await h1('Neue Seite');
    await p.getByLabel('Link zum Onlinedienst').fill('https://boese.example/'); await knopf('Veröffentlichen');
    await p.getByText('Bitte 3 Angaben prüfen').waitFor(); await pruefe('kommune-seite-fehler'); await p.getByLabel('Thema').selectOption({ index: 3 });
    await p.getByLabel('Link zum Onlinedienst').fill(''); await p.getByLabel('Kurz erklärt').fill('Die Stadt holt <b>zweimal</b> im Jahr ab.'); await knopf('Veröffentlichen');
    await p.getByText('Alle Suchwörter führen').waitFor();
    await p.locator('#kontomenue').getByText('Einstellungen').click(); await p.getByRole('link', { name: 'Terminzeiten' }).click(); await h1('Terminzeiten'); await pruefe('kommune-termine');
    await p.getByLabel('Montag').uncheck(); await knopf('Zeiten speichern'); await p.getByText('Zeiten gespeichert').waitFor();
    await p.goto(`${url}beispiel-buerger.html`); await p.getByLabel('Wobei brauchen Sie Hilfe?').fill('nummernschild'); await p.keyboard.press('Enter');
    await p.getByRole('heading', { name: 'Das passt dazu' }).waitFor(); await pruefe('buerger-suche');
    await p.getByRole('link', { name: 'Auto an-' }).click(); await h1('Auto an-'); await pruefe('buerger-seite-auto');
    await p.goto(`${url}beispiel-buerger.html#a-gruenschnitt`); await h1('Grünschnitt'); await p.getByText('<b>zweimal</b>').waitFor();
    await p.goto(`${url}beispiel-buerger.html#a-ausweis`); await h1('Personalausweis'); await pruefe('buerger-seite');
    await p.getByRole('link', { name: 'Termin buchen' }).click(); await h1('Termin im'); if (await p.getByText('Montag').count()) beanstande(name, 'Montag trotz Sperre'); await pruefe('buerger-terminwahl');
    await p.locator('.tage button').first().click(); await p.getByText('Der Termin steht auch').waitFor(); await pruefe('buerger-gebucht');
    await p.getByText('Termin absagen oder').click(); await knopf('Termin absagen'); await p.getByRole('heading', { name: 'Termin wählen' }).waitFor();
    await p.locator('.termine button').first().click(); await p.getByText('Der Termin steht auch').waitFor();
    await p.goto(`${url}beispiel-buerger.html#anliegen`); await knopf('Alle Anliegen zeigen');
    await p.getByRole('link', { name: 'Frage stellen' }).click(); await h1('Frage ans'); await knopf('Frage absenden');
    await p.getByText('Bitte 2 Angaben prüfen').waitFor(); await pruefe('buerger-frage-fehler');
    await p.getByLabel('Thema').selectOption('Umzug'); await p.getByLabel('Ihre Frage').fill('Was muss ich <b>mitbringen</b>?'); await knopf('Frage absenden');
    await h1('Umzug'); await p.getByText('<b>mitbringen</b>').waitFor(); await pruefe('buerger-vorgang');
    await p.getByRole('link', { name: 'Als Musterstadt ansehen' }).click(); await h1('Umzug'); await pruefe('kommune-frage');
    await p.getByText('Zu beantworten bis').waitFor();
    await p.locator('summary', { hasText: 'Datei anhängen' }).click(); await knopf('Beispieldatei anhängen: Merkblatt Umzug.pdf'); await p.getByLabel('Termin auch per Video').check();
    await knopf('Notiz speichern'); await p.getByText('Bitte eine Angabe prüfen').waitFor(); await p.getByLabel('Neue Notiz').fill('Nur intern.'); await knopf('Notiz speichern'); await p.getByText('Nur intern.').waitFor(); await pruefe('kommune-notiz');
    await knopf('Antwort senden'); await p.getByText('wählt einen Termin').waitFor(); await p.getByText('noch nicht gelesen').waitFor();
    await p.locator('#kontomenue').getByText('Heute').click(); await h1('Heute'); await pruefe('kommune-heute');
    await p.locator('#kontomenue').getByText('Vorgänge').click(); await h1('Vorgänge'); await pruefe('kommune-vorgaenge');
    await p.goto(`${url}beispiel-buerger.html`); await p.getByRole('link', { name: 'Umzug: Termin wählen' }).click(); await pruefe('buerger-termin');
    if (await p.getByText('Nur intern.').count()) beanstande(name, 'Notiz sichtbar');
    await p.getByLabel('Per Video').check(); await p.locator('.termine button').first().click(); await p.getByText('Der Zugang steht nur hier').waitFor();
    // Videogespräch von beiden Seiten
    await knopf('Warteraum betreten'); await pruefe('buerger-warteraum'); await p.getByRole('link', { name: 'Als Musterstadt ansehen' }).click();
    await p.getByText('gelesen am').waitFor(); await pruefe('kommune-warteraum'); await knopf('Hereinlassen'); await p.getByText('Gespräch läuft').waitFor(); await pruefe('kommune-gespraech');
    await p.getByRole('link', { name: 'Als Kim Beispiel ansehen' }).click(); await p.getByText('Gespräch läuft').waitFor(); await pruefe('buerger-gespraech'); await knopf('Gespräch beenden');
    await p.getByRole('link', { name: 'Als Musterstadt ansehen' }).click(); await p.getByLabel('Was wurde besprochen?').fill('Alle Ausweise mitbringen.'); await pruefe('kommune-ergebnis'); await knopf('Ergebnis senden');
    await p.goto(`${url}beispiel-buerger.html`); await p.getByRole('link', { name: 'Umzug: Antwort lesen' }).click(); await p.getByText('Alle Ausweise mitbringen.').waitFor(); await pruefe('buerger-ergebnis'); await knopf('Frage ist geklärt');
    // Mangel melden, vom Tiefbauamt weitergeben, beim Bauhof prüfen und beheben, als Bürger widersprechen
    await p.goto(`${url}beispiel-buerger.html`); await p.getByLabel('Wobei brauchen Sie Hilfe?').fill('Schlagloch'); await p.keyboard.press('Enter');
    await p.getByRole('link', { name: 'Mangel in der Stadt' }).click(); await h1('Mangel in der Stadt'); await pruefe('mangel-seite'); await p.getByRole('link', { name: 'Was schon gemeldet ist' }).click(); await h1('Gemeldete Mängel'); await pruefe('mangel-liste');
    await p.getByRole('link', { name: 'Schlagloch' }).click(); await h1('Schlagloch'); await knopf('Ja, das sehe ich auch'); await p.getByText('Sie sind dabei').waitFor(); await pruefe('mangel-oeffentlich');
    await p.goto(`${url}beispiel-buerger.html#mangel`); await h1('Mangel melden'); await knopf('Meldung absenden'); await p.getByText('Bitte 3 Angaben prüfen').waitFor(); await pruefe('mangel-fehler');
    await p.getByLabel('Was ist kaputt?').selectOption('strasse'); await p.getByLabel('Wo ist es?').fill('Musterweg 3, bei Familie Beispiel'); await p.getByLabel('Was haben Sie gesehen?').fill('Eine <b>Gehwegplatte</b> steht hoch.');
    await p.locator('summary', { hasText: 'Foto anhängen' }).click(); await knopf('Beispieldatei anhängen: Foto vom Mangel.jpg'); await pruefe('mangel-neu'); await knopf('Meldung absenden');
    await h1('Schlagloch oder'); await p.getByText('<b>Gehwegplatte</b>').waitFor(); await pruefe('mangel-gemeldet');
    await p.getByRole('link', { name: 'Als Musterstadt ansehen' }).click(); await h1('Schlagloch oder'); await pruefe('amt-mangel');
    await p.locator('#kontomenue').getByText('Heute').click(); await h1('Heute'); await pruefe('amt-heute'); await p.locator('#kontomenue').getByText('Vorgänge').click(); await h1('Vorgänge'); await pruefe('amt-vorgaenge');
    await p.goto(`${url}beispiel-kommune.html#mm-019`); await p.getByLabel('Gehört zu').selectOption('mm-018'); await knopf('Zusammenlegen'); await p.getByText('Weiter geht es bei').waitFor(); await pruefe('amt-doppelt');
    await p.goto(`${url}beispiel-kommune.html#mm-021`); await p.locator('summary', { hasText: 'An ein anderes Amt' }).click(); await knopf('Weitergeben'); await p.getByText('Bitte eine Angabe prüfen').waitFor(); await pruefe('amt-fehler');
    await p.getByLabel('Zuständiges Amt').selectOption('Bauhof'); await knopf('Weitergeben'); await h1('Heute');
    await p.goto(`${url}beispiel-kommune.html#mm-021`); await h1('Nicht gefunden'); await p.goto(`${url}beispiel-kommune.html#als-bauhof/mm-021`); await h1('Schlagloch oder');
    await p.locator('summary', { hasText: 'Rückfrage stellen' }).click(); await p.getByLabel('Ihre Frage').fill('Auf welcher Seite?'); await knopf('Rückfrage senden'); await p.getByRole('link', { name: 'Als Kim Beispiel ansehen' }).click();
    await p.getByLabel('Ihre Antwort').fill('Rechts.'); await pruefe('mangel-rueckfrage'); await knopf('Antwort senden'); await p.getByRole('link', { name: 'Als Musterstadt ansehen' }).click();
    await p.getByLabel('Ort').fill('Musterweg 3'); await knopf('Übernehmen und veröffentlichen'); await p.getByRole('heading', { name: 'Wie ist der Stand?' }).waitFor(); await pruefe('amt-arbeit');
    await p.goto(`${url}beispiel-buerger.html#als-verein/mm-021`); await h1('Schlagloch oder'); await p.getByText('Haben Sie das auch gesehen?').waitFor(); if (await p.getByText('Familie Beispiel').count()) beanstande(name, 'Ungeprüfter Ort ist öffentlich');
    await p.goto(`${url}beispiel-kommune.html#mm-021`); await p.getByLabel('Nachricht').fill('Die Platte liegt wieder eben.'); await knopf('Als behoben melden'); await p.getByRole('link', { name: 'Als Kim Beispiel ansehen' }).click();
    await p.locator('summary', { hasText: 'Ist es noch nicht' }).click(); await p.getByLabel('Was ist noch kaputt?').fill('Sie wackelt noch.'); await pruefe('mangel-behoben'); await knopf('Ans Amt zurückgeben'); await p.getByText('kümmert sich darum').waitFor();
    // Bewohnerparkausweis: beantragen, Rückfrage, genehmigen, bezahlen
    const zeig = (h) => p.goto(`${url}${h}`); const alsAmt = () => p.getByRole('link', { name: 'Als Musterstadt ansehen' }).click(); const alsKim = () => p.getByRole('link', { name: 'Als Kim Beispiel ansehen' }).click();
    const tag = (n) => { const d = new Date(Date.now() + n * 864e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
    await zeig('beispiel-buerger.html#als-verein/antrag-parken'); await h1('Bewohnerparkausweis beantragen'); await pruefe('antrag-verein'); await p.getByRole('link', { name: 'Für mich selbst' }).click();
    await knopf('Antrag absenden'); await p.getByText('Bitte 4 Angaben prüfen').waitFor(); await pruefe('parken-fehler');
    await p.getByLabel('Wo wohnen Sie?').fill('Gartenstraße 5'); await p.getByLabel('Kennzeichen').fill('mu-kb 12'); await p.getByLabel('Auf wen ist').selectOption('Auf jemand anderen'); await p.getByLabel('Ab wann').fill(tag(5)); await knopf('Beispieldatei anhängen: Zulassungsbescheinigung Teil I'); await pruefe('parken-neu'); await knopf('Antrag absenden');
    await h1('Bewohnerparkausweis'); await pruefe('parken-gestellt'); await alsAmt(); await h1('Bewohnerparkausweis'); await pruefe('amt-parken');
    await knopf('Rückfrage senden'); await alsKim(); await p.getByLabel('Ihre Antwort').fill('Liegt bei, <i>danke</i>.'); await knopf('Beispieldatei anhängen: Bestätigung der dauerhaften Nutzung'); await pruefe('parken-rueckfrage'); await knopf('Antwort senden');
    await p.getByText('<i>danke</i>').waitFor(); await alsAmt(); await knopf('Genehmigen'); await pruefe('amt-parken-zahlung'); await alsKim(); await pruefe('parken-zahlung'); await knopf('Zahlung nachstellen'); await p.getByText('Die Gebühr ist bezahlt.').waitFor(); await pruefe('parken-fertig');
    await zeig('beispiel-buerger.html#antrag-parken'); await p.getByText('Gerade nicht möglich').waitFor(); await pruefe('parken-gesperrt');
    // Sperrmüll, Hund und Urkunde
    await zeig('beispiel-buerger.html#a-sperrmuell'); await pruefe('sperrmuell-seite'); await p.getByRole('link', { name: 'Sperrmüll anmelden' }).click(); await h1('Sperrmüll anmelden');
    await p.getByLabel('Was soll abgeholt').fill('Sofa'); await p.getByLabel('Wo steht es?').fill('Gartenstraße 5'); await p.getByLabel('Abholtag').selectOption({ index: 1 }); await pruefe('sperrmuell-neu'); await knopf('Abholung anmelden');
    await p.getByText('Der Bauhof prüft').waitFor(); await alsAmt(); if (await p.getByText('Kim Beispiel').count()) beanstande(name, 'Bauhof sieht den Namen'); await pruefe('amt-sperrmuell'); await knopf('Abholung bestätigen'); await knopf('Als abgeholt melden'); await p.getByText('Das hat die Person bekommen').waitFor(); await zeig('beispiel-kommune.html#vorgaenge'); await pruefe('amt-bauhof');
    await zeig('beispiel-buerger.html#antrag-hundan'); await p.getByLabel('Wie heißt der Hund?').fill('Rex'); await p.getByLabel('Rasse').fill('Mischling'); await p.getByLabel('Wann ist er').fill(tag(-300)); await p.getByLabel('Seit wann').fill(tag(-9)); await knopf('Hund anmelden');
    await h1('Hund anmelden'); await alsAmt(); await pruefe('amt-hund'); await knopf('Steuer festsetzen'); await zeig('beispiel-kommune.html#als-buero/start'); await h1('Heute'); if (await p.getByText('Hund anmelden').count()) beanstande(name, 'Bürgerbüro sieht die Hundesteuer'); await pruefe('amt-buero-heute');
    await zeig('beispiel-buerger.html#antrag-hundab'); await h1('Hund abmelden'); await pruefe('hund-ab');
    await zeig('beispiel-buerger.html#a-urkunde-ehe'); await p.getByRole('link', { name: 'Urkunde bestellen' }).click(); await h1('Urkunde bestellen'); await pruefe('ausweis-1'); await knopf('Weiter mit dem Ausweis'); await pruefe('ausweis-2'); await knopf('In der App bestätigen');
    if (await p.getByLabel('Welche Urkunde').inputValue() !== 'Eheurkunde') beanstande(name, 'Art der Urkunde fehlt');
    await p.getByLabel('Für wen ist sie').fill('Kim und Sam Beispiel'); await p.getByLabel('Tag der Geburt').fill('2015-06-01'); await p.getByLabel('Wer ist das für Sie?').selectOption('Das bin ich selbst'); await p.getByLabel('Wie viele').selectOption('2'); await pruefe('urkunde-neu'); await knopf('Urkunde bestellen');
    await h1('Urkunde'); await alsAmt(); await pruefe('amt-urkunde'); await knopf('Anspruch bestätigen'); await alsKim(); await knopf('Zahlung nachstellen'); await alsAmt(); await knopf('Als verschickt melden'); await zeig('beispiel-kommune.html#start'); await h1('Heute'); await pruefe('amt-standesamt');
    // Fundsachen: melden, veröffentlichen, zurückholen
    await zeig('beispiel-buerger.html#antrag-fund'); await p.getByLabel('Was haben Sie gefunden?').fill('Uhr mit Gravur'); await p.getByLabel('Wo lag es?').fill('Musterpark'); await p.getByLabel('Wann haben').fill(tag(-1)); await p.getByLabel('Woran erkennt').fill('Gravur Lena'); await pruefe('fund-neu'); await knopf('Fund melden');
    await h1('Fund melden'); await alsAmt(); await p.getByLabel('Bezeichnung').fill('Armbanduhr'); await pruefe('amt-fund'); await knopf('Annehmen und veröffentlichen'); await zeig('beispiel-kommune.html#vorgaenge'); await p.getByText('Gravur Lena').waitFor(); await pruefe('amt-fundbuero');
    await zeig('beispiel-buerger.html#fundsachen'); await p.getByText('Armbanduhr').waitFor(); if (await p.getByText('Gravur').count()) beanstande(name, 'Merkmal ist öffentlich'); await pruefe('fundsachen'); await p.getByRole('link', { name: 'Das gehört mir: Schlüsselbund' }).click(); await h1('Das gehört mir');
    await p.getByLabel('Woran erkennt').fill('Roter Leuchtturm'); await p.getByLabel('Wann haben').fill(tag(-9)); await pruefe('anspruch-neu'); await knopf('Beim Fundbüro anmelden'); await alsAmt(); await pruefe('amt-anspruch'); await knopf('Beschreibung passt');
    await zeig('beispiel-buerger.html#start'); await p.getByRole('link', { name: 'Fundsache abholen' }).click(); await p.getByText('Bereit zum Abholen').waitFor(); await pruefe('anspruch-bereit');
    // Anmeldung und Befragungen
    await zeig('beispiel-buerger.html#hilfe'); await p.getByRole('link', { name: 'schon ausprobieren' }).click(); await h1('Mit dem Ausweis anmelden'); await pruefe('anmelden'); await knopf('Weiter mit dem Ausweis'); await knopf('Abbrechen'); await knopf('Weiter mit dem Ausweis'); await knopf('In der App bestätigen'); await p.getByRole('button', { name: 'Abmelden' }).waitFor(); await pruefe('angemeldet');
    await zeig('beispiel-buerger.html#befragungen'); await h1('Befragungen'); await pruefe('befragungen'); await p.getByRole('link', { name: 'Was soll am Marktplatz' }).click(); await h1('Was soll am'); await pruefe('befragung'); await knopf('Weiter mit dem Ausweis'); await knopf('In der App bestätigen');
    await knopf('Antwort absenden'); await p.getByText('Bitte eine Angabe prüfen').waitFor(); await pruefe('befragung-fehler'); await p.getByLabel('Ein Trinkbrunnen').check(); await knopf('Antwort absenden'); await p.getByText('Ihre Antwort ist gezählt').waitFor(); await pruefe('befragung-fertig');
    if (await p.evaluate(() => JSON.parse(localStorage.getItem('mein-staat-beispiel-2')).felder['b-wahl'])) beanstande(name, 'Die Wahl bleibt gespeichert');
    await zeig('beispiel-kommune.html#als-beteiligung/start'); await h1('Befragungen'); await pruefe('amt-befragungen'); await p.getByRole('link', { name: 'Neue Befragung' }).click(); await h1('Neue Befragung'); await knopf('Befragung starten'); await p.getByText('Bitte 5 Angaben prüfen').waitFor(); await pruefe('amt-befragung-fehler');
    await p.getByLabel('Frage').fill('Wohin mit dem Brunnen?'); await p.getByLabel('Worum geht es?').fill('Um den Platz.'); await p.getByLabel('Antworten').fill('Links\nRechts'); await p.getByLabel('Was passiert').fill('Der Stadtrat berät.'); await p.getByLabel('Letzter Tag').fill(tag(20)); await knopf('Befragung starten'); await h1('Wohin mit');
    await p.locator('summary', { hasText: 'vorzeitig beenden' }).click(); await knopf('Jetzt beenden'); await p.getByText('zeigen wir keine Aufteilung').waitFor(); await pruefe('amt-befragung-ende'); await zeig('beispiel-buerger.html#bf-001'); await h1('Soll die Bücherei'); await pruefe('befragung-ergebnis');
    // Zuschuss durch alle Hände
    await p.goto(`${url}beispiel-buerger.html#als-verein/zuschuss`); await knopf('Mit Beispiel ausfüllen'); await pruefe('buerger-zuschuss'); await knopf('Antrag absenden'); await h1('Trikots');
    await p.getByRole('link', { name: 'Als Musterstadt ansehen' }).click(); await h1('Trikots'); await pruefe('kommune-antrag');
    await knopf('Zur Freigabe geben'); await p.getByRole('link', { name: 'Als Robin Vorlage ansehen' }).click(); await h1('Trikots'); await pruefe('kommune-freigabe');
    await knopf('Freigeben und zustellen'); await p.getByRole('link', { name: 'Als Toni Zahl ansehen' }).click(); await h1('Zuschuss VF-'); if (await p.getByText('Trikots').count()) beanstande(name, 'Kämmerei sieht das Vorhaben'); await pruefe('kaemmerei-zahlung');
    await knopf('Als ausgezahlt vermerken');
    await p.getByRole('link', { name: 'Als Kim Beispiel ansehen' }).click(); await p.getByRole('heading', { name: 'Verwendungsnachweis einreichen' }).waitFor(); await pruefe('buerger-nachweis');
    await p.getByRole('link', { name: 'Verlassen' }).click(); await p.waitForURL(/index\.html$/);
    await p.close();
  }));
  await b.close();
  console.log('Beanstandungen:', schlecht);
})().catch((e) => beanstande(e.message)).finally(() => { server.kill(); process.exit(schlecht ? 1 : 0); });
