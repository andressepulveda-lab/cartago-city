export interface Pt {
  x: number
  y: number
}

export function dist(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function lenOf(pts: Pt[]): number {
  let n = 0
  for (let i = 1; i < pts.length; i++) n += dist(pts[i - 1], pts[i])
  return n
}

export function pointInPoly(poly: Pt[], x: number, y: number): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x
    const yi = poly[i].y
    const xj = poly[j].x
    const yj = poly[j].y
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi) inside = !inside
  }
  return inside
}

/** Punto y rumbo a `along` metros sobre la polilínea. */
export function samplePolyline(pts: Pt[], cum: number[], along: number): Pt & { angle: number } {
  if (pts.length === 0) return { x: 0, y: 0, angle: 0 }
  if (along <= 0) {
    const b = pts[Math.min(1, pts.length - 1)]
    return { x: pts[0].x, y: pts[0].y, angle: Math.atan2(b.y - pts[0].y, b.x - pts[0].x) }
  }
  const total = cum[cum.length - 1] ?? 0
  if (along >= total) {
    const a = pts[Math.max(0, pts.length - 2)]
    const b = pts[pts.length - 1]
    return { x: b.x, y: b.y, angle: Math.atan2(b.y - a.y, b.x - a.x) }
  }
  let i = 1
  while (i < cum.length && cum[i] < along) i++
  const a = pts[i - 1]
  const b = pts[i]
  const span = cum[i] - cum[i - 1] || 1
  const t = (along - cum[i - 1]) / span
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    angle: Math.atan2(b.y - a.y, b.x - a.x),
  }
}
