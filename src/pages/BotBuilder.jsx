import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Save, Globe, Lock, Loader2, RefreshCw } from "lucide-react";
import { base44 } from "@/api/base44Client";
import BotAvatar from "@/components/bots/BotAvatar";
import BotPromptBuilder from "@/components/bots/BotPromptBuilder";
import BotKnowledgeSection from "@/components/bots/BotKnowledgeSection";
import BotPreview from "@/components/bots/BotPreview";
import { dicebearAvatarUrl, randomAvatarSeed } from "@/lib/dicebearAvatars";
import "./BotBuilder.css";

const inputCls = "hudby-border hudby-surface-2 hudby-text w-full rounded-lg border px-3 py-2 text-[13px] placeholder:text-[rgba(var(--hudby-muted-rgb),0.5)] focus:outline-none focus:border-[rgba(var(--hudby-accent-rgb),0.4)]";

const EMPTY_CONFIG = {
  name: "", description: "", image_url: "", visibility: "private", model_id: "", model_name: "",
  identity_role: "", primary_purpose: "", key_responsibilities: "",
  preferred_workflow: "", response_style: "", output_format: "",
  rules_limitations: "", additional_instructions: "", good_examples: "",
  things_to_avoid: "", ambiguous_handling: "", follow_up_questions: "",
  main_instructions: "", knowledge_docs: [], knowledge_links: [], language: "", connector_ids: [],
};

export default function BotBuilder() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [config, setConfig] = useState(() => ({ ...EMPTY_CONFIG, image_url: id ? "" : dicebearAvatarUrl("voxel-bot", randomAvatarSeed()) }));
  const [loading, setLoading] = useState(!!id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [mobileTab, setMobileTab] = useState("config");
  const [modelOptions, setModelOptions] = useState([{ id: "hudby-flash", name: "Flash", provider: "DeepSeek" }, { id: "hudby-pro", name: "Pro", provider: "DeepSeek" }]);

  useEffect(() => {
    let active = true;
    base44.functions.invoke("adminAction", { action: "get_ai_provider_config" }).then((res) => {
      if (active && Array.isArray(res.data?.models) && res.data.models.length) setModelOptions(res.data.models);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!id) return;
    base44.functions.invoke("botDirectory", { action: "get", bot_id: id })
      .then(res => { setConfig({ ...EMPTY_CONFIG, ...res.data.bot }); setLoading(false); })
      .catch(() => { setLoading(false); setError("Bot not found"); });
  }, [id]);

  const update = (patch) => setConfig(prev => ({ ...prev, ...patch }));
  const updateDescription = (value) => {
    const limited = value.slice(0, 100);
    const words = limited.trim().split(/\s+/).filter(Boolean);
    update({ description: words.length > 12 ? words.slice(0, 12).join(" ") : limited });
  };
  const regenerateBotAvatar = () => update({ image_url: dicebearAvatarUrl("voxel-bot", randomAvatarSeed()) });

  const handleSave = async () => {
    if (!config.name.trim()) { setError("Bot name is required"); return; }
    setSaving(true); setError(null);
    try {
      const image_url = config.image_url || dicebearAvatarUrl("voxel-bot", randomAvatarSeed());
      const res = await base44.functions.invoke("botDirectory", { action: "save", ...config, image_url, bot_id: id });
      if (res.data?.error) throw new Error(res.data.error);
      navigate("/bots");
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Failed to save");
    } finally { setSaving(false); }
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 size={24} className="animate-spin" style={{ color: "rgb(var(--hudby-muted-rgb))" }} />
      </div>
    );
  }

  return (
    <div className="bot-builder-page flex h-full flex-col">
      {/* Header */}
      <div className="bot-builder-header hudby-border flex items-center justify-between border-b px-5 py-3">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate("/bots")} className="hudby-muted hover:hudby-text flex items-center gap-1.5 text-[13px] font-medium">
            <ArrowLeft size={16} /> Back
          </button>
          <span className="hudby-text-bright text-[14.5px] font-semibold">{id ? "Edit bot" : "Create bot"}</span>
        </div>
        <div className="flex items-center gap-3">
          {error && <span className="text-[12px] font-medium" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>{error}</span>}
          <button onClick={handleSave} disabled={saving} className="hudby-glass-btn group px-4 py-2 text-[13px]">
            {saving ? <><Loader2 size={14} className="animate-spin" /> Saving...</> : <><Save size={14} /> Save</>}
          </button>
        </div>
      </div>

      {/* Mobile tab switcher */}
      <div className="bot-builder-mobile-tabs hudby-border flex border-b md:hidden">
        {["config", "preview"].map(t => (
          <button
            key={t}
            onClick={() => setMobileTab(t)}
            className={`flex-1 py-2.5 text-[13px] font-medium transition-colors ${mobileTab === t ? "hudby-text-bright" : "hudby-muted"}`}
            style={mobileTab === t ? { borderBottom: "2px solid rgb(var(--hudby-accent-rgb))" } : {}}
          >
            {t === "config" ? "Configure" : "Preview"}
          </button>
        ))}
      </div>

      {/* Split screen */}
      <div className="bot-builder-workspace flex min-h-0 flex-1">
        {/* Config panel */}
        <div className={`bot-builder-config hudby-scroll hudby-border min-h-0 flex-1 overflow-y-auto border-r ${mobileTab !== "config" ? "hidden md:block" : ""}`}>
          <div className="mx-auto max-w-2xl space-y-5 p-5">
            {/* Identity */}
            <div className="bot-builder-section bot-builder-identity hudby-border hudby-surface rounded-xl border p-4">
              <h3 className="hudby-text-bright mb-3 text-[14px] font-semibold">Identity</h3>
              <div className="flex items-start gap-4">
                <div className="shrink-0">
                  <BotAvatar image_url={config.image_url} name={config.name} seed={id || config.name || "new-bot"} size={64} />
                  <button type="button" onClick={regenerateBotAvatar} className="hudby-muted hover:hudby-text mt-2 flex w-full items-center justify-center gap-1 rounded-md px-1.5 py-1 text-[10.5px] font-medium transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]" title="Generate another bot picture">
                    <RefreshCw size={11} /> Swap
                  </button>
                </div>
                <div className="flex-1 space-y-3">
                  <div>
                    <label className="hudby-muted mb-1 block text-[11.5px] font-medium">Name *</label>
                    <input
                      value={config.name}
                      onChange={(e) => update({ name: e.target.value })}
                      placeholder="e.g., Code Assistant"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="hudby-muted mb-1 block text-[11.5px] font-medium">Short description</label>
                    <input value={config.description || ""} onChange={(e) => updateDescription(e.target.value)} maxLength={100} placeholder="A concise description of what this bot does" className={inputCls} />
                    <div className="hudby-muted mt-1 text-right text-[10px]">{(config.description || "").trim().split(/\s+/).filter(Boolean).length}/12 words · {(config.description || "").length}/100</div>
                  </div>
                  <div>
                    <label className="hudby-muted mb-1 block text-[11.5px] font-medium">Custom image URL (optional)</label>
                    <input value={config.image_url} onChange={(e) => update({ image_url: e.target.value })} placeholder="https://..." className={inputCls} />
                  </div>
                </div>
              </div>
            </div>

            {/* Prompt builder */}
            <BotPromptBuilder config={config} update={update} />

            {/* Knowledge */}
            <div className="bot-builder-section bot-builder-knowledge hudby-border hudby-surface rounded-xl border p-3">
              <div className="mb-2.5 flex items-center justify-between"><h3 className="hudby-text-bright text-[13px] font-semibold">Knowledge & Documentation</h3><span className="hudby-muted text-[10px]">Sources · Language · Model</span></div>
              <BotKnowledgeSection
                docs={config.knowledge_docs || []}
                onUpdate={(docs) => update({ knowledge_docs: docs })}
                knowledgeLinks={config.knowledge_links || []}
                onLinksChange={(links) => update({ knowledge_links: links })}
                language={config.language || ""}
                onLanguageChange={(lang) => update({ language: lang })}
                modelId={config.model_id || ""}
                modelOptions={modelOptions}
                onModelChange={(modelId, modelName) => update({ model_id: modelId, model_name: modelName })}
              />
            </div>

            {/* Visibility */}
            <div className="bot-builder-section bot-builder-visibility hudby-border hudby-surface rounded-xl border p-4">
              <h3 className="hudby-text-bright mb-3 text-[14px] font-semibold">Visibility</h3>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => update({ visibility: "private" })}
                  className="hudby-border rounded-xl border p-3 text-left transition-all"
                  style={{
                    borderColor: config.visibility === "private" ? "rgba(var(--hudby-accent-rgb),0.4)" : undefined,
                    background: config.visibility === "private" ? "rgba(var(--hudby-accent-rgb),0.06)" : undefined,
                  }}
                >
                  <Lock size={16} className="hudby-text-bright mb-1.5" />
                  <div className="hudby-text-bright text-[13px] font-semibold">Private</div>
                  <div className="hudby-muted text-[11.5px]">Only you can use this bot</div>
                </button>
                <button
                  onClick={() => update({ visibility: "public" })}
                  className="hudby-border rounded-xl border p-3 text-left transition-all"
                  style={{
                    borderColor: config.visibility === "public" ? "rgba(var(--hudby-accent-rgb),0.4)" : undefined,
                    background: config.visibility === "public" ? "rgba(var(--hudby-accent-rgb),0.06)" : undefined,
                  }}
                >
                  <Globe size={16} className="hudby-text-bright mb-1.5" />
                  <div className="hudby-text-bright text-[13px] font-semibold">Public</div>
                  <div className="hudby-muted text-[11.5px]">Anyone can discover and use this bot</div>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Preview panel */}
        <div className={`bot-builder-preview min-h-0 flex-1 ${mobileTab !== "preview" ? "hidden md:block" : ""}`}>
          <BotPreview config={config} />
        </div>
      </div>
    </div>
  );
}