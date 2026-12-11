import { scrapeProductUrl } from "./brightData.service.js";
import { normalizeProduct } from "../utils/normalizeProduct.js";

const DEFAULT_DATASET_ID = "gd_l95fol7l1ru6rlo116";

export function getWalmartTarget(url) {
  return {
    id: "walmart",
    name: "Walmart",
    datasetId: process.env.WALMART_DATASET_ID || DEFAULT_DATASET_ID,
    url,
  };
}

export async function fetchWalmartProduct(url) {
  const target = getWalmartTarget(url);
  const record = await scrapeProductUrl({
    datasetId: target.datasetId,
    url: target.url,
  });
  return normalizeProduct(record, target);
}
