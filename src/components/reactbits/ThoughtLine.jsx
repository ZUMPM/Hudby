import { Sparkles } from "lucide-react";
import "./ThoughtLine.css";

/** Lightweight thinking status inspired by ReactBits' Thought Line. */
export default function ThoughtLine({ label = "Thinking" }) {
  return (
    <span className="hudby-thought-line" role="status" aria-live="polite">
      <Sparkles className="hudby-thought-line__glyph" size={12} aria-hidden="true" />
      <span className="hudby-thinking-shimmer hudby-thought-line__label">{label}</span>
      <span className="hudby-thought-line__track" aria-hidden="true">
        <span className="hudby-thought-line__beam" />
      </span>
    </span>
  );
}
