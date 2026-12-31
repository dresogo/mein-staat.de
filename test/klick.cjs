// Öffnet dist/ im Browser, folgt den Links in die Demo und prüft Breite und Barrierefreiheit.
// Aufruf: node test/klick.cjs [Ordner für Bilder]. Braucht Playwright.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const path = require('node:path');
const bilder = process.argv[2];
const url = 'http://localhost:8181/';
const server = spawn(process.execPath, [path.join(__dirname, '../ansehen.ts')], { env: { ...process.env, PORT: '8181' } });
let schlecht = 0;
const beanstande = (...t) => { schlecht++; console.log(...t); };

(async () => {
  await new Promise((r) => server.stdout.once('data', r));
  const b = await chromium.launch();
  for (const [name, width, height] of [['pc', 1280, 860], ['tablet', 820, 1100], ['handy', 360, 780], ['dunkel', 1280, 860]]) {
    const p = await b.newPage({ viewport: { width, height }, colorScheme: name === 'dunkel' ? 'dark' : 'light' });
    p.on('pageerror', (e) => beanstande(name, e.message));
    p.on('requestfailed', (r) => beanstande(name, r.url()));
    p.on('response', (r) => r.status() >= 400 && beanstande(name, r.status(), r.url()));
    p.on('request', (r) => !r.url().startsWith(url) && beanstande(name, 'fremder Server', r.url()));
    const pruefe = async (was) => {
      await p.evaluate(async () => { await document.fonts.ready; for (const i of document.images) { i.loading = 'eager'; await i.decode(); } });
      if (bilder) await p.screenshot({ path: `${bilder}/${name}-${was}.png`, fullPage: true });
      if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) beanstande(name, was, 'zu breit');
      await p.addScriptTag({ path: require.resolve('axe-core') });
      for (const v of (await p.evaluate(() => axe.run())).violations) beanstande(name, was, v.id, v.nodes.map((n) => n.target).join(' | '));
    };
    await p.goto(url); await pruefe('start');
    await p.getByText('Ist das eine Seite des Staates?').click(); await p.getByText('Dahinter steht eine Privatperson').waitFor();
    await p.getByRole('link', { name: 'Kämmerei zahlt' }).click();
    await p.locator('#rollen a[aria-current]', { hasText: 'Kämmerei' }).waitFor();
    for (const s of ['impressum', 'datenschutz']) { await p.goto(`${url}${s}.html`); await pruefe(s); }
    await p.goto(url); await p.getByRole('link', { name: 'Demo ausprobieren' }).click();
    await p.getByRole('heading', { level: 1 }).waitFor(); await pruefe('demo');
    await p.getByRole('link', { name: 'Zurück zu mein-staat.de' }).click(); await p.waitForURL(/index\.html$/);
    await p.close();
  }
  await b.close();
  console.log('Beanstandungen:', schlecht);
})().catch((e) => beanstande(e.message)).finally(() => { server.kill(); process.exitCode = schlecht ? 1 : 0; });
