import axios from "axios";

const SCRAPE_URL = "https://api.brightdata.com/datasets/v3/scrape";

function wait(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function asRecords(data) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.records)) return data.records;
  if (typeof data === "string") {
    return data
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .flatMap((line) => {
        try {
          const parsed = JSON.parse(line);
          return Array.isArray(parsed) ? parsed : [parsed];
        } catch {
          return [];
        }
      });
  }
  if (
    data &&
    typeof data === "object" &&
    (data.title || data.url || data.error || data.error_code || data.final_price || data.price)
  ) {
    return [data];
  }
  return [];
}

function toBrightDataError(error) {
  if (error.response) {
    const body = error.response.data;
    const detail =
      typeof body === "string"
        ? body
        : body?.message || body?.error || body?.error_message;
    const wrapped = new Error(detail || `Bright Data request failed (${error.response.status}).`);
    wrapped.status = error.response.status >= 500 ? 502 : error.response.status;
    return wrapped;
  }

  if (error.code === "ECONNABORTED") {
    const wrapped = new Error("Bright Data took too long to respond.");
    wrapped.status = 504;
    return wrapped;
  }

  return error;
}

async function downloadSnapshot(snapshotId, token, waitMs) {
  if (!snapshotId) {
    const error = new Error("Bright Data did not return a snapshot id.");
    error.status = 502;
    throw error;
  }

  const deadline = Date.now() + waitMs;

  while (Date.now() < deadline) {
    let progress;
    try {
      progress = await axios.get(
        `https://api.brightdata.com/datasets/v3/progress/${snapshotId}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          timeout: 20000,
        },
      );
    } catch (error) {
      throw toBrightDataError(error);
    }

    const status = progress.data?.status;
    console.log(`Bright Data ${snapshotId}: ${status || "unknown"}`);
    if (status === "ready") {
      try {
        const snapshot = await axios.get(
          `https://api.brightdata.com/datasets/v3/snapshot/${snapshotId}`,
          {
            params: { format: "json" },
            headers: { Authorization: `Bearer ${token}` },
            timeout: 30000,
          },
        );
        const records = asRecords(snapshot.data);
        if (!records.length) {
          const error = new Error("Bright Data snapshot was empty.");
          error.status = 502;
          throw error;
        }
        return records[0];
      } catch (error) {
        if (error.status) throw error;
        throw toBrightDataError(error);
      }
    }

    if (status === "failed" || status === "canceled") {
      const error = new Error(
        progress.data?.error_message || `Bright Data snapshot ${status}.`,
      );
      error.status = 502;
      throw error;
    }

    await wait(10000);
  }

  const minutes = Math.max(1, Math.round(waitMs / 60000));
  const error = new Error(`Bright Data did not finish within ${minutes} minutes.`);
  error.status = 504;
  throw error;
}

export async function scrapeProductUrl({ datasetId, url, zipcode, waitMs = 6 * 60 * 1000 }) {
  const token = process.env.BRIGHT_DATA_API_TOKEN;
  if (!token) {
    const error = new Error(
      "Bright Data API token is missing. Add BRIGHT_DATA_API_TOKEN to backend/.env, then refresh.",
    );
    error.status = 503;
    throw error;
  }

  if (!datasetId || !url) {
    const error = new Error("A Bright Data dataset id and product URL are required.");
    error.status = 500;
    throw error;
  }

  const input = { url };
  if (zipcode) input.zipcode = String(zipcode);

  let response;
  try {
    response = await axios.post(
      SCRAPE_URL,
      { input: [input] },
      {
        params: {
          dataset_id: datasetId,
          format: "json",
          include_errors: true,
        },
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        timeout: 90000,
        validateStatus: (status) => status === 200 || status === 202,
      },
    );
  } catch (error) {
    throw toBrightDataError(error);
  }

  if (response.status === 202) {
    return downloadSnapshot(response.data?.snapshot_id, token, waitMs);
  }

  const records = asRecords(response.data);
  if (!records.length) {
    const error = new Error("Bright Data returned no product record.");
    error.status = 502;
    throw error;
  }

  return records[0];
}
