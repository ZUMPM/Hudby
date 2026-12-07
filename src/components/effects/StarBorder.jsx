import React, { useEffect, useRef } from "react";
import "./StarBorder.css";

/**
 * Lightweight animated perimeter highlight.
 * Uses one dashed rounded-rectangle stroke per frame instead of dozens of
 * individually shadowed canvas segments, and caps animation at 30 FPS.
 */
export default function StarBorder({
  as: Component = "div",
  children,
  className = "",
  color = "#c4b5fd",
  trailColor = "#8b5cf6",
  duration = 4,
  thickness = 1,
  radius = 12,
  trailLength = 0.3,
  stars = 1,
  glow = 0.6,
  sparkle = false,
  direction = "clockwise",
  hover = "lap",
  clickPulse = true,
  ...props
}) {
  const rootRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { alpha: true });
    if (!root || !canvas || !ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let raf = 0;
    let phase = 0;
    let lastFrame = 0;
    let lastTime = 0;
    let visible = true;
    const frameInterval = 1000 / 30;
    // Low-resolution transparent overlay keeps canvas work and memory modest.
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);

    const draw = (now = performance.now()) => {
      raf = 0;
      if (!visible || width < 2 || height < 2) return;
      if (!reduceMotion && now - lastFrame < frameInterval) {
        raf = requestAnimationFrame(draw);
        return;
      }
      const dt = lastTime ? Math.min(0.06, (now - lastTime) / 1000) : 0;
      lastTime = now;
      lastFrame = now;
      const perimeter = 2 * (width + height - 4 * Math.min(radius, width / 2, height / 2)) +
        2 * Math.PI * Math.min(radius, width / 2, height / 2);
      const safePerimeter = Math.max(1, perimeter);
      const sign = direction === "counterclockwise" ? -1 : 1;
      if (!reduceMotion) phase = (phase + sign * safePerimeter * dt / Math.max(0.5, duration)) % safePerimeter;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const inset = Math.max(1, thickness);
      const w = Math.max(1, width - inset * 2);
      const h = Math.max(1, height - inset * 2);
      const r = Math.max(0, Math.min(radius, w / 2, h / 2));
      const dash = Math.max(24, safePerimeter * Math.max(0.04, Math.min(0.32, trailLength)));
      const gap = Math.max(1, safePerimeter - dash);
      ctx.lineWidth = Math.max(1, thickness);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.setLineDash([dash, gap]);
      ctx.lineDashOffset = -phase;
      ctx.strokeStyle = trailColor;
      ctx.globalAlpha = 0.75;
      ctx.shadowColor = color;
      ctx.shadowBlur = reduceMotion ? 0 : Math.min(5, glow * 5);
      ctx.beginPath();
      ctx.roundRect(inset, inset, w, h, r);
      ctx.stroke();

      // Small bright leading segment, rendered as a second inexpensive pass.
      ctx.setLineDash([Math.max(10, dash * 0.12), safePerimeter]);
      ctx.lineDashOffset = -phase;
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.95;
      ctx.shadowBlur = 0;
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      if (!reduceMotion) raf = requestAnimationFrame(draw);
    };

    const wake = () => {
      if (!raf && visible && !reduceMotion) raf = requestAnimationFrame(draw);
      else if (reduceMotion) draw();
    };

    const measure = () => {
      width = root.clientWidth;
      height = root.clientHeight;
      canvas.width = Math.max(1, Math.ceil(width * dpr));
      canvas.height = Math.max(1, Math.ceil(height * dpr));
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
      lastTime = 0;
      wake();
    };

    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(root);
    const intersectionObserver = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      if (visible) wake();
      else {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    });
    intersectionObserver.observe(root);
    measure();

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
    };
  }, [color, trailColor, duration, thickness, radius, trailLength, glow, direction]);

  return (
    <Component ref={rootRef} className={`star-border ${className}`} {...props}>
      <canvas ref={canvasRef} className="star-border__light" aria-hidden="true" />
      {children}
    </Component>
  );
}
