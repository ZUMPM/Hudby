import { MessageSquare, Globe, Lock, Edit3, Trash2, ArrowUpRight } from "lucide-react";
import BotAvatar from "./BotAvatar";
import BotVoteControls from "./BotVoteControls";
import { providerLogo } from "@/components/hudby/ChatComposer";

const HUDBY_MODEL_LOGO = "https://i.ibb.co/whhGzrpD/d42930093297dfd7fe069b87de7e9dbbd3c5fb6947f615d192ad33656f61ec0c.png";
const getBotModelLogo = (modelId = "") => {
  const id = String(modelId).toLowerCase();
  const provider = id.startsWith("hudby-") || id.startsWith("openrouter/") ? "hudby" : id.split("/")[0];
  return provider === "hudby" ? HUDBY_MODEL_LOGO : providerLogo(provider || "hudby");
};

export default function BotCard({ bot, onOpen, onVote, showOwner, onEdit, onDelete, isOwner, voting }) {
  const open = () => onOpen(bot);
  return (
    <article
      role="link"
      tabIndex={0}
      aria-label={`Open ${bot.name}`}
      onClick={open}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open();
        }
      }}
      className="bot-card group relative flex min-w-0 flex-col overflow-hidden"
    >
      <div className="bot-card__identity flex min-w-0 items-start gap-3">
        <BotAvatar image_url={bot.image_url} name={bot.name} size={46} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-start justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h3 className="bot-card__name truncate">{bot.name}</h3>
              {showOwner && <span className="bot-card__visibility" data-public={bot.visibility === "public" ? "true" : "false"}>
                {bot.visibility === "public" ? <><Globe size={11} /> Public</> : <><Lock size={11} /> Private</>}
              </span>}
            </div>
            {bot.model_id && <img src={getBotModelLogo(bot.model_id)} alt="" title={bot.model_name || bot.model_id}
              className="bot-card__model-logo" loading="lazy" decoding="async" />}
          </div>
          {bot.description && <p className="bot-card__description">{bot.description}</p>}
        </div>
      </div>

      <div className="bot-card__footer mt-auto flex min-w-0 items-center justify-between gap-3">
        <BotVoteControls
          upvotes={bot.upvotes || 0}
          downvotes={bot.downvotes || 0}
          myVote={bot.my_vote}
          onVote={(value) => onVote(bot, value)}
          disabled={isOwner || voting === bot.id}
        />
        <button type="button" className="bot-card__open-chat" onClick={(event) => { event.stopPropagation(); open(); }}>
          <MessageSquare size={13} />
          <span>Open chat</span>
          <span className="bot-card__chat-count">{bot.chat_count || 0}</span>
          <ArrowUpRight size={12} className="bot-card__open-icon" />
        </button>
      </div>

      {(isOwner && onEdit) || (showOwner && onDelete) ? (
        <div className="bot-card__owner-actions">
          {isOwner && onEdit && <button type="button" onClick={(event) => { event.stopPropagation(); onEdit(bot); }}
            className="bot-card__edit" aria-label={`Edit ${bot.name}`}>
            <Edit3 size={13} /> Edit bot
          </button>}
          {showOwner && onDelete && <button type="button" onClick={(event) => { event.stopPropagation(); onDelete(bot); }}
            className="bot-card__delete" aria-label={`Delete ${bot.name}`} title="Delete bot">
            <Trash2 size={13} />
          </button>}
        </div>
      ) : null}
    </article>
  );
}
