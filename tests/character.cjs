// Test the public character badge separately from the private board.
const { chromium } = require('playwright');
const fs = require('fs'),
  path = require('path'),
  assert = require('node:assert/strict');
const live = process.argv.includes('--live');
(async () => {
  const browser = await chromium.launch();
  try {
    const root = 'https://starhopper.florianp.com/';
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    page.setDefaultTimeout(10000);
    if (!live) {
      const src = fs.readFileSync(
        path.join(__dirname, '../tools/ride-host/worker.js'),
        'utf8',
      );
      const header = src.split('<style>')[1].split('</style>')[0],
        card = src.split('main.append(\x60')[1].split('\x60,')[0];
      await page.route(root + '**', (r) =>
        r.fulfill({
          contentType: 'text/html',
          body:
            '<!doctype html><meta name=viewport content="width=device-width"><style>' +
            header +
            '</style><main>' +
            card +
            '</main>',
        }),
      );
    }
    await page.goto(root + '?hero=floai', { waitUntil: 'domcontentloaded' });
    const card = page.locator('.fp-character-profile');
    await page.waitForFunction(
      () =>
        document.querySelector('.fp-character-profile img')?.naturalWidth > 0 &&
        document.querySelector('.fp-character-profile span').textContent ===
          'FloAI',
    );
    assert.equal(
      await card.locator('a').getAttribute('href'),
      'https://florianp.com/characters/?game=star&hero=floai',
    );
    for (const w of [320, 390, 1000]) {
      await page.setViewportSize({ width: w, height: 765 });
      const box = await card.boundingBox();
      assert(box && box.width <= w && box.x >= 0);
    }
    if (process.env.CAPTURE_DIR)
      await card.screenshot({ path: process.env.CAPTURE_DIR + '/pilot.png' });
    await page.goto(root, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      () =>
        document.querySelector('.fp-character-profile span')?.textContent ===
        'FloAI',
    );
    await page.goto(root + '?hero=retired', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      () =>
        document.querySelector('.fp-character-profile span')?.textContent ===
        'FloAI',
    );
    if (live) {
      await page.goto(root + '?hero=charmander', {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForFunction(
        () =>
          document.querySelector('.fp-character-profile span')?.textContent ===
          'Salamèche',
      );
      assert(await page.locator('#transport').isVisible());
    }
    console.log('Pilot, image, picker and saved choice passed');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 220));
  process.exit(1);
});
