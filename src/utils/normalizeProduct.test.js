import assert from "node:assert/strict";
import test from "node:test";
import { normalizeProduct } from "./normalizeProduct.js";

const sams = {
  id: "sams",
  name: "Sam's Club",
  url: "https://www.samsclub.com/p/doritos-nacho-cheese-tortilla-chips/prod14220235",
};

test("normalizes a priced club case into a per-bag price", () => {
  const product = normalizeProduct(
    {
      title: "Doritos Nacho Cheese Tortilla Chips, 1 oz., 50 pk.",
      final_price: 18.98,
      currency: "USD",
      url: sams.url,
      timestamp: "2026-12-10",
      in_stock: true,
    },
    sams,
  );

  assert.equal(product.status, "ok");
  assert.equal(product.packPrice, 18.98);
  assert.equal(product.packQuantity, 50);
  assert.equal(product.unitPrice, 0.3796);
  assert.equal(product.size, "1 oz");
  assert.equal(product.availability, "In stock");
  assert.equal(product.collectedAt, "2026-12-10");
});

test("reads a currency string and an explicit pack count", () => {
  const product = normalizeProduct(
    {
      title: "Doritos Nacho Cheese",
      price: "$18.99",
      pack_quantity: 40,
    },
    { id: "bjs", name: "BJ's Wholesale Club", url: "https://www.bjs.com/product/example" },
  );

  assert.equal(product.packPrice, 18.99);
  assert.equal(product.packQuantity, 40);
  assert.equal(product.unitPrice, 0.4748);
  assert.equal(product.currency, "USD");
});

test("does not invent a price when the scraper omits it", () => {
  const product = normalizeProduct(
    {
      title: "Doritos Nacho Cheese Chips, 50 pk.",
      timestamp: "2026-12-02",
    },
    { id: "bjs", name: "BJ's Wholesale Club", url: "https://www.bjs.com/product/example" },
  );

  assert.equal(product.status, "incomplete");
  assert.equal(product.packPrice, null);
  assert.equal(product.unitPrice, null);
  assert.equal(product.packQuantity, 50);
  assert.deepEqual(product.missing, ["price"]);
});

test("surfaces a scraper error instead of a blank price", () => {
  const product = normalizeProduct(
    { error: "Input validation failed" },
    sams,
  );

  assert.equal(product.status, "error");
  assert.equal(product.message, "Input validation failed");
  assert.equal(product.packPrice, null);
});
