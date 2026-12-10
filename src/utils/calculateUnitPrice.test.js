import assert from "node:assert/strict";
import test from "node:test";
import { calculateUnitPrice, pickCheapest, totalCost } from "./calculateUnitPrice.js";

test("divides case price by the number of bags", () => {
  assert.equal(calculateUnitPrice(18.99, 40), 0.4748);
  assert.equal(calculateUnitPrice(19.98, 50), 0.3996);
});

test("rejects a missing pack quantity", () => {
  assert.equal(calculateUnitPrice(18.99, 0), null);
  assert.equal(calculateUnitPrice("n/a", 50), null);
});

test("rounds a shopping-list total to cents", () => {
  assert.equal(totalCost(0.3796, 100), 37.96);
});

test("picks the lower per-bag price even when that case costs more", () => {
  const cheapest = pickCheapest([
    { name: "BJ's", unitPrice: 0.4748 },
    { name: "Sam's Club", unitPrice: 0.3996 },
  ]);
  assert.equal(cheapest.name, "Sam's Club");
});
