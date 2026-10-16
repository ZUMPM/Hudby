import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import HudbyLogo from "./HudbyLogo";
import BotAvatar from "@/components/bots/BotAvatar";
import ConnectorText from "./ConnectorText";

export default function ChatMessage({ role, text, botImage, botName }) {
  const isUser = role === "user";
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className={`flex gap-3 ${isUser ? "flex-row-reverse" : "flex-row"}`}
    >
      <div className="mt-0.5 shrink-0">
        {isUser ? (
          <div className="flex h-8 w-8 items-center justify-center rounded-full text-[12px] font-semibold text-white"
            style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}>
            U
          </div>
        ) : botImage ? (
          <BotAvatar image_url={botImage} name={botName} size={32} />
        ) : (
          <div className="flex h-8 w-8 items-center justify-center rounded-full hudby-surface hudby-hairline">
            <HudbyLogo size={18} />
          </div>
        )}
      </div>
      <div
        className={`min-w-0 max-w-[80%] overflow-hidden rounded-2xl px-4 py-3 text-[14.5px] leading-relaxed hudby-text ${
          isUser ? "" : "hudby-surface hudby-border border"
        }`}
        style={isUser
          ? { background: "linear-gradient(135deg, rgba(139,92,246,0.14), rgba(109,40,217,0.06))", boxShadow: "inset 0 0 0 1px rgba(139,92,246,0.18)" }
          : undefined
        }
      >
        {isUser ? (
          <p className="whitespace-pre-wrap"><ConnectorText text={text} /></p>
        ) : (
          <div className="prose prose-sm dark:prose-invert max-w-none break-words prose-p:my-0 prose-pre:my-2 prose-pre:max-w-full prose-pre:overflow-x-auto prose-pre:rounded-lg prose-pre:bg-[rgba(var(--hudby-surface-3-rgb),0.6)] prose-pre:p-3 prose-code:before:hidden prose-code:after:hidden prose-code:rounded prose-code:bg-[rgba(var(--hudby-accent-rgb),0.1)] prose-code:px-1 prose-code:py-0.5 prose-code:text-[13px]">
            <ReactMarkdown>{text}</ReactMarkdown>
          </div>
        )}
      </div>
    </motion.div>
  );
}

export function ThinkingIndicator({ botImage, botName }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3">
      <div className="mt-0.5 shrink-0">
        {botImage ? (
          <BotAvatar image_url={botImage} name={botName} size={32} />
        ) : (
          <div className="flex h-8 w-8 items-center justify-center rounded-full hudby-surface hudby-hairline">
            <HudbyLogo size={18} animated />
          </div>
        )}
      </div>
      <div className="hudby-surface hudby-border flex items-center gap-1.5 rounded-2xl border px-4 py-3.5">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="h-1.5 w-1.5 rounded-full"
            style={{ background: "rgb(var(--hudby-accent-rgb))" }}
            animate={{ opacity: [0.3, 1, 0.3], y: [0, -3, 0] }}
            transition={{ duration: 1, ease: "easeInOut", repeat: Infinity, delay: i * 0.18 }}
          />
        ))}
      </div>
    </motion.div>
  );
}