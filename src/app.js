import "dotenv/config";
import cors from "cors";
import express from "express";
import priceRoutes from "./routes/price.routes.js";

const app = express();

const allowedOrigins = new Set([
  "https://apriltroldan.maktechgroup.tech",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
  }),
);
app.use(express.json({ limit: "1mb" }));

app.get("/", (_req, res) => {
  res.json({
    message: "VendPrice API is working.",
  });
});

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    brightDataConfigured: Boolean(process.env.BRIGHT_DATA_API_TOKEN),
  });
});

app.use("/api", priceRoutes);

app.use((error, _req, res, _next) => {
  res.status(error.status || 500).json({
    message: error.message || "Server error",
  });
});

const port = Number(process.env.PORT) || 3000;

app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});

export default app;
