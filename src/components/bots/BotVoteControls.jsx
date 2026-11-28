import { ThumbsUp, ThumbsDown } from "lucide-react";

export default function BotVoteControls({ upvotes, downvotes, myVote, onVote, disabled }) {
  const upActive = myVote === "up";
  const downActive = myVote === "down";
  return (
    <div className="bot-vote-controls" role="group" aria-label="Rate this bot">
      <button type="button" onClick={(event) => { event.stopPropagation(); if (!disabled) onVote("up"); }}
        disabled={disabled} aria-pressed={upActive} aria-label={upActive ? "Remove like" : "Like bot"}
        className={`bot-vote-controls__button ${upActive ? "is-up-active" : ""}`} title={upActive ? "Remove your like" : "Like this bot"}>
        <ThumbsUp size={14} strokeWidth={2} fill={upActive ? "currentColor" : "none"} />
        <span>{upvotes}</span>
      </button>
      <span className="bot-vote-controls__divider" aria-hidden="true" />
      <button type="button" onClick={(event) => { event.stopPropagation(); if (!disabled) onVote("down"); }}
        disabled={disabled} aria-pressed={downActive} aria-label={downActive ? "Remove dislike" : "Dislike bot"}
        className={`bot-vote-controls__button ${downActive ? "is-down-active" : ""}`} title={downActive ? "Remove your dislike" : "Dislike this bot"}>
        <ThumbsDown size={14} strokeWidth={2} fill={downActive ? "currentColor" : "none"} />
        <span>{downvotes}</span>
      </button>
    </div>
  );
}
