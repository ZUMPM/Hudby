import { useRef, useEffect, useLayoutEffect, useState, useMemo } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowUp, Square, Check, ChevronDown, ChevronRight, Zap, Paperclip, FileText, X, Loader2, Globe, ImagePlus, Lock, Plus, Plug, Bot,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import ConnectorPicker from "./ConnectorPicker";
import ConnectorMentionDropdown from "./ConnectorMentionDropdown";
import BotPicker from "./BotPicker";
import ConnectorTokenTextarea from "./ConnectorTokenTextarea";
import VoiceButton from "./VoiceButton";
import { useTheme } from "./ThemeProvider";
import RoutingTierControl from "./RoutingTierControl";
import ModelPriceBadge from "./ModelPriceBadge";
import { useT } from "@/lib/i18n";
import { useTypingPlaceholder } from "@/hooks/use-typing-placeholder";

const MODELS = [];
const LEGACY_MODEL_IDS = new Set(["hudby-flash", "hudby-pro", "deepseek-flash", "deepseek-v4-pro"]);
const PROVIDER_BRANDS = {
  hudby: { name: "Hudby", logo: "hudby", aliases: ["hudby", "openrouter"] },
  openai: { name: "OpenAI", logo: "openai", aliases: ["openai"] },
  anthropic: { name: "Anthropic", logo: "anthropic", aliases: ["anthropic"] },
  google: { name: "Google", logo: "google", aliases: ["google", "gemini", "google-ai"] },
  "meta-llama": { name: "Meta", logo: "meta", aliases: ["meta", "meta-llama"] },
  deepseek: { name: "DeepSeek", logo: "deepseek", aliases: ["deepseek", "deepseek-ai"] },
  mistral: { name: "Mistral", logo: "mistral", aliases: ["mistral", "mistralai"] },
  xai: { name: "xAI", logo: "xai", aliases: ["xai", "x-ai", "spacexai", "space-x-ai"] },
  cohere: { name: "Cohere", logo: "cohere", aliases: ["cohere"] },
  qwen: { name: "Qwen", logo: "qwen", aliases: ["qwen", "alibaba"] },
  microsoft: { name: "Microsoft", logo: "azure", aliases: ["microsoft"] },
  perplexity: { name: "Perplexity", logo: "perplexity", aliases: ["perplexity"] },
  moonshotai: { name: "Moonshot AI", logo: "moonshotai", aliases: ["moonshotai", "moonshot"] },
  minimax: { name: "MiniMax", logo: "minimax", aliases: ["minimax"] },
  nvidia: { name: "NVIDIA", logo: "nvidia", aliases: ["nvidia"] },
  amazon: { name: "Amazon", logo: "aws", aliases: ["amazon"] },
  bytedance: { name: "ByteDance", logo: "bytedance", aliases: ["bytedance", "bytedance-seed"] },
  "01-ai": { name: "01.AI", logo: "01ai", aliases: ["01-ai", "01ai"] },
  "z-ai": { name: "Z.ai", logo: "z-ai", aliases: ["z-ai", "zhipu", "zhipuai"] },
  nousresearch: { name: "Nous Research", logo: "nousresearch", aliases: ["nousresearch", "nous"] },
  deepinfra: { name: "DeepInfra", logo: "deepinfra", aliases: ["deepinfra"] },
  fireworks: { name: "Fireworks AI", logo: "fireworks", aliases: ["fireworks"] },
  together: { name: "Together AI", logo: "together", aliases: ["together"] },
  groq: { name: "Groq", logo: "groq", aliases: ["groq"] },
  cerebras: { name: "Cerebras", logo: "cerebras", aliases: ["cerebras"] },
  sambanova: { name: "SambaNova", logo: "sambanova", aliases: ["sambanova"] },
  cloudflare: { name: "Cloudflare", logo: "cloudflare", aliases: ["cloudflare"] },
  ai21: { name: "AI21", logo: "ai21", aliases: ["ai21"] },
  ibm: { name: "IBM", logo: "ibm", aliases: ["ibm", "ibm-granite"] },
  arcee: { name: "Arcee", logo: "arcee", aliases: ["arcee", "arcee-ai"] },
  allenai: { name: "Allen AI", logo: "ai2", aliases: ["allenai"] },
  stepfun: { name: "StepFun", logo: "stepfun", aliases: ["stepfun"] },
  tencent: { name: "Tencent", logo: "tencent", aliases: ["tencent"] },
  baidu: { name: "Baidu", logo: "baidu", aliases: ["baidu"] },
  xiaomi: { name: "Xiaomi", logo: "xiaomi", aliases: ["xiaomi"] },
  reka: { name: "Reka", logo: "reka", aliases: ["reka"] },
  upstage: { name: "Upstage", logo: "upstage", aliases: ["upstage"] },
  liquid: { name: "Liquid AI", logo: "liquid", aliases: ["liquid"] },
  "aion-labs": { name: "Aion Labs", logo: "aion-labs", aliases: ["aion-labs", "aionlabs"] },
  "anthracite-org": { name: "Anthracite", logo: "anthracite-org", aliases: ["anthracite-org", "anthracite"] },
  cognitivecomputations: { name: "Cognitive Computations", logo: "cognitivecomputations", aliases: ["cognitivecomputations", "cognitive-computations"] },
  "dots-studio": { name: "Dots Studio", logo: "dots-studio", aliases: ["dots-studio", "dotsstudio"] },
  elorian: { name: "Elorian", logo: "elorian", aliases: ["elorian"] },
  gryphe: { name: "Gryphe", logo: "gryphe", aliases: ["gryphe"] },
  inclusionai: { name: "InclusionAI", logo: "inclusionai", aliases: ["inclusionai", "inclusion-ai"] },
  "inference-net": { name: "Inference.net", logo: "inference-net", aliases: ["inference-net", "inference", "inference-net-ai"] },
  mancer: { name: "Mancer", logo: "mancer", aliases: ["mancer"] },
  meituan: { name: "Meituan", logo: "meituan", aliases: ["meituan"] },
  moondream: { name: "Moondream", logo: "moondream", aliases: ["moondream"] },
  "nex-agi": { name: "NEX AGI", logo: "nex-agi", aliases: ["nex-agi", "nexagi"] },
  "particle-ai": { name: "Particle AI", logo: "particle-ai", aliases: ["particle-ai", "particleai"] },
  recursive: { name: "Recursive", logo: "recursive", aliases: ["recursive"] },
  motiftech: { name: "MotifTech", logo: "motiftech", aliases: ["motiftech", "motif-technologies", "motif"] },
  prismml: { name: "PrismML", logo: "prismml", aliases: ["prismml", "prism-ml"] },
  rekaai: { name: "Reka AI", logo: "reka", aliases: ["rekaai", "reka-ai"] },
  ricursiveai: { name: "Ricursive AI", logo: "ricursiveai", aliases: ["ricursiveai", "ricursive-ai", "ricursive"] },
  sao10k: { name: "Sao10K", logo: "sao10k", aliases: ["sao10k"] },
  scaledown: { name: "ScaleDown", logo: "scaledown", aliases: ["scaledown", "scale-down"] },
  stealth: { name: "Stealth", logo: "stealth", aliases: ["stealth"] },
  thedrummer: { name: "TheDrummer", logo: "thedrummer", aliases: ["thedrummer", "the-drummer"] },
  thinkingmachines: { name: "Thinking Machines", logo: "thinkingmachines", aliases: ["thinkingmachines", "thinking-machines"] },
  typesafe: { name: "TypeSafe", logo: "typesafe", aliases: ["typesafe", "type-safe"] },
  unbiased: { name: "Unbiased", logo: "unbiased", aliases: ["unbiased"] },
  undi95: { name: "Undi95", logo: "undi95", aliases: ["undi95"] },
  writer: { name: "Writer", logo: "writer", aliases: ["writer"] },
  "xingchen-agi": { name: "Xingchen AGI", logo: "xingchen-agi", aliases: ["xingchen-agi", "xingchenagi"] },
};
const PROVIDER_PRIORITY = ["hudby", "openai", "anthropic", "google", "deepseek", "meta-llama", "mistral", "xai", "qwen", "perplexity", "cohere"];
const POPULAR_MODEL_HINTS = [
  /gpt-4o(?!-mini)/i, /claude-3\.7-sonnet|claude-sonnet-4/i, /gemini-2\.5-pro/i,
  /deepseek-r1/i, /gpt-4\.1/i, /claude-3\.5-sonnet/i, /gemini-2\.5-flash/i,
  /llama-4/i, /mistral-large/i, /grok-3/i, /qwen3/i, /command-r\+/i,
];
function normalizeProvider(value) {
  return String(value || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function isMonochromeLogo(src) {
  const value = String(src || "").toLowerCase();
  return value.includes(".svg") || value.includes("@lobehub/") || value.includes("npmmirror.com");
}
function applyLogoTone(image, theme) {
  image.style.filter = theme !== "light" && isMonochromeLogo(image.currentSrc || image.src)
    ? "brightness(0) invert(1)" : "";
}
function getProviderKey(model) {
  const id = String(model?.id || "").toLowerCase();
  const raw = normalizeProvider(model?.provider || id.split("/")[0]);
  if (id.startsWith("hudby-") || id.startsWith("openrouter/") || raw === "hudby" || raw === "openrouter") return "hudby";
  return Object.keys(PROVIDER_BRANDS).find((key) => key !== "hudby" && (key === raw || PROVIDER_BRANDS[key].aliases.includes(raw))) || raw || "other";
}
function getProviderInfo(providerKey) {
  const info = PROVIDER_BRANDS[providerKey];
  if (info) return info;
  const label = providerKey.replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  return { name: label || "Other", logo: providerKey };
}
function getDisplayModelName(model) {
  let name = String(model?.name || model?.label || model?.id || "");
  const id = String(model?.id || "").toLowerCase();
  const provider = normalizeProvider(model?.provider || String(model?.id || "").split("/")[0] || "");
  const prefix = name.match(/^([^:]{2,40}):\s*/);
  if (prefix) {
    const prefixKey = normalizeProvider(prefix[1]);
    const matchesProvider = prefixKey === provider ||
      Object.values(PROVIDER_BRANDS).some((brand) => brand.aliases.includes(prefixKey) && brand.aliases.includes(provider));
    if (matchesProvider) name = name.slice(prefix[0].length);
  }
  if (["google/lyria-3-pro-preview", "google/lyria-3-clip-preview"].includes(id)) {
    name = name.replace(/\s*(?:\(\s*preview\s*\)|preview)\s*$/i, "").trim();
  }
  if (getProviderKey(model) === "hudby") {
    const normalizedName = name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (normalizedName === "fusion" || normalizedName.startsWith("fusion ")) return "Hudby Fusion";
    if (/^(?:partero|pareto) code(?: |$)/.test(normalizedName)) return "Hudby Pareto Code";
  }
  return name;
}
const PROVIDER_LOGO_OVERRIDES = {
  "anthracite-org": "https://cdn-avatars.huggingface.co/v1/production/uploads/6423d0906e61cda1b3a40049/SObDt80dzw1zcTTAjQ0Ol.jpeg",
  "dots-studio": "https://cdn-avatars.huggingface.co/v1/production/uploads/654a930b718c1ebb7ccf06a8/tSo6HS_889FhXorfYY3vF.jpeg",
  gryphe: "https://cdn-avatars.huggingface.co/v1/production/uploads/64ae4107ad6218d51a2a7d0c/3dcor68aYBKEcTlOUHJpK.png",
  "nex-agi": "https://cdn-avatars.huggingface.co/v1/production/uploads/no-auth/mImRVvcStkIqJmi25V10t.png",
  sao10k: "https://cdn-avatars.huggingface.co/v1/production/uploads/64be6a5376a6e2efccc638c1/gvRRLHsicTCxpURJeQDv3.jpeg",
  thedrummer: "https://cdn-avatars.huggingface.co/v1/production/uploads/65f2fd1c25b848bd061b5c2e/9KR0rcumxWqnaXq3hPNKb.webp",
  "xingchen-agi": "https://cdn-avatars.huggingface.co/v1/production/uploads/69b222a20b5d613944b5ebd3/D88K96Cy6oKEMaCzNjPFq.png",
};
export function providerLogo(provider) {
  const key = normalizeProvider(provider);
  const info = PROVIDER_BRANDS[key] || Object.values(PROVIDER_BRANDS).find((brand) => brand.aliases.includes(key));
  const canonicalKey = info ? Object.keys(PROVIDER_BRANDS).find((entry) => PROVIDER_BRANDS[entry] === info) : key;
  if (PROVIDER_LOGO_OVERRIDES[canonicalKey] || PROVIDER_LOGO_OVERRIDES[key]) return PROVIDER_LOGO_OVERRIDES[canonicalKey] || PROVIDER_LOGO_OVERRIDES[key];
  const domain = PROVIDER_DOMAINS[canonicalKey] || PROVIDER_DOMAINS[key];
  if (domain) return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;
  const slug = info?.logo || key;
  return `https://unpkg.com/@lobehub/icons-static-svg@latest/icons/${encodeURIComponent(slug)}.svg`;
}
const PROVIDER_DOMAINS = {
  openai: "openai.com", anthropic: "anthropic.com", google: "google.com", "meta-llama": "meta.com",
  deepseek: "deepseek.com", mistral: "mistral.ai", xai: "x.ai", cohere: "cohere.com", qwen: "qwen.ai",
  microsoft: "microsoft.com", perplexity: "perplexity.ai", moonshotai: "moonshot.ai", minimax: "minimax.io",
  nvidia: "nvidia.com", amazon: "aws.amazon.com", bytedance: "bytedance.com", "01-ai": "01.ai", "z-ai": "z.ai",
  nousresearch: "nousresearch.com", deepinfra: "deepinfra.com", fireworks: "fireworks.ai", together: "together.ai",
  groq: "groq.com", cerebras: "cerebras.ai", sambanova: "sambanova.ai", cloudflare: "cloudflare.com",
  ai21: "ai21.com", ibm: "ibm.com", arcee: "arcee.ai", allenai: "allenai.org", stepfun: "stepfun.com",
  tencent: "tencent.com", baidu: "baidu.com", xiaomi: "mi.com", reka: "reka.ai", upstage: "upstage.ai",
  liquid: "liquid.ai",
  "aion-labs": "aionlabs.com", inclusionai: "inclusion-ai.org", "inference-net": "inference.net", "dots-studio": "studio.dots.ai", cognitivecomputations: "erichartford.com",
  elorian: "elorian.ai", mancer: "mancer.tech", meituan: "meituan.com", moondream: "moondream.ai",
  "particle-ai": "particle.ai", recursive: "recursive.com", rekaai: "reka.ai", ricursiveai: "ricursive.com",
  motiftech: "motiftech.io", prismml: "prismml.com", ricursive: "ricursive.com",
  scaledown: "scaledown.ai", thinkingmachines: "thinkingmachines.ai", typesafe: "typesafe.ai",
  unbiased: "unbiased.ai", writer: "writer.com",
};
function providerLogoFallback(provider) {
  const key = normalizeProvider(provider);
  const info = PROVIDER_BRANDS[key] || Object.values(PROVIDER_BRANDS).find((brand) => brand.aliases.includes(key));
  if (["motiftech", "prismml", "ricursive", "ricursiveai"].includes(key)) return "https://huggingface.co/favicon.ico";
  const slug = info?.logo || key;
  return `https://registry.npmmirror.com/@lobehub/icons-static-svg/latest/files/icons/${encodeURIComponent(slug)}.svg`;
}
function providerDomainLogo(provider) {
  const key = normalizeProvider(provider);
  const info = PROVIDER_BRANDS[key] || Object.values(PROVIDER_BRANDS).find((brand) => brand.aliases.includes(key));
  const canonicalKey = info ? Object.keys(PROVIDER_BRANDS).find((entry) => PROVIDER_BRANDS[entry] === info) : key;
  if (PROVIDER_LOGO_OVERRIDES[canonicalKey] || PROVIDER_LOGO_OVERRIDES[key]) return PROVIDER_LOGO_OVERRIDES[canonicalKey] || PROVIDER_LOGO_OVERRIDES[key];
  const domain = PROVIDER_DOMAINS[canonicalKey] || PROVIDER_DOMAINS[key];
  return domain ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128` : "";
}
function localProviderLogo(provider) {
  const initials = String(provider || "AI")
    .split(/[^a-z0-9]+/i)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "") || "AI";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7054a8"/><stop offset="1" stop-color="#302642"/></linearGradient></defs><rect x="1" y="1" width="62" height="62" rx="15" fill="url(#g)" stroke="#a695c5" stroke-opacity=".45"/><text x="32" y="40" fill="#fff" font-family="Arial,sans-serif" font-size="22" font-weight="700" text-anchor="middle">${initials}</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}
function handleModelLogoError(event, theme) {
  const image = event.currentTarget;
  const attempted = new Set(String(image.dataset.logoAttempts || "").split("|").filter(Boolean));
  attempted.add(image.currentSrc || image.src);
  image.dataset.logoAttempts = [...attempted].join("|");

  const candidates = [image.dataset.fallback, image.dataset.domainFallback, image.dataset.lastFallback].filter(Boolean);
  const next = candidates.find((candidate) => {
    try {
      return !attempted.has(new URL(candidate, document.baseURI).href);
    } catch {
      return !attempted.has(candidate);
    }
  });
  if (next) {
    image.src = next;
    applyLogoTone(image, theme);
    return;
  }
  if (image.dataset.logoLocalFallback !== "true") {
    image.dataset.logoLocalFallback = "true";
    image.src = localProviderLogo(image.dataset.provider || "AI");
    image.style.visibility = "visible";
    image.style.filter = "";
    return;
  }
  image.style.visibility = "hidden";
}

// Reference palettes — dark (default) and light
const C_DARK = {
  bg: "#16131c",
  border: "#2c2738",
  borderLit: "#3d3550",
  placeholder: "#7b7585",
  sparkle: "#a695c5",
  icon: "#8b839b",
  iconActive: "#a695c5",
  pillBg: "#231f2b",
  pillBorder: "#2c2738",
  send: "#4a3875",
  sendLit: "#5b4496",
  footer: "#55505e",
};

const C_LIGHT = {
  bg: "#ffffff",
  border: "#e5e7eb",
  borderLit: "#c4b5fd",
  placeholder: "#9ca3af",
  sparkle: "#7c3aed",
  icon: "#6b7280",
  iconActive: "#7c3aed",
  pillBg: "#f4f5f8",
  pillBorder: "#e5e7eb",
  send: "#4a3875",
  sendLit: "#5b4496",
  footer: "#9ca3af",
};


function getModelPickerPortalPosition(rect, preferAbove = false, alignRight = false, menuHeight = 520) {
 const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
 const viewportHeight = window.innerHeight;
 const width = Math.max(0, Math.min(340, viewportWidth - 24));
 const anchorLeft = alignRight ? rect.right - width : rect.left;
 const left = Math.max(12, Math.min(anchorLeft, viewportWidth - width - 12));
 const gap = 8;
 const edge = 12;
 const above = Math.max(0, rect.top - gap - edge);
 const below = Math.max(0, viewportHeight - rect.bottom - gap - edge);
 const desiredHeight = Math.min(520, Math.max(96, menuHeight));
 // Choose a side based on the menu's measured height, not the 520px ceiling.
 // This keeps short one-model menus attached to controls near the bottom of the rail.
 const fitsAbove = above >= desiredHeight;
 const fitsBelow = below >= desiredHeight;
 const placeBelow = preferAbove
  ? (!fitsAbove && (fitsBelow || below > above))
  : (fitsBelow || (!fitsAbove && below >= above));
 const availableHeight = placeBelow ? below : above;
 const maxHeight = Math.max(96, Math.min(520, availableHeight, viewportHeight - 24));
 const renderedHeight = Math.min(desiredHeight, maxHeight);
 const top = placeBelow
  ? rect.bottom + gap
  : rect.top - renderedHeight - gap;
 return { left, top: Math.max(edge, Math.min(top, viewportHeight - renderedHeight - edge)), width, maxHeight };
}

export function ChatModelPicker({ value = "", options = [], onChange, required = false, locked = false, disabled = false, label = "AI model", showLabel = true, placeholder, portalDropdown = false, showAllModels = false, preferAbove = false, alignRight = false }) {
 const [open,setOpen]=useState(false),[search,setSearch]=useState(""),[expandedProviders,setExpandedProviders]=useState(()=>new Set());
 const triggerRef = useRef(null);
 const dropdownRef = useRef(null);
 const [portalPosition,setPortalPosition] = useState(null);
 const showDropdown = () => {
  if (open) {
   setOpen(false);
   return;
  }
  if (portalDropdown && triggerRef.current) {
   setPortalPosition(getModelPickerPortalPosition(triggerRef.current.getBoundingClientRect(), preferAbove, alignRight));
  }
  setOpen(true);
 };
 useLayoutEffect(() => {
  if (!open || !portalDropdown) return undefined;
  const updatePosition = () => {
   if (!triggerRef.current) return;
   const measuredHeight = dropdownRef.current?.offsetHeight || 520;
   const nextPosition = getModelPickerPortalPosition(triggerRef.current.getBoundingClientRect(), preferAbove, alignRight, measuredHeight);
   setPortalPosition((current) =>
    current && current.left === nextPosition.left && current.top === nextPosition.top &&
    current.width === nextPosition.width && current.maxHeight === nextPosition.maxHeight
     ? current
     : nextPosition
   );
  };
  updatePosition();
  window.addEventListener("resize", updatePosition);
  window.addEventListener("scroll", updatePosition, true);
  const onKeyDown = (event) => { if (event.key === "Escape") setOpen(false); };
  window.addEventListener("keydown", onKeyDown);
  return () => {
   window.removeEventListener("resize", updatePosition);
   window.removeEventListener("scroll", updatePosition, true);
   window.removeEventListener("keydown", onKeyDown);
  };
 }, [open, portalDropdown, preferAbove, alignRight]);
 const {theme}=useTheme(),C=theme==="light"?C_LIGHT:C_DARK;
 const availableModels=(Array.isArray(options)?options:[]).filter(item=>{
  const id=String(item?.id||"").toLowerCase();
  const name=String(item?.name||item?.label||"").toLowerCase();
  const freeModel=id==="openrouter/free"||id==="hudby-free"||id.endsWith(":free");
  const isLyriaPreview=showAllModels&&["google/lyria-3-pro-preview","google/lyria-3-clip-preview"].includes(id);
  const hiddenVariant=/\(tee\)\s*$/i.test(id)||/\(tee\)\s*$/i.test(name)
   || /:latest$/i.test(id)||/(?:\s*\(latest\)|\s+latest)$/i.test(name)
   || (!isLyriaPreview&&/preview/i.test(id+" "+name));
  if(freeModel||hiddenVariant)return false;
  if(showAllModels||getProviderKey(item)!=="hudby")return true;
  const hidden=new Set(["auto router beta","body builder beta"]);
  return ![item?.name,item?.label,getDisplayModelName(item)].some(v=>hidden.has(String(v||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim()));
 });
 const model=availableModels.find(item=>item.id===value),query=search.trim().toLowerCase();
 const providerGroups=(()=>{const groups=new Map();availableModels.forEach(item=>{const key=getProviderKey(item);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(item);});const rank=item=>{const id=String(item.id||"").toLowerCase();if(getProviderKey(item)==="hudby"){if(id==="openrouter/auto"||id==="hudby-auto")return -290;if(id==="openrouter/auto-code"||id==="hudby-code")return -280;return 50;}if(item.featured)return -100;const n=POPULAR_MODEL_HINTS.findIndex(p=>p.test(`${item.id||""} ${item.name||""}`.toLowerCase()));return n<0?100:n;};return [...groups.entries()].map(([key,items])=>({key,info:getProviderInfo(key),items:[...items].sort((a,b)=>rank(a)-rank(b)||Number(b.created||0)-Number(a.created||0)||Number(b.context_length||0)-Number(a.context_length||0)||String(a.name||a.id).localeCompare(String(b.name||b.id)))})).sort((a,b)=>{const ai=PROVIDER_PRIORITY.indexOf(a.key),bi=PROVIDER_PRIORITY.indexOf(b.key);if(ai!==-1||bi!==-1)return(ai===-1?999:ai)-(bi===-1?999:bi);return a.info.name.localeCompare(b.info.name);});})();
 const filtered=query?availableModels.filter(item=>[item.name,item.id,item.provider,getProviderInfo(getProviderKey(item)).name,item.description].some(v=>String(v||"").toLowerCase().includes(query))):[];
 const select=id=>{onChange?.(id,id?(availableModels.find(x=>x.id===id)?.name||id):"");setOpen(false);setSearch("");};
 const isDisabled = locked || disabled;
 const row=(item,key)=><button key={item.id} type="button" onClick={()=>select(item.id)} className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[rgba(74,56,117,0.25)]">
 {key==="hudby"?<img src="https://i.ibb.co/whhGzrpD/d42930093297dfd7fe069b87de7e9dbbd3c5fb6947f615d192ad33656f61ec0c.png" alt="" className="mt-0.5 h-5 w-5 rounded-md object-contain"/>:<img src={providerLogo(key)} data-provider={key} data-fallback={providerLogoFallback(key)} data-domain-fallback={providerDomainLogo(key)} onError={e=>handleModelLogoError(e,theme)} alt="" className="mt-0.5 h-5 w-5 rounded-md object-contain" style={{filter:theme!=="light"&&isMonochromeLogo(providerLogo(key))?"brightness(0) invert(1)":undefined}} loading="lazy"/>}
 <div className="min-w-0 flex-1"><div className="flex min-w-0 items-center gap-2"><div className="hudby-text-bright min-w-0 flex-1 truncate text-[13px] font-medium">{getDisplayModelName(item)}</div><ModelPriceBadge model={item} models={availableModels}/></div><div className="truncate text-[11px]" style={{color:C.placeholder}}>{`${getProviderInfo(key).name} · ${Array.isArray(item.supported_parameters)&&item.supported_parameters.includes("tools")?"Tools supported":"No tool calling"}`}</div></div>{value===item.id&&<Check size={15} className="mt-1 shrink-0" style={{color:C.sparkle}}/>}
 </button>;
 const key=model?getProviderKey(model):"";
 return <div className="relative min-w-0">{showLabel && <label className="hudby-muted mb-1 block text-[10.5px] font-medium">{label}{required ? <span className="ml-1" style={{color:"rgb(var(--hudby-danger-rgb))"}}>*</span> : !locked && <span className="opacity-60"> · Optional</span>}</label>}
 <motion.button type="button" disabled={isDisabled} aria-required={required} whileTap={isDisabled?undefined:{scale:.98}} ref={triggerRef} onClick={()=>{if(!isDisabled)showDropdown()}} className="flex w-full min-w-0 items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[12px] font-medium transition-colors" style={{background:C.pillBg,borderColor:open?C.borderLit:C.pillBorder,color:"rgb(var(--hudby-text-rgb))"}}>
 {model&&key==="hudby"?<img src="https://i.ibb.co/whhGzrpD/d42930093297dfd7fe069b87de7e9dbbd3c5fb6947f615d192ad33656f61ec0c.png" alt="" className="h-4 w-4 shrink-0 rounded-sm object-contain"/>:model?<img key={key} src={providerLogo(key)} data-provider={key} data-fallback={providerLogoFallback(key)} data-domain-fallback={providerDomainLogo(key)} onError={e=>handleModelLogoError(e,theme)} alt="" className="h-4 w-4 shrink-0 rounded-sm object-contain"/>:<span className="h-4 w-4 shrink-0 rounded-sm border" style={{borderColor:C.border}}/>}
 <span className="min-w-0 flex-1 truncate">{model?getDisplayModelName(model):(placeholder || (required ? "Select a model" : "Use chat default"))}</span>{locked?<Lock size={13} style={{color:C.icon}}/>:<motion.span animate={{rotate:open?180:0}} style={{color:C.icon}}><ChevronDown size={13}/></motion.span>}</motion.button>
 {portalDropdown ? createPortal(<AnimatePresence>{open&&!isDisabled&&<><div className={portalDropdown ? "fixed inset-0" : "fixed inset-0 z-40"} style={portalDropdown ? { zIndex: 9998 } : undefined} onClick={()=>setOpen(false)}/><motion.div initial={{opacity:0,y:8,scale:.96}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:8,scale:.96}} transition={{duration:.16,ease:[.22,1,.36,1]}} ref={portalDropdown ? dropdownRef : undefined} className={portalDropdown ? "hudby-popover-panel fixed flex flex-col overflow-hidden rounded-xl border p-1.5 shadow-2xl" : "hudby-popover-panel absolute bottom-full right-0 z-50 mb-2 flex max-h-[min(70vh,520px)] w-[min(340px,calc(100vw-32px))] max-w-[calc(100vw-32px)] flex-col rounded-xl border p-1.5 shadow-2xl"} style={{...(portalDropdown ? (portalPosition || { left: 12, top: 12, width: 340, maxHeight: 520 }) : {}),...(portalDropdown ? { zIndex: 9999 } : {}),background:C.bg,borderColor:C.border}}>
 <input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search models or providers…" className="hudby-text-bright mb-1.5 rounded-lg border px-3 py-2 text-[12px] outline-none" style={{background:C.pillBg,borderColor:C.border,color:C.placeholder}}/>
 <div className="hudby-scroll min-h-0 flex-1 overflow-y-auto">{!required&&<button type="button" onClick={()=>select("")} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] hover:bg-[rgba(74,56,117,0.25)]"><span className="h-5 w-5 rounded-md border" style={{borderColor:C.border}}/><span className="hudby-text-bright flex-1">Use chat default</span>{!value&&<Check size={15} style={{color:C.sparkle}}/>}</button>}
 {query?(filtered.length?filtered.map(item=>row(item,getProviderKey(item))):<div className="px-3 py-8 text-center text-xs" style={{color:C.placeholder}}>No models match “{search}”.</div>):providerGroups.map(group=>{const expanded=expandedProviders.has(group.key),visible=expanded?group.items:group.items.slice(0,3);return <section key={group.key} className="py-1"><div className="flex items-center gap-2 px-2.5 pb-1 pt-2"><img src={group.key==="hudby"?"https://i.ibb.co/whhGzrpD/d42930093297dfd7fe069b87de7e9dbbd3c5fb6947f615d192ad33656f61ec0c.png":providerLogo(group.key)} data-fallback={group.key==="hudby"?"":providerLogoFallback(group.key)} data-domain-fallback={group.key==="hudby"?"":providerDomainLogo(group.key)} data-provider={group.key} onError={e=>handleModelLogoError(e,theme)} alt="" className="h-4 w-4 rounded-sm object-contain" style={{filter:group.key!=="hudby"&&theme!=="light"&&isMonochromeLogo(providerLogo(group.key))?"brightness(0) invert(1)":undefined}} loading="lazy"/><span className="min-w-0 flex-1 truncate text-[11px] font-semibold uppercase tracking-[0.08em]" style={{color:C.placeholder}}>{group.info.name}</span><span className="text-[10px] tabular-nums" style={{color:C.placeholder}}>{group.items.length}</span>{group.items.length>3&&<button type="button" onClick={()=>setExpandedProviders(curr=>{const next=new Set(curr);next.has(group.key)?next.delete(group.key):next.add(group.key);return next;})} className="min-h-[25px] rounded-md border px-2 py-1 text-[10px] font-semibold transition-colors hover:bg-[rgba(139,92,246,0.14)]" style={{color:C.sparkle,borderColor:"rgba(139,92,246,0.28)",background:"rgba(139,92,246,0.07)"}}>{expanded?"Show less":"View all"}</button>}</div>{visible.map(item=>row(item,group.key))}</section>;})}</div></motion.div></>}</AnimatePresence>, document.body) : <AnimatePresence>{open&&!isDisabled&&<><div className={portalDropdown ? "fixed inset-0 z-[90]" : "fixed inset-0 z-40"} onClick={()=>setOpen(false)}/><motion.div initial={{opacity:0,y:8,scale:.96}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:8,scale:.96}} transition={{duration:.16,ease:[.22,1,.36,1]}} className={portalDropdown ? "hudby-popover-panel fixed z-[100] flex flex-col overflow-hidden rounded-xl border p-1.5 shadow-2xl" : "hudby-popover-panel absolute bottom-full right-0 z-50 mb-2 flex max-h-[min(70vh,520px)] w-[min(340px,calc(100vw-32px))] max-w-[calc(100vw-32px)] flex-col rounded-xl border p-1.5 shadow-2xl"} style={{...(portalDropdown ? portalPosition : {}),background:C.bg,borderColor:C.border}}>
 <input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search models or providers…" className="hudby-text-bright mb-1.5 rounded-lg border px-3 py-2 text-[12px] outline-none" style={{background:C.pillBg,borderColor:C.border,color:C.placeholder}}/>
 <div className="hudby-scroll min-h-0 flex-1 overflow-y-auto">{!required&&<button type="button" onClick={()=>select("")} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] hover:bg-[rgba(74,56,117,0.25)]"><span className="h-5 w-5 rounded-md border" style={{borderColor:C.border}}/><span className="hudby-text-bright flex-1">Use chat default</span>{!value&&<Check size={15} style={{color:C.sparkle}}/>}</button>}
 {query?(filtered.length?filtered.map(item=>row(item,getProviderKey(item))):<div className="px-3 py-8 text-center text-xs" style={{color:C.placeholder}}>No models match “{search}”.</div>):providerGroups.map(group=>{const expanded=expandedProviders.has(group.key),visible=expanded?group.items:group.items.slice(0,3);return <section key={group.key} className="py-1"><div className="flex items-center gap-2 px-2.5 pb-1 pt-2"><img src={group.key==="hudby"?"https://i.ibb.co/whhGzrpD/d42930093297dfd7fe069b87de7e9dbbd3c5fb6947f615d192ad33656f61ec0c.png":providerLogo(group.key)} data-fallback={group.key==="hudby"?"":providerLogoFallback(group.key)} data-domain-fallback={group.key==="hudby"?"":providerDomainLogo(group.key)} data-provider={group.key} onError={e=>handleModelLogoError(e,theme)} alt="" className="h-4 w-4 rounded-sm object-contain" style={{filter:group.key!=="hudby"&&theme!=="light"&&isMonochromeLogo(providerLogo(group.key))?"brightness(0) invert(1)":undefined}} loading="lazy"/><span className="min-w-0 flex-1 truncate text-[11px] font-semibold uppercase tracking-[0.08em]" style={{color:C.placeholder}}>{group.info.name}</span><span className="text-[10px] tabular-nums" style={{color:C.placeholder}}>{group.items.length}</span>{group.items.length>3&&<button type="button" onClick={()=>setExpandedProviders(curr=>{const next=new Set(curr);next.has(group.key)?next.delete(group.key):next.add(group.key);return next;})} className="min-h-[25px] rounded-md border px-2 py-1 text-[10px] font-semibold transition-colors hover:bg-[rgba(139,92,246,0.14)]" style={{color:C.sparkle,borderColor:"rgba(139,92,246,0.28)",background:"rgba(139,92,246,0.07)"}}>{expanded?"Show less":"View all"}</button>}</div>{visible.map(item=>row(item,group.key))}</section>;})}</div></motion.div></>}</AnimatePresence>}</div>;
}

function ToolSwitch({ icon, label, description, checked, onChange, disabled = false, C }) {
  return (
    <button type="button" role="switch" aria-checked={!!checked} aria-disabled={disabled} disabled={disabled} title={disabled ? description : undefined} onClick={() => { if (!disabled) onChange?.(!checked); }}
      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[rgba(139,92,246,0.11)] ${disabled ? "cursor-not-allowed opacity-55" : ""}`}>
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ color: checked ? C.sparkle : C.icon, background: checked ? "rgba(139,92,246,0.13)" : "rgba(127,127,127,0.08)" }}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] font-medium" style={{ color: C.text }}>{label}</span>
        <span className="mt-0.5 block text-[10px]" style={{ color: C.muted }}>{description}</span>
      </span>
      <span className="relative h-[18px] w-[31px] shrink-0 rounded-full transition-colors" style={{ background: checked ? C.sparkle : "rgba(127,127,127,0.28)" }}>
        <span className="absolute top-[3px] h-3 w-3 rounded-full bg-white shadow-sm transition-transform" style={{ left: 3, transform: checked ? "translateX(13px)" : "translateX(0)" }} />
      </span>
    </button>
  );
}

function ToolMenuRow({ icon, label, detail, onClick, disabled = false, C }) {
  return (
    <button type="button" disabled={disabled} aria-disabled={disabled} onClick={() => { if (!disabled) onClick?.(); }}
      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[rgba(139,92,246,0.42)] ${disabled ? "cursor-not-allowed opacity-55" : "hover:bg-[rgba(139,92,246,0.11)]"}`}>
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ color: C.icon, background: "rgba(127,127,127,0.08)" }}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] font-medium" style={{ color: C.text }}>{label}</span>
        <span className="mt-0.5 block truncate text-[10px]" style={{ color: C.muted }}>{detail}</span>
      </span>
      <ChevronRight size={14} style={{ color: C.muted }} />
    </button>
  );
}

export default function ChatComposer({
  value, onChange, onSubmit, onStop, busy, placeholder, modelId, onModelChange,
  activeConnectors, onToggleConnector, botContext, onSelectBot, onClearBot,
  attachments = [], attachmentUploading = false, onAddAttachments, onRemoveAttachment, quoteText = "", onClearQuote,
  modelOptions = MODELS, costTier = "low", onCostTierChange, modelLocked = false,
  webToolsEnabled = false, onWebToolsEnabledChange, imageGenerationEnabled = false, onImageGenerationEnabledChange,
  modelSupportsTools = true, modelSupportsImages = true,
}) {
  const ref = useRef(null);
  const [focused, setFocused] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [toolsView, setToolsView] = useState("main");
  const toolsMenuRef = useRef(null);
  const availableModels = useMemo(() => (Array.isArray(modelOptions) && modelOptions.length ? modelOptions : MODELS).filter((item) => {
    if (LEGACY_MODEL_IDS.has(String(item?.id || "").toLowerCase())) return false;
    if (getProviderKey(item) !== "hudby") return true;
    const hiddenHudbyNames = new Set(["auto router beta", "body builder beta"]);
    const names = [item?.name, item?.label, getDisplayModelName(item)]
      .map((value) => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim());
    return !names.some((name) => hiddenHudbyNames.has(name));
  }), [modelOptions]);
  const model = availableModels.find((m) => m.id === modelId) || availableModels[0] || { id: modelId || "openrouter/auto", name: "Loading models…", provider: "openrouter", icon: Zap };
  const [modelOpen, setModelOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState("");
  const [expandedProviders, setExpandedProviders] = useState(() => new Set());
  const [connectors, setConnectors] = useState([]);
  const [mention, setMention] = useState(null);
  const [draggingFiles, setDraggingFiles] = useState(false);
  const fileInputRef = useRef(null);
  const { theme } = useTheme();
  const C = theme === "light" ? C_LIGHT : C_DARK;
  const t = useT();
  const typingPlaceholder = useTypingPlaceholder([
    "Start typing here...",
    "What's your prompt?",
    "Ask me anything...",
    "What's on your mind?",
  ]);

  useEffect(() => {
    if (!toolsOpen) return undefined;
    const close = (event) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(event.target)) { setToolsOpen(false); setToolsView("main"); }
    };
    const onKeyDown = (event) => { if (event.key === "Escape") { setToolsOpen(false); setToolsView("main"); } };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [toolsOpen]);

  useEffect(() => {
    base44.entities.ConnectorConnection.filter(
      { status: "connected" },
      { limit: 100, fields: ["provider_id", "provider_name", "favicon_url", "provider_url", "category"] }
    ).then((page) => setConnectors(page.items || [])).catch(() => {});
  }, []);

  const mentionItems = useMemo(() => mention
    ? connectors.filter((c) => c.provider_name.toLowerCase().includes(mention.query.toLowerCase())).slice(0, 50)
    : [], [mention, connectors]);

  const selectMention = (idx) => {
    const conn = mentionItems[idx];
    if (!conn) return;
    const before = value.slice(0, mention.start);
    const after = value.slice(mention.start + mention.trigger.length + mention.query.length);
    const insertText = `${mention.trigger}${conn.provider_name} `;
    onChange(before + insertText + after);
    if (!activeConnectors?.has(conn.id)) onToggleConnector?.(conn.id);
    setMention(null);
    setTimeout(() => {
      ref.current?.focus();
      const pos = (before + insertText).length;
      ref.current?.setSelectionRange(pos, pos);
    }, 0);
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 200) + "px";
  }, [value]);

  const detectMention = (val, cursorPos) => {
    const beforeCursor = val.slice(0, cursorPos);
    const m = beforeCursor.match(/(?:^|\s)([\/@])([\w.-]*)$/);
    if (m) {
      const trigger = m[1];
      const query = m[2];
      const start = cursorPos - trigger.length - query.length;
      setMention({ trigger, query, start, index: 0 });
    } else {
      setMention(null);
    }
  };

  const handleChange = (e) => {
    const val = e.target.value;
    onChange(val);
    detectMention(val, e.target.selectionStart);
  };

  const submitMessage = () => {
    const quoted = quoteText ? "> " + quoteText.replace(/\n/g, "\n> ") : "";
    onSubmit?.([quoted, value.trim()].filter(Boolean).join("\n\n"));
  };

  const handleKey = (e) => {
    if (mention && mentionItems.length > 0) {
      if (e.key === "ArrowDown") { e.preventDefault(); setMention((m) => ({ ...m, index: (m.index + 1) % mentionItems.length })); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setMention((m) => ({ ...m, index: (m.index - 1 + mentionItems.length) % mentionItems.length })); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); selectMention(mention.index); return; }
      if (e.key === "Escape") { e.preventDefault(); setMention(null); return; }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if ((value.trim() || quoteText || attachments.length > 0) && !busy) submitMessage();
    }
  };

  const canSend = value.trim().length > 0 || Boolean(quoteText) || attachments.length > 0;
  const lit = canSend || busy;
  const ModelIcon = model.icon || Zap;
  const modelQuery = modelSearch.trim().toLowerCase();
  const providerGroups = useMemo(() => {
    const groups = new Map();
    availableModels.forEach((item) => {
      const key = getProviderKey(item);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    });
    const rank = (item) => {
      const id = String(item.id || "").toLowerCase();
      if (getProviderKey(item) === "hudby") {
        if (id === "openrouter/auto" || id === "hudby-auto") return -290;
        if (id === "openrouter/auto-code" || id === "hudby-code") return -280;
        return 50;
      }
      if (item.featured) return -100;
      const searchable = `${item.id || ""} ${item.name || ""}`.toLowerCase();
      const matchIndex = POPULAR_MODEL_HINTS.findIndex((pattern) => pattern.test(searchable));
      return matchIndex < 0 ? 100 : matchIndex;
    };
    return [...groups.entries()].map(([key, items]) => ({
      key, info: getProviderInfo(key),
      items: [...items].sort((a, b) => rank(a) - rank(b) ||
        Number(b.created || 0) - Number(a.created || 0) ||
        Number(b.context_length || 0) - Number(a.context_length || 0) ||
        String(a.name || a.id).localeCompare(String(b.name || b.id))),
    })).sort((a, b) => {
      const ai = PROVIDER_PRIORITY.indexOf(a.key), bi = PROVIDER_PRIORITY.indexOf(b.key);
      if (ai !== -1 || bi !== -1) return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
      return a.info.name.localeCompare(b.info.name);
    });
  }, [availableModels]);
  const filteredModels = useMemo(() => modelQuery
    ? availableModels.filter((item) => [item.name, item.id, item.provider, getProviderInfo(getProviderKey(item)).name, item.description].some((value) => String(value || "").toLowerCase().includes(modelQuery)))
    : [], [modelQuery, availableModels]);

  return (
    <div className={`hudby-chat-composer relative mx-auto w-full max-w-3xl ${draggingFiles ? "hudby-drop-active" : ""}`}
      onDragEnter={(event) => { if (event.dataTransfer?.types?.includes("Files")) { event.preventDefault(); setDraggingFiles(true); } }}
      onDragOver={(event) => { if (event.dataTransfer?.types?.includes("Files")) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; setDraggingFiles(true); } }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDraggingFiles(false); }}
      onDrop={(event) => { event.preventDefault(); event.stopPropagation(); setDraggingFiles(false); if (event.dataTransfer?.files?.length) onAddAttachments?.(event.dataTransfer.files); }}>
      <div
        className={`relative rounded-[26px] transition-all duration-300 hudby-liquid-border ${lit ? "is-lit" : ""}`}
        style={{
          background: "rgba(var(--hudby-surface-rgb) / 0.55)",
          backdropFilter: "blur(24px) saturate(150%)",
          WebkitBackdropFilter: "blur(24px) saturate(150%)",
          border: `1px solid ${lit ? "transparent" : C.border}`,
          boxShadow: lit
            ? "0 8px 32px -10px rgba(139,92,246,0.10), 0 4px 12px -4px rgba(0,0,0,0.35)"
            : "0 4px 16px -8px rgba(0,0,0,0.45)",
        }}
      >
        {draggingFiles && <div className="hudby-drop-overlay"><div className="hudby-drop-message"><Paperclip size={16} /> Drop files to attach to this chat</div></div>}
        {quoteText && (
          <div className="relative z-10 mx-5 mt-3 flex items-start gap-2 rounded-lg border px-3 py-2" style={{ borderColor: "rgb(var(--hudby-accent-rgb) / .38)", background: "rgb(var(--hudby-accent-rgb) / .09)" }}>
            <span className="mt-0.5 text-[18px] leading-none" style={{ color: "rgb(var(--hudby-accent-bright-rgb))" }}>“</span>
            <span className="min-w-0 flex-1 whitespace-pre-wrap border-l-2 pl-2 text-[11.5px] leading-relaxed" style={{ borderColor: "rgb(var(--hudby-accent-bright-rgb) / .65)", color: "rgb(var(--hudby-text-rgb))" }}>{quoteText}</span>
            <button type="button" onClick={onClearQuote} aria-label="Remove quoted text" className="hudby-muted rounded p-1 hover:hudby-text"><X size={13} /></button>
          </div>
        )}
        {/* Input row — sparkle icon + textarea */}
        <div className="relative z-10 flex items-start gap-2.5 px-5 pt-4 pb-1">
          <ConnectorTokenTextarea
            ref={ref}
            rows={1}
            value={value}
            onChange={handleChange}
            onKeyDown={handleKey}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setMention(null), 150)}
            placeholder={typingPlaceholder}
            connectors={connectors}
            wrapperClassName="flex-1 min-w-0"
            textareaClassName="text-[15px] leading-relaxed p-0 hudby-typing-placeholder focus:outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            overlayClassName="text-[15px] leading-relaxed p-0"
          />
          {mention && mentionItems.length > 0 && (
            <ConnectorMentionDropdown
              items={mentionItems}
              activeIndex={mention.index}
              onSelect={selectMention}
              onHover={(i) => setMention((m) => ({ ...m, index: i }))}
            />
          )}
        </div>

        {(attachments.length > 0 || attachmentUploading) && (
          <div className="relative z-10 flex flex-wrap items-center gap-2 px-5 pb-2 pt-1">
            {attachments.map((attachment) => (
              <div key={attachment.id || attachment.path} className="hudby-attachment-chip">
                {attachment.type?.startsWith("image/") && attachment.preview_url ? <img src={attachment.preview_url} alt={attachment.name} /> : <FileText size={14} />}
                <span title={attachment.name}>{attachment.name}</span>
                <button type="button" onClick={() => onRemoveAttachment?.(attachment)} aria-label={`Remove ${attachment.name}`}><X size={11} /></button>
              </div>
            ))}
            {attachmentUploading && <span className="hudby-muted flex items-center gap-1.5 text-[10px]"><Loader2 size={12} className="animate-spin" /> Uploading…</span>}
          </div>
        )}

        {/* Tools menu — keep the model selector independent and unchanged. */}
        <div className="relative z-20 flex items-center gap-1 px-3 pb-3 pt-1.5">
          <input ref={fileInputRef} type="file" multiple className="hidden" onChange={(event) => { if (event.target.files?.length) onAddAttachments?.(event.target.files); event.target.value = ""; }} />
          <div ref={toolsMenuRef} className="relative">
            <motion.button type="button" whileTap={{ scale: 0.94 }} onClick={() => { setToolsOpen((open) => { if (open) setToolsView("main"); return !open; }); }}
              aria-label="Open tools" aria-expanded={toolsOpen} title="Tools"
              className="hudby-composer-tool flex h-8 w-8 items-center justify-center rounded-lg border transition-all"
              style={{ color: toolsOpen ? C.sparkle : C.icon, background: toolsOpen ? "rgba(139,92,246,0.13)" : "transparent", borderColor: toolsOpen ? "rgba(139,92,246,0.28)" : "transparent" }}>
              <motion.span animate={{ rotate: toolsOpen ? 45 : 0 }} transition={{ duration: 0.16 }}><Plus size={18} /></motion.span>
              {(webToolsEnabled || imageGenerationEnabled || (activeConnectors?.size || 0) > 0 || !!botContext) && (
                <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full" style={{ background: C.sparkle, boxShadow: "0 0 7px rgba(166,149,197,.65)" }} />
              )}
            </motion.button>
            <AnimatePresence>
              {toolsOpen && (
                <motion.div initial={{ opacity: 0, y: 7, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 5, scale: 0.98 }}
                  transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                  className="hudby-popover-panel absolute bottom-full left-0 z-[80] mb-2 w-[min(304px,calc(100vw-28px))] max-h-[min(72vh,560px)] overflow-y-auto rounded-xl border p-1.5 shadow-2xl"
                  style={{ background: C.bg, borderColor: C.border, boxShadow: "0 18px 48px -20px rgba(0,0,0,.72), 0 0 0 1px rgba(255,255,255,.035)" }}>
                  {toolsView === "main" ? (
                    <>
                      <div className="px-2.5 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-[0.1em]" style={{ color: C.placeholder }}>Tools & attachments</div>
                      <button type="button" onClick={() => { setToolsOpen(false); setToolsView("main"); fileInputRef.current?.click(); }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] transition-colors hover:bg-[rgba(139,92,246,0.11)]" style={{ color: C.text }}>
                        <Paperclip size={15} style={{ color: C.icon }} />
                        <span className="min-w-0 flex-1">
                          <span className="block">Attach files</span>
                          {!modelSupportsImages && <span className="mt-0.5 block text-[10px]" style={{ color: C.muted }}>Image input not supported by selected model</span>}
                        </span>
                      </button>
                      <div className="my-1.5 -mx-1.5 border-t" style={{ borderColor: C.border }} />
                      <ToolSwitch icon={<Globe size={15} />} label="Web search" description={modelSupportsTools ? "Search the web and read pages" : "Not supported by selected model"} checked={modelSupportsTools && webToolsEnabled} disabled={!modelSupportsTools} onChange={onWebToolsEnabledChange} C={C} />
                      <ToolSwitch icon={<ImagePlus size={15} />} label="Image generation" description="Uses HUDBY's dedicated image model" checked={imageGenerationEnabled} onChange={onImageGenerationEnabledChange} C={C} />
                      <div className="my-1.5 -mx-1.5 border-t" style={{ borderColor: C.border }} />
                      <ToolMenuRow icon={<Plug size={15} />} label="Connected services" detail={!modelSupportsTools ? "Not supported by selected model" : activeConnectors?.size ? `${activeConnectors.size} enabled` : "Choose services"} disabled={!modelSupportsTools} onClick={() => setToolsView("connectors")} C={C} />
                      <ToolMenuRow icon={<Bot size={15} />} label="Bots" detail={botContext?.name || "Choose a bot"} onClick={() => setToolsView("bots")} C={C} />
                    </>
                  ) : toolsView === "connectors" ? (
                    <ConnectorPicker activeConnectors={activeConnectors} onToggle={onToggleConnector} panel onBack={() => setToolsView("main")} />
                  ) : (
                    <BotPicker botContext={botContext} onSelect={onSelectBot} onClear={onClearBot} panel onBack={() => setToolsView("main")} />
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Model selector */}
          <div className="relative ml-1">
            <motion.button
              whileTap={{ scale: 0.96 }}
              onClick={() => { if (!modelLocked) setModelOpen((o) => !o); }}
              disabled={modelLocked}
              title={modelLocked ? "This bot requires its selected model. Turn off the bot to change models." : "Choose model"}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12.5px] font-medium transition-colors ${modelLocked ? "cursor-not-allowed opacity-80" : ""}`}
              style={{
                background: C.pillBg,
                borderColor: lit ? C.borderLit : C.pillBorder,
                color: "rgb(var(--hudby-text-rgb))",
              }}
            >
              {getProviderKey(model) === "hudby" ? <img src="https://i.ibb.co/whhGzrpD/d42930093297dfd7fe069b87de7e9dbbd3c5fb6947f615d192ad33656f61ec0c.png" alt="" className="h-4 w-4 rounded-sm object-contain" /> : (
                <img key={getProviderKey(model)} src={providerLogo(getProviderKey(model))} data-fallback={providerLogoFallback(getProviderKey(model))} data-domain-fallback={providerDomainLogo(getProviderKey(model))} data-provider={getProviderKey(model)} onError={(event) => handleModelLogoError(event, theme)} alt="" className="h-4 w-4 rounded-sm object-contain" style={{ filter: theme !== "light" && isMonochromeLogo(providerLogo(getProviderKey(model))) ? "brightness(0) invert(1)" : undefined }} />
              )}
              {getDisplayModelName(model)}
              <motion.span animate={{ rotate: modelOpen ? 180 : 0 }} style={{ color: C.icon }}>
                <ChevronDown size={13} />
              </motion.span>
            </motion.button>
            <AnimatePresence>
              {modelOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setModelOpen(false)} />
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.96 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="hudby-popover-panel absolute bottom-full left-0 z-40 mb-2 flex max-h-[min(70vh,520px)] w-[min(340px,calc(100vw-32px))] flex-col rounded-xl border p-1.5 shadow-2xl"
                    style={{ background: C.bg, borderColor: C.border }}
                  >
                    <input
                      type="search"
                      value={modelSearch}
                      onChange={(event) => setModelSearch(event.target.value)}
                      placeholder="Search models or providers…"
                      className="hudby-text-bright mb-1.5 rounded-lg border px-3 py-2 text-[12px] outline-none"
                      style={{ background: C.pillBg, borderColor: C.border, color: C.placeholder }}
                    />
                    <div className="hudby-scroll min-h-0 flex-1 overflow-y-auto">
                      {modelQuery ? (
                        filteredModels.length ? filteredModels.map((m) => {
                          return (
                            <button key={m.id} onClick={() => { onModelChange?.(m.id); setModelOpen(false); setModelSearch(""); }}
                              className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[rgba(74,56,117,0.25)]">
                              {getProviderKey(m) === "hudby" ? <img src="https://i.ibb.co/whhGzrpD/d42930093297dfd7fe069b87de7e9dbbd3c5fb6947f615d192ad33656f61ec0c.png" alt="" className="mt-0.5 h-5 w-5 rounded-md object-contain" /> : <img src={providerLogo(getProviderKey(m))} data-fallback={providerLogoFallback(getProviderKey(m))} data-domain-fallback={providerDomainLogo(getProviderKey(m))} data-provider={getProviderKey(m)} onError={(event) => handleModelLogoError(event, theme)} alt="" className="mt-0.5 h-5 w-5 rounded-md object-contain" style={{ filter: theme !== "light" && isMonochromeLogo(providerLogo(getProviderKey(m))) ? "brightness(0) invert(1)" : undefined }} loading="lazy" />}
                              <div className="min-w-0 flex-1">
                                <div className="flex min-w-0 items-center gap-2"><div className="hudby-text-bright min-w-0 flex-1 truncate text-[13px] font-medium">{getDisplayModelName(m)}</div><ModelPriceBadge model={m} models={availableModels} /></div>
                                <div className="truncate text-[11px]" style={{ color: C.placeholder }}>{getProviderInfo(getProviderKey(m)).name} · {(m.supported_parameters || []).includes("tools") ? "Tools supported" : "No tool calling"}</div>
                              </div>
                              {model.id === m.id && <Check size={15} className="mt-1 shrink-0" style={{ color: C.sparkle }} />}
                            </button>
                          );
                        }) : <div className="px-3 py-8 text-center text-xs" style={{ color: C.placeholder }}>No models match “{modelSearch}”.</div>
                      ) : providerGroups.map((group) => {
                        const expanded = expandedProviders.has(group.key);
                        const visibleModels = expanded ? group.items : group.items.slice(0, 3);
                        return (
                          <section key={group.key} className="py-1">
                            <div className="flex items-center gap-2 px-2.5 pb-1 pt-2">
                              <img src={group.key === "hudby" ? "https://i.ibb.co/whhGzrpD/d42930093297dfd7fe069b87de7e9dbbd3c5fb6947f615d192ad33656f61ec0c.png" : providerLogo(group.key)} data-fallback={group.key === "hudby" ? "" : providerLogoFallback(group.key)} data-domain-fallback={group.key === "hudby" ? "" : providerDomainLogo(group.key)} data-provider={group.key} alt="" className="h-4 w-4 rounded-sm object-contain" style={{ filter: group.key !== "hudby" && theme !== "light" && isMonochromeLogo(providerLogo(group.key)) ? "brightness(0) invert(1)" : undefined }} loading="lazy" onError={(event) => handleModelLogoError(event, theme)} />
                              <span className="min-w-0 flex-1 truncate text-[11px] font-semibold uppercase tracking-[0.08em]" style={{ color: C.placeholder }}>{group.info.name}</span>
                              <span className="text-[10px] tabular-nums" style={{ color: C.placeholder }}>{group.items.length}</span>
                              {group.items.length > 3 && (
                                <button type="button" onClick={() => setExpandedProviders((current) => {
                                  const next = new Set(current);
                                  if (next.has(group.key)) next.delete(group.key); else next.add(group.key);
                                  return next;
                                })} className="min-h-[25px] rounded-md border px-2 py-1 text-[10px] font-semibold transition-colors hover:bg-[rgba(139,92,246,0.14)]" style={{ color: C.sparkle, borderColor: "rgba(139,92,246,0.28)", background: "rgba(139,92,246,0.07)" }}>
                                  {expanded ? "Show less" : "View all"}
                                </button>
                              )}
                            </div>
                            {visibleModels.map((m) => (
                              <button key={m.id} onClick={() => { onModelChange?.(m.id); setModelOpen(false); setModelSearch(""); }}
                                className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[rgba(74,56,117,0.25)]">
                                {group.key === "hudby" ? <img src="https://i.ibb.co/whhGzrpD/d42930093297dfd7fe069b87de7e9dbbd3c5fb6947f615d192ad33656f61ec0c.png" alt="" className="mt-0.5 h-5 w-5 rounded-md object-contain" /> : <img src={providerLogo(group.key)} data-fallback={providerLogoFallback(group.key)} data-domain-fallback={providerDomainLogo(group.key)} onError={handleModelLogoError} alt="" className="mt-0.5 h-5 w-5 rounded-md object-contain" style={{ filter: theme !== "light" && isMonochromeLogo(providerLogo(group.key)) ? "brightness(0) invert(1)" : undefined }} loading="lazy" />}
                                <div className="min-w-0 flex-1">
                                  <div className="flex min-w-0 items-center gap-2"><div className="hudby-text-bright min-w-0 flex-1 truncate text-[13px] font-medium">{getDisplayModelName(m)}</div><ModelPriceBadge model={m} models={availableModels} /></div>
                                  <div className="truncate text-[11px]" style={{ color: C.placeholder }}>{(m.supported_parameters || []).includes("tools") ? "Tools supported" : "No tool calling"}</div>
                                </div>
                                {model.id === m.id && <Check size={15} className="mt-1 shrink-0" style={{ color: C.sparkle }} />}
                              </button>
                            ))}
                          </section>
                        );
                      })}
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
          <RoutingTierControl modelId={modelId} value={costTier} onChange={onCostTierChange} disabled={busy} />

          <div className="ml-auto flex items-center gap-1.5">
            <VoiceButton value={value} onChange={onChange} />

            {/* Send / stop — glassmorphism, arrow rotates on hover */}
            <motion.button
              whileTap={{ scale: 0.92 }}
              onClick={busy ? onStop : submitMessage}
              disabled={!busy && !canSend}
              className="group relative ml-1 flex h-9 w-9 items-center justify-center overflow-hidden rounded-[10px] transition-all duration-300 disabled:cursor-default"
              style={{
                background: canSend || busy
                  ? "linear-gradient(180deg, rgba(177,151,252,0.98) 0%, rgba(139,92,246,0.9) 42%, rgba(109,40,217,0.85) 100%)"
                  : "rgba(74,56,117,0.18)",
                backdropFilter: "blur(14px)",
                WebkitBackdropFilter: "blur(14px)",
                border: `1px solid ${canSend || busy ? "rgba(196,170,255,0.32)" : "rgba(74,56,117,0.3)"}`,
                boxShadow: canSend || busy
                  ? "0 5px 16px -5px rgba(124,58,237,0.42), inset 0 1px 0 rgba(255,255,255,0.3), inset 0 -2px 3px rgba(60,30,110,0.35)"
                  : "inset 0 1px 0 rgba(255,255,255,0.05)",
                opacity: canSend || busy ? 1 : 0.55,
              }}
              aria-label={busy ? "Stop" : "Send"}
            >
              {/* Chrome sheen — top highlight + diagonal light streak, only when active */}
              {(canSend || busy) && (
                <span className="pointer-events-none absolute inset-0">
                  <span
                    className="absolute inset-0"
                    style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.04) 40%, rgba(255,255,255,0) 58%)" }}
                  />
                  <span
                    className="absolute inset-0 transition-transform duration-700 ease-out group-hover:translate-x-[8px]"
                    style={{ background: "linear-gradient(115deg, rgba(255,255,255,0) 40%, rgba(255,255,255,0.16) 50%, rgba(255,255,255,0) 60%)" }}
                  />
                </span>
              )}
              <AnimatePresence mode="wait" initial={false}>
                {busy ? (
                  <motion.span
                    key="stop"
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.5, opacity: 0 }}
                    className="relative text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)]"
                  >
                    <Square size={13} className="fill-current" />
                  </motion.span>
                ) : canSend ? (
                  <motion.span
                    key="send"
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.5, opacity: 0 }}
                    className="relative text-white drop-shadow-[0_1px_2px_rgba(60,30,110,0.5)]"
                  >
                    <ArrowUp
                      size={17}
                      strokeWidth={2.4}
                      className="transition-transform duration-300 ease-out group-hover:rotate-90"
                    />
                  </motion.span>
                ) : (
                  <motion.span
                    key="idle"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="relative"
                    style={{ color: "rgba(200,190,225,0.45)" }}
                  >
                    <ArrowUp size={16} strokeWidth={2} />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          </div>
        </div>
      </div>

      <p className="mt-2.5 text-center text-[11px]" style={{ color: C.footer }}>
        {t("composer.disclaimer")}
      </p>
    </div>
  );
}