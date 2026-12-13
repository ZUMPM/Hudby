import GradientASCII from "./GradientASCII";

const COLORS = ["#350068", "#a855f7", "#9c63d3", "#9c63d3"];

export default function GradientASCIIBackground({ className = "" }) {
  return (
    <GradientASCII
      className={`studio-gradient-ascii${className ? ` ${className}` : ""}`}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 0,
        width: "100%",
        height: "100%",
        opacity: 0.92,
        pointerEvents: "none",
      }}
      colors={COLORS}
      shape="horizon"
      characters=" =+xX0S8#@"
      cellSize={18}
      density={0.8}
      glyphOpacity={0.85}
      glow={0.2}
      depthOfField={0}
      flicker={0.2}
      softness={0.5}
      scale={1}
      flow={0.5}
      speed={1}
      gradientOpacity={0.9}
      grain={0.08}
      variation={0}
      mouseInteraction
      scrambleRadius={0.1}
      clickEffect="wave"
      intro
      lightMode={false}
    />
  );
}
