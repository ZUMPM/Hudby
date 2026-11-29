const DICEBEAR_BASE = "https://api.dicebear.com/11.x";

const AVATAR_OPTIONS = {
  "voxel-bot": [
    "screenColor=2b0042",
    "backgroundColor=",
    "accentColor=4e067f",
    "bodyColor=b266f0",
    "glowColor=3bc9db,db3d3d,573ddb,3ddb40,b65cff,fffa5c,ff9d5c,ff5cdc",
    "blinkAnimation=true",
    "liftAnimation=true",
    "stretchAnimation=true",
    "animationSpeed=2.35",
    "scale=0.81",
    "glowColorFill=radial",
  ].join("&"),
  "voxel-art": [
    "beardProbability=69",
    "outfitVariant=",
    "jacketColor=",
    "shirtColor=",
    "shoesColor=",
    "backgroundColor=",
    "eyesProbability=100",
    "outfitProbability=0",
    "topVariant=afro:1,animalEars:1,beanie:1,bob:1,bowl:1,braids:1,bunnyEars:1,buns:1,cap:1,curly:1,halfShaved:1,longStraight:1,longWavy:1,mohawk:1,partedLong:1,ponytail:1,short:1,shoulderLength:1,sideSwept:1,spiky:1,twinTails:1",
    "skinColor=b366ff",
    "hairColor=4c0075",
    "hatColor=8241a4",
    "hatColorFill=linear",
    "blinkAnimation=true",
    "stretchAnimation=true",
    "animationSpeed=1.45",
    "animationDelay=1.2",
    "flip=horizontal",
    "pantsColor=",
    "scale=1.28",
    "translateX=1",
    "translateY=16",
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
