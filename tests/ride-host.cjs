const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({channel:"chrome"});
  try {
    for (const width of [390,1280]) {
      const page = await browser.newPage({viewport:{width,height:844},isMobile:width===390,hasTouch:width===390});
      const response = await page.goto("https://starhopper.florianp.com/",{timeout:60000});
      assert.equal(response.status(),200);
      assert.match(response.headers()["cache-control"],/no-store/);
      assert.equal(response.headers()["x-robots-tag"],"noindex, nofollow, noarchive");
      assert.equal(await page.locator('meta[name=robots]').first().getAttribute("content"),response.headers()["x-robots-tag"]);
      assert.equal(await page.locator("input[type=password]").count(),0);
      await page.click("#transport");
      await page.waitForFunction(()=>document.querySelector("audio").currentTime>0);
      await page.click("#fullscreen-toggle");
      await page.waitForFunction(()=>document.fullscreenElement || document.body.classList.contains("sh-expanded"));
      console.log(width,"direct play, full screen, robots and cache passed");
    }
  } finally { await browser.close(); }
})();
