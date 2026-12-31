// Öffnet dist/ im Browser, folgt den Links in die Demo und prüft Breite und Barrierefreiheit.
// Aufruf: node test/klick.cjs [Ordner für Bilder]. Braucht Playwright.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const path = require('node:path');
const axe = require('node:fs').readFileSync(require.resolve('axe-core'), 'utf8');
const bilder = process.argv[2];
const url = 'http://localhost:8181/';
const server = spawn(process.execPath, [path.join(__dirname, '../ansehen.ts')], { env: { ...process.env, PORT: '8181' } });
let schlecht = 0;
const beanstande = (...t) => { schlecht++; console.log(...t); };

(async () => {
  await new Promise((r) => server.stdout.once('data', r));
  const b = await chromium.launch();
  // Alle Größen gleichzeitig, das spart Zeit.
  await Promise.all([['pc', 1280, 860], ['tablet', 820, 1100], ['handy', 360, 780], ['dunkel', 1280, 860]].map(async ([name, width, height]) => {
    let beanstandeStatus = true; // aus bei absichtlichen Eingabefehlern, sie antworten mit 422
    const p = await b.newPage({ viewport: { width, height }, colorScheme: name === 'dunkel' ? 'dark' : 'light' });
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
    await p.locator('#rollen a[aria-current]', { hasText: 'Kämmerei' }).waitFor();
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
    await p.getByRole('heading', { name: 'Kritik und Vorschläge' }).waitFor(); await pruefe('kritik');
    beanstandeStatus = false; await p.getByRole('button', { name: 'Nachricht abschicken' }).click();
    await p.getByText('Schreiben Sie, was Sie stört').waitFor(); await pruefe('kritik-fehler'); beanstandeStatus = true;
    await p.getByLabel('Ihre Nachricht').fill('Bitte auch Anträge für Hallenzeiten.'); await p.waitForTimeout(3200);
    await p.getByRole('button', { name: 'Nachricht abschicken' }).click();
    await p.getByRole('heading', { name: 'Danke, Ihre Nachricht' }).waitFor(); await pruefe('kritik-fertig');
    await p.goto(url); await p.getByRole('link', { name: 'Demo ausprobieren' }).click();
    await p.getByRole('heading', { level: 1 }).waitFor(); await pruefe('demo');
    await p.getByRole('link', { name: 'Zurück zu mein-staat.de' }).click(); await p.waitForURL(/index\.html$/);
    await p.close();
  }));
  await b.close();
  console.log('Beanstandungen:', schlecht);
})().catch((e) => beanstande(e.message)).finally(() => { server.kill(); process.exitCode = schlecht ? 1 : 0; });
