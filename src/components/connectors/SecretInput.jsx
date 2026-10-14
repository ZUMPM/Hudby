import { useState } from "react";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";

// Masked secret input — pasted values show as dots, with a show/hide toggle and a "Hidden" badge.
export default function SecretInput({ value, onChange, placeholder = "Paste your secret here..." }) {
  const [show, setShow] = useState(false);

  return (
    <div>
      <div className="hudby-border hudby-surface-2 relative flex items-center rounded-lg border focus-within:border-[rgb(var(--hudby-accent-rgb))]">
        <input
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          className="hudby-text hudby-mono w-full bg-transparent px-3 py-2 pr-20 text-[12px] focus:outline-none"
        />
        <div className="absolute right-1.5 flex items-center gap-1">
          {value && !show && (
            <span className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium" style={{ background: "rgb(var(--hudby-success-rgb) / 0.1)", color: "rgb(var(--hudby-success-rgb))" }}>
              <ShieldCheck size={10} /> Hidden
            </span>
          )}
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="hudby-muted hover:hudby-text flex h-7 w-7 items-center justify-center rounded-md hover:bg-[rgb(var(--hudby-accent-rgb)/0.08)]"
            tabIndex={-1}
          >
            {show ? <EyeOff size={13} /> : <Eye size={13} />}
          </button>
        </div>
      </div>
      <p className="hudby-muted mt-1 text-[10.5px] leading-relaxed">
        Stored securely on the backend, only for your account. Never exposed to the browser after saving.
      </p>
    </div>
  );
}