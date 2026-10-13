import { motion } from "framer-motion";
import { MessageSquare, Globe, Lock, Edit3, Trash2 } from "lucide-react";
import BotAvatar from "./BotAvatar";
import BotVoteControls from "./BotVoteControls";
import Favicon from "@/components/connectors/Favicon";
import { CATALOG } from "@/lib/connectorCatalog";

export default function BotCard({ bot, onOpen, onVote, showOwner, onEdit, onDelete, isOwner, voting }) {
  const connectors = (bot.connector_ids || []).map((id) => CATALOG.find((c) => c.id === id)).filter(Boolean);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -3 }}
      onClick={() => onOpen(bot)}
      className="hudby-surface hudby-border group relative cursor-pointer overflow-hidden rounded-2xl border p-4 transition-all hover:border-[rgba(var(--hudby-accent-rgb),0.35)] hover:shadow-[0_8px_28px_-10px_rgba(var(--hudby-accent-rgb),0.35)]"
    >
      {/* soft accent wash on hover */}
      <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full opacity-0 transition-opacity duration-300 group-hover:opacity-100" style={{ background: "radial-gradient(circle, rgba(var(--hudby-accent-rgb),0.10), transparent 70%)" }} />

      <div className="relative flex items-start gap-3">
        <BotAvatar image_url={bot.image_url} name={bot.name} size={48} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="hudby-text-bright truncate text-[15px] font-semibold">{bot.name}</h3>
            {showOwner && (
              <span
                className="flex shrink-0 items-center gap-0.5 text-[10px] font-medium"
                style={{ color: bot.visibility === "public" ? "rgb(var(--hudby-success-rgb))" : "rgb(var(--hudby-muted-rgb))" }}
              >
                {bot.visibility === "public" ? <><Globe size={10} /> Public</> : <><Lock size={10} /> Private</>}
              </span>
            )}
          </div>
          <div className="mt-2 flex items-center gap-1.5">
            {connectors.length ? (
              <>
                <span className="flex items-center -space-x-1.5">
                  {connectors.slice(0, 7).map((c) => (
                    <span key={c.id} className="hudby-surface-3 rounded-md p-0.5 ring-1 ring-[rgb(var(--hudby-border-rgb))]">
                      <Favicon domain={c.domain} size={16} />
                    </span>
                  ))}
                </span>
                {connectors.length > 7 && <span className="hudby-muted text-[11px] font-medium">+{connectors.length - 7}</span>}
              </>
            ) : (
              <span className="hudby-muted text-[11.5px] italic">None specified</span>
            )}
          </div>
        </div>
      </div>

      <div className="relative mt-3.5 flex items-center justify-between">
        <BotVoteControls
          upvotes={bot.upvotes || 0}
          downvotes={bot.downvotes || 0}
          myVote={bot.my_vote}
          onVote={(v) => onVote(bot, v)}
          disabled={isOwner || voting === bot.id}
        />
        <div className="flex items-center gap-1">
          <span className="hudby-muted flex items-center gap-1 text-[11.5px]">
            <MessageSquare size={11} /> {bot.chat_count || 0}
          </span>
          {showOwner && (
            <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
              <button
                onClick={(e) => { e.stopPropagation(); onEdit(bot); }}
                className="hudby-muted hover:hudby-text flex h-7 w-7 items-center justify-center rounded-md hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]"
                title="Edit"
              >
                <Edit3 size={12} />
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); onDelete(bot); }}
                className="hudby-muted hover:text-[rgb(var(--hudby-danger-rgb))] flex h-7 w-7 items-center justify-center rounded-md hover:bg-[rgba(var(--hudby-danger-rgb),0.08)]"
                title="Delete"
              >
                <Trash2 size={12} />
              </button>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}