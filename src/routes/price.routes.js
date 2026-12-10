import { Router } from "express";
import { getPrices, getProduct, refreshPrices } from "../controllers/price.controller.js";

const router = Router();

router.get("/products", getProduct);
router.get("/prices", getPrices);
router.post("/prices/refresh", refreshPrices);

export default router;
