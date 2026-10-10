import { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Copy, Check, Zap, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import AmbientLight from "@/components/hudby/AmbientLight";
import HudbyLogo from "@/components/hudby/HudbyLogo";
import ChatComposer from "@/components/hudby/ChatComposer";
import ChatMessage, { ThinkingIndicator } from "@/components/hudby/ChatMessage";
import ChatSidebar from "@/components/hudby/ChatSidebar";
import SuggestionCards from "@/components/hudby/SuggestionCards";

const SYSTEM_PROMPT =
  "You are Echo AI, a refined, concise, helpful AI assistant. Answer clearly and warmly. Use markdown for structure when helpful.";

export default function Chat() {
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [streaming, setStreaming] = useState("");
  const [conversations, setConversations] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [activeId, setActiveId] = useState(null);
  const [activeMessages, setActiveMessages] = useState([]);
  const [search, setSearch] = useState("");
  const [copiedIdx, setCopiedIdx] = useState(null);
  const [modelId, setModelId] = useState("deepseek-flash");
  const [wallet, setWallet] = useState(null);
  const [showCreditsWarning, setShowCreditsWarning] = useState(false);
  const scrollRef = useRef(null);
  const stopRef = useRef(false);

  const hasChat = activeMessages.length > 0 || streaming;

  const loadConversations = useCallback(async () => {
    setLoadingList(true);
    try {
      const page = await base44.entities.Conversation.filter(
        { status: { $ne: "deleted" } },
        { sort: "-updated_date", limit: 50, fields: ["title", "preview", "pinned", "created_date", "updated_date"] }
      );
      let items = page.items || [];
      if (search) items = items.filter((c) => (c.title || "").toLowerCase().includes(search.toLowerCase()));
      setConversations(items);
    } catch { setConversations([]); }
    finally { setLoadingList(false); }
  }, [search]);

  useEffect(() => { loadConversations(); }, [loadConversations]);

  useEffect(() => {
    base44.entities.Wallet.filter({}, { limit: 1 })
      .then((page) => setWallet(page.items?.[0] || null))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [activeMessages, streaming, busy]);

  const selectConversation = async (conv) => {
    if (activeId === conv.id) return;
    setActiveId(conv.id);
    setBusy(false); setStreaming("");
    try {
      const full = await base44.entities.Conversation.get(conv.id);
      setActiveMessages(full.messages || []);
    } catch { setActiveMessages([]); }
  };

  const deleteConversation = async (conv) => {
    try { await base44.entities.Conversation.delete(conv.id); } catch {}
    if (activeId === conv.id) { setActiveId(null); setActiveMessages([]); }
    loadConversations();
  };

  const renameConversation = async (conv, name) => {
    try { await base44.entities.Conversation.update(conv.id, { title: name }); loadConversations(); } catch {}
  };

  const newChat = () => {
    setActiveId(null); setActiveMessages([]); setStreaming(""); setBusy(false); setInput("");
  };

  const stop = () => { stopRef.current = true; };

  const send = async (text) => {
    const content = (text ?? input).trim();
    if (!content || busy) return;
    if (!wallet || (wallet.balance || 0) <= 0) { setShowCreditsWarning(true); return; }
    setInput(""); setBusy(true); stopRef.current = false;

    const userMsg = { role: "user", text: content, created_at: new Date().toISOString() };
    const newMessages = [...activeMessages, userMsg];
    setActiveMessages(newMessages);
    setStreaming("");
    const title = content.slice(0, 40) + (content.length > 40 ? "…" : "");

    try {
      const apiMessages = [
        { role: "system", content: SYSTEM_PROMPT },
        ...newMessages.map((m) => ({ role: m.role, content: m.text })),
      ];
      const res = await base44.functions.invoke("deepseekChat", { messages: apiMessages, model: modelId });
      const reply = res.data?.reply || "";
      if (res.data?.balance_cents !== undefined) {
        setWallet((w) => w ? { ...w, balance: res.data.balance_cents } : { balance: res.data.balance_cents });
      }

      // Polished streaming/typing effect
      const words = reply.split(/(\s+)/);
      let acc = "";
      for (let i = 0; i < words.length; i++) {
        if (stopRef.current) break;
        acc += words[i];
        setStreaming(acc);
        await new Promise((r) => setTimeout(r, 12));
      }
      const finalText = stopRef.current ? acc + " ⏹" : acc;
      const assistantMsg = { role: "assistant", text: finalText, created_at: new Date().toISOString() };
      const allMessages = [...newMessages, assistantMsg];
      setActiveMessages(allMessages);
      setStreaming("");

      try {
        if (activeId) {
          await base44.entities.Conversation.update(activeId, { messages: allMessages, preview: finalText.slice(0, 80), message_count: allMessages.length });
        } else {
          const created = await base44.entities.Conversation.create({ title, messages: allMessages, preview: finalText.slice(0, 80), message_count: allMessages.length, model: "deepseek-chat" });
          setActiveId(created.id);
        }
        loadConversations();
      } catch { /* persistence failed — chat visible in session */ }
    } catch (err) {
      setStreaming("");
      const isInsufficient = err?.response?.status === 402 || err?.response?.data?.error === "insufficient_credits";
      const msg = isInsufficient
        ? "You're out of credits. Visit the Billing page to add more."
        : "I couldn't reach the model. Please check your connection and try again.";
      setActiveMessages((prev) => [...prev, { role: "assistant", text: msg, created_at: new Date().toISOString() }]);
    } finally { setBusy(false); }
  };

  const copyMessage = (text, idx) => {
    navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  return (
    <div className="flex h-full">
      {/* Conversation sidebar */}
      <div className="hudby-border hidden w-[260px] shrink-0 border-r md:block lg:w-[280px]">
        <ChatSidebar
          conversations={conversations}
          activeId={activeId}
          onSelect={selectConversation}
          onNew={newChat}
          onDelete={deleteConversation}
          onRename={renameConversation}
          loading={loadingList}
          search={search}
          onSearch={setSearch}
        />
      </div>

      {/* Chat area */}
      <div className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <div className="pointer-events-none absolute inset-0 z-0">
          <AmbientLight intensity={busy ? 2 : input.length > 0 ? 1 : 0} />
        </div>

        <div ref={scrollRef} className="hudby-scroll relative z-10 flex-1 overflow-y-auto">
          <AnimatePresence mode="wait">
            {!hasChat ? (
              <motion.div
                key="welcome" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, y: -10 }}
                className="flex min-h-full flex-col items-center justify-center px-6 pt-16 pb-10"
              >
                <motion.div
                  initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                  className="drop-shadow-[0_0_24px_rgba(139,92,246,0.45)]"
                >
                  <HudbyLogo size={64} animated glow />
                </motion.div>
                <motion.p
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }}
                  className="mt-6 text-[14px] font-light"
                  style={{ color: "#a0a0a0", letterSpacing: "0.02em" }}
                >
                  Welcome to Echo AI
                </motion.p>
                <motion.h1
                  initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.26, duration: 0.5 }}
                  className="mt-3 text-center text-[36px] font-semibold tracking-tight text-white"
                >
                  How Can I Assist You?
                </motion.h1>
                <div className="mt-10">
                  <SuggestionCards onPick={(t) => send(t)} />
                </div>
              </motion.div>
            ) : (
              <motion.div key="chat" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mx-auto w-full max-w-3xl space-y-5 px-5 py-8">
                {activeMessages.map((m, i) => (
                  <div key={i} className="group relative">
                    <ChatMessage role={m.role} text={m.text} />
                    {m.role === "assistant" && (
                      <div className="absolute -bottom-5 right-0 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                        <button onClick={() => copyMessage(m.text, i)} className="hudby-muted hover:hudby-text flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px]">
                          {copiedIdx === i ? <><Check size={11} /> Copied</> : <><Copy size={11} /> Copy</>}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {busy && streaming && <ChatMessage role="assistant" text={streaming} />}
                {busy && !streaming && <ThinkingIndicator />}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="relative z-10 px-5 pb-5 pt-2">
          <AnimatePresence>
            {((input.trim().length > 0 || showCreditsWarning) && (!wallet || (wallet.balance || 0) <= 0)) && (
              <motion.div
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
                className="mx-auto mb-2 flex max-w-3xl items-center justify-between gap-3 rounded-xl border p-3"
                style={{ borderColor: "rgba(var(--hudby-warning-rgb),0.3)", background: "rgba(var(--hudby-warning-rgb),0.06)" }}
              >
                <div className="flex items-center gap-2">
                  <Zap size={15} style={{ color: "rgb(var(--hudby-warning-rgb))" }} />
                  <span className="text-[13px] font-medium" style={{ color: "rgb(var(--hudby-warning-rgb))" }}>
                    You're out of credits
                  </span>
                </div>
                <Link to="/billing" className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold text-white"
                  style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}
                >
                  Buy credits <ArrowRight size={13} />
                </Link>
              </motion.div>
            )}
          </AnimatePresence>
          <ChatComposer
            value={input}
            onChange={setInput}
            onSubmit={() => send()}
            onStop={stop}
            busy={busy}
            modelId={modelId}
            onModelChange={setModelId}
            placeholder={hasChat ? "Reply to Echo..." : "Ask AI anything or write your request..."}
          />
        </div>
      </div>
    </div>
  );
}