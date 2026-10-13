import { useState, useRef, useEffect } from "react";
import { Send, RotateCcw, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import BotAvatar from "./BotAvatar";
import ChatMessage, { ThinkingIndicator } from "@/components/hudby/ChatMessage";
import Favicon from "@/components/connectors/Favicon";
import { CATALOG } from "@/lib/connectorCatalog";

export default function BotPreview({ config }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [streaming, setStreaming] = useState("");
  const scrollRef = useRef(null);
  const stopRef = useRef(false);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, streaming, busy]);

  const send = async () => {
    const content = input.trim();
    if (!content || busy) return;
    setInput("");
    setBusy(true);
    stopRef.current = false;

    const userMsg = { role: "user", text: content, created_at: new Date().toISOString() };
    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setStreaming("");

    try {
      const apiMessages = [
        ...newMessages.map((m) => ({ role: m.role, content: m.text })),
      ];
      const res = await base44.functions.invoke("deepseekChat", {
        messages: apiMessages,
        model: "deepseek-flash",
        bot_config: config,
        is_preview: true,
      });
      const data = res.data;
      if (data?.error) throw new Error(data.message || data.error);

      const reply = data?.reply || "";
      const words = reply.split(/(\s+)/);
      let acc = "";
      for (let i = 0; i < words.length; i++) {
        if (stopRef.current) break;
        acc += words[i];
        setStreaming(acc);
        await new Promise((r) => setTimeout(r, 12));
      }
      const finalText = stopRef.current ? acc + " ⏹" : acc;
      setMessages([...newMessages, { role: "assistant", text: finalText, created_at: new Date().toISOString() }]);
      setStreaming("");
    } catch (err) {
      setStreaming("");
      const isInsufficient = err?.response?.status === 402 || err?.response?.data?.error === "insufficient_credits";
      setMessages([
        ...newMessages,
        {
          role: "assistant",
          text: isInsufficient
            ? "You're out of credits. Visit the Billing page to add more."
            : "I couldn't reach the model. Please try again.",
          created_at: new Date().toISOString(),
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const clear = () => {
    setMessages([]);
    setStreaming("");
    setBusy(false);
    setInput("");
  };

  return (
    <div className="flex h-full flex-col">
      {/* Bot identity header */}
      <div className="hudby-border flex items-center gap-3 border-b px-4 py-3">
        <BotAvatar image_url={config.image_url} name={config.name} size={36} />
        <div className="min-w-0 flex-1">
          <div className="hudby-text-bright truncate text-[14px] font-semibold">
            {config.name || "Untitled Bot"}
          </div>
          <div className="mt-1 flex items-center gap-1.5">
            {(config.connector_ids || []).length ? (
              <span className="flex items-center -space-x-1">
                {(config.connector_ids || []).slice(0, 6).map((id) => {
                  const p = CATALOG.find((c) => c.id === id);
                  return p ? (
                    <span key={id} className="hudby-surface-3 rounded p-0.5 ring-1 ring-[rgb(var(--hudby-border-rgb))]">
                      <Favicon domain={p.domain} size={14} />
                    </span>
                  ) : null;
                })}
              </span>
            ) : (
              <span className="hudby-muted text-[11.5px] italic">No connectors</span>
            )}
          </div>
        </div>
        {messages.length > 0 && (
          <button
            onClick={clear}
            className="hudby-muted hover:hudby-text flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]"
          >
            <RotateCcw size={12} /> Clear
          </button>
        )}
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="hudby-scroll flex-1 overflow-y-auto px-4 py-4">
        {messages.length === 0 && !busy ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <BotAvatar image_url={config.image_url} name={config.name} size={48} />
            <p className="hudby-muted mt-3 text-[13px]">
              Test your bot by sending a message below
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((m, i) => (
              <ChatMessage key={i} role={m.role} text={m.text} botImage={config.image_url} botName={config.name} />
            ))}
            {busy && streaming && <ChatMessage role="assistant" text={streaming} botImage={config.image_url} botName={config.name} />}
            {busy && !streaming && <ThinkingIndicator botImage={config.image_url} />}
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="hudby-border border-t px-4 py-3">
        <div className="hudby-border hudby-surface-2 flex items-end gap-2 rounded-xl border p-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder="Test your bot..."
            rows={1}
            className="hudby-text hudby-surface-2 max-h-32 w-full resize-none bg-transparent px-2 py-1.5 text-[13.5px] placeholder:text-[rgba(var(--hudby-muted-rgb),0.5)] focus:outline-none"
            style={{ minHeight: "24px" }}
          />
          <button onClick={send} disabled={!input.trim() || busy} className="hudby-glass-btn h-8 w-8 shrink-0 p-0">
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
          </button>
        </div>
      </div>
    </div>
  );
}