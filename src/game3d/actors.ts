import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
} from "three"

function mat(color: number, roughness = 0.55, metalness = 0.05) {
  return new MeshStandardMaterial({ color, roughness, metalness })
}

export function makePlayer() {
  const g = new Group()
  const leg = mat(0x243044, 0.75, 0)
  const legL = new Mesh(new BoxGeometry(0.14, 0.55, 0.16), leg)
  legL.position.set(0.1, 0.32, 0)
  const legR = new Mesh(new BoxGeometry(0.14, 0.55, 0.16), leg)
  legR.position.set(-0.1, 0.32, 0)
  const body = new Mesh(new BoxGeometry(0.46, 0.62, 0.28), mat(0xf2c14e, 0.7, 0))
  body.position.y = 1.02
  body.castShadow = true
  const head = new Mesh(new SphereGeometry(0.16, 16, 12), mat(0xf1c7a4, 0.65, 0))
  head.position.set(0.02, 1.55, 0)
  head.castShadow = true
  const hair = new Mesh(new SphereGeometry(0.17, 12, 8), mat(0x3a2418, 0.8, 0))
  hair.scale.set(1, 0.6, 1)
  hair.position.set(0, 1.66, 0)
  g.add(legL, legR, body, head, hair)
  return g
}

/** Dual-sport (estilo trail): ruedas altas, asiento largo, parrilla. */
export function makeMoto(bodyColor: number, accent: number) {
  const g = new Group()
  const rubber = mat(0x1a1a1a, 0.92, 0.02)
  const metal = mat(0x8d9094, 0.35, 0.7)
  const wheelGeo = new CylinderGeometry(0.36, 0.36, 0.16, 18)
  wheelGeo.rotateZ(Math.PI / 2)
  const front = new Mesh(wheelGeo, rubber)
  front.position.set(0.78, 0.36, 0)
  const back = new Mesh(wheelGeo, rubber)
  back.position.set(-0.72, 0.36, 0)
  const fork = new Mesh(new BoxGeometry(0.08, 0.7, 0.08), metal)
  fork.position.set(0.78, 0.72, 0.12)
  const fork2 = fork.clone()
  fork2.position.z = -0.12
  const frame = new Mesh(new BoxGeometry(1.15, 0.12, 0.16), metal)
  frame.position.set(0.05, 0.62, 0)
  frame.rotation.z = -0.18
  const engine = new Mesh(new BoxGeometry(0.42, 0.32, 0.28), mat(0x2a2a2a, 0.5, 0.4))
  engine.position.set(0.05, 0.48, 0)
  const tank = new Mesh(new BoxGeometry(0.48, 0.28, 0.32), mat(bodyColor, 0.35, 0.25))
  tank.position.set(0.22, 0.86, 0)
  const seat = new Mesh(new BoxGeometry(0.7, 0.1, 0.28), mat(0x241814, 0.75, 0))
  seat.position.set(-0.22, 0.84, 0)
  const tail = new Mesh(new BoxGeometry(0.36, 0.16, 0.22), mat(accent, 0.4, 0.2))
  tail.position.set(-0.62, 0.78, 0)
  const bar = new Mesh(new BoxGeometry(0.5, 0.05, 0.05), metal)
  bar.position.set(0.55, 1.05, 0)
  bar.rotation.z = 0.3
  const light = new Mesh(new CylinderGeometry(0.07, 0.08, 0.08, 10), mat(0xf4f7ea, 0.2, 0.1))
  light.rotation.z = Math.PI / 2
  light.position.set(0.95, 0.92, 0)
  const exhaust = new Mesh(new CylinderGeometry(0.04, 0.04, 0.7, 8), metal)
  exhaust.rotation.z = Math.PI / 2
  exhaust.position.set(-0.15, 0.32, 0.18)
  for (const m of [front, back, fork, frame, engine, tank, seat, tail]) m.castShadow = true
  g.add(front, back, fork, fork2, frame, engine, tank, seat, tail, bar, light, exhaust)
  return g
}

export function makeWalker(shirt: number) {
  const g = new Group()
  const skin = mat(0xd7a57a, 0.7, 0)
  const pants = mat(0x2c3a4a, 0.8, 0)
  const cloth = mat(shirt, 0.75, 0)
  const hip = new Group()
  hip.position.y = 0.92
  const torso = new Mesh(new BoxGeometry(0.38, 0.48, 0.2), cloth)
  torso.position.y = 0.28
  torso.castShadow = true
  const head = new Mesh(new SphereGeometry(0.13, 14, 12), skin)
  head.position.y = 0.64
  const hair = new Mesh(new SphereGeometry(0.135, 10, 8), mat(0x2a2118, 0.8, 0))
  hair.scale.y = 0.55
  hair.position.y = 0.72
  const armL = new Group()
  armL.position.set(0.24, 0.42, 0)
  const armMeshL = new Mesh(new BoxGeometry(0.1, 0.46, 0.1), cloth)
  armMeshL.position.y = -0.22
  armL.add(armMeshL)
  const armR = armL.clone()
  armR.position.x = -0.24
  const thighL = new Group()
  thighL.position.set(0.1, 0, 0)
  const thighMeshL = new Mesh(new BoxGeometry(0.12, 0.42, 0.12), pants)
  thighMeshL.position.y = -0.2
  thighL.add(thighMeshL)
  const shinL = new Group()
  shinL.position.y = -0.42
  const shinMesh = new Mesh(new BoxGeometry(0.1, 0.4, 0.1), pants)
  shinMesh.position.y = -0.18
  shinL.add(shinMesh)
  thighL.add(shinL)
  const thighR = thighL.clone()
  thighR.position.x = -0.1
  hip.add(torso, head, hair, armL, armR, thighL, thighR)
  g.add(hip)
  g.userData.walk = { armL, armR, thighL, thighR }
  return g
}

export function stepWalker(g: Group, phase: number) {
  const w = g.userData.walk as { armL: Group; armR: Group; thighL: Group; thighR: Group } | undefined
  if (!w) return
  w.thighL.rotation.x = Math.sin(phase) * 0.65
  w.thighR.rotation.x = Math.sin(phase + Math.PI) * 0.65
  w.armL.rotation.x = Math.sin(phase + Math.PI) * 0.45
  w.armR.rotation.x = Math.sin(phase) * 0.45
}

export function makeCar(color: number) {
  const g = new Group()
  const shell = new Mesh(new BoxGeometry(4.3, 0.7, 1.8), mat(color, 0.4, 0.25))
  shell.position.y = 0.62
  shell.castShadow = true
  const cabin = new Mesh(new BoxGeometry(2.1, 0.62, 1.62), mat(0xd7eef8, 0.15, 0.05))
  cabin.position.set(-0.25, 1.15, 0)
  cabin.castShadow = true
  const wheelGeo = new CylinderGeometry(0.34, 0.34, 0.22, 16)
  wheelGeo.rotateZ(Math.PI / 2)
  const tire = mat(0x1a1a1a, 0.9, 0)
  for (const [x, z] of [
    [1.35, 0.85],
    [1.35, -0.85],
    [-1.35, 0.85],
    [-1.35, -0.85],
  ] as const) {
    const w = new Mesh(wheelGeo, tire)
    w.position.set(x, 0.34, z)
    w.castShadow = true
    g.add(w)
  }
  g.add(shell, cabin)
  return g
}

export function makePed(color: number) {
  const g = new Group()
  const body = new Mesh(new BoxGeometry(0.36, 0.62, 0.22), mat(color, 0.7, 0))
  body.position.y = 0.95
  body.castShadow = true
  const head = new Mesh(new SphereGeometry(0.13, 12, 10), mat(0xf1c7a4, 0.6, 0))
  head.position.y = 1.4
  g.add(body, head)
  return g
}

function foliageCard(tex: CanvasTexture, w: number, h: number) {
  const mesh = new Mesh(
    new PlaneGeometry(w, h),
    new MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.4, roughness: 0.8, side: DoubleSide }),
  )
  mesh.castShadow = true
  return mesh
}

let palmTex: CanvasTexture | null = null
let treeTex: CanvasTexture | null = null

function paintPalm() {
  if (palmTex) return palmTex
  const c = document.createElement("canvas")
  c.width = 256
  c.height = 512
  const ctx = c.getContext("2d")!
  ctx.clearRect(0, 0, 256, 512)
  ctx.strokeStyle = "#6b4a2a"
  ctx.lineWidth = 14
  ctx.lineCap = "round"
  ctx.beginPath()
  ctx.moveTo(128, 500)
  ctx.quadraticCurveTo(118, 280, 128, 150)
  ctx.stroke()
  for (let i = 0; i < 9; i++) {
    const a = -2.4 + (i / 8) * 4.8
    ctx.strokeStyle = i % 2 ? "#2f7a34" : "#3e9a42"
    ctx.lineWidth = 7
    ctx.beginPath()
    ctx.moveTo(128, 150)
    const x = 128 + Math.sin(a) * 110
    const y = 150 - Math.cos(a) * 40 + Math.abs(Math.sin(a)) * 70
    ctx.quadraticCurveTo(128 + Math.sin(a) * 40, 120, x, y)
    ctx.stroke()
  }
  palmTex = new CanvasTexture(c)
  palmTex.colorSpace = SRGBColorSpace
  return palmTex
}

function paintBroadleaf() {
  if (treeTex) return treeTex
  const c = document.createElement("canvas")
  c.width = 256
  c.height = 320
  const ctx = c.getContext("2d")!
  ctx.clearRect(0, 0, 256, 320)
  ctx.fillStyle = "#6a4328"
  ctx.fillRect(118, 170, 20, 140)
  const blobs: [number, number, number, string][] = [
    [128, 120, 78, "#2d6a34"],
    [90, 140, 52, "#3c8a40"],
    [168, 136, 56, "#245c2e"],
    [128, 78, 48, "#4ea04c"],
    [70, 100, 30, "#1f4e28"],
    [180, 96, 34, "#347a38"],
  ]
  for (const [x, y, r, color] of blobs) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.ellipse(x, y, r, r * 0.82, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  treeTex = new CanvasTexture(c)
  treeTex.colorSpace = SRGBColorSpace
  return treeTex
}

export function makePalm() {
  const g = new Group()
  const a = foliageCard(paintPalm(), 4.2, 8.4)
  a.position.y = 4.2
  const b = a.clone()
  b.rotation.y = Math.PI / 2
  g.add(a, b)
  return g
}

export function makeBench() {
  const g = new Group()
  const wood = mat(0x8a5a32, 0.7, 0.05)
  const iron = mat(0x3a3a3a, 0.45, 0.4)
  const seat = new Mesh(new BoxGeometry(1.6, 0.08, 0.45), wood)
  seat.position.y = 0.48
  const back = new Mesh(new BoxGeometry(1.6, 0.4, 0.08), wood)
  back.position.set(0, 0.74, -0.2)
  const leg = new Mesh(new BoxGeometry(0.08, 0.48, 0.4), iron)
  const l1 = leg.clone()
  l1.position.set(-0.68, 0.24, 0)
  const l2 = leg.clone()
  l2.position.set(0.68, 0.24, 0)
  g.add(seat, back, l1, l2)
  return g
}

export function makeMonument() {
  const g = new Group()
  const stone = mat(0xb7aea0, 0.85, 0.02)
  const base = new Mesh(new BoxGeometry(2.4, 0.4, 2.4), stone)
  base.position.y = 0.2
  const plinth = new Mesh(new BoxGeometry(1.15, 1.35, 1.15), stone)
  plinth.position.y = 1.05
  const bronze = mat(0x8a6232, 0.45, 0.35)
  const body = new Mesh(new CylinderGeometry(0.28, 0.34, 1.5, 12), bronze)
  body.position.y = 2.45
  const head = new Mesh(new SphereGeometry(0.22, 12, 10), bronze)
  head.position.y = 3.35
  const arm = new Mesh(new BoxGeometry(0.12, 0.7, 0.12), bronze)
  arm.position.set(0.28, 2.9, 0)
  arm.rotation.z = -0.4
  for (const m of [base, plinth, body, head]) m.castShadow = true
  g.add(base, plinth, body, head, arm)
  return g
}

export function makePole() {
  const g = new Group()
  const wood = mat(0x6d533c, 0.85, 0)
  const pole = new Mesh(new CylinderGeometry(0.09, 0.12, 8.2, 7), wood)
  pole.position.y = 4.1
  pole.castShadow = true
  const arm = new Mesh(new BoxGeometry(1.8, 0.08, 0.1), wood)
  arm.position.set(0.4, 7.7, 0)
  const cup = new Mesh(new CylinderGeometry(0.12, 0.16, 0.25, 8), mat(0xded8cc, 0.6, 0.1))
  cup.position.y = 8.2
  g.add(pole, arm, cup)
  return g
}

export function makeCable(ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax
  const dz = bz - az
  const len = Math.hypot(dx, dz)
  const mesh = new Mesh(new CylinderGeometry(0.025, 0.025, len, 4), mat(0x1c1c1c, 0.6, 0.2))
  mesh.position.set((ax + bx) / 2, 7.15, (az + bz) / 2)
  mesh.rotation.order = "YXZ"
  mesh.rotation.y = Math.atan2(dx, dz)
  mesh.rotation.x = Math.PI / 2
  return mesh
}

export function makeSign(label: string) {
  const c = document.createElement("canvas")
  c.width = 256
  c.height = 96
  const ctx = c.getContext("2d")!
  ctx.fillStyle = "#f4efe4"
  ctx.fillRect(0, 0, 256, 96)
  ctx.fillStyle = "#8d1d2c"
  ctx.fillRect(0, 0, 256, 10)
  ctx.fillStyle = "#1c2430"
  ctx.font = "700 42px sans-serif"
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillText(label, 128, 52)
  const map = new CanvasTexture(c)
  map.colorSpace = SRGBColorSpace
  const board = new Mesh(new BoxGeometry(2.1, 0.7, 0.06), new MeshStandardMaterial({ map, roughness: 0.6 }))
  board.position.y = 3.15
  board.castShadow = true
  const g = new Group()
  g.add(board)
  return g
}

export function makeLamp() {
  const g = new Group()
  const pole = new Mesh(new CylinderGeometry(0.08, 0.1, 5.2, 8), mat(0x2c3136, 0.45, 0.4))
  pole.position.y = 2.6
  pole.castShadow = true
  const arm = new Mesh(new BoxGeometry(1.1, 0.08, 0.08), mat(0x2c3136, 0.45, 0.4))
  arm.position.set(0.45, 5.15, 0)
  const bulbMat = new MeshStandardMaterial({
    color: 0xfff1c9,
    emissive: 0xfff1c9,
    emissiveIntensity: 0.15,
    roughness: 0.4,
  })
  const bulb = new Mesh(new SphereGeometry(0.16, 10, 8), bulbMat)
  bulb.position.set(0.95, 5.0, 0)
  bulb.name = "bombillo"
  g.add(pole, arm, bulb)
  return g
}

export function makeTree() {
  const g = new Group()
  const a = foliageCard(paintBroadleaf(), 4.6, 5.8)
  a.position.y = 2.9
  const b = a.clone()
  b.rotation.y = Math.PI / 2
  g.add(a, b)
  return g
}
