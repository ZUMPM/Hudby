// Adapted from Canvix src/lib/image-filters.ts, MIT (Ashiq Hussain Mir).
// See licenses/creative-editors.txt. Pixel kernels used by the local editor.
function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v
}

/** intensity t (0..1) lerp helper: (1-t)·a + t·b */
function lerp(a, b, t) {
  return a + (b - a) * t
}

/**
 * Apply ONE preset to ImageData in place. t = 0 (and 'none') are
 * guaranteed no-ops — the callers rely on that to skip caching work.
 * Unknown ids are silently ignored (defense in depth: readers have
 * already validated, this never throws on hostile input).
 */
export function applyPresetToImageData(data, id, tRaw) {
  const t = Math.min(1, Math.max(0, Number.isFinite(tRaw) ? tRaw : 0))
  if (t <= 0 || id === 'none') return
  const px = data.data
  const w = data.width
  const h = data.height

  if (id === 'grayscale') {
    for (let i = 0; i < px.length; i += 4) {
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]
      px[i] = clamp255(lerp(px[i], lum, t))
      px[i + 1] = clamp255(lerp(px[i + 1], lum, t))
      px[i + 2] = clamp255(lerp(px[i + 2], lum, t))
    }
    return
  }

  if (id === 'warm' || id === 'cool') {
    const wr = id === 'warm' ? 1.14 : 0.88
    const wb = id === 'warm' ? 0.86 : 1.12
    const wg = id === 'warm' ? 1.03 : 0.97
    for (let i = 0; i < px.length; i += 4) {
      px[i] = clamp255(lerp(px[i], px[i] * wr, t))
      px[i + 1] = clamp255(lerp(px[i + 1], px[i + 1] * wg, t))
      px[i + 2] = clamp255(lerp(px[i + 2], px[i + 2] * wb, t))
    }
    return
  }

  if (id === 'vintage') {
    // faded warm print: sepia-lerp (0.6 of full sepia), then lift the
    // blacks + slightly flatten contrast — all affine, so the SVG
    // approximation can reproduce it exactly
    const ts = 0.6 * t
    const slope = 1 - 0.12 * t
    const lift = 18 * t
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i]
      const g = px[i + 1]
      const b = px[i + 2]
      const sr = 0.393 * r + 0.769 * g + 0.194 * b
      const sg = 0.349 * r + 0.686 * g + 0.168 * b
      const sb = 0.272 * r + 0.534 * g + 0.131 * b
      px[i] = clamp255((lerp(r, sr, ts) - lift * 0) * slope + lift)
      px[i + 1] = clamp255(lerp(g, sg, ts) * slope + lift)
      px[i + 2] = clamp255(lerp(b, sb, ts) * slope + lift * 0.9)
    }
    return
  }

  if (id === 'blur') {
    // three box passes ≈ gaussian; radius scales with intensity.
    // sub-pixel radii are an honest no-op (no jump at low intensity)
    const radius = Math.round(6 * t)
    if (radius < 1) return
    boxBlurPass(px, w, h, radius, true) // horizontal
    boxBlurPass(px, w, h, radius, false) // vertical
    boxBlurPass(px, w, h, radius, true)
    boxBlurPass(px, w, h, radius, false)
    return
  }

  if (id === 'sharpen') {
    // 3×3 unsharp kernel; edges clamp like feConvolveMatrix duplicate
    const k = 0.9 * t
    if (k <= 0) return
    const src = new Uint8ClampedArray(px)
    for (let y = 0; y < h; y++) {
      const yUp = y > 0 ? y - 1 : 0
      const yDn = y < h - 1 ? y + 1 : h - 1
      for (let x = 0; x < w; x++) {
        const xL = x > 0 ? x - 1 : 0
        const xR = x < w - 1 ? x + 1 : w - 1
        const i = (y * w + x) * 4
        for (let c = 0; c < 3; c++) {
          const up = src[(yUp * w + x) * 4 + c]
          const dn = src[(yDn * w + x) * 4 + c]
          const lf = src[(y * w + xL) * 4 + c]
          const rt = src[(y * w + xR) * 4 + c]
          const me = src[i + c]
          px[i + c] = clamp255(me + k * (4 * me - up - dn - lf - rt))
        }
      }
    }
    return
  }

  if (id === 'vignette') {
    const cx = (w - 1) / 2
    const cy = (h - 1) / 2
    const maxD = Math.sqrt(cx * cx + cy * cy)
    if (maxD <= 0) return
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (x - cx) / maxD
        const dy = (y - cy) / maxD
        const d2 = dx * dx + dy * dy // normalized 0..1, 1 at corners
        const f = 1 - 0.8 * t * Math.pow(d2, 1.1)
        const i = (y * w + x) * 4
        px[i] = clamp255(px[i] * f)
        px[i + 1] = clamp255(px[i + 1] * f)
        px[i + 2] = clamp255(px[i + 2] * f)
      }
    }
    return
  }
  // unknown id: no-op (readers validate; this is the last line of defense)
}

/** one axis of an in-place box blur (edge clamp = duplicate) */
function boxBlurPass(px, w, h, r, horizontal) {
  const src = new Uint8ClampedArray(px)
  const len = horizontal ? w : h
  const outer = horizontal ? h : w
  const win = r * 2 + 1
  for (let o = 0; o < outer; o++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0
      // seed: clamped window around index 0
      for (let k = -r; k <= r; k++) {
        const idx = Math.min(len - 1, Math.max(0, k))
        sum += horizontal ? src[(o * w + idx) * 4 + c] : src[(idx * w + o) * 4 + c]
      }
      for (let i = 0; i < len; i++) {
        const dst = horizontal ? (o * w + i) * 4 + c : (i * w + o) * 4 + c
        px[dst] = sum / win
        const addI = Math.min(len - 1, i + r + 1)
        const subI = Math.max(0, i - r)
        sum += (horizontal ? src[(o * w + addI) * 4 + c] : src[(addI * w + o) * 4 + c])
        sum -= (horizontal ? src[(o * w + subI) * 4 + c] : src[(subI * w + o) * 4 + c])
      }
    }
  }
}

