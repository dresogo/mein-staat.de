// Meldet sich in der Webapp als Bürgerin und als Amt an, spielt eine Frage durch und prüft Breite, Barrierefreiheit und Browserregeln.
// Aufruf: npm run webapp-klicktest [Ordner für Bilder]. Braucht Playwright und PostgreSQL.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { baueSkript } from '../webapp/start.ts';
import { dateien } from '../webapp/server.ts';
import { aufbau } from './webapp-hilfe.ts';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright') as { chromium: { launch: () => Promise<any> } };
const axe = readFileSync(require.resolve('axe-core'), 'utf8');
const bilder = process.argv[2];
let schlecht = 0;
const beanstande = (...t: unknown[]) => { schlecht++; console.log(...t); };

baueSkript();
const a = await aufbau(dateien(join(import.meta.dirname, '..')));
const b = await chromium.launch();
try {
  const oeffne = async (name: string, width: number, height: number, dunkel = false) => {
    const kontext = await b.newContext({ viewport: { width, height }, colorScheme: dunkel ? 'dark' : 'light', permissions: ['clipboard-write', 'clipboard-read'] });
    const p = await kontext.newPage(); p.setDefaultTimeout(8_000);
    p.on('pageerror', (e: Error) => beanstande(name, e.message));
    p.on('console', (m: any) => m.type() === 'error' && !/401|429/.test(m.text()) && beanstande(name, m.text()));
    p.on('request', (r: any) => !r.url().startsWith(a.adresse) && beanstande(name, 'fremder Server', r.url()));
    const pruefe = async (was: string) => {
      await p.evaluate(() => document.fonts.ready);
      if (bilder) await p.screenshot({ path: `${bilder}/${name}-${was}.png`, fullPage: true });
      if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) beanstande(name, was, 'zu breit');
      await p.evaluate(axe);
      for (const v of (await p.evaluate(() => (globalThis as any).axe.run())).violations) beanstande(name, was, v.id, v.nodes.map((n: any) => n.target).join(' | '));
    };
    const melde = async (kennung: string, code = false) => {
      await p.goto(a.adresse);
      await p.getByLabel('Benutzername').fill(kennung); await p.getByLabel('Passwort').fill(a.passwort(kennung)); await p.getByRole('button', { name: 'Anmelden' }).click();
      if (code) { await p.getByRole('heading', { name: 'Code eingeben' }).waitFor(); await pruefe('code'); await p.getByLabel('Sechsstelliger Code').fill(a.codes.get(kennung)); await p.getByRole('button', { name: 'Weiter' }).click(); }
      await p.locator('#konto[data-seite] h1').filter({ hasNotText: 'Einen Moment' }).waitFor();
    };
    return { p, pruefe, melde };
  };
  const [buerger, amt] = [await oeffne('handy', 360, 780), await oeffne('pc', 1280, 860)];

  await buerger.p.goto(a.adresse); await buerger.pruefe('anmelden');
  await buerger.p.getByLabel('Benutzername').fill('mina'); await buerger.p.getByLabel('Passwort').fill('falsch'); await buerger.p.getByRole('button', { name: 'Anmelden' }).click();
  await buerger.p.getByText('stimmen nicht').waitFor(); await buerger.pruefe('anmelden-fehler');
  await Promise.all([buerger.melde('mina'), amt.melde('buero', true)]);
  await buerger.pruefe('start'); await amt.pruefe('start');

  // Eine Frage stellen, erst mit fehlenden Angaben.
  await buerger.p.goto(`${a.adresse}/#frage`); await buerger.p.locator('form#frage').waitFor();
  await buerger.p.locator('form#frage button[type=submit]').click(); await buerger.p.locator('#fehlerliste').waitFor(); await buerger.pruefe('frage-fehler');
  await buerger.p.locator('#thema').selectOption('Umzug'); await buerger.p.locator('#nachricht').fill('Was muss ich <b>mitbringen</b>?');
  await buerger.p.locator('form#frage button[type=submit]').click();
  await buerger.p.getByText('Was muss ich <b>mitbringen</b>?').first().waitFor(); await buerger.pruefe('frage');
  const id = new URL(buerger.p.url()).hash.slice(1);
  await amt.p.goto(`${a.adresse}/#${id}`); await amt.p.locator('#auskunft').fill('Bitte den Ausweis.'); await amt.pruefe('frage');
  await amt.p.locator('[data-tun=auskunft], form#auskunft button').first().click(); await amt.p.getByText('Antwort gesendet').waitFor();
  await buerger.p.getByText('Bitte den Ausweis.').waitFor({ timeout: 25_000 }); // kommt ohne Neuladen an

  // Der Rest der Seiten einmal ansehen.
  for (const wo of ['anliegen', 'vorgaenge', 'hilfe', 'mangel', 'mm-018', 'bf-003', 'an-012', 'konto']) { await buerger.p.goto(`${a.adresse}/#${wo}`); await buerger.p.waitForLoadState('networkidle'); await buerger.pruefe(wo); }
  for (const wo of ['vorgaenge', 'an-015', 'konto', 'vf-012']) { await amt.p.goto(`${a.adresse}/#${wo}`); await amt.p.waitForLoadState('networkidle'); await amt.pruefe(wo); }

  // Nach dem Abmelden zeigt auch „Zurück“ nichts mehr.
  await buerger.p.getByRole('button', { name: 'Abmelden', exact: true }).click(); await buerger.p.getByRole('heading', { name: 'Anmelden' }).waitFor();
  await buerger.p.goBack().catch(() => {}); await buerger.p.waitForLoadState('networkidle');
  if (await buerger.p.getByText('Mina Musterkind').count()) beanstande('Nach dem Abmelden ist das Konto noch zu sehen');

  // Der Verein, dunkel und am Rechner.
  const kim = await oeffne('dunkel', 1280, 860, true); await kim.melde('kim');
  await kim.p.goto(`${a.adresse}/#als-verein/vf-011`); await kim.p.getByText('Handballtore').first().waitFor(); await kim.pruefe('verein');
  await kim.p.goto(`${a.adresse}/#zuschuss`); await kim.p.locator('#kosten').fill('3000'); await kim.pruefe('antrag');
  const kasse = await oeffne('kasse', 820, 1100); await kasse.melde('kasse', true);
  await kasse.p.goto(`${a.adresse}/#haushalt`); await kasse.p.waitForLoadState('networkidle'); await kasse.pruefe('haushalt');
  await kasse.p.locator('[data-tun=kopieren]').click(); await kasse.p.getByText('Liste kopiert').waitFor();
} catch (f) { beanstande('Abgebrochen:', f instanceof Error ? f.message : f); } finally { await b.close(); await a.stoppe(); }
console.log(`Beanstandungen: ${schlecht}`);
process.exitCode = schlecht ? 1 : 0;
