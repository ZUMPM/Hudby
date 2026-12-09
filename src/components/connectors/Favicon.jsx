import { useState } from "react";
import { Globe } from "lucide-react";

export default function Favicon({ domain, url, size = 32, style = {} }) {
  const [failed, setFailed] = useState(false);
  const src = url || `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;

  if (failed || (!domain && !url)) {
    return (
      <div
        className="flex items-center justify-center rounded-lg hudby-surface-3"
        style={{ width: size, height: size, ...style }}
      >
        <Globe size={size * 0.5} className="hudby-muted" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={domain}
      width={size}
      height={size}
      className="rounded-lg"
      style={{ width: size, height: size, objectFit: "contain", ...style }}
      onError={() => setFailed(true)}
    />
  );
}