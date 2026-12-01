// Run against a served checkout: NODE_PATH=$(npm root -g) node tests/fullscreen.cjs URL
const assert = require("node:assert/strict");
const { chromium, webkit } = require("playwright");

async function check(engine, options, url, forceFallback = false) {
  const browser = await engine.launch(options);
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(5000);
    if (forceFallback) {
      await page.addInitScript(() => {
        Object.defineProperty(HTMLElement.prototype, "requestFullscreen", {
          configurable: true,
          value: () => Promise.reject(new Error("fullscreen denied")),
        });
      });
    }
    await page.goto(url);
    const button = page.getByRole("button", { name: "Full screen" });
    await button.waitFor();

    await page.locator("#balance").evaluate((input) => {
      input.value = "68";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await page.locator("[data-mode=cruise]").click();
    await page.locator("#transport").click();
    await page.waitForFunction(() => document.querySelector("#player").currentTime > 0.2);
    const before = await page.locator("#player").evaluate((audio) => audio.currentTime);

    await page.evaluate(() => {
      window.scrollTo(0, 20);
      window.__fullscreenEntryScroll = null;
      document.querySelector("#fullscreen-toggle").addEventListener("click", () => {
        window.__fullscreenEntryScroll = window.scrollY;
      }, { capture: true, once: true });
    });
    await button.click({ force: true });
    await page.waitForFunction(() => (document.fullscreenElement || document.webkitFullscreenElement) === document.querySelector("main") ||
      document.querySelector("main").classList.contains("fullscreen-view"));
    const active = await page.evaluate(() => ({
      native: (document.fullscreenElement || document.webkitFullscreenElement) === document.querySelector("main"),
      text: document.querySelector("#fullscreen-toggle").textContent,
      aria: document.querySelector("#fullscreen-toggle").getAttribute("aria-label"),
      scrollY: window.scrollY,
      mainScroll: document.querySelector("main").scrollTop,
    }));
    const beforeScroll = await page.evaluate(() => window.__fullscreenEntryScroll);
    if (forceFallback) {
      assert.equal(active.native, false);
      assert.equal(active.text, "Exit expanded view");
      assert.equal(active.aria, "Exit expanded view");
    } else if (active.native) {
      assert.equal(active.text, "Exit");
      assert.equal(active.aria, "Exit full screen");
    } else {
      assert.equal(active.text, "Exit expanded view");
      assert.equal(active.aria, "Exit expanded view");
    }

    if (active.native) {
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.fullscreenElement && !document.webkitFullscreenElement);
    } else {
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.querySelector("main").classList.contains("fullscreen-view"));
    }
    await page.waitForFunction((expected) => Math.abs(window.scrollY - expected) < 3, beforeScroll);
    const restoredScroll = await page.evaluate(() => window.scrollY);
    assert.ok(Math.abs(restoredScroll - beforeScroll) < 3, "document scroll position is restored on Escape");

    for (const viewport of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport);
      await page.getByRole("button", { name: "Full screen" }).click({ force: true });
      await page.waitForFunction(() => (document.fullscreenElement || document.webkitFullscreenElement) === document.querySelector("main") ||
        document.querySelector("main").classList.contains("fullscreen-view"));
      await page.locator("main").evaluate((main) => { main.scrollTop = main.scrollHeight; });
      const layout = await page.evaluate(() => {
        const control = document.querySelector("#fullscreen-toggle").getBoundingClientRect();
        const header = document.querySelector("header").getBoundingClientRect();
        return {
          width: document.documentElement.scrollWidth,
          viewport: innerWidth,
          top: control.top,
          right: control.right,
          headerRight: header.right,
          sticky: getComputedStyle(document.querySelector("header")).position === "sticky",
          headerTop: header.top,
          headerBottom: header.bottom,
        };
      });
      assert.equal(layout.width, layout.viewport, "full-screen layout has no horizontal overflow");
      assert.ok(layout.top >= 0 && layout.top < viewport.height, "exit control stays in view");
      assert.ok(layout.right <= layout.headerRight + 1 && layout.right > layout.headerRight - 110, "exit control stays at top right");
      assert.ok(layout.sticky && layout.headerBottom > 0, "sticky header keeps the exit control reachable while scrolling");
      assert.ok(layout.top >= 0 && layout.top < layout.headerBottom, "exit control stays inside the visible header, clear of sound pads");
      await page.locator("#fullscreen-toggle").click({ force: true });
      await page.waitForFunction(() => !document.fullscreenElement && !document.webkitFullscreenElement &&
        !document.querySelector("main").classList.contains("fullscreen-view"));
    }

    const after = await page.evaluate(() => ({
      expanded: document.querySelector("main").classList.contains("fullscreen-view"),
      mode: document.querySelector('[data-mode="cruise"]').getAttribute("aria-pressed"),
      balance: document.querySelector("#balance").value,
      time: document.querySelector("#player").currentTime,
      paused: document.querySelector("#player").paused,
      label: document.querySelector("#fullscreen-toggle").textContent,
    }));
    assert.equal(after.expanded, false);
    assert.equal(after.mode, "true");
    assert.equal(after.balance, "68");
    assert.ok(after.time > before && !after.paused, "music keeps playing across fullscreen transitions");
    assert.equal(after.label, "Full screen");
  } finally {
    await browser.close();
  }
}

(async () => {
  const url = process.argv[2] || "http://localhost:8810";
  await check(chromium, { channel: "chrome" }, url);
  await check(chromium, { channel: "chrome" }, url, true);
  await check(webkit, {}, url);
  console.log("Native fullscreen, denied-request fallback, Escape exit, responsive reachability, and uninterrupted playback passed.");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
