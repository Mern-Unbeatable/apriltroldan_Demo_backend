export function calculateUnitPrice(packPrice, packQuantity) {
  const price = Number(packPrice);
  const quantity = Number(packQuantity);

  if (!Number.isFinite(price) || price < 0) return null;
  if (!Number.isFinite(quantity) || quantity <= 0) return null;

  const packCents = Math.round(price * 100);
  const unitTimes10000 = Math.round((packCents * 100) / quantity);
  return unitTimes10000 / 10000;
}

export function totalCost(unitPrice, bagCount) {
  const unit = Number(unitPrice);
  const bags = Number(bagCount);

  if (!Number.isFinite(unit) || unit < 0) return null;
  if (!Number.isFinite(bags) || bags < 0) return null;

  const unitTimes10000 = Math.round(unit * 10000);
  const totalCents = Math.round((unitTimes10000 * bags) / 100);
  return totalCents / 100;
}

export function pickCheapest(retailers) {
  const comparable = retailers.filter(
    (retailer) => typeof retailer.unitPrice === "number" && Number.isFinite(retailer.unitPrice),
  );

  if (!comparable.length) return null;

  return comparable.reduce((best, current) =>
    current.unitPrice < best.unitPrice ? current : best,
  );
}
