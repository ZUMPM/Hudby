const DICEBEAR_BASE = "https://api.dicebear.com/10.x";

const AVATAR_OPTIONS = {
  "voxel-bot": "backgroundColor=ffffff&tags=animation",
  "voxel-art": [
    "animationVariant=fast:1,fastest:1,medium:1,none:1,slow:1,slowest:1",
    "tags=animation",
    "skinColor=00bbff,eef056,c4c4c4,474747,b07347,a64dff",
    "backgroundColor=ffffff",
    "hatColor=c68a5f,8d95d6,e0876d,5ba8a0,d9a03c,a06fb8,4a6fa5,6bffb3,f94343,43f971,43ccf9",
    "hairColor=2c222b,3b2f2f,5a3825,c98850,d9b380,e8d4a8,b55239,d6455d,6d5acf,3fb27f,f4b8f2,ff7b24,2432ff,ff2424,baff24",
    "jacketColor=343a40,3b5b8c,6b4f3a,b55239,5ba8a0",
    "shoesColor=343a40,d6336c,1971c2,f08c00,6741d9,000000",
    "eyesVariant=open,side,sleepy,soft,star,wide",
  ].join("&"),
};

export function dicebearAvatarUrl(style, seed) {
  const safeStyle = style === "voxel-bot" ? "voxel-bot" : "voxel-art";
  const options = AVATAR_OPTIONS[safeStyle];
  const uniqueSeed = seed == null || seed === "" ? randomAvatarSeed() : seed;
  return `${DICEBEAR_BASE}/${safeStyle}/svg?${options}&seed=${encodeURIComponent(String(uniqueSeed))}`;
}

export function randomAvatarSeed() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `hudby-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
