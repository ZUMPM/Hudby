import { motion } from "framer-motion";
import { MessageSquare, Globe, Lock, Edit3, Trash2 } from "lucide-react";
import BotAvatar from "./BotAvatar";
import BotVoteControls from "./BotVoteControls";

export default function BotCard({ bot, onOpen, onVote, showOwner, onEdit, onDelete, isOwner, voting }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -2 }}
      onClick={() => onOpen(bot)}
      className="hudby-surface hudby-border group cursor-pointer rounded-xl border p-4 transition-all hover:border-[rgba(var(--hudby-accent-rgb),0.3)] hover:shadow-[0_4px_20px_-8px_rgba(var(--hudby-accent-rgb),0.3)]"
    >
      <div className="flex items-start gap-3">
        <BotAvatar image_url={bot.image_url} name={bot.name} size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="hudby-text-bright truncate text-[14.5px] font-semibold">{bot.name}</h3>
            {showOwner && (
              <span
                className="flex items-center gap-0.5 text-[10px] font-medium shrink-0"
                style={{
                  color: bot.visibility === "public" ? "rgb(var(--hudby-success-rgb))" : "rgb(var(--hudby-muted-rgb))",
                }}
              >
                {bot.visibility === "public" ? <><Globe size={10} /> Public</> : <><Lock size={10} /> Private</>}
              </span>
            )}
          </div>
          <p className="hudby-muted mt-0.5 line-clamp-2 text-[12.5px] leading-relaxed">{bot.description}</p>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between">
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