// Keep the original GIF unmasked and unfiltered: drop shadows also illuminate
// its faint rectangular film, rather than just the character.
const LOGO_URL =
  "https://base44.app/api/apps/6ac983b7d5e7ed224a59f7b3/files/mp/public/6ac983b7d5e7ed224a59f7b3/a203cc5b0_hudby-logo-loop.gif";

export default function HudbyLogo({ size = 28 }) {
  return (
    <img
      src={LOGO_URL}
      alt="Hudby logo"
      width={size}
      height={size}
      draggable={false}
      className="block shrink-0 object-contain"
      style={{ width: size, height: size }}
    />
  );
}