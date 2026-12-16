const PRICE_TIERS = [
  { label: "Low", className: "text-emerald-600 bg-emerald-500/10" },
  { label: "Moderate", className: "text-amber-600 bg-amber-500/10" },
  { label: "High", className: "text-rose-600 bg-rose-500/10" },
];

function numericPrice(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function weightedPrice(model) {
  const videoPrices = Array.isArray(model?.hudby_pricing_options)
    ? model.hudby_pricing_options.map((option) => numericPrice(option?.provider_cost_cents)).filter((value) => value !== null && value > 0)
    : [];
  if (videoPrices.length) return Math.min(...videoPrices);

  const specializedPrices = [
    model?.hudby_per_second_price_cents,
    model?.hudby_analysis_reservation_cents,
    ...Object.values(model?.hudby_upscale_rates || {}),
  ].map(numericPrice).filter((value) => value !== null && value > 0);
  if (specializedPrices.length) return Math.min(...specializedPrices);

  const input = numericPrice(model?.pricing?.prompt);
  const output = numericPrice(model?.pricing?.completion);
  const image = numericPrice(model?.pricing?.image);
  const request = numericPrice(model?.pricing?.request);
  const tokenPrice = input !== null && output !== null ? input * 0.35 + output * 0.65 : null;
  const modalityPrices = [image, request].filter((value) => value !== null && value > 0);

  if (tokenPrice !== null && tokenPrice > 0) {
    return modalityPrices.length ? Math.max(tokenPrice, ...modalityPrices) : tokenPrice;
  }
  if (modalityPrices.length) return Math.max(...modalityPrices);
  if (tokenPrice === 0) return 0;
  return null;
}

function priceTier(model, models) {
  const price = weightedPrice(model);
  if (price == null) return null;
  if (price === 0) return PRICE_TIERS[0];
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
