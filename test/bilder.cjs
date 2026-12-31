// Nimmt die Bilder der Beispielkonten für die Startseite neu auf. Vorher „npm run bauen“ und „npm run ansehen“.
const { chromium } = require('playwright');
const path = require('node:path');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 750, height: 1400 }, deviceScaleFactor: 2 });
  for (const name of ['buerger', 'kommune']) {
    await p.goto(`http://localhost:8080/beispiel-${name}.html`);
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(200);
    const y = await p.evaluate(() => document.querySelector('#konto').getBoundingClientRect().top); // nur der Inhalt, sonst ist die Schrift auf der Startseite zu klein
    await p.screenshot({ path: path.join(__dirname, `../webseite/bilder/beispiel-${name}.png`), clip: { x: 0, y, width: 750, height: 530 } });
  }
  await b.close();
})();
