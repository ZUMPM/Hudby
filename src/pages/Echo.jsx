import { useState, useRef, useEffect, useCallback } from "react";
import AnimatedPageTitle from "@/components/hudby/AnimatedPageTitle";
import { motion, AnimatePresence } from "framer-motion";
import { base44 } from "@/api/base44Client";
import Sidebar from "@/components/echo/Sidebar";
import EnergyField from "@/components/echo/EnergyField";
import SuggestionCards from "@/components/echo/SuggestionCards";
import PromptInput from "@/components/echo/PromptInput";
import EchoLogo from "@/components/echo/EchoLogo";
import Message, { ThinkingBubble } from "@/components/echo/Message";

const SYSTEM_PROMPT =
  "You are Echo, a refined, concise, helpful AI assistant. Answer clearly and warmly. Keep formatting minimal.";

export default function Echo() {
  const [collapsed, setCollapsed] = useState(window.innerWidth < 900);
  const [activeNav, setActiveNav] = useState("Chat");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [streaming, setStreaming] = useState("");
  const [conversations, setConversations] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [activeId, setActiveId] = useState(null);
  const [activeMessages, setActiveMessages] = useState([]);
  const scrollRef = useRef(null);
  const stopRef = useRef(false);

  const hasChat = activeMessages.length > 0 || streaming;

  // Load real conversations
  const loadConversations = useCallback(async () => {
    setLoadingList(true);
    try {
      const page = await base44.entities.Conversation.filter({}, { sort: "-updated_date", limit: 50, fields: ["title", "preview", "pinned", "created_date", "updated_date"] });
      setConversations(page.items || []);
    } catch (e) {
      setConversations([]);
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => { loadConversations(); }, [loadConversations]);

  // Auto-scroll on new content
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [activeMessages, streaming, busy]);

  const selectConversation = async (conv) => {
    if (activeId === conv.id) return;
    setActiveId(conv.id);
    setBusy(false);
    setStreaming("");
    try {
      const full = await base44.entities.Conversation.get(conv.id);
      setActiveMessages(Array.isArray(full?.messages) ? full.messages : []);
    } catch (e) {
      setActiveMessages([]);
    }
  };

  const deleteConversation = async (conv) => {
    try { await base44.entities.Conversation.delete(conv.id); } catch (e) {}
    if (activeId === conv.id) { setActiveId(null); setActiveMessages([]); }
    loadConversations();
  };

  const newChat = () => {
    setActiveId(null);
    setActiveMessages([]);
    setStreaming("");
    setBusy(false);
    setInput("");
  };

  const stop = () => { stopRef.current = true; };

  const send = async (text) => {
    const content = (text ?? input).trim();
    if (!content || busy) return;
    setInput("");
    setBusy(true);
    stopRef.current = false;

    const userMsg = { role: "user", text: content };
    const newMessages = [...activeMessages, userMsg];
    setActiveMessages(newMessages);
    setStreaming("");

    // Title from first message
    const title = content.slice(0, 40) + (content.length > 40 ? "…" : "");

    try {
      const res = await base44.functions.invoke("deepseekChat", {
        model: "hudby-flash",
        conversation_id: activeId || undefined,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          ...newMessages.map((message) => ({ role: message.role, content: message.text })),
        ],
      });
      const data = res?.data ?? res;
      if (data?.error) {
        const message = data.code === "insufficient_credits" || data.error === "insufficient_credits"
          ? "You need Hudby credits to use Echo. Add credits and try again."
          : String(data.message || data.error);
        throw new Error(message.slice(0, 240));
      }
      const reply = String(data?.reply || "").trim();
      if (!reply) throw new Error("Echo received an empty response. Please try again.");

      // Stream/typing effect (interruptible)
      const words = reply.split(/(\s+)/);
      let acc = "";
      for (let i = 0; i < words.length; i++) {
        if (stopRef.current) break;
        acc += words[i];
        setStreaming(acc);
        await new Promise((r) => setTimeout(r, 14));
      }
      const finalText = stopRef.current ? acc + " ⏹" : acc;

      const assistantMsg = { role: "assistant", text: finalText };
      const allMessages = [...newMessages, assistantMsg];
      setActiveMessages(allMessages);
      setStreaming("");

      // Persist conversation
      try {
        if (activeId) {
          await base44.entities.Conversation.update(activeId, { messages: allMessages, preview: finalText.slice(0, 80) });
        } else {
          const created = await base44.entities.Conversation.create({ title, messages: allMessages, preview: finalText.slice(0, 80) });
          setActiveId(created.id);
        }
        loadConversations();
      } catch (e) {
        // persistence failed — chat still visible in session
      }
    } catch (e) {
      setStreaming("");
      setActiveMessages((prev) => [...prev, { role: "assistant", text: "I hit a snag reaching the model. Please try again." }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="echo-bg flex h-screen w-screen overflow-hidden">
      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((c) => !c)}
        onNewChat={newChat}
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        conversations={conversations}
        activeId={activeId}
        onSelectConversation={selectConversation}
        onDeleteConversation={deleteConversation}
        loading={loadingList}
      />

      <main className="relative flex h-full flex-1 flex-col overflow-hidden">
        <div className="pointer-events-none absolute inset-0 z-0">
          <EnergyField active={busy || input.length > 0} />
        </div>

        <div ref={scrollRef} className="echo-scroll relative z-10 flex-1 overflow-y-auto">
          <AnimatePresence mode="wait">
            {!hasChat ? (
              <motion.div
                key="welcome"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex min-h-full flex-col items-center justify-center px-6 py-16"
              >
                <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
                  <EchoLogo size={64} animated glow />
                </motion.div>
                <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="echo-muted mt-6 text-[13px] font-medium uppercase tracking-[0.25em]">
                  Welcome to Echo AI
                </motion.p>
                <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3, duration: 0.6 }} className="mt-3 text-center">
                  <AnimatedPageTitle text="How Can I Assist You?" fontSize={40} align="center" className="echo-text text-4xl font-semibold tracking-tight sm:text-5xl" />
                </motion.div>
                <div className="mt-10">
                  <SuggestionCards onPick={(t) => send(t)} />
                </div>
              </motion.div>
            ) : (
              <motion.div key="chat" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mx-auto w-full max-w-3xl space-y-6 px-5 py-8">
                {activeMessages.map((m, i) => (
                  <Message key={i} role={m.role} text={m.text} />
                ))}
                {busy && streaming && (
                  <Message role="assistant" text={streaming} />
                )}
                {busy && !streaming && <ThinkingBubble />}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="relative z-10 px-5 pb-6 pt-2">
          <PromptInput
            value={input}
            onChange={setInput}
            onSubmit={() => send()}
            onStop={stop}
            busy={busy}
            placeholder={hasChat ? "Reply to Echo..." : "Ask AI anything or write your request..."}
          />
        </div>
      </main>
    </div>
  );
}