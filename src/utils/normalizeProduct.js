import { calculateUnitPrice } from "./calculateUnitPrice.js";

const PACK_PRICE_FIELDS = [
  "final_price",
  "current_price",
  "sale_price",
  "price",
  "member_price",
  "offer_price",
  "initial_price",
  "list_price",
];

const PACK_QUANTITY_FIELDS = [
  "pack_quantity",
  "pack_count",
  "units_per_pack",
  "number_of_units",
  "item_count",
];

function parseMoney(value) {
  if (value == null || value === "") return null;

  if (typeof value === "number" && Number.isFinite(value)) {
    return { amount: value };
  }

  if (typeof value === "string") {
    const amount = Number(value.replace(/[^0-9.]/g, ""));
    if (!Number.isFinite(amount) || value.replace(/[^0-9.]/g, "") === "") return null;
    let currency = "USD";
    if (value.includes("€")) currency = "EUR";
    if (value.includes("£")) currency = "GBP";
    return { amount, currency };
  }

  if (typeof value === "object") {
    const nested = parseMoney(value.value ?? value.amount ?? value.price ?? value.final);
    if (!nested) return null;
    return { amount: nested.amount, currency: value.currency || nested.currency };
  }

  return null;
}

function readPackPrice(record) {
  for (const field of PACK_PRICE_FIELDS) {
    const parsed = parseMoney(record[field]);
    if (parsed) {
      return {
        amount: parsed.amount,
        currency: parsed.currency || record.currency || "USD",
      };
    }
  }

  return null;
}

function parsePackQuantityFromText(text) {
  if (!text) return null;

  const patterns = [
    /(\d+)\s*(?:pk|packs|pack|ct|count|bags|bag)\b/i,
    /(\d+)\s*x\s*\d+(?:\.\d+)?\s*oz\b/i,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (!match) continue;
    const quantity = Number(match[1]);
    if (quantity > 0 && quantity < 10000) return quantity;
  }

  return null;
}

function readPackQuantity(record, title) {
  for (const field of PACK_QUANTITY_FIELDS) {
    const quantity = Number(record[field]);
    if (Number.isInteger(quantity) && quantity > 0 && quantity < 10000) return quantity;
  }

  return parsePackQuantityFromText(title);
}

function readSize(record, title) {
  const explicit = record.size || record.unit_size || record.serving_size;
  if (typeof explicit === "string" && /\d/.test(explicit)) return explicit.trim();

  const match = String(title || "").match(/(\d+(?:\.\d+)?)\s*oz\b/i);
  return match ? `${match[1]} oz` : null;
}

function readImage(record) {
  if (typeof record.image === "string") return record.image;
  if (typeof record.main_image === "string") return record.main_image;
  if (typeof record.image_url === "string") return record.image_url;
  if (typeof record.primary_image?.url === "string") return record.primary_image.url;

  if (Array.isArray(record.images) && record.images.length) {
    const first = record.images[0];
    if (typeof first === "string") return first;
    if (typeof first?.url === "string") return first.url;
  }

  return null;
}

function readAvailability(record) {
  if (typeof record.availability === "string" && record.availability.trim()) {
    return record.availability.trim();
  }
  if (typeof record.stock_status === "string" && record.stock_status.trim()) {
    return record.stock_status.trim();
  }
  if (typeof record.in_stock === "boolean") {
    return record.in_stock ? "In stock" : "Out of stock";
  }
  return null;
}

function blankRetailer(retailer, status, message) {
  return {
    id: retailer.id,
    name: retailer.name,
    status,
    message,
    title: null,
    url: retailer.url,
    image: null,
    packPrice: null,
    packQuantity: null,
    unitPrice: null,
    currency: "USD",
    size: null,
    availability: null,
    upc: null,
    collectedAt: null,
    missing: [],
    stale: false,
  };
}

export function normalizeProduct(record, retailer) {
  const source = record && typeof record === "object" ? record : {};

  if (source.error || source.error_code) {
    return blankRetailer(
      retailer,
      "error",
      String(source.error || source.error_code),
    );
  }

  const title = source.title || source.name || null;
  const price = readPackPrice(source);
  const packQuantity = readPackQuantity(source, title);
  const unitPrice =
    price && packQuantity ? calculateUnitPrice(price.amount, packQuantity) : null;
  const missing = [];

  if (!title) missing.push("title");
  if (!price) missing.push("price");
  if (!packQuantity) missing.push("packQuantity");

  const status = price && packQuantity ? "ok" : "incomplete";

  return {
    id: retailer.id,
    name: retailer.name,
    status,
    message:
      status === "ok"
        ? null
        : `The scraper record is missing ${missing.join(" and ")}.`,
    title,
    url: source.url || retailer.url,
    image: readImage(source),
    packPrice: price?.amount ?? null,
    packQuantity,
    unitPrice,
    currency: price?.currency || source.currency || "USD",
    size: readSize(source, title),
    availability: readAvailability(source),
    upc: source.upc || source.gtin || source.model_number || null,
    collectedAt: source.timestamp || source.collected_at || new Date().toISOString(),
    missing,
    stale: false,
  };
}
