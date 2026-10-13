import { ThumbsUp, ThumbsDown } from "lucide-react";

// One vote per bot: once the user has voted, both buttons lock (no toggling, no changing).
export default function BotVoteControls({ upvotes, downvotes, myVote, onVote, disabled, size = 13 }) {
  const voted = myVote === "up" || myVote === "down";
  const locked = disabled || voted;

  return (
    <div className="flex items-center gap-1">
      <button
        onClick={(e) => { e.stopPropagation(); if (!locked) onVote("up"); }}
        disabled={locked}
        title={voted && myVote !== "up" ? "You've already voted" : undefined}
        className="flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium transition-colors disabled:cursor-not-allowed"
        style={{
          color: myVote === "up" ? "rgb(var(--hudby-accent-rgb))" : "rgb(var(--hudby-muted-rgb))",
          background: myVote === "up" ? "rgba(var(--hudby-accent-rgb),0.1)" : "transparent",
          opacity: voted && myVote !== "up" ? 0.4 : disabled ? 0.5 : 1,
        }}
      >
        <ThumbsUp size={size} /> {upvotes}
      </button>
      <button
        onClick={(e) => { e.stopPropagation(); if (!locked) onVote("down"); }}
        disabled={locked}
        title={voted && myVote !== "down" ? "You've already voted" : undefined}
        className="flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium transition-colors disabled:cursor-not-allowed"
        style={{
          color: myVote === "down" ? "rgb(var(--hudby-danger-rgb))" : "rgb(var(--hudby-muted-rgb))",
          background: myVote === "down" ? "rgba(var(--hudby-danger-rgb),0.1)" : "transparent",
          opacity: voted && myVote !== "down" ? 0.4 : disabled ? 0.5 : 1,
        }}
      >
        <ThumbsDown size={size} /> {downvotes}
      </button>
    </div>
  );
}