import { MessageSquare, Globe, Lock, Edit3, Trash2 } from "lucide-react";
import BotAvatar from "./BotAvatar";
import BotVoteControls from "./BotVoteControls";

export default function BotCard({ bot, onOpen, onVote, showOwner, onEdit, onDelete, isOwner, voting }) {
  return (
    <div
      onClick={() => onOpen(bot)}
      className="bot-card group relative cursor-pointer overflow-hidden rounded-2xl p-4"
    >
      <div className="relative flex items-start gap-3">
        <BotAvatar image_url={bot.image_url} name={bot.name} size={48} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <h3 className="hudby-text-bright truncate text-[15px] font-semibold">{bot.name}</h3>
              {showOwner && <span className="flex shrink-0 items-center gap-0.5 text-[10px] font-medium" style={{ color: bot.visibility === "public" ? "rgb(var(--hudby-success-rgb))" : "rgb(var(--hudby-muted-rgb))" }}>{bot.visibility === "public" ? <><Globe size={10} /> Public</> : <><Lock size={10} /> Private</>}</span>}
            </div>
            {bot.model_id && <span className="hudby-border hudby-surface-2 hudby-muted max-w-[44%] shrink-0 truncate rounded-md border px-2 py-1 text-[9.5px] font-medium" title={bot.model_name || bot.model_id}>{bot.model_name || bot.model_id.split("/").pop()}</span>}
          </div>
          {bot.description && <p className="hudby-muted mt-1.5 line-clamp-2 text-[11.5px] leading-relaxed">{bot.description}</p>}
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
    </div>
  );
}