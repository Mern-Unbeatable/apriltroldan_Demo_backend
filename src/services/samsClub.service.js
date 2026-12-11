import { scrapeProductUrl } from "./brightData.service.js";
import { normalizeProduct } from "../utils/normalizeProduct.js";

const DEFAULT_DATASET_ID = "gd_mljead55j96getj3h";
const DEFAULT_URL =
  "https://www.samsclub.com/ip/doritos-nacho-cheese-tortilla-chips/13568051663";

export function getSamsClubTarget() {
  return {
    id: "sams",
    name: "Sam's Club",
    datasetId: process.env.SAMS_CLUB_DATASET_ID || DEFAULT_DATASET_ID,
    url: process.env.SAMS_CLUB_PRODUCT_URL || DEFAULT_URL,
  };
}

export async function fetchSamsClubProduct(url = getSamsClubTarget().url) {
  const target = { ...getSamsClubTarget(), url };
  const record = await scrapeProductUrl({
    datasetId: target.datasetId,
    url: target.url,
    waitMs: 10 * 60 * 1000,
  });
  return normalizeProduct(record, target);
}
