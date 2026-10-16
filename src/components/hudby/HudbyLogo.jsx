// Hudby mark — the platform's animated pixel-bot logo (looping GIF).
// GIFs animate and loop natively, so the `animated` prop is accepted for
// backward compatibility but no longer drives a motion wrapper.
const LOGO_URL =
  "https://base44.app/api/apps/6ac983b7d5e7ed224a59f7b3/files/mp/public/6ac983b7d5e7ed224a59f7b3/a203cc5b0_hudby-logo-loop.gif";

export default function HudbyLogo({ size = 28, animated = false, glow = true }) {
  return (
    <img
      src={LOGO_URL}
      alt="Hudby logo"
      width={size}
      height={size}
      draggable={false}
      className={glow ? "drop-shadow-[0_0_12px_rgba(167,139,250,0.45)]" : ""}
      style={{
        width: size,
        height: size,
        objectFit: "contain",
        display: "block",
        borderRadius: "50%",
        maskImage: "radial-gradient(circle at center, #000 90%, transparent 100%)",
        WebkitMaskImage: "radial-gradient(circle at center, #000 90%, transparent 100%)",
      }}
    />
  );
}