import { useState } from "react";
import { dicebearAvatarUrl } from "@/lib/dicebearAvatars";

export default function BotAvatar({ image_url, name, seed = name || "hudby-bot", size = 40, className = "" }) {
  const [err, setErr] = useState(false);
  const avatarUrl = image_url || dicebearAvatarUrl("voxel-bot", seed || name || "hudby-bot");

  if (!err) {
    return (
      <img src={avatarUrl} alt={name || "Bot"} loading="lazy" decoding="async" onError={() => setErr(true)}
        className={`rounded-full object-cover shrink-0 ${className}`}
        style={{ width: size, height: size }} />
    );
  }
  return (
    <div className={`flex items-center justify-center rounded-full font-semibold text-white shrink-0 ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.38,
        background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}>
      {(name || "B")[0].toUpperCase()}
    </div>
  );
}
