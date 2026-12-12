import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  ShapeUtils,
} from "three"
import { pointInPoly, type Pt } from "../game/geom"
import { world } from "../game/world"
import { roofParams, roofTexture, stoneTexture, wallParams, wallTexture } from "./materials"

export interface FacadeAnchor {
  id: string
  facade: string
  x: number
  z: number
  y: number
  nx: number
  nz: number
  width: number
  height: number
  yaw: number
}

export interface GroundTile {
  file: string
  originX: number
  originY: number
  width: number
  height: number
}

interface Manifest {
  igac: boolean
  note?: string
  tiles: GroundTile[]
}

const loader = new TextureLoader()

function centroid(pts: Pt[]): Pt {
  let x = 0
  let y = 0
  for (const p of pts) {
    x += p.x
    y += p.y
  }
  return { x: x / pts.length, y: y / pts.length }
}

function area(pts: Pt[]) {
  let a = 0
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]
    const q = pts[(i + 1) % pts.length]
    a += p.x * q.y - q.x * p.y
  }
  return Math.abs(a) / 2
}

function inWater(x: number, y: number) {
  return world.water.some((w) => w.pts.length > 2 && pointInPoly(w.pts, x, y))
}

function hash(x: number, y: number) {
  const n = Math.imul(Math.round(x * 13) | 0, 374761393) ^ Math.imul(Math.round(y * 17) | 0, 668265263)
  return Math.abs(n)
}

/** Altura en metros. El centro histórico es bajo; el mall y la catedral se marcan. */
export function buildingHeight(pts: Pt[], name: string, nearPlaza: number): number {
  const low = name.toLowerCase()
  if (low.includes("catedral") || low.includes("torre")) return 22
  if (low.includes("santiago")) return 11
  if (low.includes("coliseo")) return 12
  const a = area(pts)
  const h = hash(pts[0].x, pts[0].y)
  const floors = nearPlaza < 420 ? 1 + (h % 2) : a > 1600 ? 2 + (h % 2) : 1 + (h % 3)
  return 0.6 + floors * 3.15
}

class Bucket {
  pos: number[] = []
  nor: number[] = []
  uv: number[] = []
  push(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) {
    this.pos.push(x, y, z)
    this.nor.push(nx, ny, nz)
    this.uv.push(u, v)
  }
  geometry() {
    const g = new BufferGeometry()
    g.setAttribute("position", new BufferAttribute(new Float32Array(this.pos), 3))
    g.setAttribute("normal", new BufferAttribute(new Float32Array(this.nor), 3))
    g.setAttribute("uv", new BufferAttribute(new Float32Array(this.uv), 2))
    return g
  }
}

function addRoof(bucket: Bucket, pts: Pt[], y: number) {
  if (pts.length < 3) return
  const contour = pts.map((p) => new Vector2(p.x, p.y))
  const faces = ShapeUtils.triangulateShape(contour, [])
  for (const face of faces) {
    const tri = face.map((i) => pts[i])
    if (tri.length < 3 || tri.some((p) => !p)) continue
    const ax = tri[1].x - tri[0].x
    const az = tri[1].y - tri[0].y
    const bx = tri[2].x - tri[0].x
    const bz = tri[2].y - tri[0].y
    const ny = ax * bz - az * bx
    const order = ny < 0 ? [0, 2, 1] : [0, 1, 2]
    for (const k of order) {
      const p = tri[k]
      bucket.push(p.x, y, p.y, 0, 1, 0, p.x / 1.7, p.y / 1.7)
    }
  }
}

function addLots(pts: Pt[], nearPlaza: number, walls: Bucket[], roofs: Bucket, extras: Bucket) {
  const c = centroid(pts)
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    if (len < 6) continue
    const lotW = nearPlaza < 480 ? 8.2 : 11
    const n = Math.max(1, Math.round(len / lotW))
    for (let k = 0; k < n; k++) {
      const t0 = (k + 0.12) / n
      const t1 = (k + 0.88) / n
      const p0 = { x: a.x + (b.x - a.x) * t0, y: a.y + (b.y - a.y) * t0 }
      const p1 = { x: a.x + (b.x - a.x) * t1, y: a.y + (b.y - a.y) * t1 }
      const mid = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 }
      const vx = c.x - mid.x
      const vy = c.y - mid.y
      const vl = Math.hypot(vx, vy) || 1
      const ix = vx / vl
      const iy = vy / vl
      const depth = 6.5 + (hash(mid.x, mid.y) % 5)
      const q0 = { x: p0.x + ix * depth, y: p0.y + iy * depth }
      const q1 = { x: p1.x + ix * depth, y: p1.y + iy * depth }
      const lot = [p0, p1, q1, q0]
      const floors = 1 + ((k + hash(mid.x + 3, mid.y)) % 3)
      const h = 0.55 + floors * 3.05
      const bucket = walls[hash(mid.x, mid.y + 9) % walls.length]
      addWalls(bucket, lot, h)
      addRoof(roofs, lot, h)
      if (floors > 1 && hash(mid.x, mid.y) % 2 === 0) {
        const ox = -ix
        const oy = -iy
        const width = Math.hypot(p1.x - p0.x, p1.y - p0.y) * 0.62
        const ux = (p1.x - p0.x) / (len / n || 1)
        const uy = (p1.y - p0.y) / (len / n || 1)
        const s0 = { x: mid.x - ux * width * 0.5, y: mid.y - uy * width * 0.5 }
        const s1 = { x: mid.x + ux * width * 0.5, y: mid.y + uy * width * 0.5 }
        const e0 = { x: s0.x + ox * 0.9, y: s0.y + oy * 0.9 }
        const e1 = { x: s1.x + ox * 0.9, y: s1.y + oy * 0.9 }
        const yb = 3.2
        extras.push(s0.x, yb, s0.y, 0, 1, 0, 0, 0)
        extras.push(s1.x, yb, s1.y, 0, 1, 0, 1, 0)
        extras.push(e1.x, yb, e1.y, 0, 1, 0, 1, 1)
        extras.push(s0.x, yb, s0.y, 0, 1, 0, 0, 0)
        extras.push(e1.x, yb, e1.y, 0, 1, 0, 1, 1)
        extras.push(e0.x, yb, e0.y, 0, 1, 0, 0, 1)
      }
    }
  }
}

function addWalls(bucket: Bucket, pts: Pt[], height: number) {
  const c = centroid(pts)
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    const dx = b.x - a.x
    const dz = b.y - a.y
    const len = Math.hypot(dx, dz)
    if (len < 0.4) continue
    const ux = dx / len
    const uz = dz / len
    let nx = uz
    let nz = -ux
    const mx = (a.x + b.x) / 2
    const mz = (a.y + b.y) / 2
    if (nx * (c.x - mx) + nz * (c.y - mz) > 0) {
      nx = -nx
      nz = -nz
    }
    const quad: [number, number, number, number, number][] = [
      [a.x, 0.02, a.y, 0, 0],
      [b.x, 0.02, b.y, len / 8.2, 0],
      [b.x, height, b.y, len / 8.2, height / 6.5],
      [a.x, height, a.y, 0, height / 6.5],
    ]
    const order = [0, 1, 2, 0, 2, 3]
    for (const k of order) {
      const p = quad[k]
      bucket.push(p[0], p[1], p[2], nx, 0, nz, p[3], p[4])
    }
  }
}

function bestAnchor(id: string, facade: string, door: Pt, pts: Pt[], height: number): FacadeAnchor | null {
  const c = centroid(pts)
  let best: { ax: number; az: number; bx: number; bz: number; d: number } | null = null
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    const mx = (a.x + b.x) / 2
    const mz = (a.y + b.y) / 2
    const d = Math.hypot(mx - door.x, mz - door.y)
    if (!best || d < best.d) best = { ax: a.x, az: a.y, bx: b.x, bz: b.y, d }
  }
  if (!best || best.d > 80) {
    return {
      id,
      facade,
      x: door.x,
      z: door.y,
      y: Math.min(height, 8) / 2,
      nx: door.x - c.x,
      nz: door.y - c.y,
      width: facade === "santiago-plaza" ? 28 : 14,
      height: Math.min(height * 0.9, 10),
      yaw: 0,
    }
  }
  const len = Math.hypot(best.bx - best.ax, best.bz - best.az) || 1
  const ux = (best.bx - best.ax) / len
  const uz = (best.bz - best.az) / len
  let nx = uz
  let nz = -ux
  const mx = (best.ax + best.bx) / 2
  const mz = (best.az + best.bz) / 2
  if (nx * (c.x - mx) + nz * (c.y - mz) > 0) {
    nx = -nx
    nz = -nz
  }
  const cap = facade === "santiago-plaza" ? 42 : facade === "catedral" ? 24 : 16
  const width = Math.min(len * 0.92, cap)
  const faceH = Math.min(height * 0.94, facade === "catedral" ? 18 : 12)
  const yaw = Math.atan2(nx, nz)
  return {
    id,
    facade,
    x: mx + nx * 0.35,
    z: mz + nz * 0.35,
    y: faceH / 2 + 0.15,
    nx,
    nz,
    width,
    height: faceH,
    yaw,
  }
}

function loadImage(url: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = url
  })
}

function textureFromImage(img: HTMLImageElement) {
  const tex = new CanvasTexture(img)
  tex.colorSpace = SRGBColorSpace
  tex.wrapS = RepeatWrapping
  tex.wrapT = RepeatWrapping
  tex.anisotropy = 8
  return tex
}

function colonialFacade(tint: string, plaster: HTMLImageElement | null) {
  const c = document.createElement("canvas")
  c.width = 256
  c.height = 512
  const ctx = c.getContext("2d")
  if (!ctx) return new CanvasTexture(c)
  ctx.fillStyle = tint
  ctx.fillRect(0, 0, 256, 512)
  if (plaster) {
    ctx.globalAlpha = 0.28
    ctx.drawImage(plaster, 0, 0, 256, 512)
    ctx.globalAlpha = 1
  }
  ctx.fillStyle = "#6d5a48"
  ctx.fillRect(0, 488, 256, 24)
  ctx.fillRect(0, 248, 256, 10)
  const windowAt = (x: number, y: number, h: number) => {
    ctx.fillStyle = "#f4efe6"
    ctx.fillRect(x - 6, y - 6, 84, h + 12)
    ctx.fillStyle = "#1c3340"
    ctx.fillRect(x, y, 72, h)
    ctx.strokeStyle = "#d7e4ea"
    ctx.lineWidth = 2
    ctx.strokeRect(x + 4, y + 4, 64, h - 8)
    ctx.beginPath()
    ctx.moveTo(x + 36, y + 4)
    ctx.lineTo(x + 36, y + h - 4)
    ctx.stroke()
    ctx.strokeStyle = "#2a241c"
    ctx.lineWidth = 1.5
    for (let i = 1; i < 4; i++) {
      ctx.beginPath()
      ctx.moveTo(x + i * 18, y)
      ctx.lineTo(x + i * 18, y + h)
      ctx.stroke()
    }
  }
  windowAt(18, 36, 150)
  windowAt(166, 36, 150)
  ctx.fillStyle = "#8d6a45"
  ctx.fillRect(12, 196, 232, 14)
  windowAt(18, 292, 110)
  windowAt(166, 292, 110)
  ctx.fillStyle = "#b23a28"
  ctx.fillRect(86, 268, 84, 16)
  ctx.fillStyle = "#5c3318"
  ctx.fillRect(104, 330, 48, 158)
  ctx.strokeStyle = "#3a2414"
  ctx.lineWidth = 3
  ctx.strokeRect(104, 330, 48, 158)
  ctx.fillStyle = "#e6c98a"
  ctx.beginPath()
  ctx.arc(142, 412, 3, 0, Math.PI * 2)
  ctx.fill()
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  tex.wrapS = RepeatWrapping
  tex.wrapT = RepeatWrapping
  tex.anisotropy = 8
  return tex
}

function labelSprite(text: string, big: boolean) {
  const c = document.createElement("canvas")
  c.width = 512
  c.height = 128
  const ctx = c.getContext("2d")
  if (!ctx) return new Sprite()
  ctx.fillStyle = "rgba(244,241,234,.92)"
  ctx.fillRect(8, 24, 496, 80)
  ctx.strokeStyle = "#241814"
  ctx.lineWidth = 6
  ctx.strokeRect(8, 24, 496, 80)
  ctx.fillStyle = "#241814"
  ctx.font = `700 ${big ? 42 : 36}px Trebuchet MS, Segoe UI, sans-serif`
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillText(text, 256, 64)
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  const sprite = new Sprite(new SpriteMaterial({ map: tex, transparent: true, depthWrite: false }))
  sprite.scale.set(big ? 22 : 16, big ? 5.5 : 4, 1)
  return sprite
}

export async function buildCityVisuals() {
  const group = new Group()
  group.name = "ciudad"

  const manifest = (await (await fetch(`${import.meta.env.BASE_URL}ground/manifest.json`)).json()) as Manifest
  const ground = new Group()
  ground.name = "suelo"
  await Promise.all(
    manifest.tiles.map(
      (tile) =>
        new Promise<void>((resolve) => {
          loader.load(`${import.meta.env.BASE_URL}ground/${tile.file}`, (tex) => {
            tex.colorSpace = SRGBColorSpace
            tex.anisotropy = 8
            const mesh = new Mesh(
              new PlaneGeometry(tile.width, tile.height),
              new MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0 }),
            )
            mesh.geometry.rotateX(-Math.PI / 2)
            mesh.position.set(tile.originX + tile.width / 2, 0, tile.originY + tile.height / 2)
            mesh.receiveShadow = true
            ground.add(mesh)
            resolve()
          })
        }),
    ),
  )
  group.add(ground)

  const plaster = await loadImage(`${import.meta.env.BASE_URL}textures/pbr/plaster_diff.jpg`)
  const roofImg = await loadImage(`${import.meta.env.BASE_URL}textures/pbr/roof_diff.jpg`)
  const tints = ["#f4efe6", "#f3d98a", "#f0c2a8", "#e7efe4", "#f7f1e4", "#d5e0ea", "#e8c8b0", "#f2e2d4"]
  const wallTex = tints.map((tint) => colonialFacade(tint, plaster))
  const walls = wallTex.map(
    (map) =>
      new MeshStandardMaterial({
        map,
        ...wallParams,
        side: DoubleSide,
      }),
  )
  const roofMap = roofImg ? textureFromImage(roofImg) : roofTexture()
  roofMap.wrapS = RepeatWrapping
  roofMap.wrapT = RepeatWrapping
  const roofs = new MeshStandardMaterial({ map: roofMap, ...roofParams, side: DoubleSide })
  const balconyMat = new MeshStandardMaterial({ color: 0xcfc6b8, roughness: 0.7, metalness: 0.05, side: DoubleSide })
  const stone = new MeshStandardMaterial({ map: stoneTexture(), roughness: 0.8, metalness: 0.02, side: DoubleSide })
  const glass = new MeshStandardMaterial({
    map: wallTexture("#d5dde2", "#1f4d63"),
    roughness: 0.35,
    metalness: 0.08,
    side: DoubleSide,
  })
  const buckets = tints.map(() => new Bucket())
  const balconyBucket = new Bucket()
  const roofBucket = new Bucket()
  const stoneBucket = new Bucket()
  const glassBucket = new Bucket()
  const plaza = world.landmark("bolivar")
  const anchors: FacadeAnchor[] = []

  for (const building of world.buildings) {
    const pts = building.pts
    if (pts.length < 3) continue
    const c = centroid(pts)
    if (inWater(c.x, c.y)) continue
    const near = Math.hypot(c.x - plaza.x, c.y - plaza.y)
    const height = buildingHeight(pts, building.name, near)
    const low = building.name.toLowerCase()
    if (low.includes("catedral") || low.includes("torre")) {
      addWalls(stoneBucket, pts, height)
      addRoof(roofBucket, pts, height)
    } else if (low.includes("santiago")) {
      addWalls(glassBucket, pts, height)
      addRoof(roofBucket, pts, height + 0.4)
    } else if (area(pts) > 420) {
      addLots(pts, near, buckets, roofBucket, balconyBucket)
    } else {
      const bucket = buckets[hash(c.x, c.y) % buckets.length]
      addWalls(bucket, pts, height)
      addRoof(roofBucket, pts, height)
    }
  }

  const pairs: [Bucket, MeshStandardMaterial][] = [
    ...buckets.map((bucket, i) => [bucket, walls[i]] as [Bucket, MeshStandardMaterial]),
    [balconyBucket, balconyMat],
    [roofBucket, roofs],
    [stoneBucket, stone],
    [glassBucket, glass],
  ]
  for (const [bucket, material] of pairs) {
    if (bucket.pos.length === 0) continue
    const mesh = new Mesh(bucket.geometry(), material)
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
  }

  for (const lm of world.landmarks) {
    let host = world.buildings.find((b) => b.name && lm.name && b.name.toLowerCase().includes(lm.name.toLowerCase().slice(0, 6)))
    if (!host || host.pts.length < 3) {
      let bestD = 1e9
      for (const b of world.buildings) {
        if (b.pts.length < 3) continue
        const c = centroid(b.pts)
        const d = Math.hypot(c.x - lm.x, c.y - lm.y)
        if (d < bestD) {
          bestD = d
          host = b
        }
      }
      if (bestD > 70) host = undefined
    }
    const c = host ? centroid(host.pts) : { x: lm.x, y: lm.y }
    const near = Math.hypot(c.x - plaza.x, c.y - plaza.y)
    const height = host ? buildingHeight(host.pts, host.name || lm.name, near) : 8
    const anchor = bestAnchor(lm.id, lm.facade, { x: lm.doorX, y: lm.doorY }, host?.pts ?? [c, c, c], height)
    if (anchor) anchors.push(anchor)
    const sprite = labelSprite(lm.name, lm.id === "santiago")
    sprite.position.set(lm.x, height + 3.2, lm.y)
    sprite.renderOrder = 2
    group.add(sprite)
  }

  const entrada = labelSprite("ENTRADA", false)
  const door = world.landmark("santiago")
  entrada.position.set(door.doorX, 3.4, door.doorY)
  entrada.scale.set(10, 2.6, 1)
  group.add(entrada)

  return { group, anchors, igac: manifest.igac, groundNote: manifest.note ?? "" }
}

export function paintFacade(anchor: FacadeAnchor, image: CanvasImageSource) {
  const c = document.createElement("canvas")
  c.width = 1024
  c.height = 1024
  const ctx = c.getContext("2d")
  if (!ctx) return null
  ctx.fillStyle = "#efe6d4"
  ctx.fillRect(0, 0, 1024, 1024)
  const src = image as CanvasImageSource & { width: number; height: number }
  const sw = src.width || 1024
  const sh = src.height || 1024
  const scale = Math.min(1024 / sw, 1024 / sh)
  const dw = sw * scale
  const dh = sh * scale
  ctx.drawImage(image, (1024 - dw) / 2, (1024 - dh) / 2, dw, dh)
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  const mesh = new Mesh(
    new PlaneGeometry(anchor.width, anchor.height),
    new MeshStandardMaterial({ map: tex, roughness: 0.7, metalness: 0.02, side: DoubleSide }),
  )
  mesh.position.set(anchor.x, anchor.y, anchor.z)
  mesh.rotation.y = anchor.yaw
  mesh.castShadow = true
  mesh.name = `fachada-${anchor.facade}`
  return mesh
}
