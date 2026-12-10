import { fetchBjsProduct, getBjsTarget } from "../services/bjs.service.js";
import { fetchSamsClubProduct, getSamsClubTarget } from "../services/samsClub.service.js";
import { pickCheapest } from "../utils/calculateUnitPrice.js";

const DEMO_PRODUCT = {
  id: "doritos-nacho-1oz",
  brand: "Doritos",
  name: "Doritos Nacho Cheese",
  flavor: "Nacho Cheese",
  size: "1 oz",
  productType: "Tortilla chips",
  description: "Individual 1 oz snack bags, compared as a club case.",
};

let cache = {
  product: DEMO_PRODUCT,
  zipCode: process.env.DEFAULT_ZIP || "19103",
  fetchedAt: null,
  retailers: [],
  errors: [],
};

let refreshInFlight = null;

function buildPayload(state) {
  const priced = state.retailers.filter((retailer) => retailer.unitPrice != null);
  const cheapest = pickCheapest(priced);

  return {
    product: state.product.name,
    brand: state.product.brand,
    flavor: state.product.flavor,
    size: state.product.size,
    zipCode: state.zipCode,
    fetchedAt: state.fetchedAt,
    retailers: state.retailers,
    cheapestRetailer: cheapest?.name ?? null,
    errors: state.errors,
    stale: state.retailers.some((retailer) => retailer.stale),
  };
}

export function getProduct(_req, res) {
  const bjs = getBjsTarget();
  const sams = getSamsClubTarget();

  res.json({
    ...DEMO_PRODUCT,
    defaultZip: process.env.DEFAULT_ZIP || "19103",
    retailers: [
      { id: bjs.id, name: bjs.name, url: bjs.url },
      { id: sams.id, name: sams.name, url: sams.url },
    ],
    note: "BJ's and Sam's Club product scrapers collect by product URL. The ZIP code is saved with this comparison, but these scrapers do not select a club by ZIP.",
  });
}

export function getPrices(_req, res) {
  res.json(buildPayload(cache));
}

async function runRefresh(zipCode) {
  const jobs = [
    { fetch: fetchBjsProduct, id: "bjs", name: "BJ's Wholesale Club", url: getBjsTarget().url },
    { fetch: fetchSamsClubProduct, id: "sams", name: "Sam's Club", url: getSamsClubTarget().url },
  ];

  const incoming = await Promise.all(
    jobs.map(async (job) => {
      try {
        return await job.fetch();
      } catch (error) {
        return {
          id: job.id,
          name: job.name,
          url: job.url,
          status: "error",
          message: error.message || "Price collection failed.",
          httpStatus: error.status || 502,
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
    }),
  );

  const previousById = new Map(cache.retailers.map((retailer) => [retailer.id, retailer]));
  const errors = [];
  const retailers = incoming.map((next) => {
    if (next.status === "ok") return { ...next, stale: false };

    errors.push({ retailer: next.name, message: next.message });
    const previous = previousById.get(next.id);
    if (previous?.unitPrice != null) {
      return { ...previous, stale: true, message: next.message };
    }
    return { ...next, stale: false };
  });

  cache = {
    ...cache,
    zipCode: zipCode || cache.zipCode,
    fetchedAt: new Date().toISOString(),
    retailers,
    errors,
  };

  for (const retailer of retailers) {
    console.log(`${retailer.name}: ${retailer.stale ? "stale" : retailer.status}`);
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
      message:
        "Bright Data API token is missing. Add BRIGHT_DATA_API_TOKEN to backend/.env, then refresh.",
      ...buildPayload(cache),
    });
  }

  const job = runRefresh(zipCode);
  refreshInFlight = job;

  try {
    const payload = await job;
    const hasPrice = payload.retailers.some(
      (retailer) => retailer.status === "ok" || retailer.stale,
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
