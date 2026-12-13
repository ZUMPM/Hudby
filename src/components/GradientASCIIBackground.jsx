import { useEffect, useRef } from "react";

const DEFAULT_COLORS = ["#350068", "#a855f7", "#9c63d3", "#9c63d3"];
const GLYPHS = " =+xX0S8#@";

function colorAt(stops, amount) {
  const scaled = Math.max(0, Math.min(0.9999, amount)) * (stops.length - 1);
  const index = Math.floor(scaled);
  const t = scaled - index;
  const parse = (hex) => hex.match(/[\da-f]{2}/gi).slice(0, 3).map((part) => parseInt(part, 16));
  const a = parse(stops[index]);
  const b = parse(stops[Math.min(index + 1, stops.length - 1)]);
  return a.map((value, i) => Math.round(value + (b[i] - value) * t));
}

export default function GradientASCIIBackground({ className = "" }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !context) return undefined;

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const stops = DEFAULT_COLORS;
    const cellWidth = 11;
    const cellHeight = 16;
    let width = 1;
    let height = 1;
    let frame = 0;
    let lastFrame = 0;
    let disposed = false;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw(performance.now() / 1000);
    };

    const draw = (time) => {
      if (disposed) return;
      context.clearRect(0, 0, width, height);
      const cols = Math.ceil(width / cellWidth);
      const rows = Math.ceil(height / cellHeight);
      const aspect = width / Math.max(height, 1);
      const drift = reducedMotion ? 0 : time * 0.12;
      const glow = context.createRadialGradient(width * 0.52, height * 0.47, 0, width * 0.52, height * 0.47, Math.max(width, height) * 0.72);
      glow.addColorStop(0, "rgba(75, 12, 125, 0.16)");
      glow.addColorStop(0.48, "rgba(53, 0, 104, 0.12)");
      glow.addColorStop(1, "rgba(8, 5, 17, 0)");
      context.fillStyle = glow;
      context.fillRect(0, 0, width, height);
      context.font = '12px "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
      context.textAlign = "center";
      context.textBaseline = "middle";

      for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
          const x = col * cellWidth + cellWidth / 2;
          const y = row * cellHeight + cellHeight / 2;
          const nx = (x / width - 0.5) * aspect;
          const ny = y / height - 0.5;
          const wave = Math.sin(nx * 3.1 + drift) * 0.035;
          const horizon = -0.12 - 0.16 * nx * nx + wave;
          const edge = ny - horizon;
          const band = Math.exp(-Math.pow(edge / 0.34, 2));
          const bloom = Math.exp(-((nx + 0.12) ** 2 / 0.8 + (ny - 0.2) ** 2 / 0.45));
          const texture = 0.5 + 0.5 * Math.sin(col * 0.31 + row * 0.19 + drift * 1.6);
          const intensity = Math.max(0, Math.min(1, band * 0.72 + bloom * 0.28 + (texture - 0.5) * 0.08));
          if (intensity < 0.12) continue;
          const [r, g, b] = colorAt(stops, Math.min(0.999, 0.15 + intensity * 0.8));
          const glyphIndex = Math.min(GLYPHS.length - 1, Math.floor(intensity * (GLYPHS.length - 1) + texture * 1.4));
          const alpha = Math.min(0.48, (intensity - 0.08) * 0.52) * (0.72 + texture * 0.28);
          context.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
          context.fillText(GLYPHS[glyphIndex], x, y);
        }
      }
    };

    const animate = (now) => {
      if (disposed) return;
      if (document.hidden) { frame = 0; return; }
      if (!reducedMotion && now - lastFrame >= 42) {
        lastFrame = now;
        draw(now / 1000);
      }
      frame = requestAnimationFrame(animate);
    };

    const onVisibilityChange = () => {
      if (!document.hidden && !reducedMotion && !frame) frame = requestAnimationFrame(animate);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    document.addEventListener("visibilitychange", onVisibilityChange);
    resize();
    if (!reducedMotion) frame = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return <div className={`studio-gradient-ascii ${className}`} aria-hidden="true">
    <canvas ref={canvasRef} />
  </div>;
}
