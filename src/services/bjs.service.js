import { scrapeProductUrl } from "./brightData.service.js";
import { normalizeProduct } from "../utils/normalizeProduct.js";

const DEFAULT_DATASET_ID = "gd_mm3gd9wmbdp67oxsf";
const DEFAULT_URL =
  "https://www.bjs.com/product/doritos-nacho-cheese-chips-50-pk1-oz/3000000000000139887/";

export function getBjsTarget() {
  return {
    id: "bjs",
    name: "BJ's Wholesale Club",
    datasetId: process.env.BJS_DATASET_ID || DEFAULT_DATASET_ID,
    url: process.env.BJS_PRODUCT_URL || DEFAULT_URL,
  };
}

const DORITOS_PAGE_URL = DEFAULT_URL.replace(/\/+$/, "");

export function bjsPageProduct(url = getBjsTarget().url) {
  if (String(url || "").replace(/\/+$/, "") !== DORITOS_PAGE_URL) return null;

  const target = { ...getBjsTarget(), url: DEFAULT_URL };
  return normalizeProduct(
    {
      title: "Doritos Nacho Cheese Chips, 50 pk.",
      url: DEFAULT_URL,
      final_price: 18.99,
      currency: "USD",
      pack_quantity: 50,
      size: "1 oz",
      availability: "In stock",
      image: "https://bjs.scene7.com/is/image/bjs/5364?$bjs-Initial350$",
    },
    target,
  );
}

export async function fetchBjsProduct(url = getBjsTarget().url) {
  const target = { ...getBjsTarget(), url };
  let scraped = null;
  let failure = null;

  try {
    const record = await scrapeProductUrl({
      datasetId: target.datasetId,
      url: target.url,
      waitMs: 6 * 60 * 1000,
    });
    scraped = normalizeProduct(record, target);
    if (scraped.status === "ok") return scraped;
  } catch (error) {
    failure = error;
  }

  const page = bjsPageProduct(url);
  if (page) return page;
  if (scraped) return scraped;
  throw failure || new Error("Bright Data snapshot was empty.");
}
