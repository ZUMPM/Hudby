import { useEffect, useRef } from "react";

const GLYPHS = "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン0123456789";

const random = (min, max) => min + Math.random() * (max - min);

function makeLayer(width, height, cell, density, speedScale) {
  const count = Math.ceil(width / cell);
  return Array.from({ length: count }, (_, column) => ({
    x: column * cell + cell * 0.5,
    cell,
    speed: random(18, 54) * speedScale,
    offset: random(-height, height),
    length: Math.round(random(9, 21)),
    opacity: random(0.22, 0.72) * density,
    active: Math.random() < density,
    phase: random(0, 100),\n    glyphs: Array.from({ length: 32 }, () => GLYPHS[Math.floor(random(0, GLYPHS.length))]),
  }));
}

export default function MatrixRain({ className = "" }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !context) return undefined;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 1;
    let height = 1;
    let pixelRatio = 1;
    let layers = [];
    let frame = 0;
    let lastTime = 0;
    let alive = true;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      layers = [
        { streams: makeLayer(width, height, 17, 0.82, 1), cell: 17, alpha: 0.8, speed: 1, color: "145, 224, 177" },
        { streams: makeLayer(width, height, 23, 0.62, 0.72), cell: 23, alpha: 0.56, speed: 0.72, color: "112, 196, 158" },
        { streams: makeLayer(width, height, 31, 0.44, 0.48), cell: 31, alpha: 0.32, speed: 0.48, color: "100, 165, 145" },
      ];
      render(0);
    };

    const render = (time) => {
      if (!alive) return;
      context.clearRect(0, 0, width, height);
      context.textAlign = "center";
      context.textBaseline = "middle";

      layers.forEach((layer, layerIndex) => {
        context.font = `${layer.cell}px "Noto Sans Mono", "Yu Gothic", monospace`;
        layer.streams.forEach((stream) => {
          if (!stream.active) return;
          const headY = ((stream.offset + (reduceMotion ? 0 : time * 0.001 * stream.speed)) % (height + stream.length * layer.cell) + height + stream.length * layer.cell) % (height + stream.length * layer.cell) - stream.length * layer.cell;
          for (let tail = stream.length; tail >= 0; tail -= 1) {
            const y = headY - tail * layer.cell;
            if (y < -layer.cell || y > height + layer.cell) continue;
            const fade = Math.pow(Math.max(0, 1 - tail / stream.length), 1.65);
            const shimmer = 0.72 + 0.28 * Math.sin(time * 0.0012 + stream.phase + tail * 0.8);
            const alpha = stream.opacity * layer.alpha * fade * shimmer;
            const glyph = stream.glyphs[(tail + Math.floor(time / 1400 + stream.phase)) % stream.glyphs.length];
            context.fillStyle = tail === 0 ? `rgba(231, 255, 241, ${Math.min(1, alpha * 1.55)})` : `rgba(${layer.color}, ${alpha})`;
            if (tail === 0) {
              context.shadowColor = "rgba(115, 235, 176, 0.8)";
              context.shadowBlur = 9;
            } else {
              context.shadowBlur = layerIndex === 0 ? 2 : 0;
              context.shadowColor = `rgba(${layer.color}, 0.32)`;
            }
            context.fillText(glyph, stream.x, y);
          }
        });
      });
      context.shadowBlur = 0;
    };

    const animate = (time) => {
      frame = 0;
      if (!alive || document.hidden) return;
      if (time - lastTime >= 32) {
        render(time);
        lastTime = time;
      }
      if (!reduceMotion) frame = requestAnimationFrame(animate);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    const onVisibility = () => {
      if (document.hidden) cancelAnimationFrame(frame);
      else if (!reduceMotion) frame = requestAnimationFrame(animate);
      else render(0);
    };
    document.addEventListener("visibilitychange", onVisibility);
    resize();
    if (!reduceMotion) frame = requestAnimationFrame(animate);

    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <canvas ref={canvasRef} className={`auth-matrix-canvas ${className}`} aria-hidden="true" />;
}
