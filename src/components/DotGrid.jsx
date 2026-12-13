import { useEffect, useRef } from "react";
import "./DotGrid.css";

const toRgb = (value) => {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(value || "").trim());
  if (!match) return [255, 255, 255];
  const hex = match[1].length === 3
    ? match[1].replace(/./g, (digit) => digit + digit)
    : match[1];
  return [0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16));
};

const mix = (from, to, amount) => from.map((value, index) =>
  Math.round(value + (to[index] - value) * amount)
);

export default function DotGrid({
  dotSize = 4,
  gap = 12,
  shape = "circle",
  baseColor = "#350068",
  activeColor = "#ffffff",
  proximity = 220,
  strength = 0.5,
  swell = 0.15,
  glow = 0.25,
  fade = 0.5,
  opacity = 1,
  intro = true,
  mouseInteraction = true,
  paused = false,
  dpr,
  className = "",
  style,
}) {
  const canvasRef = useRef(null);
  const settingsRef = useRef(null);
  settingsRef.current = {
    dotSize, gap, shape, baseColor, activeColor, proximity, strength,
    swell, glow, fade, opacity, intro, mouseInteraction, paused, dpr,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !context) return undefined;

    const view = { width: 0, height: 0, ratio: 1, left: 0, top: 0 };
    const pointer = { x: 0, y: 0, inside: false };
    let frame = 0;
    let introStart = settingsRef.current.intro && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? null
      : 0;

    const draw = (now = 0) => {
      const settings = settingsRef.current;
      if (!view.width || !view.height) return;

      const base = toRgb(settings.baseColor);
      const active = toRgb(settings.activeColor);
      const cell = Math.max(4, settings.dotSize + settings.gap);
      const columns = Math.ceil(view.width / cell) + 1;
      const rows = Math.ceil(view.height / cell) + 1;
      const radius = Math.max(0.5, settings.dotSize / 2);
      const introOpacity = settings.intro && introStart !== 0
        ? introStart === null ? 0 : Math.min(1, Math.max(0, (now - introStart) / 650))
        : 1;
      const minDimension = Math.min(view.width, view.height);

      context.clearRect(0, 0, view.width, view.height);
      for (let row = 0; row < rows; row += 1) {
        for (let column = 0; column < columns; column += 1) {
          const x = column * cell + (cell - settings.gap) / 2;
          const y = row * cell + (cell - settings.gap) / 2;
          const distance = pointer.inside ? Math.hypot(x - pointer.x, y - pointer.y) : Infinity;
          const influence = settings.mouseInteraction && distance < settings.proximity
            ? Math.pow(1 - distance / settings.proximity, 2) * settings.strength
            : 0;
          const color = mix(base, active, Math.min(1, influence * 1.8));
          const edgeDistance = Math.min(x, y, view.width - x, view.height - y);
          const edgeFade = settings.fade > 0
            ? Math.min(1, Math.max(0, edgeDistance / (settings.fade * 0.4 * minDimension)))
            : 1;
          const alpha = Math.min(1, settings.opacity) * introOpacity * edgeFade * (0.72 + influence * 0.28);
          const size = radius * (1 + settings.swell * influence);
          if (alpha <= 0.005) continue;
          context.fillStyle = `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${alpha})`;
          if (settings.shape === "square") context.fillRect(x - size, y - size, size * 2, size * 2);
          else {
            context.beginPath();
            context.arc(x, y, size, 0, Math.PI * 2);
            context.fill();
          }
          if (settings.glow > 0 && influence > 0.08) {
            context.beginPath();
            context.arc(x, y, size * (1.6 + settings.glow), 0, Math.PI * 2);
            context.fillStyle = `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${alpha * influence * settings.glow * 0.12})`;
            context.fill();
          }
        }
      }
    };

    const scheduleDraw = () => {
      if (frame || settingsRef.current.paused) return;
      frame = window.requestAnimationFrame((now) => {
        frame = 0;
        draw(now);
      });
    };

    const animateIntro = (now) => {
      frame = 0;
      if (introStart === null) introStart = now;
      draw(now);
      if (now - introStart < 650 && !settingsRef.current.paused) {
        frame = window.requestAnimationFrame(animateIntro);
      } else {
        introStart = 0;
      }
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(settingsRef.current.dpr || window.devicePixelRatio || 1, 2);
      view.width = Math.max(1, rect.width);
      view.height = Math.max(1, rect.height);
      view.left = rect.left;
      view.top = rect.top;
      view.ratio = ratio;
      canvas.width = Math.round(view.width * ratio);
      canvas.height = Math.round(view.height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw(performance.now());
    };

    const onMove = (event) => {
      const rect = canvas.getBoundingClientRect();
      view.left = rect.left;
      view.top = rect.top;
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.inside = pointer.x >= 0 && pointer.y >= 0 &&
        pointer.x <= rect.width && pointer.y <= rect.height;
      if (settingsRef.current.mouseInteraction) scheduleDraw();
    };
    const onBlur = () => {
      pointer.inside = false;
      scheduleDraw();
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("blur", onBlur);
    resize();
    if (settingsRef.current.intro && introStart === null) {
      frame = window.requestAnimationFrame(animateIntro);
    }

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  return (
    <div className={`dot-grid ${className}`.trim()} style={style} aria-hidden="true">
      <canvas ref={canvasRef} className="dot-grid__canvas" />
    </div>
  );
}
