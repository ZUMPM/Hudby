// Build the documented OpenRouter single-model metadata endpoint URL.
export function buildOpenRouterModelInfoUrl(
  modelId: string | null | undefined,
): string | null {
  const normalized = String(modelId || "").trim();
  if (!normalized || normalized.startsWith("openrouter/")) return null;

  const [author, ...slugParts] = normalized.split("/");
  const slug = slugParts.join("/");
  if (!author || !slug) return null;

  return [
    "https://openrouter.ai/api/v1/model",
    encodeURIComponent(author),
    encodeURIComponent(slug),
  ].join("/");
}
