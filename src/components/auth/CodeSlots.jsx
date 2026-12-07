import { useEffect, useRef } from "react";

/**
 * React Bits-inspired Code Slots UI for HUDBY's existing OTP state.
 * The single underlying input remains the source of truth, so verification,
 * paste, browser OTP autofill and submit handling stay owned by the parent.
 */
export default function CodeSlots({ value = "", onChange, length = 8, disabled = false, autoFocus = false, id = "hudby-code-slots-input", ariaLabel = "One-time verification code" }) {
  const inputRef = useRef(null);
  const digits = String(value).replace(/\\D/g, "").slice(0, length);

  useEffect(() => {
    if (autoFocus && !disabled) inputRef.current?.focus();
  }, [autoFocus, disabled]);

  return (
    <div className="hudby-code-slots" data-disabled={disabled || undefined}>
      <div className="hudby-code-slots-row" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }}>
        {Array.from({ length }, (_, index) => {
          const digit = digits[index] || "";
          const active = !disabled && index === digits.length;
          return (
            <span key={index} className={`hudby-code-slot ${digit ? "is-filled" : ""} ${active ? "is-active" : ""}`}>
              <span className="hudby-code-slot-fill" />
              {digit && <span className="hudby-code-slot-digit">{digit}</span>}
              {active && <span className="hudby-code-slot-caret" />}
            </span>
          );
        })}
      </div>
      <input
        ref={inputRef}
        className="hudby-code-slots-input"
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="one-time-code"
        aria-label={ariaLabel}
        value={digits}
        maxLength={length}
        disabled={disabled}
        onChange={(event) => onChange?.(event.target.value.replace(/\\D/g, "").slice(0, length))}
      />
    </div>
  );
}
