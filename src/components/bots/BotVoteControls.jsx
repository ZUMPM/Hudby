import { ThumbsUp, ThumbsDown } from "lucide-react";

// Pill-style vote controls. One active vote per bot, but it's not locked:
// click the active one to undo, click the opposite to switch.
export default function BotVoteControls({ upvotes, downvotes, myVote, onVote, disabled, size = 13 }) {
  const upActive = myVote === "up";
  const downActive = myVote === "down";

  return (
    <div className="flex items-center gap-1 rounded-full p-0.5" style={{ background: "rgba(var(--hudby-surface-3-rgb),0.6)" }}>
      <button
        onClick={(e) => { e.stopPropagation(); if (!disabled) onVote("up"); }}
        disabled={disabled}
        className="group/vote flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50"
        style={{
          color: upActive ? "#fff" : "rgb(var(--hudby-muted-rgb))",
          background: upActive
            ? "linear-gradient(180deg, rgba(139,92,246,0.95), rgba(109,40,217,0.9))"
            : "transparent",
          boxShadow: upActive ? "0 2px 8px -2px rgba(var(--hudby-accent-rgb),0.5)" : "none",
        }}
        title={upActive ? "Remove your like" : "Like this bot"}
      >
        <ThumbsUp
          size={size}
          className={`transition-transform ${!upActive ? "group-hover/vote:-translate-y-px" : ""}`}
          fill={upActive ? "currentColor" : "none"}
        />
        {upvotes}
      </button>
      <button
        onClick={(e) => { e.stopPropagation(); if (!disabled) onVote("down"); }}
        disabled={disabled}
        className="group/vote flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50"
        style={{
          color: downActive ? "#fff" : "rgb(var(--hudby-muted-rgb))",
          background: downActive
            ? "linear-gradient(180deg, rgba(248,113,113,0.95), rgba(220,50,50,0.9))"
            : "transparent",
          boxShadow: downActive ? "0 2px 8px -2px rgba(var(--hudby-danger-rgb),0.5)" : "none",
        }}
        title={downActive ? "Remove your dislike" : "Dislike this bot"}
      >
        <ThumbsDown
          size={size}
          className={`transition-transform ${!downActive ? "group-hover/vote:translate-y-px" : ""}`}
          fill={downActive ? "currentColor" : "none"}
        />
        {downvotes}
      </button>
    </div>
  );
}