import { BoxGeometry, CanvasTexture, Group, Mesh, MeshStandardMaterial, SRGBColorSpace } from "three"

const RW = 32
const RH = 20

export interface Seat {
  x: number
  z: number
  w: number
  d: number
}

export const SEATS: Seat[] = []
for (const z of [8.1, 9.9, 11.7, 13.5, 15.3]) {
  for (let x = 2.1; x < 12.2; x += 1.35) SEATS.push({ x, z, w: 1.05, d: 0.9 })
  for (let x = 19.6; x < 29.8; x += 1.35) SEATS.push({ x, z, w: 1.05, d: 0.9 })
}

export function roomBlocked(x: number, z: number) {
  const door = x > 14 && x < 18 && z > RH - 1.45
  if (door) return false
  if (x < 0.8 || z < 0.8 || x > RW - 0.8 || z > RH - 0.8) return true
  if (x > 9 && x < 23 && z > 1.05 && z < 2.45) return true
  if (z < 6.3 && (x < 6.1 || x > 25.9)) return true
  for (const seat of SEATS) {
    if (x > seat.x && x < seat.x + seat.w && z > seat.z && z < seat.z + seat.d) return true
  }
  return false
}

export function onStage(x: number, z: number) {
  return x > 8 && x < 24 && z > 3.05 && z < 5.8
}

function box(w: number, h: number, d: number, color: number, x: number, y: number, z: number, rough = 0.7) {
  const mesh = new Mesh(new BoxGeometry(w, h, d), new MeshStandardMaterial({ color, roughness: rough, metalness: 0.04 }))
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

function screenTexture() {
  const c = document.createElement("canvas")
  c.width = 1024
  c.height = 512
  const ctx = c.getContext("2d")
  if (!ctx) return new CanvasTexture(c)
  ctx.fillStyle = "#f4f0e6"
  ctx.fillRect(0, 0, 1024, 512)
  ctx.fillStyle = "#c4491d"
  ctx.font = "700 92px Trebuchet MS, Segoe UI, sans-serif"
  ctx.textAlign = "center"
  ctx.fillText("CARTAGO CITY", 512, 210)
  ctx.fillStyle = "#1f4d63"
  ctx.font = "600 48px Trebuchet MS, Segoe UI, sans-serif"
  ctx.fillText("La charla de esta tarde", 512, 300)
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  return tex
}

export function buildRoom() {
  const g = new Group()
  g.name = "auditorio"
  g.add(box(RW, 0.2, RH, 0x6b4226, RW / 2, 0.1, RH / 2, 0.8))
  g.add(box(3.4, 0.04, 12.6, 0x8d2a32, 16, 0.22, 12.3, 0.6))
  g.add(box(19.6, 0.35, 3.5, 0xc4894a, 16, 0.35, 4.35, 0.55))
  g.add(box(5.2, 4.2, 5.4, 0x6e1c28, 3.6, 2.1, 3.7))
  g.add(box(5.2, 4.2, 5.4, 0x6e1c28, RW - 3.6, 2.1, 3.7))
  g.add(box(0.4, 4.5, RH, 0x2a2428, 0.2, 2.25, RH / 2))
  g.add(box(0.4, 4.5, RH, 0x2a2428, RW - 0.2, 2.25, RH / 2))
  g.add(box(RW, 4.5, 0.4, 0x2a2428, RW / 2, 2.25, 0.2))
  g.add(box(RW, 0.28, RH, 0x241c20, RW / 2, 4.7, RH / 2, 0.92))
  const screen = new Mesh(
    new BoxGeometry(13.6, 2.2, 0.12),
    new MeshStandardMaterial({ map: screenTexture(), roughness: 0.4, emissive: 0x222222, emissiveIntensity: 0.4 }),
  )
  screen.position.set(16, 2.4, 1.7)
  g.add(screen)
  const seatMat = new MeshStandardMaterial({ color: 0x9c2f3a, roughness: 0.6 })
  for (const seat of SEATS) {
    const mesh = new Mesh(new BoxGeometry(seat.w, 0.55, seat.d), seatMat)
    mesh.position.set(seat.x + seat.w / 2, 0.5, seat.z + seat.d / 2)
    mesh.castShadow = true
    g.add(mesh)
  }
  const mic = new Mesh(new BoxGeometry(0.08, 1.1, 0.08), new MeshStandardMaterial({ color: 0x241814, metalness: 0.4, roughness: 0.4 }))
  mic.position.set(16, 1.1, 4.3)
  g.add(mic)
  g.visible = false
  return g
}

export const ROOM = { width: RW, depth: RH }
