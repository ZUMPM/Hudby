import { ThumbsUp, ThumbsDown } from "lucide-react";

export default function BotVoteControls({ upvotes, downvotes, myVote, onVote, disabled, size = 13 }) {
  const upActive = myVote === "up";
  const downActive = myVote === "down";

  return (
    <div className="flex items-center gap-1">
      <button
        onClick={(e) => { e.stopPropagation(); if (!disabled) onVote("up"); }}
        disabled={disabled}
        className="flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        style={{
          color: upActive ? "rgb(var(--hudby-accent-rgb))" : "rgb(var(--hudby-muted-rgb))",
          background: upActive ? "rgba(var(--hudby-accent-rgb),0.1)" : "transparent",
        }}
      >
        <ThumbsUp size={size} /> {upvotes}
      </button>
      <button
        onClick={(e) => { e.stopPropagation(); if (!disabled) onVote("down"); }}
        disabled={disabled}
        className="flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        style={{
          color: downActive ? "rgb(var(--hudby-danger-rgb))" : "rgb(var(--hudby-muted-rgb))",
          background: downActive ? "rgba(var(--hudby-danger-rgb),0.1)" : "transparent",
        }}
      >
        <ThumbsDown size={size} /> {downvotes}
      </button>
    </div>
  );
}