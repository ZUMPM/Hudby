import { useState } from "react";

export default function BotAvatar({ image_url, name, size = 40, className = "" }) {
  const [err, setErr] = useState(false);
  const initial = (name || "B")[0].toUpperCase();

  if (image_url && !err) {
    return (
      <img
        src={image_url}
        alt={name || "Bot"}
        onError={() => setErr(true)}
        className={`rounded-full object-cover shrink-0 ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <div
      className={`flex items-center justify-center rounded-full font-semibold text-white shrink-0 ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))",
      }}
    >
      {initial}
    </div>
  );
}