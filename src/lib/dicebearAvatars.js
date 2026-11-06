const DICEBEAR_BASE = "https://api.dicebear.com/10.x";

export function dicebearAvatarUrl(style, seed) {
  const safeStyle = style === "voxel-bot" ? "voxel-bot" : "voxel-art";
  return `${DICEBEAR_BASE}/${safeStyle}/svg?seed=${encodeURIComponent(String(seed || "hudby"))}&size=256&borderRadius=50`;
}

export function randomAvatarSeed() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `hudby-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
