// Chat-only WebGL adaptation of React Bits' LightRays background.
// Configuration mirrors the Light Rays stage preset requested for Hudby.
// The effect is isolated to the chat backdrop and has no impact on chat behavior.

import { useEffect, useRef } from "react";
import { useTheme } from "./ThemeProvider";

const VERTEX_SHADER = `#version 300 es
const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() {
  gl_Position = vec4(corners[gl_VertexID], 0.0, 1.0);
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uMouse;
uniform vec3 uColor;
uniform float uLightMode;
out vec4 fragColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  uv.y = 1.0 - uv.y;
  vec2 source = vec2(1.0, -0.2);
  vec2 delta = vec2((uv.x - source.x) * uResolution.x / uResolution.y, uv.y - source.y);
  float dist = length(delta);
  vec2 direction = normalize(delta);
  float tilt = radians(20.0);
  vec2 aim = normalize(vec2(-sin(tilt), cos(tilt)));
  vec2 mouseDelta = normalize(vec2((uMouse.x - source.x) * uResolution.x / uResolution.y, uMouse.y - source.y));
  aim = normalize(mix(aim, mouseDelta, 0.1));
  float angle = dot(direction, aim);
  float depth = dist / 1.8;
  float glowAmount = mix(1.1, 1.0, uLightMode);
  float sourceGlow = (exp(-depth * depth * 9.0) * 0.9 + exp(-depth * 3.2) * 0.25) * glowAmount;
  float spreadPower = mix(1.0 / 0.38, 1.0 / 0.75, uLightMode);
  float spread = pow(max(angle, 0.0), spreadPower);
  float rayLength = mix(0.7, 0.5, uLightMode);
  float fadeDistance = mix(1.25, 0.75, uLightMode);
  float lengthFade = clamp(1.0 - dist / (1.8 * rayLength), 0.0, 1.0);
  float envelope = spread * lengthFade * clamp(1.0 - dist / (1.8 * fadeDistance), 0.5, 1.0);
  float phaseA = angle * 36.2214 * 4.0 + uTime * 1.5;
  float phaseB = -angle * 21.11349 * 4.0 + uTime * 1.5;
  float phaseC = angle * 22.3991 * 4.0 + uTime * 1.1;
  float phaseD = -angle * 18.0234 * 4.0 + uTime * 1.1;
  float pulseA = 0.8 + 0.2 * sin(uTime * 4.5);
  float pulseB = 0.8 + 0.2 * sin(uTime * 3.3);
  float rays = envelope * (
    0.5 * smoothstep(0.22, 0.9, 0.75 + 0.15 * sin(phaseA) + 0.2 * cos(phaseB)) * pulseA +
    0.4 * smoothstep(0.22, 0.9, 0.75 + 0.15 * sin(phaseC) + 0.2 * cos(phaseD)) * pulseB
  );
  float hazeField = 0.65 * noise(vec2(angle * 7.0 + uTime * 0.035, depth * 7.8 - uTime * 0.11))
                  + 0.35 * noise(vec2(angle * 15.4 + uTime * 0.035, depth * 17.9 - uTime * 0.11));
  float hazeAmount = mix(0.6, 0.35, uLightMode);
  rays *= mix(1.0, 0.25 + 1.2 * hazeField, hazeAmount);
  float mouseShade = smoothstep(0.97, 1.25, dot(delta, mouseDelta) / max(dot(mouseDelta, mouseDelta), 0.001));
  rays *= 1.0 - mouseShade * 0.0;
  float glow = sourceGlow * smoothstep(-0.2, 0.6, dot(direction, aim));
  float noiseAmount = mix(0.14, 0.1, uLightMode);
  float grain = (hash(gl_FragCoord.xy + uTime * 0.1) - 0.5) * noiseAmount;
  float intensity = mix(1.0, 0.95, uLightMode);
  float light = (rays + glow) * intensity * (1.0 - noiseAmount + noiseAmount * hash(uv * uResolution * 0.02 + uTime * 0.1));
  float nearSource = clamp(1.2 - dist / 1.8, 0.0, 1.0);
  float atmosphereAmount = 0.5;
  vec3 atmosphere = mix(vec3(0.9), vec3(0.1, 0.3, 0.5) + nearSource * vec3(0.8, 0.6, 0.5), atmosphereAmount);
  vec3 tint = max(atmosphere, 0.0) * uColor;
  if (uLightMode > 0.5) {
    float energy = max(tint.r, max(tint.g, tint.b)) * light;
    vec3 ink = clamp(1.0 - (1.0 - tint / max(max(tint.r, max(tint.g, tint.b)), 0.0001)) * 1.8, 0.0, 1.0);
    float alpha = clamp(0.82 * (1.0 - exp(-1.5 * energy * energy)) + grain * 0.08, 0.0, 1.0);
    fragColor = vec4(ink * alpha, alpha);
  } else {
    float level = light < 0.75 ? light : 0.75 + 0.25 * (1.0 - exp(-(light - 0.75) / 0.25));
    vec3 shown = clamp(tint * level, 0.0, 1.0) * level;
    fragColor = vec4(clamp(shown + grain * 0.08, 0.0, level), level);
  }
}`;

function createShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error("Chat LightRays shader error:", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export default function AmbientLight({ intensity = 0 }) {
  const { theme } = useTheme();
  const canvasRef = useRef(null);
  const dark = theme !== "light";

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    });
    if (!gl) return undefined;

    const vertex = createShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fragment = createShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vertex || !fragment) {
      if (vertex) gl.deleteShader(vertex);
      if (fragment) gl.deleteShader(fragment);
      return undefined;
    }

    const program = gl.createProgram();
    if (!program) return undefined;
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error("Chat LightRays program error:", gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      return undefined;
    }

    const uniforms = {
      resolution: gl.getUniformLocation(program, "uResolution"),
      time: gl.getUniformLocation(program, "uTime"),
      mouse: gl.getUniformLocation(program, "uMouse"),
      color: gl.getUniformLocation(program, "uColor"),
      lightMode: gl.getUniformLocation(program, "uLightMode"),
    };
    const vao = gl.createVertexArray();
    const pointer = { x: 0.5, y: 0.5, seen: false };
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frameId = 0;
    let lastFrame = 0;
    let elapsed = 0;
    let visible = true;
    let pageVisible = document.visibilityState !== "hidden";

    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(2400000 / (width * height)));
      const pixelWidth = Math.max(1, Math.round(width * ratio));
      const pixelHeight = Math.max(1, Math.round(height * ratio));
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
    };

    const render = (now) => {
      frameId = 0;
      const delta = Math.min((now - lastFrame) / 1000 || 0, 0.05);
      lastFrame = now;
      elapsed += delta * (reducedMotion ? 0.35 : 1);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform2f(uniforms.resolution, canvas.width, canvas.height);
      gl.uniform1f(uniforms.time, elapsed);
      gl.uniform2f(uniforms.mouse, pointer.seen ? pointer.x : 0.5, pointer.seen ? pointer.y : 0.5);
      if (dark) gl.uniform3f(uniforms.color, 168 / 255, 85 / 255, 247 / 255);
      else gl.uniform3f(uniforms.color, 215 / 255, 116 / 255, 1.0);
      gl.uniform1f(uniforms.lightMode, dark ? 0 : 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (visible && pageVisible) frameId = requestAnimationFrame(render);
    };

    const wake = () => {
      if (!frameId && visible && pageVisible) {
        lastFrame = performance.now();
        frameId = requestAnimationFrame(render);
      }
    };
    const onPointerMove = (event) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width)));
      pointer.y = Math.max(0, Math.min(1, (event.clientY - rect.top) / Math.max(1, rect.height)));
      pointer.seen = true;
    };
    const onVisibilityChange = () => {
      pageVisible = document.visibilityState !== "hidden";
      if (pageVisible) wake();
      else {
        cancelAnimationFrame(frameId);
        frameId = 0;
      }
    };
    const resizeObserver = new ResizeObserver(() => {
      resize();
      wake();
    });
    const intersectionObserver = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      if (visible) wake();
      else {
        cancelAnimationFrame(frameId);
        frameId = 0;
      }
    });

    resize();
    resizeObserver.observe(canvas.parentElement);
    intersectionObserver.observe(canvas);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);
    wake();

    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (!gl.isContextLost()) {
        gl.deleteVertexArray(vao);
        gl.deleteProgram(program);
      }
    };
  }, [dark]);

  // Keep the existing component contract; chat activity does not alter the requested visual preset.
  void intensity;

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={{ background: dark ? "#0f0f12" : "#f4f5f8" }}
      aria-hidden="true"
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 block h-full w-full"
        style={{ pointerEvents: "none", opacity: dark ? 0.5 : 0.65 }}
      />
    </div>
  );
}