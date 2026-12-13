import { ChevronDown } from "lucide-react";

export default function StudioPromptBar({ id, expanded, onToggle, children }) {
  return (
    <div className="studio-prompt-wrap">
      <div className="studio-prompt-toggle-row">
        <button
          type="button"
          className="studio-prompt-toggle"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={id}
          aria-label={expanded ? "Collapse prompt bar" : "Expand prompt bar"}
          title={expanded ? "Collapse prompt bar" : "Expand prompt bar"}
        >
          <span>{expanded ? "Hide prompt" : "Show prompt"}</span>
          <ChevronDown size={13} className={expanded ? "is-open" : ""} aria-hidden="true" />
        </button>
      </div>
      <div id={id} className="studio-prompt-content" hidden={!expanded}>
        {children}
      </div>
    </div>
  );
}
