// Nimmt die Bilder der Demo für die Startseite neu auf. Vorher „npm run bauen“ und „npm run ansehen“.
const { chromium } = require('playwright');
const path = require('node:path');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1000, height: 640 }, deviceScaleFactor: 1.5 });
  for (const [name, marke] of [['verein', 'verein-start'], ['amt', 'amt-start']]) {
    await p.goto('about:blank'); await p.goto(`http://localhost:8080/demo/index.html#${marke}`);
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(200);
    await p.screenshot({ path: path.join(__dirname, `../webseite/bilder/demo-${name}.png`) });
  }
  await b.close();
})();
