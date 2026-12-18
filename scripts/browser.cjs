// Optional contributor utility. Run from the project root after installing Playwright.
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    page.setDefaultTimeout(20000);
    for (const [width, height] of [
      [1360, 940],
      [390, 844],
      [320, 720],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto(pathToFileURL("index.html").href);
      const el = (id) => page.locator("#" + id);
      async function save(id) {
        const pending = page.waitForEvent("download");
        await el(id).click();
        const download = await pending;
        return readFileSync(await download.path());
      }
      assert.deepEqual(errors, []);
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        "Unexpected page overflow at " + width,
      );
      await page.waitForFunction(() => document.body.dataset.ready === "yes");
      if (width > 320)
        await page.screenshot({
          path: "docs/" + (width === 1360 ? "desktop" : "mobile") + ".png",
          fullPage: true,
        });
      const wait = () => page.waitForFunction(() => document.body.dataset.ready === "yes");
      assert.match(await el("status").innerText(), /within limit/);
      await page.locator(".thumb").first().click();
      await el("close").click();
      const saveFile = async () => {
        const pending = page.waitForEvent("download");
        await page.locator(".ops .primary").first().click();
        return readFileSync(await (await pending).path());
      };
      const jpg = await saveFile();
      assert.ok(jpg.length <= 100000);
      assert.equal(jpg[0], 255);
      await el("target").fill("50");
      await el("mode").selectOption({ index: 1 });
      await el("process").click();
      await wait();
      const pdf = await save("pdf");
      assert.ok(pdf.length <= 50000);
      assert.equal(pdf.toString("ascii", 0, 5), "%PDF-");
      assert.equal((pdf.toString("latin1").match(/\/Type \/Page /g) || []).length, 3);
      if (process.env.TEST_PDF && width === 1360)
        require("node:fs").writeFileSync(process.env.TEST_PDF, pdf);
      await page.getByText("Later", { exact: true }).first().click();
      assert.equal(await el("pdf").isVisible(), false);
      await el("mode").selectOption({ index: 0 });
      await el("format").selectOption({ index: 1 });
      await el("file").setInputFiles({ name: "new.jpg", mimeType: "image/jpeg", buffer: jpg });
      await page.getByText("new.jpg", { exact: true }).waitFor();
      await wait();
      const webp = await saveFile();
      assert.ok(webp.length <= 50000);
      assert.equal(webp.toString("ascii", 8, 12), "WEBP");
      await el("target").fill("1");
      await el("process").click();
      await el("notice").waitFor();

      assert.deepEqual(errors, []);
      console.log("Browser checks passed at width", width);
    }
  } finally {
    await browser.close();
  }
}
main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
