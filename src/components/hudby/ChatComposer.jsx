import { useRef, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowUp, Square, Check, ChevronDown, Zap, Brain, Paperclip, FileText, X, Loader2,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import ConnectorPicker from "./ConnectorPicker";
import ConnectorMentionDropdown from "./ConnectorMentionDropdown";
import BotPicker from "./BotPicker";
import LinkPicker from "./LinkPicker";
import ConnectorTokenTextarea from "./ConnectorTokenTextarea";
import VoiceButton from "./VoiceButton";
import { useTheme } from "./ThemeProvider";
import RoutingTierControl from "./RoutingTierControl";
import ModelPriceBadge from "./ModelPriceBadge";
import { useT } from "@/lib/i18n";
import { useTypingPlaceholder } from "@/hooks/use-typing-placeholder";

const MODELS = [
  { id: "hudby-flash", name: "Flash", descKey: "model.flash.desc", icon: Zap, provider: "DeepSeek" },
  { id: "hudby-pro", name: "Pro", descKey: "model.pro.desc", icon: Brain, provider: "DeepSeek" },
];
const PROVIDER_NAMES = {anthropic:"Anthropic",openai:"OpenAI",google:"Google",deepseek:"DeepSeek","deepseek-ai":"DeepSeek","x-ai":"xAI",xai:"xAI","meta-llama":"Meta",meta:"Meta",mistralai:"Mistral",mistral:"Mistral",qwen:"Qwen",alibaba:"Alibaba",moonshotai:"Moonshot",moonshot:"Moonshot","bytedance-seed":"ByteDance",bytedance:"ByteDance",perplexity:"Perplexity",cohere:"Cohere",microsoft:"Microsoft",amazon:"Amazon",nvidia:"NVIDIA",minimax:"MiniMax","z-ai":"Z.ai",zhipuai:"Z.ai","01-ai":"01.AI",nousresearch:"Nous",arcee:"Arcee","arcee-ai":"Arcee",deepinfra:"DeepInfra",fireworks:"Fireworks AI",together:"Together AI",groq:"Groq",cerebras:"Cerebras",sambanova:"SambaNova",cloudflare:"Cloudflare",ai21:"AI21",ibm:"IBM","ibm-granite":"IBM",allenai:"Ai2",stepfun:"StepFun",tencent:"Tencent",baidu:"Baidu",xiaomi:"Xiaomi",reka:"Reka",upstage:"Upstage",liquid:"Liquid AI",openrouter:"OpenRouter"};
const PROVIDER_ORDER = ["anthropic","openai","google","deepseek","x-ai","meta-llama","mistralai","qwen","perplexity","microsoft","amazon","nvidia","moonshotai","minimax","cohere","bytedance-seed","z-ai","01-ai"];
const POPULAR_MODEL_HINTS = ["claude-sonnet-4","claude-3.7-sonnet","claude-3.5-sonnet","gpt-4.1","gpt-4o","o3","o4-mini","gemini-2.5-pro","gemini-2.5-flash","gemini-2.0-flash","deepseek-r1","deepseek-v3","grok-3","llama-4-maverick","llama-3.3-70b","mistral-large","qwen3","sonar-pro"];
function providerKey(model) { return String(model?.provider_id || model?.provider || model?.id?.split("/")?.[0] || "other").toLowerCase().trim(); }
function providerName(key) { return PROVIDER_NAMES[key] || key.split(/[-_]/g).filter(Boolean).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" "); }
function getDisplayModelName(model) {
  const name=String(model?.name || model?.label || model?.id || ""), key=providerKey(model);
  const prefix=name.match(/^([^:]{2,40}):\s*/);
  if(!prefix)return name;
  const normalized=prefix[1].toLowerCase().replace(/[^a-z0-9]/g,"");
  const expected=[key,providerName(key)].map((value)=>value.toLowerCase().replace(/[^a-z0-9]/g,""));
  return expected.includes(normalized)?name.slice(prefix[0].length):name;
}
function modelPopularity(model) {
  const id=String(model?.id||"").toLowerCase(), name=getDisplayModelName(model).toLowerCase();
  const rank=POPULAR_MODEL_HINTS.findIndex((hint)=>id.includes(hint)||name.includes(hint));
  return rank<0?POPULAR_MODEL_HINTS.length+1:rank;
}
function modelLogo(model) { if(model?.featured||String(model?.id||"").startsWith("hudby-"))return "/hudby-logo.webp"; return model?.logo_url||model?.logo_fallback_url||""; }
const PROVIDER_LOGO_SLUGS = {"meta-llama":"meta","mistralai":"mistral","x-ai":"xai","z-ai":"zhipu","qwen":"alibaba","moonshotai":"moonshot","bytedance-seed":"bytedance","01-ai":"01ai","deepseek-ai":"deepseek","arcee-ai":"arcee","ibm-granite":"ibm"};
export function providerLogo(provider) {
  const key=String(provider||"").toLowerCase().trim();
  const slug=PROVIDER_LOGO_SLUGS[key]||key;
  return "https://models.dev/logos/labs/"+encodeURIComponent(slug)+".svg";
}
function handleModelLogoError(event) {
  const image = event.currentTarget;
  const fallback = image.dataset.fallback;
  const domainFallback = image.dataset.domainFallback;
  if (fallback && image.src !== fallback) { image.src = fallback; return; }
  if (domainFallback && image.src !== domainFallback) { image.src = domainFallback; return; }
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

export default function ChatComposer({
  value, onChange, onSubmit, onStop, busy, placeholder, modelId, onModelChange,
  activeConnectors, onToggleConnector, botContext, onSelectBot, onClearBot, onEnabledUrlsChange, onSourceContextChange, onSelectedSourcesChange, sourceSelection, onSourceSelectionChange,
  attachments = [], attachmentUploading = false, onAddAttachments, onRemoveAttachment, quoteText = "", onClearQuote,
  modelOptions = MODELS, costTier = "low", onCostTierChange,
}) {
  const ref = useRef(null);
  const [focused, setFocused] = useState(false);
  const availableModels = Array.isArray(modelOptions) && modelOptions.length ? modelOptions : MODELS;
  const model = availableModels.find((m) => m.id === modelId) || availableModels[0] || MODELS[0];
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
    base44.entities.ConnectorConnection.filter(
      { status: "connected" },
      { limit: 100, fields: ["provider_id", "provider_name", "favicon_url", "provider_url", "category"] }
    ).then((page) => setConnectors(page.items || [])).catch(() => {});
  }, []);

  const mentionItems = mention
    ? connectors.filter((c) => c.provider_name.toLowerCase().includes(mention.query.toLowerCase())).slice(0, 50)
    : [];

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

  const countEnabledItems = (group) => Object.values(group || {}).reduce((total, config) => {
    if (!config?.enabled) return total;
    return total + Object.values(config.items || {}).filter(Boolean).length;
  }, 0);
  const selectedSourceCount = Object.values(sourceSelection?.sources || {}).filter(Boolean).length || (countEnabledItems(sourceSelection?.links) + countEnabledItems(sourceSelection?.files) + Object.values(sourceSelection?.code || {}).filter(Boolean).length);
  const canSend = value.trim().length > 0 || Boolean(quoteText) || attachments.length > 0;
  const lit = canSend || busy;
  const ModelIcon = model.icon || Zap;
  const searchQuery=modelSearch.trim().toLowerCase();
  const matchingModels=availableModels.filter((item)=>{
    if(!searchQuery)return true;
    const key=providerKey(item);
    return [getDisplayModelName(item),item.id,providerName(key),item.provider,item.description].some((value)=>String(value||"").toLowerCase().includes(searchQuery));
  });
  const featuredModels=matchingModels.filter((item)=>item.featured||String(item.id||"").startsWith("hudby-"));
  const grouped=matchingModels.filter((item)=>!item.featured&&!String(item.id||"").startsWith("hudby-")).reduce((groups,item)=>{
    const key=providerKey(item);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(item);return groups;
  },new Map());
  const providerGroups=Array.from(grouped.entries()).map(([key,items])=>({key,name:providerName(key),items:items.sort((a,b)=>modelPopularity(a)-modelPopularity(b))})).sort((a,b)=>{
    const ai=PROVIDER_ORDER.indexOf(a.key),bi=PROVIDER_ORDER.indexOf(b.key);
    if(ai>=0||bi>=0)return(ai<0?999:ai)-(bi<0?999:bi);
    return a.name.localeCompare(b.name);
  });
  const renderModelOption=(item)=>{
    const ItemIcon=item.icon||Zap,logo=modelLogo(item);
    return (
      <button key={item.id} onClick={()=>{onModelChange?.(item.id);setModelOpen(false);setModelSearch("");}} className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[rgba(74,56,117,0.25)]">
        {logo?<img src={logo} data-fallback={item.logo_fallback_url||""} onError={handleModelLogoError} alt="" className="mt-0.5 h-5 w-5 shrink-0 rounded-md object-contain" loading="lazy"/>:<ItemIcon size={15} className="mt-0.5 shrink-0" style={{color:C.sparkle}}/>}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2"><div className="hudby-text-bright min-w-0 flex-1 truncate text-[13px] font-medium">{getDisplayModelName(item)}</div><ModelPriceBadge model={item} models={availableModels}/></div>
          <div className="truncate text-[11px]" style={{color:C.placeholder}}>{item.featured?"Hudby model":providerName(providerKey(item))+" · "+((item.supported_parameters||[]).includes("tools")?"Tools supported":"No tool calling")}</div>
        </div>
        {model.id===item.id&&<Check size={15} className="mt-1 shrink-0" style={{color:C.sparkle}}/>}
      </button>
    );
  };

  return (
    <div className={`relative mx-auto w-full max-w-3xl ${draggingFiles ? "hudby-drop-active" : ""}`}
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

        {selectedSourceCount > 0 && (
          <div className="relative z-10 flex items-center gap-2 px-5 pb-1 pt-1">
            <span className="flex h-5 items-center gap-1.5 rounded-md border px-2 text-[10px] font-medium hudby-border hudby-surface-2 hudby-muted">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: "rgb(var(--hudby-accent-bright-rgb))" }} />
              {selectedSourceCount} selected source{selectedSourceCount === 1 ? "" : "s"}
            </span>
            <span className="hudby-muted text-[9.5px]">Included with this chat</span>
          </div>
        )}

        {/* toolbar */}
        <div className="relative z-10 flex items-center gap-1 px-3 pb-3 pt-1.5">
          <input ref={fileInputRef} type="file" multiple className="hidden" onChange={(event) => { if (event.target.files?.length) onAddAttachments?.(event.target.files); event.target.value = ""; }} />
          <button type="button" onClick={() => fileInputRef.current?.click()} title="Attach files" aria-label="Attach files" className="hudby-composer-tool"><Paperclip size={15} /></button>
          <ConnectorPicker activeConnectors={activeConnectors} onToggle={onToggleConnector} />
          <BotPicker botContext={botContext} onSelect={onSelectBot} onClear={onClearBot} />
          <LinkPicker onEnabledUrlsChange={onEnabledUrlsChange} onSourceContextChange={onSourceContextChange} onSelectedSourcesChange={onSelectedSourcesChange} selection={sourceSelection} onSelectionChange={onSourceSelectionChange} />

          {/* Model selector */}
          <div className="relative ml-1">
            <motion.button
              whileTap={{ scale: 0.96 }}
              onClick={() => setModelOpen((o) => !o)}
              className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12.5px] font-medium transition-colors"
              style={{
                background: C.pillBg,
                borderColor: lit ? C.borderLit : C.pillBorder,
                color: "rgb(var(--hudby-text-rgb))",
              }}
            >
              {model.featured ? <Zap size={12} style={{ color: C.sparkle }} /> : model.logo_url || (model.provider && !model.icon) ? (
                <img src={modelLogo(model)} data-fallback={model.logo_fallback_url || ""} onError={handleModelLogoError} alt="" className="h-4 w-4 rounded-sm object-contain"  />
              ) : <ModelIcon size={12} style={{ color: C.sparkle }} />}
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
                      {featuredModels.length>0&&<section className="mb-2">
                        <div className="flex items-center gap-2 px-2.5 pb-1.5 pt-2"><img src="/hudby-logo.webp" alt="" className="h-5 w-5 rounded object-contain"/><span className="hudby-text-bright text-[12px] font-semibold">Hudby</span><span className="ml-auto text-[10px]" style={{color:C.placeholder}}>{featuredModels.length} models</span></div>
                        {featuredModels.map(renderModelOption)}
                      </section>}
                      {providerGroups.map((group)=>{
                        const expanded=expandedProviders.has(group.key)||Boolean(searchQuery);
                        const visibleModels=expanded?group.items:group.items.slice(0,3);
                        return <section key={group.key} className="border-t py-1.5" style={{borderColor:C.border}}>
                          <div className="flex items-center gap-2 px-2.5 pb-1 pt-1">
                            {modelLogo(group.items[0])?<img src={modelLogo(group.items[0])} data-fallback={group.items[0].logo_fallback_url||""} onError={handleModelLogoError} alt="" className="h-5 w-5 rounded object-contain" loading="lazy"/>:<span className="flex h-5 w-5 items-center justify-center rounded bg-white/10 text-[10px] font-semibold">{group.name.charAt(0)}</span>}
                            <span className="hudby-text-bright text-[12px] font-semibold">{group.name}</span><span className="text-[10px]" style={{color:C.placeholder}}>{group.items.length}</span>
                            {!searchQuery&&group.items.length>3&&<button type="button" onClick={()=>setExpandedProviders((current)=>{const next=new Set(current);if(next.has(group.key))next.delete(group.key);else next.add(group.key);return next;})} className="ml-auto rounded px-1.5 py-0.5 text-[10px] font-medium hover:bg-white/10" style={{color:C.sparkle}}>{expanded?"Show less":"View all"}</button>}
                          </div>
                          {visibleModels.map(renderModelOption)}
                        </section>;
                      })}
                      {matchingModels.length===0&&<div className="px-3 py-8 text-center text-[12px]" style={{color:C.placeholder}}>No models or providers found.</div>}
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