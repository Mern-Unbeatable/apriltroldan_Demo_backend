import { bjsPageProduct, fetchBjsProduct } from "../services/bjs.service.js";
import { fetchSamsClubProduct } from "../services/samsClub.service.js";
import { fetchWalmartProduct } from "../services/walmart.service.js";
import { pickCheapest } from "../utils/calculateUnitPrice.js";

const PRODUCTS = [
  {
    id: "doritos-nacho-1oz",
    brand: "Doritos",
    name: "Doritos Nacho Cheese",
    flavor: "Nacho Cheese",
    size: "1 oz",
    productType: "Tortilla chips",
    description: "Individual 1 oz snack bags, compared as a club case.",
    retailers: [
      {
        id: "walmart",
        name: "Walmart",
        url:
          process.env.WALMART_DORITOS_URL ||
          "https://www.walmart.com/ip/Doritos-Nacho-Cheese-Tortilla-Chips-1-oz-bags-50-ct/439874222",
      },
      {
        id: "bjs",
        name: "BJ's Wholesale Club",
        url:
          process.env.BJS_PRODUCT_URL ||
          "https://www.bjs.com/product/doritos-nacho-cheese-chips-50-pk1-oz/3000000000000139887/",
      },
      {
        id: "sams",
        name: "Sam's Club",
        url:
          process.env.SAMS_CLUB_PRODUCT_URL ||
          "https://www.samsclub.com/ip/doritos-nacho-cheese-tortilla-chips/13568051663",
      },
    ],
  },
  {
    id: "lays-classic-1oz",
    brand: "Lay's",
    name: "Potato Chips",
    flavor: "Classic",
    size: "1 oz",
    productType: "Potato chips",
    description: "Lay's Classic potato chips, 50 single-serve 1 oz bags.",
    retailers: [
      {
        id: "walmart",
        name: "Walmart",
        url:
          process.env.WALMART_CHIPS_URL ||
          "https://www.walmart.com/ip/Lay-s-Classic-Potato-Chips-1-oz-50-ct/898197615",
      },
      {
        id: "bjs",
        name: "BJ's Wholesale Club",
        url:
          process.env.BJS_CHIPS_URL ||
          "https://www.bjs.com/product/lays-classic-potato-chips-50-pk1-oz/3000000000000139873/",
      },
      {
        id: "sams",
        name: "Sam's Club",
        url:
          process.env.SAMS_CHIPS_URL ||
          "https://www.samsclub.com/ip/lay-regular-potato-chips/13744367143",
      },
    ],
  },
];

function publicProduct(product) {
  return {
    id: product.id,
    brand: product.brand,
    name: product.name,
    flavor: product.flavor,
    size: product.size,
    productType: product.productType,
    description: product.description,
    retailers: product.retailers.map((retailer) => ({
      id: retailer.id,
      name: retailer.name,
      url: retailer.url,
    })),
  };
}

let cache = {
  zipCode: process.env.DEFAULT_ZIP || "19103",
  fetchedAt: new Date().toISOString(),
  products: PRODUCTS.map((product) => ({
    ...publicProduct(product),
    retailers: product.retailers
      .filter((retailer) => retailer.id === "bjs")
      .map((retailer) => bjsPageProduct(retailer.url))
      .filter(Boolean)
      .map((retailer) => ({ ...retailer, productId: product.id })),
    errors: [],
  })),
};

let refreshInFlight = null;

function buildPayload(state) {
  const products = state.products.map((product) => {
    const priced = product.retailers.filter((retailer) => retailer.unitPrice != null);
    return {
      ...publicProduct(product),
      retailers: product.retailers,
      cheapestRetailer: pickCheapest(priced)?.name ?? null,
      errors: product.errors || [],
    };
  });

  return {
    zipCode: state.zipCode,
    fetchedAt: state.fetchedAt,
    products,
    stale: products.some((product) => product.retailers.some((retailer) => retailer.stale)),
  };
}

function failedRetailer(product, retailer, error) {
  return {
    id: retailer.id,
    productId: product.id,
    name: retailer.name,
    url: retailer.url,
    status: "error",
    message: error?.message || "Price collection failed.",
    httpStatus: error?.status || 502,
    title: null,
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

export function getProduct(_req, res) {
  res.json({
    defaultZip: process.env.DEFAULT_ZIP || "19103",
    products: PRODUCTS.map(publicProduct),
    note: "Walmart, BJ's, and Sam's Club scrapers collect by product URL. The ZIP code is saved with this comparison, but these scrapers do not select a store by ZIP.",
  });
}

export function getPrices(_req, res) {
  res.json(buildPayload(cache));
}

async function collectRetailer(product, retailer) {
  try {
    const fetchers = {
      bjs: fetchBjsProduct,
      sams: fetchSamsClubProduct,
      walmart: fetchWalmartProduct,
    };
    const fetched = await fetchers[retailer.id](retailer.url);
    return { ...fetched, productId: product.id, url: fetched.url || retailer.url };
  } catch (error) {
    return failedRetailer(product, retailer, error);
  }
}

async function runRefresh(zipCode) {
  const incoming = await Promise.all(
    PRODUCTS.flatMap((product) => product.retailers.map((retailer) => collectRetailer(product, retailer))),
  );

  const products = PRODUCTS.map((product) => {
    const previous = cache.products.find((item) => item.id === product.id);
    const previousById = new Map((previous?.retailers || []).map((retailer) => [retailer.id, retailer]));
    const errors = [];
    const retailers = product.retailers.map((retailer) => {
      const next =
        incoming.find((item) => item.productId === product.id && item.id === retailer.id) ||
        failedRetailer(product, retailer);
      if (next.status === "ok") return { ...next, stale: false };

      errors.push({ retailer: next.name, message: next.message });
      const prior = previousById.get(retailer.id);
      if (prior?.unitPrice != null) return { ...prior, stale: true, message: next.message };
      return { ...next, stale: false };
    });

    return { ...publicProduct(product), retailers, errors };
  });

  cache = {
    zipCode: zipCode || cache.zipCode,
    fetchedAt: new Date().toISOString(),
    products,
  };

  for (const product of products) {
    for (const retailer of product.retailers) {
      console.log(`${product.name} / ${retailer.name}: ${retailer.stale ? "stale" : retailer.status}`);
    }
  }

  return buildPayload(cache);
}

export async function refreshPrices(req, res) {
  if (refreshInFlight) {
    return res.status(409).json({ message: "A price refresh is already running." });
  }

  const zipCode = String(req.body?.zipCode || cache.zipCode || process.env.DEFAULT_ZIP || "").trim();
  if (zipCode && !/^\d{5}$/.test(zipCode)) {
    return res.status(400).json({ message: "ZIP code must be 5 digits." });
  }

  if (!process.env.BRIGHT_DATA_API_TOKEN) {
    return res.status(503).json({
      message: "Bright Data API token is missing. Add BRIGHT_DATA_API_TOKEN to backend/.env, then refresh.",
      ...buildPayload(cache),
    });
  }

  const job = runRefresh(zipCode);
  refreshInFlight = job;

  try {
    const payload = await job;
    const hasPrice = payload.products.some((product) =>
      product.retailers.some((retailer) => retailer.status === "ok" || retailer.stale),
    );
    return res.status(hasPrice ? 200 : 502).json(payload);
  } catch (error) {
    return res.status(error.status || 500).json({
      message: error.message || "Price refresh failed.",
      ...buildPayload(cache),
    });
  } finally {
    refreshInFlight = null;
  }
}
