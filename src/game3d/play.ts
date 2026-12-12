import {
  ACESFilmicToneMapping,
  AmbientLight,
  Clock,
  Color,
  DirectionalLight,
  DoubleSide,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  EquirectangularReflectionMapping,
  Scene,
  Texture,
  SRGBColorSpace,
  PMREMGenerator,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three"
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js"
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js"
import { SSAOPass } from "three/examples/jsm/postprocessing/SSAOPass.js"
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js"
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js"
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js"
import { audio } from "../game/audio"
import { BRAKE, CAR_ACCEL, CAR_MAX, MOTO_ACCEL, MOTO_MAX, WALK_SPEED } from "../game/const"
import { clamp } from "../game/format"
import { readAxes, takeAction, takeHorn } from "../game/input"
import { missions } from "../game/missions"
import { session, toast } from "../game/session"
import { world } from "../game/world"
import { makeBench, makeCable, makeLamp, makeMonument, makeMoto, makePalm, makePole, makeSign, makeTree, makeWalker, stepWalker } from "./actors"
import { buildCityVisuals, type FacadeAnchor } from "./citymesh"
import { cloneModel, loadKit, type Kit } from "./models"
import { buildRoom, onStage, roomBlocked } from "./room"
import { prepareSplatHooks } from "./splats"
import { applyFacadeTexture, bindFacades, listFacadeIds, setDefaultFacade } from "./facades"
import { streetViewHoldsWorld, tickStreetView } from "../streetview/runtime"

export const look = {
  night: false,
  alto: true,
}

interface Rider {
  mesh: Group
  kind: "moto" | "car"
  x: number
  z: number
  angle: number
  radius: number
  parked: boolean
}

interface Mover {
  mesh: Group
  kind: "moto" | "car" | "ped"
  x: number
  z: number
  angle: number
  speed: number
  road: number
  along: number
  dir: 1 | -1
  side: number
  radius: number
}

let renderer: WebGLRenderer
let scene: Scene
let camera: PerspectiveCamera
let sun: DirectionalLight
let hemi: HemisphereLight
let ambient: AmbientLight
let player: Group
let px = 0
let pz = 0
let angle = -Math.PI / 2
let speed = 0
let riding: Rider | null = null
let parked: Rider[] = []
let traffic: Mover[] = []
let peds: Mover[] = []
let cops: Mover[] = []
let room: Group
let city: Group
let ring: Mesh
let kit: Kit | null = null
let daySky: Texture | null = null
let composer: EffectComposer | null = null
let bloomPass: UnrealBloomPass | null = null
let calm = 0
let catchTime = 0
let inside = false
let celebrated = false
let started = false
const clock = new Clock()
const camPos = new Vector3()

function blocked(x: number, z: number) {
  return inside ? roomBlocked(x, z) : world.blocked(x, z)
}

function slide(x: number, z: number, dx: number, dz: number, radius: number) {
  if (!circleBlocked(x + dx, z + dz, radius)) return { x: x + dx, z: z + dz, hit: false }
  if (!circleBlocked(x + dx, z, radius)) return { x: x + dx, z, hit: true }
  if (!circleBlocked(x, z + dz, radius)) return { x, z: z + dz, hit: true }
  return { x, z, hit: true }
}

function circleBlocked(x: number, z: number, radius: number) {
  if (blocked(x, z)) return true
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    if (blocked(x + Math.cos(a) * radius, z + Math.sin(a) * radius)) return true
  }
  return false
}

function findOpen(x: number, z: number, radius: number) {
  if (!circleBlocked(x, z, radius)) return { x, z }
  for (let r = 1; r <= 16; r++) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      const px2 = x + Math.cos(a) * r
      const pz2 = z + Math.sin(a) * r
      if (!circleBlocked(px2, pz2, radius)) return { x: px2, z: pz2 }
    }
  }
  return { x, z }
}

function place(mesh: Group, x: number, y: number, z: number, yaw: number) {
  mesh.position.set(x, y, z)
  mesh.rotation.y = -yaw
}

export async function boot3d(canvasParent: HTMLElement) {
  look.alto = window.innerWidth >= 900 && !window.matchMedia("(pointer: coarse)").matches
  renderer = new WebGLRenderer({ antialias: look.alto, powerPreference: "high-performance" })
  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, look.alto ? 1.75 : 1))
  renderer.setSize(window.innerWidth, window.innerHeight)
  canvasParent.appendChild(renderer.domElement)

  scene = new Scene()
  scene.background = new Color(0xb7d4ea)
  scene.fog = new Fog(0xb7d4ea, 90, look.alto ? 520 : 280)
  camera = new PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.15, 2500)

  hemi = new HemisphereLight(0xc5e4f7, 0x8a7048, 0.72)
  ambient = new AmbientLight(0xfff4e0, 0.18)
  sun = new DirectionalLight(0xfff1d6, 1.45)
  sun.position.set(80, 140, 40)
  sun.castShadow = true
  const size = look.alto ? 2048 : 1024
  sun.shadow.mapSize.set(size, size)
  sun.shadow.camera.near = 1
  sun.shadow.camera.far = 220
  sun.shadow.camera.left = -70
  sun.shadow.camera.right = 70
  sun.shadow.camera.top = 70
  sun.shadow.camera.bottom = -70
  sun.shadow.bias = -0.0004
  sun.shadow.radius = look.alto ? 3 : 1
  scene.add(hemi, ambient, sun, sun.target)
  await setupIbl()

  const built = await buildCityVisuals()
  city = built.group
  scene.add(city)
  await prepareSplatHooks(scene, world.landmarks)
  bindFacades(city, built.anchors)
  void loadFacadePhotos(built.anchors)

  kit = await loadKit()
  const start = world.landmark("bolivar")
  px = start.doorX
  pz = start.doorY
  player = makeWalker(0xf2c14e)
  scene.add(player)

  parked = world.parking.map((spot, i) => {
    const mesh = spot.kind === "moto" ? makeMoto(0xc4491d, 0x2a2a2a) : vehicleMesh(i % 5 === 0 ? "taxi" : "car", 0x2c6cb0)
    place(mesh, spot.x, 0, spot.y, spot.angle)
    scene.add(mesh)
    return { mesh, kind: spot.kind, x: spot.x, z: spot.y, angle: spot.angle, radius: spot.kind === "moto" ? 1.05 : 1.55, parked: true }
  })

  spawnCrowd()
  spawnProps()
  dressPlaza()
  spawnPoles()
  spawnSigns()
  if (look.alto) buildComposer()

  ring = new Mesh(
    new PlaneGeometry(1, 1),
    new MeshStandardMaterial({ color: 0xf2c14e, emissive: 0xf2c14e, emissiveIntensity: 0.4, transparent: true, opacity: 0.55, roughness: 0.4 }),
  )
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.15
  scene.add(ring)

  if (world.checkpoint) {
    const bar = new Mesh(
      new PlaneGeometry(16, 0.8),
      new MeshStandardMaterial({ color: 0xf0a202, emissive: 0xf0a202, emissiveIntensity: 0.2, side: DoubleSide }),
    )
    bar.position.set(world.checkpoint.x, 1.4, world.checkpoint.y)
    bar.rotation.y = -world.checkpoint.angle + Math.PI / 2
    scene.add(bar)
  }

  room = buildRoom()
  scene.add(room)

  const credit = document.getElementById("credit")
  if (credit) {
    credit.textContent = built.igac
      ? "Ortofoto © IGAC (CC BY 4.0) · Mapa © OpenStreetMap (ODbL)"
      : "Calles © OpenStreetMap (ODbL). Texturas y farol: Poly Haven (CC0). Carros: Kenney (CC0)."
  }

  applyLook()
  window.addEventListener("resize", resize)
  document.getElementById("day")?.addEventListener("click", () => {
    look.night = !look.night
    applyLook()
  })
  document.getElementById("quality")?.addEventListener("click", () => {
    look.alto = !look.alto
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, look.alto ? 1.75 : 1))
    sun.shadow.mapSize.set(look.alto ? 2048 : 1024, look.alto ? 2048 : 1024)
    if (look.alto && !composer) buildComposer()
    applyLook()
  })

  if (new URLSearchParams(location.search).has("dev")) {
    const hook = window as unknown as { __cartago?: unknown }
    hook.__cartago = {
      applyFacadeTexture, listFacadeIds,
      facadeCount: (id: string) => city.children.filter(m => m.name === "fachada-" + id).length,
      teleport: (x: number, z: number) => {
        px = x
        pz = z
        speed = 0
        snapCam()
      },
      state: () => ({ ...session, x: px, y: pz }),
      vehicles: () => parked.map((v) => ({ x: v.x, y: v.z, kind: v.kind })),
    }
  }

  camPos.set(px - Math.cos(angle) * 9, 4.4, pz - Math.sin(angle) * 9)
  renderer.setAnimationLoop(frame)
}

export function begin(mode: "story" | "free") {
  const start = world.landmark("bolivar")
  px = start.doorX
  pz = start.doorY
  angle = -Math.PI / 2
  speed = 0
  if (riding) dismount()
  inside = false
  celebrated = false
  city.visible = true
  room.visible = false
  player.visible = true
  started = true
  if (mode === "free") missions.startFree()
  else missions.startStory()
}

function resize() {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
  composer?.setSize(window.innerWidth, window.innerHeight)
}

function applyLook() {
  const q = document.getElementById("quality")
  const d = document.getElementById("day")
  if (q) q.textContent = look.alto ? "Calidad alta" : "Calidad baja"
  if (d) d.textContent = look.night ? "Día" : "Noche"
  if (look.night) {
    hemi.color.set(0x223044)
    hemi.groundColor.set(0x1a140e)
    hemi.intensity = 0.35
    ambient.intensity = 0.05
    sun.intensity = 0.12
    sun.color.set(0x9bb7d4)
    scene.background = new Color(0x141820)
    scene.environmentIntensity = 0.2
    scene.fog = new Fog(0x141820, 40, look.alto ? 280 : 160)
    renderer.toneMappingExposure = 0.72
    if (bloomPass) bloomPass.strength = look.alto ? 0.42 : 0
  } else {
    hemi.color.set(0xc5e4f7)
    hemi.groundColor.set(0x8a7048)
    hemi.intensity = 0.72
    ambient.intensity = 0.18
    sun.intensity = 1.45
    sun.color.set(0xfff1d6)
    if (daySky) scene.background = daySky
    scene.environmentIntensity = 0.85
    scene.fog = new Fog(0xc5dff2, look.alto ? 160 : 80, look.alto ? 900 : 340)
    renderer.toneMappingExposure = 1.15
    scene.backgroundBlurriness = 0
    if (bloomPass) bloomPass.strength = 0
  }
  scene.traverse((obj) => {
    if (obj.name === "bombillo" && obj instanceof Mesh && obj.material instanceof MeshStandardMaterial) {
      obj.material.emissiveIntensity = look.night ? 2.4 : 0.12
    }
  })
}

function frame() {
  const dt = Math.min(0.05, clock.getDelta())
  audio.tickMusic(dt)
  tickStreetView({ x: px, z: pz, playing: started && !inside, blocked: session.paused || session.modal !== null })
  if (streetViewHoldsWorld()) return
  if (started && session.ensureRide) {
    session.ensureRide = false
    offerMoto()
  }
  if (started && !session.paused) {
    const action = takeAction()
    const horn = takeHorn()
    if (inside) moveInside(dt, action)
    else {
      moveCity(dt)
      const used = action && missions.tryAction()
      if (action && !used) useAction()
      if (horn) audio.horn()
      missions.tick(dt)
    }
  } else {
    takeAction()
    takeHorn()
  }
  publish()
  updateCamera(dt)
  if (look.alto && composer) composer.render()
  else renderer.render(scene, camera)
}

function publish() {
  if (!inside) {
    session.px = px
    session.py = pz
  }
  session.angle = angle
  session.speed = Math.abs(speed)
  session.riding = !!riding
  session.vehicleKind = riding?.kind ?? ""
  session.kmh = riding ? Math.round(Math.abs(speed) * 3.6) : 0
  place(player, px, 0, pz, angle)
  player.visible = !riding || inside
  stepWalker(player, !riding && Math.abs(speed) > 0.2 ? performance.now() / 160 : 0)
  if (riding && !inside) {
    riding.x = px
    riding.z = pz
    riding.angle = angle
    place(riding.mesh, px, 0, pz, angle)
  }
  const t = session.target
  ring.visible = !!t && !inside && !session.paused
  if (t && ring.visible) {
    const pulse = 1 + 0.08 * Math.sin(performance.now() / 180)
    ring.position.set(t.x, 0.2, t.y)
    ring.scale.set(t.r * 2 * pulse, t.r * 2 * pulse, 1)
  }
  refreshPrompt()
}

function moveCity(dt: number) {
  const axes = readAxes()
  const radius = riding ? riding.radius : 0.45
  if (!riding) {
    const len = Math.hypot(axes.x, axes.y) || 1
    const nx = axes.x === 0 && axes.y === 0 ? 0 : axes.x / len
    const nz = axes.x === 0 && axes.y === 0 ? 0 : -axes.y / len
    speed = axes.x === 0 && axes.y === 0 ? 0 : WALK_SPEED
    if (speed > 0) angle = Math.atan2(nz, nx)
    const next = slide(px, pz, nx * speed * dt, nz * speed * dt, radius)
    px = next.x
    pz = next.z
  } else {
    const max = riding.kind === "moto" ? MOTO_MAX : CAR_MAX
    const accel = riding.kind === "moto" ? MOTO_ACCEL : CAR_ACCEL
    if (axes.y > 0) speed += accel * axes.y * dt
    else if (axes.y < 0) speed += BRAKE * axes.y * dt
    else speed *= Math.max(0, 1 - 1.4 * dt)
    speed = clamp(speed, -5.5, max)
    const turn = (riding.kind === "moto" ? 2.5 : 1.75) * clamp(Math.abs(speed) / 7, 0.35, 1)
    if (Math.abs(speed) > 0.4) angle += axes.x * turn * dt * (speed >= 0 ? 1 : -1)
    const next = slide(px, pz, Math.cos(angle) * speed * dt, Math.sin(angle) * speed * dt, radius)
    if (next.hit) speed *= 0.35
    px = next.x
    pz = next.z
    bumpPeds()
  }
  moveTraffic(dt)
  movePeds(dt)
  moveCops(dt)
  moveRival()
}

function moveInside(dt: number, action: boolean) {
  const axes = readAxes()
  const len = Math.hypot(axes.x, axes.y)
  if (len > 0.05) {
    const nx = axes.x / len
    const nz = -axes.y / len
    angle = Math.atan2(nz, nx)
    const next = slide(px, pz, nx * WALK_SPEED * dt, nz * WALK_SPEED * dt, 0.38)
    px = next.x
    pz = next.z
  }
  missions.tickTimer(dt)
  if (onStage(px, pz) && !celebrated && (session.phase === "inside" || session.phase === "free")) {
    celebrated = true
    missions.reachStage()
  }
  const nearDoor = Math.hypot(px - 16, pz - 18.6) < 1.7
  session.actionLabel = "Salir"
  session.actionReady = nearDoor
  session.hint = nearDoor ? "E para salir a la calle" : "Siga la alfombra roja hasta la tarima"
  if (action && nearDoor) leaveRoom()
  if (session.wantExit) {
    session.wantExit = false
    leaveRoom()
  }
}

function useAction() {
  const door = world.landmark("santiago")
  const atDoor = Math.hypot(px - door.doorX, pz - door.doorY) < 10
  if (riding) {
    if (Math.abs(speed) > 3.2) {
      toast(atDoor ? "Bájese para entrar al centro comercial." : "Frene para bajarse.")
      return
    }
    dismount()
    return
  }
  if (atDoor) {
    enterRoom()
    if (session.phase === "goto") {
      session.phase = "inside"
      session.objective = "Siga la alfombra hasta la tarima"
      session.target = null
    }
    return
  }
  const near = nearestParked(3.2)
  if (near) mount(near)
  else toast("No hay nada a la mano. Acérquese a una moto o a una puerta.")
}

function mount(v: Rider) {
  riding = v
  px = v.x
  pz = v.z
  angle = v.angle
  speed = 0
  v.mesh.visible = true
  snapCam()
  toast(v.kind === "moto" ? "Se montó en la moto." : "Se subió al carro.")
}

function dismount() {
  if (!riding) return
  const v = riding
  const side = angle + Math.PI / 2
  let spot = findOpen(px + Math.cos(side) * 1.8, pz + Math.sin(side) * 1.8, 0.45)
  if (world.blocked(spot.x, spot.z)) spot = findOpen(px - Math.cos(side) * 1.8, pz - Math.sin(side) * 1.8, 0.45)
  v.x = px
  v.z = pz
  v.angle = angle
  place(v.mesh, v.x, 0, v.z, v.angle)
  riding = null
  px = spot.x
  pz = spot.z
  speed = 0
}

function enterRoom() {
  inside = true
  session.inside = true
  celebrated = false
  city.visible = false
  room.visible = true
  scene.fog = null
  for (const v of parked) v.mesh.visible = false
  for (const t of traffic) t.mesh.visible = false
  for (const p of peds) p.mesh.visible = false
  px = 16
  pz = 18.3
  angle = -Math.PI / 2
  speed = 0
  session.place = "Auditorio del Santiago Plaza"
  snapCam()
  const door = world.landmark("santiago")
  session.px = door.doorX
  session.py = door.doorY
}

function leaveRoom() {
  const door = world.landmark("santiago")
  if (session.phase === "inside") {
    session.phase = "goto"
    session.target = { x: door.doorX, y: door.doorY, r: 10 }
    session.objective = "La entrada del Santiago Plaza sigue abierta"
  }
  inside = false
  session.inside = false
  city.visible = true
  room.visible = false
  applyLook()
  for (const v of parked) v.mesh.visible = true
  for (const t of traffic) t.mesh.visible = true
  for (const p of peds) p.mesh.visible = true
  px = door.doorX
  pz = door.doorY
  speed = 0
  session.place = "Cartago, Valle del Cauca"
  snapCam()
}

function snapCam() {
  const back = inside ? 4.6 : riding ? (riding.kind === "moto" ? 6.2 : 7.2) : 5.4
  const up = inside ? 2.3 : riding ? 2.15 : 2.05
  camPos.set(px - Math.cos(angle) * back, up, pz - Math.sin(angle) * back)
  camera.position.copy(camPos)
  const lookY = inside ? 1.5 : riding ? 0.95 : 2.2
  camera.lookAt(px + Math.cos(angle) * 3, lookY, pz + Math.sin(angle) * 3)
}

function nearestParked(max: number) {
  let best: Rider | null = null
  let bestD = max
  for (const v of parked) {
    if (v === riding) continue
    const d = Math.hypot(v.x - px, v.z - pz)
    if (d < bestD) {
      best = v
      bestD = d
    }
  }
  return best
}

function offerMoto() {
  if (riding) return
  let best: Rider | null = null
  let bestD = Infinity
  for (const v of parked) {
    if (v.kind !== "moto") continue
    const d = Math.hypot(v.x - px, v.z - pz)
    if (d < bestD) {
      best = v
      bestD = d
    }
  }
  if (!best || bestD < 26) return
  const spot = findOpen(px + 7, pz + 2, 1.1)
  best.x = spot.x
  best.z = spot.z
  best.angle = angle
  place(best.mesh, best.x, 0, best.z, best.angle)
  toast("Le dejaron una moto a la mano, por si la caminata se alarga.")
}

function vehicleMesh(kind: "car" | "taxi" | "bus" | "police", color: number) {
  const template = kit && (kind === "taxi" ? kit.taxi : kind === "bus" ? kit.bus : kind === "police" ? kit.police : kit.car)
  if (!template) {
    const box = makeMoto(color, 0x222222)
    box.scale.set(1.6, 0.7, 1.1)
    return box
  }
  return cloneModel(template)
}

async function setupIbl() {
  try {
    const hdr = await new RGBELoader().loadAsync(`${import.meta.env.BASE_URL}textures/hdri/kloofendal_43d_clear_puresky_1k.hdr`)
    hdr.mapping = EquirectangularReflectionMapping
    const pmrem = new PMREMGenerator(renderer)
    pmrem.compileEquirectangularShader()
    scene.environment = pmrem.fromEquirectangular(hdr).texture
    daySky = hdr
    scene.background = hdr
    scene.environmentIntensity = 0.85
    pmrem.dispose()
  } catch (err) {
    console.warn("HDRI no disponible", err)
  }
}

function buildComposer() {
  composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))
  const ssao = new SSAOPass(scene, camera, window.innerWidth, window.innerHeight)
  ssao.kernelRadius = 4
  ssao.minDistance = 0.002
  ssao.maxDistance = 0.025
  composer.addPass(ssao)
  bloomPass = new UnrealBloomPass(new Vector2(window.innerWidth, window.innerHeight), 0, 0.35, 0.86)
  composer.addPass(bloomPass)
  composer.addPass(new OutputPass())
}

function dressPlaza() {
  const plaza = world.landmark("bolivar")
  const monument = makeMonument()
  monument.position.set(plaza.x, 0, plaza.y)
  scene.add(monument)
  const palms = look.alto ? 10 : 6
  for (let i = 0; i < palms; i++) {
    const a = (i / palms) * Math.PI * 2
    const palm = makePalm()
    palm.position.set(plaza.x + Math.cos(a) * 16, 0, plaza.y + Math.sin(a) * 16)
    scene.add(palm)
    if (i % 2 === 0) {
      const tree = makeTree()
      tree.position.set(plaza.x + Math.cos(a + 0.3) * 22, 0, plaza.y + Math.sin(a + 0.3) * 22)
      tree.scale.setScalar(1.15)
      scene.add(tree)
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4
    const bench = makeBench()
    bench.position.set(plaza.x + Math.cos(a) * 8.5, 0, plaza.y + Math.sin(a) * 8.5)
    bench.lookAt(plaza.x, 0, plaza.y)
    scene.add(bench)
    if (kit && i % 2 === 0) {
      const lamp = cloneModel(kit.lamp)
      lamp.position.set(plaza.x + Math.cos(a) * 20, 0, plaza.y + Math.sin(a) * 20)
      scene.add(lamp)
    }
  }
}

function spawnPoles() {
  const limit = look.alto ? 28 : 8
  let n = 0
  const plaza = world.landmark("bolivar")
  for (const road of world.roads) {
    if (n >= limit) break
    if (road.kind === "path" || road.kind === "footway" || road.kind === "service") continue
    let prev: { x: number; z: number } | null = null
    for (let d = 18; d < road.len; d += look.alto ? 42 : 70) {
      const p = world.sampleRoad(road, d)
      if (Math.hypot(p.x - plaza.x, p.y - plaza.y) > (look.alto ? 420 : 180)) continue
      const ox = Math.cos(p.angle + Math.PI / 2) * (road.width * 0.5 + 2.4)
      const oz = Math.sin(p.angle + Math.PI / 2) * (road.width * 0.5 + 2.4)
      const x = p.x + ox
      const z = p.y + oz
      if (world.blocked(x, z)) continue
      const pole = makePole()
      pole.position.set(x, 0, z)
      pole.rotation.y = -p.angle
      scene.add(pole)
      if (look.alto && prev && Math.hypot(prev.x - x, prev.z - z) < 55) scene.add(makeCable(prev.x, prev.z, x, z))
      prev = { x, z }
      n++
      if (n >= limit) break
    }
  }
}

function spawnSigns() {
  const labels = ["Café", "Pan", "Droguería", "Miscelánea", "Arepas", "Célulares", "Barbería"]
  const plaza = world.landmark("bolivar")
  let n = 0
  const limit = look.alto ? 22 : 8
  for (const road of world.roads) {
    if (n >= limit) break
    if (road.kind !== "secondary" && road.kind !== "tertiary" && road.kind !== "residential") continue
    for (let d = 12; d < road.len && n < limit; d += 36) {
      const p = world.sampleRoad(road, d)
      if (Math.hypot(p.x - plaza.x, p.y - plaza.y) > 260) continue
      const ox = Math.cos(p.angle + Math.PI / 2) * (road.width * 0.5 + 1.2)
      const oz = Math.sin(p.angle + Math.PI / 2) * (road.width * 0.5 + 1.2)
      const sign = makeSign(labels[n % labels.length])
      sign.position.set(p.x + ox, 0, p.y + oz)
      sign.rotation.y = -p.angle + Math.PI / 2
      scene.add(sign)
      n++
    }
  }
}

function spawnCrowd() {
  const colors = [0xb9c0b4, 0xc9a36a, 0x8d99ae, 0xd7c4a8, 0x6d6875, 0x2f6b45, 0xc4491d]
  const nTraffic = look.alto ? 12 : 6
  const nPeds = look.alto ? 16 : 8
  for (let i = 0; i < nTraffic; i++) {
    const spot = world.roadSpot(px, pz, 40, 180)
    if (!spot) continue
    const kind = i % 4 === 0 ? "moto" : "car"
    const mesh =
      kind === "moto"
        ? makeMoto(colors[i % colors.length], 0x333333)
        : vehicleMesh(i % 5 === 0 ? "bus" : i % 3 === 0 ? "taxi" : "car", colors[i % colors.length])
    place(mesh, spot.x, 0, spot.y, spot.angle)
    scene.add(mesh)
    traffic.push({
      mesh,
      kind,
      x: spot.x,
      z: spot.y,
      angle: spot.angle,
      speed: kind === "moto" ? 10 : 7.5,
      road: spot.road,
      along: spot.along,
      dir: 1,
      side: 0,
      radius: kind === "moto" ? 1 : 1.5,
    })
  }
  for (let i = 0; i < nPeds; i++) {
    const spot = world.roadSpot(px, pz, 15, 120)
    if (!spot) continue
    const mesh = makeWalker(colors[i % colors.length])
    place(mesh, spot.x, 0, spot.y, spot.angle)
    scene.add(mesh)
    peds.push({
      mesh,
      kind: "ped",
      x: spot.x,
      z: spot.y,
      angle: spot.angle,
      speed: 1.25,
      road: spot.road,
      along: spot.along,
      dir: i % 2 === 0 ? 1 : -1,
      side: i % 2 === 0 ? 3.2 : -3.2,
      radius: 0.4,
    })
  }
  for (let i = 0; i < 2; i++) {
    const mesh = makeMoto(0xf4f7f2, 0x1f8a4c)
    mesh.visible = false
    scene.add(mesh)
    cops.push({
      mesh,
      kind: "moto",
      x: 0,
      z: 0,
      angle: 0,
      speed: 0,
      road: 0,
      along: 0,
      dir: 1,
      side: 0,
      radius: 1,
    })
  }
}

function spawnProps() {
  const treeCount = look.alto ? 90 : 36
  let placed = 0
  for (const park of world.parks) {
    if (placed >= treeCount) break
    if (park.pts.length < 3) continue
    const spanX = park.maxX - park.minX
    const spanY = park.maxY - park.minY
    if (spanX * spanY < 400 || spanX * spanY > 200000) continue
    const n = Math.min(8, Math.max(2, Math.round((spanX * spanY) / 2500)))
    for (let i = 0; i < n && placed < treeCount; i++) {
      const x = park.minX + Math.random() * spanX
      const z = park.minY + Math.random() * spanY
      if (!pointInside(park.pts, x, z) || world.blocked(x, z)) continue
      const tree = makeTree()
      tree.position.set(x, 0, z)
      tree.rotation.y = Math.random() * Math.PI
      const s = 0.8 + Math.random() * 0.7
      tree.scale.setScalar(s)
      scene.add(tree)
      placed++
    }
  }
  const lampEvery = look.alto ? 48 : 90
  let lampsN = 0
  for (const road of world.roads) {
    if (lampsN > (look.alto ? 80 : 24)) break
    if (road.kind !== "secondary" && road.kind !== "trunk" && road.kind !== "primary" && road.kind !== "tertiary") continue
    for (let d = 10; d < road.len; d += lampEvery) {
      const p = world.sampleRoad(road, d)
      const ox = Math.cos(p.angle + Math.PI / 2) * (road.width * 0.5 + 1.6)
      const oz = Math.sin(p.angle + Math.PI / 2) * (road.width * 0.5 + 1.6)
      const x = p.x + ox
      const z = p.y + oz
      if (world.blocked(x, z)) continue
      const lamp = kit ? cloneModel(kit.lamp) : makeLamp()
      lamp.position.set(x, 0, z)
      lamp.rotation.y = -p.angle
      scene.add(lamp)
      lampsN++
    }
  }
}

function pointInside(pts: { x: number; y: number }[], x: number, z: number) {
  let insidePoly = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const yi = pts[i].y
    const yj = pts[j].y
    const xi = pts[i].x
    const xj = pts[j].x
    if (yi > z !== yj > z && x < ((xj - xi) * (z - yi)) / (yj - yi + 1e-9) + xi) insidePoly = !insidePoly
  }
  return insidePoly
}

function moveTraffic(dt: number) {
  for (const t of traffic) {
    const road = world.roads[t.road]
    if (!road) continue
    const goal = t.kind === "moto" ? 11 : 8
    t.speed += (goal - t.speed) * Math.min(1, dt * 2)
    t.along += t.speed * t.dir * dt
    if (t.along > road.len - 2) {
      t.along = road.len - 2
      t.dir = -1
    }
    if (t.along < 2) {
      t.along = 2
      t.dir = 1
    }
    const p = world.sampleRoad(road, t.along)
    t.x = p.x
    t.z = p.y
    t.angle = p.angle + (t.dir === 1 ? 0 : Math.PI)
    place(t.mesh, t.x, 0, t.z, t.angle)
    if (Math.hypot(t.x - px, t.z - pz) > 220) {
      const spot = world.roadSpot(px, pz, 60, 160)
      if (spot) {
        t.road = spot.road
        t.along = spot.along
        t.x = spot.x
        t.z = spot.y
      }
    }
  }
}

function movePeds(dt: number) {
  for (const ped of peds) {
    const road = world.roads[ped.road]
    if (!road) continue
    ped.along += 1.25 * ped.dir * dt
    if (ped.along > road.len - 2) {
      ped.along = road.len - 2
      ped.dir = -1
    }
    if (ped.along < 2) {
      ped.along = 2
      ped.dir = 1
    }
    const p = world.sampleRoad(road, ped.along)
    const ox = Math.cos(p.angle + Math.PI / 2) * ped.side
    const oz = Math.sin(p.angle + Math.PI / 2) * ped.side
    ped.x = p.x + ox
    ped.z = p.y + oz
    ped.angle = p.angle + (ped.dir === 1 ? 0 : Math.PI)
    place(ped.mesh, ped.x, 0, ped.z, ped.angle)
    stepWalker(ped.mesh, performance.now() / 180 + ped.along)
  }
}

let lastBump = 0
function bumpPeds() {
  if (!riding || Math.abs(speed) < 7) return
  if (performance.now() - lastBump < 2500) return
  for (const ped of peds) {
    if (Math.hypot(ped.x - px, ped.z - pz) > riding.radius + 0.7) continue
    lastBump = performance.now()
    session.stars = Math.min(3, session.stars + 1)
    toast("¡Uy, la moto!")
    ped.x += 2
    return
  }
}

function moveCops(dt: number) {
  let active = 0
  let nearest = Infinity
  for (const cop of cops) {
    if (active >= session.stars) {
      cop.mesh.visible = false
      continue
    }
    active++
    if (!cop.mesh.visible) {
      const back = angle + Math.PI
      cop.x = px + Math.cos(back) * 30
      cop.z = pz + Math.sin(back) * 30
      cop.speed = 12
      cop.mesh.visible = true
    }
    const dx = px - cop.x
    const dz = pz - cop.z
    const d = Math.hypot(dx, dz) || 0.001
    nearest = Math.min(nearest, d)
    const desired = Math.atan2(dz, dx)
    let diff = desired - cop.angle
    while (diff > Math.PI) diff -= Math.PI * 2
    while (diff < -Math.PI) diff += Math.PI * 2
    cop.angle += clamp(diff, -2.4 * dt, 2.4 * dt)
    const goal = d > 40 ? 22 : 16
    cop.speed += (goal - cop.speed) * Math.min(1, dt * 2)
    const next = slide(cop.x, cop.z, Math.cos(cop.angle) * cop.speed * dt, Math.sin(cop.angle) * cop.speed * dt, 0.9)
    cop.x = next.x
    cop.z = next.z
    place(cop.mesh, cop.x, 0, cop.z, cop.angle)
    if (d < 2.4) catchTime += dt
  }
  if (active === 0) {
    calm = 0
    catchTime = 0
    return
  }
  if (catchTime > 1.05 && session.stars > 0) {
    catchTime = 0
    for (const cop of cops) cop.mesh.visible = false
    missions.caught()
    return
  }
  if (nearest > 78) calm += dt
  else calm = 0
  if (calm > 6 && session.stars > 0) {
    session.stars -= 1
    calm = 0
  }
}

function moveRival() {
  let rival = scene.getObjectByName("rival") as Group | undefined
  if (!session.rivalActive || world.routeLength("race") < 1) {
    if (rival) rival.visible = false
    return
  }
  if (!rival) {
    rival = makeMoto(0xc026d3, 0xf6d34d)
    rival.name = "rival"
    scene.add(rival)
  }
  const p = world.sampleRoute("race", session.rivalDist)
  rival.visible = true
  place(rival, p.x, 0, p.y, p.angle)
}

function updateCamera(dt: number) {
  const back = riding ? (riding.kind === "moto" ? 6.2 : 7.2) : 5.4
  const up = riding ? 2.15 : 2.05
  let dist = inside ? back * 0.75 : back
  if (!inside) {
    while (dist > 1.6 && world.blocked(px - Math.cos(angle) * dist, pz - Math.sin(angle) * dist)) dist -= 0.6
  }
  const side = inside ? 0 : 1.5
  const bx = px - Math.cos(angle) * dist + Math.cos(angle + Math.PI / 2) * side
  const bz = pz - Math.sin(angle) * dist + Math.sin(angle + Math.PI / 2) * side
  const lift = !inside && dist < 2.4 ? 6.5 : up
  const goal = new Vector3(bx, lift + (inside ? 1.4 : 0), bz)
  const alpha = camPos.distanceTo(goal) > 18 ? 1 : 1 - Math.exp(-6 * dt)
  camPos.lerp(goal, alpha)
  camera.position.copy(camPos)
  const ahead = inside ? 2.5 : riding ? 2.2 : 6
  const lookY = inside ? 1.5 : riding ? 1.05 : 2.6
  camera.lookAt(px + Math.cos(angle) * ahead, lookY, pz + Math.sin(angle) * ahead)
  sun.position.set(px + 60, 120, pz + 30)
  sun.target.position.set(px, 0, pz)
  sun.shadow.camera.updateMatrixWorld()
}

function refreshPrompt() {
  if (inside) return
  const door = world.landmark("santiago")
  const atDoor = !riding && Math.hypot(px - door.doorX, pz - door.doorY) < 10
  if ((session.phase === "pickup" || session.phase === "deliver") && session.target && Math.hypot(px - session.target.x, pz - session.target.y) < 9) {
    session.actionLabel = session.phase === "pickup" ? "Recoger" : "Entregar"
    session.actionReady = Math.abs(speed) < 6
    session.hint = session.actionReady ? "E o el botón grande" : "Frene para usar el botón"
    return
  }
  if (atDoor) {
    session.actionLabel = "Entrar"
    session.actionReady = true
    session.hint = "Entre al Santiago Plaza"
    return
  }
  if (riding) {
    session.actionLabel = "Bajar"
    session.actionReady = Math.abs(speed) < 3.2
    session.hint = session.actionReady ? "E para bajarse · Espacio bocina" : "Frene para bajarse"
    return
  }
  if (nearestParked(3.2)) {
    session.actionLabel = "Montar"
    session.actionReady = true
    session.hint = "Hay un vehículo parqueado"
    return
  }
  session.actionLabel = "Montar"
  session.actionReady = false
  session.hint = "WASD o flechas · E acción · Espacio bocina"
}

async function loadFacadePhotos(anchors: FacadeAnchor[]) {
  await Promise.all(anchors.map(async anchor => {
    const image = await findFacade(anchor.facade)
    if (image) setDefaultFacade(anchor.facade, image)
  }))
}

function findFacade(id: string) {
  const urls = [
    ...["fachada.webp", "fachada.jpg", "fachada.png", "fachada.jpeg"].map((f) => `${import.meta.env.BASE_URL}facades/${id}/${f}`),
    ...["webp", "jpg", "png", "jpeg"].map((ext) => `${import.meta.env.BASE_URL}facades/${id}.${ext}`),
  ]
  return new Promise<HTMLImageElement | null>((resolve) => {
    const next = () => {
      const url = urls.shift()
      if (!url) {
        resolve(null)
        return
      }
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => next()
      img.src = url
    }
    next()
  })
}
