import React from "react";
import "./StarBorder.css";

/**
 * Lightweight animated perimeter highlight.
 * One SVG stroke and transform-free CSS dash animation; no canvas or JS loop.
 */
export default function StarBorder({
  as: Component = "div",
  children,
  className = "",
  color = "#e9ddff",
  trailColor = "#9875ff",
  duration = 7,
  thickness = 1,
  radius = 26,
  trailLength = 0.13,
  ...props
}) {
  const dash = Math.max(34, trailLength * 1000);
  const gap = 4000 - dash;

  return (
    <Component className={`star-border ${className}`} {...props}>
      <svg className="star-border__svg" aria-hidden="true" focusable="false">
        <rect
          className="star-border__bloom"
          x={thickness / 2}
          y={thickness / 2}
          width="calc(100% - 1px)"
          height="calc(100% - 1px)"
          rx={radius}
          ry={radius}
          style={{
            stroke: trailColor,
            strokeWidth: thickness * 5.5,
            strokeDasharray: `${dash} ${gap}`,
            animationDuration: `${duration}s`,
          }}
        />
        <rect
          className="star-border__trail"
          x={thickness / 2}
          y={thickness / 2}
          width="calc(100% - 1px)"
          height="calc(100% - 1px)"
          rx={radius}
          ry={radius}
          style={{
            stroke: trailColor,
            strokeWidth: thickness,
            strokeDasharray: `${dash} ${gap}`,
            animationDuration: `${duration}s`,
          }}
        />
        <rect
          className="star-border__core"
          x={thickness / 2}
          y={thickness / 2}
          width="calc(100% - 1px)"
          height="calc(100% - 1px)"
          rx={radius}
          ry={radius}
          style={{
            stroke: color,
            strokeWidth: Math.max(0.65, thickness * 0.62),
            strokeDasharray: `${Math.max(8, dash * 0.11)} ${gap + dash * 0.89}`,
            animationDuration: `${duration}s`,
          }}
        />
      </svg>
      {children}
    </Component>
  );
}
