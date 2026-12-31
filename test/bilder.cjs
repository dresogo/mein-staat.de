// Nimmt die Bilder der Beispielkonten für die Startseite neu auf. Vorher „npm run bauen“ und „npm run ansehen“.
const { chromium } = require('playwright');
const path = require('node:path');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1015, height: 640 }, deviceScaleFactor: 1.5 });
  for (const name of ['buerger', 'kommune']) {
    await p.goto(`http://localhost:8080/beispiel-${name}.html`);
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(200);
    await p.screenshot({ path: path.join(__dirname, `../webseite/bilder/beispiel-${name}.png`), clip: { x: 0, y: 0, width: 1000, height: 640 } });
  }
  await b.close();
})();
