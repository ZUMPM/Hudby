const PRICE_TIERS = [
  { label: "Low", className: "text-emerald-600 bg-emerald-500/10" },
  { label: "Moderate", className: "text-amber-600 bg-amber-500/10" },
  { label: "High", className: "text-rose-600 bg-rose-500/10" },
];

function weightedPrice(model) {
  const rawInput = model?.pricing?.prompt;
  const rawOutput = model?.pricing?.completion;
  if ((typeof rawInput !== "string" && typeof rawInput !== "number") || (typeof rawOutput !== "string" && typeof rawOutput !== "number")) return null;
  const input = Number(rawInput);
  const output = Number(rawOutput);
  if (!Number.isFinite(input) || !Number.isFinite(output) || input < 0 || output < 0) return null;
  return input * 0.35 + output * 0.65;
}

function priceTier(model, models) {
  const price = weightedPrice(model);
  if (price == null) return null;
  if (price === 0) return { label: "Free", className: "text-emerald-600 bg-emerald-500/10" };
  const prices = models.map(weightedPrice).filter((value) => value != null && value > 0).sort((a, b) => a - b);
  if (prices.length < 3) return PRICE_TIERS[1];
  const low = prices[Math.floor((prices.length - 1) * 0.33)];
  const high = prices[Math.floor((prices.length - 1) * 0.75)];
  return price <= low ? PRICE_TIERS[0] : price <= high ? PRICE_TIERS[1] : PRICE_TIERS[2];
}

export default function ModelPriceBadge({ model, models = [] }) {
  const tier = priceTier(model, models);
  if (!tier) return null;
  return <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold leading-none ${tier.className}`}>{tier.label}</span>;
}
