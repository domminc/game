import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { createRun, rules } from "../src/game.ts";
import { freshSave } from "../src/save.ts";

test("built game keeps progress, the star gift, shop and garden usable", { timeout: 45000 }, async () => {
  const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
  let browser;
  try {
    browser = await chromium.launch(process.env.CHROMIUM_PATH ? {
      executablePath: process.env.CHROMIUM_PATH,
      args: ["--no-sandbox"],
    } : {});
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/api/health", (route) => route.fulfill({ json: { storage: "device" } }));
    const prepare = freshSave();
    prepare.completed = [1, 2, 3, 4];
    prepare.coins = 100;
    prepare.run = createRun(5, 5, "browser-reward", () => 0.25);
    const { fruit, goal } = rules(5, 5);
    prepare.run.board.fill(fruit);
    prepare.run.counts[fruit] = goal - 1;
    await page.addInitScript((save) => {
      const key = "little-orchard-v2";
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(save));
    }, prepare);
    await page.goto(server.resolvedUrls.local[0] + "#play");
    await page.locator('[data-tile="0"]').click();
    await page.waitForURL("**/#reward");
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("little-orchard-v2")));
    assert.equal((await saved()).inventory.duckFloat, 1);
    assert.equal((await saved()).completed.length, 5);

    await page.locator('.bottom-nav [data-page="shop"]').click();
    assert.equal(await page.locator(".shop-item").count(), 48);
    await page.locator('[data-action="shop-filter"][data-category="nature"]').click();
    assert.equal(await page.locator(".shop-item").count(), 12);
    const before = (await saved()).coins;
    await page.locator('[data-action="buy"][data-decor="flower"]').click();
    await page.locator('[data-action="buy-confirm"]').click();
    assert.equal((await saved()).coins, before - 30);
    // 꾸미기 묶음은 판매 전 미리보기만 보여 주고, 결제로 이어지지 않는다.
    await page.locator('.pack-feature [data-action="pack"]').click();
    assert.equal(await page.locator("dialog .pending-chip").count(), 1);
    await page.locator('dialog [data-action="parent"]').click();
    await page.locator('dialog [data-action="purchase-check"]').click();
    await page.locator('dialog [data-action="purchase-cancel"]').click();
    assert.equal((await saved()).coins, before - 30);
    await page.locator('dialog .dialog-close').click();

    await page.locator('.bottom-nav [data-page="garden"]').click();
    await page.locator('[data-action="edit"]').click();
    const asset = page.locator('[data-action="pick"][data-decor="flower"] .inventory-art');
    await asset.scrollIntoViewIfNeeded();
    const origin = await asset.boundingBox();
    const stage = await page.locator(".garden-viewport").boundingBox();
    assert.ok(origin && stage);
    await page.mouse.move(origin.x + origin.width / 2, origin.y + origin.height / 2);
    await page.mouse.down();
    await page.mouse.move(stage.x + stage.width / 2, stage.y + stage.height / 2, { steps: 15 });
    await page.mouse.up();
    await page.locator("[data-placement]").waitFor();
    assert.ok(await page.locator(".garden-viewport").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await page.locator('[data-action="garden-save"]').click();
    await page.reload();
    await page.locator("[data-placement]").waitFor();
    assert.equal((await saved()).placements[0].decor, "flower");
    assert.equal((await saved()).inventory.duckFloat, 1);
    const scene = page.locator("#garden-stage");
    const background = await scene.locator(".pool-base img").getAttribute("src");
    const layout = () => scene.locator("[data-placement]").evaluateAll(items =>
      items.map(item => [item.dataset.placement, item.style.left, item.style.top]));
    const gardenLayout = await layout();
    await page.locator('.bottom-nav [data-page="home"]').click();
    assert.equal(await page.locator(".level-tile").count(), 20);
    assert.equal(await page.locator(".level-tile.done").count(), 5);
    assert.equal(await scene.locator(".pool-base img").getAttribute("src"), background);
    assert.deepEqual(await layout(), gardenLayout);
    assert.deepEqual(errors, []);
  } finally {
    try {
      await browser?.close();
    } finally {
      await new Promise((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
    }
  }
});
