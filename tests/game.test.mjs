import assert from "node:assert/strict";
import test from "node:test";
import { DECOR, SHOP_CATEGORIES, STAR_GIFTS } from "../src/catalog.ts";
import { collected, createRun, move, rules } from "../src/game.ts";
import { complete, freshSave, purchase, readSave, stars } from "../src/save.ts";
import { transition } from "../src/protocol.ts";

test("non-target fruit can be cleared without contributing to the goal", () => {
  const run = createRun(1, 5, "fruit-test", () => 0.25);
  run.board.fill("grape");
  const result = move(run, 0, true, () => 0.25);
  assert.ok(result.removed.length >= 2);
  assert.equal(collected(result.run), 0);
  assert.equal(result.run.counts.strawberry, 0);
});

test("every 15 stars grants one decoration and replays do not grant it again", () => {
  let save = freshSave();
  for (let level = 1; level <= 30; level++) {
    const run = createRun(level, 6, "reward-test", () => 0.25);
    const rule = rules(level, 6);
    run.counts[rule.fruit] = rule.goal;
    run.ice.fill(false);
    run.status = "won";
    const result = complete(save, run);
    const decorations = result.gifts.filter((id) => DECOR.find((item) => item.id === id).cost > 0);
    assert.deepEqual(decorations, STAR_GIFTS.filter((gift) => gift.at === level * 3).map((gift) => gift.id));
    assert.equal(stars(result.save), level * 3);
    assert.equal(complete(result.save, run).first, false);
    save = result.save;
  }
  assert.deepEqual(readSave(JSON.stringify(save)).inventory, save.inventory);
});

test("the shop catalog, coin debit and legacy save migration agree", () => {
  for (const { id } of SHOP_CATEGORIES) {
    assert.equal(DECOR.filter((item) => item.category === id && item.cost > 0).length, 12);
  }
  const save = readSave(JSON.stringify({ version: 2, completed: [1, 2, 3, 4, 5], coins: 500, inventory: { flower: 5 } }));
  assert.equal(save.version, 3);
  assert.equal(save.inventory.flower, 5);
  assert.equal(save.inventory.duckFloat, 1);
  const bought = purchase(save, "flower");
  assert.equal(bought.coins, 470);
  assert.equal(bought.inventory.flower, 6);
});

test("server rejects credits and placements beyond inventory", () => {
  const state = freshSave();
  assert.throws(() => transition(state, { type: "purchaseCoins", amount: 1000 }, () => "unused"), { status: 400 });
  const placement = { uid: "flower1", decor: "flower", x: 20, y: 30, rotation: 0, scale: 1 };
  assert.throws(() => transition(state, { type: "layout", theme: "day", placements: [placement, { ...placement, uid: "flower2" }] }, () => "unused"), { status: 400 });
});
