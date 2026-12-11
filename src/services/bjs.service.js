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

export async function fetchBjsProduct(url = getBjsTarget().url) {
  const target = { ...getBjsTarget(), url };
  const record = await scrapeProductUrl({
    datasetId: target.datasetId,
    url: target.url,
    waitMs: 6 * 60 * 1000,
  });
  return normalizeProduct(record, target);
}
