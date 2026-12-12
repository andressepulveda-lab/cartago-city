import { pointInPoly, samplePolyline, type Pt } from "./geom"

export interface Landmark {
  id: string
  name: string
  facade: string
  x: number
  y: number
  doorX: number
  doorY: number
}

export interface Road {
  kind: string
  name: string
  width: number
  bridge: boolean
  pts: Pt[]
  cum: number[]
  len: number
  minX: number
  minY: number
  maxX: number
  maxY: number
}

interface Poly {
  name: string
  generated: boolean
  pts: Pt[]
  minX: number
  minY: number
  maxX: number
  maxY: number
}

interface RawPoly {
  p: number[][]
  name?: string
  generated?: boolean
}

interface RawRoad {
  k: string
  w: number
  p: number[][]
  n?: string
  bridge?: boolean
}

export interface MapFile {
  city: string
  attribution: string
  width: number
  height: number
  roads: RawRoad[]
  buildings: RawPoly[]
  parks: RawPoly[]
  water: RawPoly[]
  landmarks: Landmark[]
  parking: { kind: "moto" | "car"; x: number; y: number; angle: number; near: string }[]
  routes: { race: number[][]; toMarket: number[][]; toHide: number[][] }
  checkpoint: { x: number; y: number; angle: number } | null
  collision: { cell: number; width: number; height: number; rle: string }
}

const BUCKET = 96

function bounds(pts: Pt[]) {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of pts) {
    minX = Math.min(minX, p.x)
    minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x)
    maxY = Math.max(maxY, p.y)
  }
  return { minX, minY, maxX, maxY }
}

function toPts(raw: number[][]): Pt[] {
  return raw.map(([x, y]) => ({ x, y }))
}

function asPoly(raw: RawPoly): Poly {
  const pts = toPts(raw.p)
  return { name: raw.name ?? "", generated: !!raw.generated, pts, ...bounds(pts) }
}

function overlaps(a: { minX: number; minY: number; maxX: number; maxY: number }, x: number, y: number, w: number, h: number) {
  return a.maxX >= x && a.minX <= x + w && a.maxY >= y && a.minY <= y + h
}

export const world = {
  width: 1,
  height: 1,
  roads: [] as Road[],
  parks: [] as Poly[],
  water: [] as Poly[],
  buildings: [] as Poly[],
  landmarks: [] as Landmark[],
  parking: [] as MapFile["parking"],
  routes: { race: [] as Pt[], toMarket: [] as Pt[], toHide: [] as Pt[] },
  routeCum: { race: [] as number[], toMarket: [] as number[], toHide: [] as number[] },
  checkpoint: null as MapFile["checkpoint"],
  mall: null as Poly | null,
  attribution: "© OpenStreetMap contributors",
  cell: 2,
  gridW: 1,
  gridH: 1,
  grid: new Uint8Array(1),
  mini: null as HTMLCanvasElement | null,
  roadBuckets: new Map<string, number[]>(),
  buildingBuckets: new Map<string, number[]>(),
  parkBuckets: new Map<string, number[]>(),
  waterBuckets: new Map<string, number[]>(),
  stripes: [] as { x1: number; y1: number; x2: number; y2: number }[],

  init(data: MapFile) {
    this.width = data.width
    this.height = data.height
    this.attribution = data.attribution
    this.landmarks = data.landmarks
    this.parking = data.parking
    this.checkpoint = data.checkpoint
    this.cell = data.collision.cell
    this.gridW = data.collision.width
    this.gridH = data.collision.height
    this.grid = new Uint8Array(decodeRle(data.collision.rle, this.gridW * this.gridH))

    this.roads = data.roads.map((r) => {
      const pts = toPts(r.p)
      const cum = [0]
      for (let i = 1; i < pts.length; i++) {
        cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y))
      }
      return {
        kind: r.k,
        name: r.n ?? "",
        width: r.w,
        bridge: !!r.bridge,
        pts,
        cum,
        len: cum[cum.length - 1] ?? 0,
        ...bounds(pts),
      }
    })
    this.parks = data.parks.map(asPoly)
    this.water = data.water.map(asPoly)
    this.buildings = data.buildings.map(asPoly)
    this.mall = this.buildings.find((b) => b.name.toLowerCase().includes("santiago")) ?? null
    this.routes = {
      race: toPts(data.routes.race),
      toMarket: toPts(data.routes.toMarket),
      toHide: toPts(data.routes.toHide),
    }
    this.routeCum = {
      race: cumOf(this.routes.race),
      toMarket: cumOf(this.routes.toMarket),
      toHide: cumOf(this.routes.toHide),
    }
    this.roadBuckets = bucketize(this.roads)
    this.buildingBuckets = bucketize(this.buildings)
    this.parkBuckets = bucketize(this.parks)
    this.waterBuckets = bucketize(this.water)
    this.stripes = this.mall ? lotStripes(this.mall) : []
    this.mini = renderMinimap(this)
  },

  landmark(id: string): Landmark {
    const found = this.landmarks.find((l) => l.id === id)
    if (!found) throw new Error(`falta el lugar ${id}`)
    return found
  },

  blocked(x: number, y: number): boolean {
    const cx = Math.floor(x / this.cell)
    const cy = Math.floor(y / this.cell)
    if (cx < 0 || cy < 0 || cx >= this.gridW || cy >= this.gridH) return true
    return this.grid[cy * this.gridW + cx] === 1
  },

  sampleRoad(road: Road, along: number) {
    return samplePolyline(road.pts, road.cum, along)
  },

  sampleRoute(name: "race" | "toMarket" | "toHide", along: number) {
    return samplePolyline(this.routes[name], this.routeCum[name], along)
  },

  routeLength(name: "race" | "toMarket" | "toHide") {
    const cum = this.routeCum[name]
    return cum[cum.length - 1] ?? 0
  },

  /** Un punto de vía cerca de (x, y), a una distancia entre minD y maxD. */
  roadSpot(x: number, y: number, minD: number, maxD: number): { x: number; y: number; angle: number; road: number; along: number } | null {
    for (let n = 0; n < 24; n++) {
      const i = (Math.random() * this.roads.length) | 0
      const road = this.roads[i]
      if (road.len < 40) continue
      if (road.kind === "service") continue
      const along = 4 + Math.random() * Math.max(1, road.len - 8)
      const p = this.sampleRoad(road, along)
      const d = Math.hypot(p.x - x, p.y - y)
      if (d < minD || d > maxD) continue
      if (this.blocked(p.x, p.y)) continue
      return { x: p.x, y: p.y, angle: p.angle, road: i, along }
    }
    return null
  },

  paintTile(canvas: HTMLCanvasElement, originX: number, originY: number, sizePx: number, scale: number) {
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    const meters = sizePx / scale
    ctx.setTransform(scale, 0, 0, scale, -originX * scale, -originY * scale)
    ctx.fillStyle = "#e3d2ae"
    ctx.fillRect(originX, originY, meters, meters)
    ctx.lineCap = "butt"
    ctx.lineJoin = "round"

    for (const s of this.stripes) {
      if (s.x2 < originX || s.x1 > originX + meters || s.y1 < originY || s.y1 > originY + meters) continue
      ctx.strokeStyle = "rgba(255,255,255,.72)"
      ctx.lineWidth = 0.35
      ctx.beginPath()
      ctx.moveTo(s.x1, s.y1)
      ctx.lineTo(s.x2, s.y2)
      ctx.stroke()
    }

    for (const park of pick(this.parkBuckets, this.parks, originX, originY, meters)) {
      fillPoly(ctx, park.pts, park.name.toLowerCase().includes("cementerio") ? "#8ea36a" : "#5e9a4c")
      paintTrees(ctx, park.pts)
    }
    for (const pond of pick(this.waterBuckets, this.water, originX, originY, meters)) {
      fillPoly(ctx, pond.pts, "#3c88aa")
    }
    for (const b of pick(this.buildingBuckets, this.buildings, originX, originY, meters)) {
      if (this.mall && b === this.mall) continue
      fillPoly(ctx, b.pts, b.generated ? roofGenerated(b.minX, b.minY) : roofReal(b.minX, b.minY))
      strokePoly(ctx, b.pts, "rgba(70,40,28,.35)", 0.35)
    }
    if (this.mall && overlaps(this.mall, originX, originY, meters, meters)) {
      fillPoly(ctx, this.mall.pts, "#d7dde3")
      strokePoly(ctx, this.mall.pts, "#1f4d63", 0.8)
      ctx.fillStyle = "#8eb4c6"
      const c = centroid(this.mall.pts)
      ctx.fillRect(c.x - 10, c.y - 6, 20, 12)
      ctx.fillStyle = "#f4f7f8"
      ctx.fillRect(c.x - 7, c.y - 3.2, 6, 5)
      ctx.fillRect(c.x + 1.2, c.y - 3.2, 6, 5)
    }
    for (const road of pick(this.roadBuckets, this.roads, originX, originY, meters)) {
      strokeRoad(ctx, road.pts, "#d9d2c4", road.width + 2.8)
      const asphalt = road.bridge ? "#6d7380" : "#4a5058"
      strokeRoad(ctx, road.pts, asphalt, road.width * (road.bridge ? 0.92 : 1))
      if (road.kind === "trunk" || road.kind === "secondary" || road.kind === "primary") {
        ctx.save()
        ctx.setLineDash([3.2, 4.4])
        strokeRoad(ctx, road.pts, "rgba(255,255,255,.45)", 0.28)
        ctx.restore()
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
  },
}

function cumOf(pts: Pt[]): number[] {
  const cum = [0]
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y))
  return cum
}

function decodeRle(b64: string, n: number): Uint8Array {
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
  const out = new Uint8Array(n)
  let i = 0
  let o = 0
  while (i + 2 < bin.length && o < n) {
    const v = bin[i]
    const run = bin[i + 1] | (bin[i + 2] << 8)
    const end = Math.min(n, o + run)
    out.fill(v ? 1 : 0, o, end)
    o = end
    i += 3
  }
  if (o !== n) throw new Error(`El mapa de choques llegó incompleto (${o} de ${n}).`)
  return out
}

function bucketKey(ix: number, iy: number) {
  return `${ix},${iy}`
}

function bucketize<T extends { minX: number; minY: number; maxX: number; maxY: number }>(items: T[]) {
  const map = new Map<string, number[]>()
  items.forEach((item, index) => {
    const x0 = Math.floor(item.minX / BUCKET)
    const x1 = Math.floor(item.maxX / BUCKET)
    const y0 = Math.floor(item.minY / BUCKET)
    const y1 = Math.floor(item.maxY / BUCKET)
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const k = bucketKey(x, y)
        const list = map.get(k)
        if (list) list.push(index)
        else map.set(k, [index])
      }
    }
  })
  return map
}

function pick<T extends { minX: number; minY: number; maxX: number; maxY: number }>(
  buckets: Map<string, number[]>,
  items: T[],
  x: number,
  y: number,
  size: number,
): T[] {
  const seen = new Set<number>()
  const out: T[] = []
  const x0 = Math.floor(x / BUCKET)
  const x1 = Math.floor((x + size) / BUCKET)
  const y0 = Math.floor(y / BUCKET)
  const y1 = Math.floor((y + size) / BUCKET)
  for (let iy = y0; iy <= y1; iy++) {
    for (let ix = x0; ix <= x1; ix++) {
      const list = buckets.get(bucketKey(ix, iy))
      if (!list) continue
      for (const index of list) {
        if (seen.has(index)) continue
        seen.add(index)
        const item = items[index]
        if (overlaps(item, x, y, size, size)) out.push(item)
      }
    }
  }
  return out
}

function fillPoly(ctx: CanvasRenderingContext2D, pts: Pt[], color: string) {
  if (pts.length < 3) return
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
}

function strokePoly(ctx: CanvasRenderingContext2D, pts: Pt[], color: string, width: number) {
  if (pts.length < 2) return
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
  ctx.closePath()
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}

function strokeRoad(ctx: CanvasRenderingContext2D, pts: Pt[], color: string, width: number) {
  if (pts.length < 2) return
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}

function roofGenerated(x: number, y: number) {
  const pal = ["#c45c38", "#d4895c", "#e4bc86", "#b44732", "#a85a3c", "#ddb48a"]
  const n = Math.abs(Math.round(x * 3 + y * 7))
  return pal[n % pal.length]
}

function roofReal(x: number, y: number) {
  const pal = ["#f3ead8", "#efe2c8", "#e7d3ae", "#f7f1e4"]
  const n = Math.abs(Math.round(x + y))
  return pal[n % pal.length]
}

function centroid(pts: Pt[]): Pt {
  let x = 0
  let y = 0
  for (const p of pts) {
    x += p.x
    y += p.y
  }
  return { x: x / pts.length, y: y / pts.length }
}

function paintTrees(ctx: CanvasRenderingContext2D, pts: Pt[]) {
  const box = bounds(pts)
  const area = (box.maxX - box.minX) * (box.maxY - box.minY)
  if (area < 400 || area > 400_000) return
  const c = centroid(pts)
  let s = (Math.abs(Math.round(c.x * 13 + c.y * 17)) % 2147483646) + 1
  const rnd = () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
  const count = Math.min(18, Math.max(3, Math.round(area / 1800)))
  for (let i = 0; i < count * 3 && i < 60; i++) {
    const x = box.minX + rnd() * (box.maxX - box.minX)
    const y = box.minY + rnd() * (box.maxY - box.minY)
    if (!pointInPoly(pts, x, y)) continue
    ctx.fillStyle = rnd() > 0.5 ? "#3e7a3c" : "#6eaf58"
    ctx.beginPath()
    ctx.arc(x, y, 1.1 + rnd() * 1.3, 0, Math.PI * 2)
    ctx.fill()
  }
}

function lotStripes(mall: Poly) {
  const pad = 14
  const stripes: { x1: number; y1: number; x2: number; y2: number }[] = []
  for (let y = mall.minY - pad; y <= mall.maxY + pad; y += 3.3) {
    stripes.push({ x1: mall.minX - pad, y1: y, x2: mall.maxX + pad, y2: y })
  }
  return stripes
}

function renderMinimap(w: typeof world): HTMLCanvasElement {
  const c = document.createElement("canvas")
  c.width = 360
  c.height = Math.max(80, Math.round(360 * (w.height / w.width)))
  const ctx = c.getContext("2d")
  if (!ctx) return c
  const sx = c.width / w.width
  const sy = c.height / w.height
  ctx.fillStyle = "#e7d7b4"
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.save()
  ctx.scale(sx, sy)
  for (const park of w.parks) fillPoly(ctx, park.pts, "#67a056")
  for (const pond of w.water) fillPoly(ctx, pond.pts, "#3c88aa")
  for (const road of w.roads) {
    if (road.kind === "service") continue
    const wide = road.kind === "trunk" || road.kind === "primary" || road.kind === "secondary"
    strokeRoad(ctx, road.pts, wide ? "#3c4148" : "#8a8174", wide ? road.width : 2.2)
  }
  if (w.mall) fillPoly(ctx, w.mall.pts, "#1f4d63")
  ctx.restore()
  for (const lm of w.landmarks) {
    ctx.fillStyle = lm.id === "santiago" ? "#1f4d63" : "#c4491d"
    ctx.beginPath()
    ctx.arc(lm.x * sx, lm.y * sy, lm.id === "santiago" ? 4 : 2.4, 0, Math.PI * 2)
    ctx.fill()
  }
  return c
}
