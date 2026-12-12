import Phaser from "phaser"
import { audio } from "./audio"
import { BRAKE, CAR_ACCEL, CAR_MAX, MOTO_ACCEL, MOTO_MAX, SCALE, TILE, WALK_SPEED } from "./const"
import { clamp, metros } from "./format"
import { readAxes, takeAction, takeHorn } from "./input"
import { missions } from "./missions"
import { session, toast } from "./session"
import { world, type Road } from "./world"

interface Parked {
  sprite: Phaser.GameObjects.Sprite
  kind: "moto" | "car"
  x: number
  y: number
  angle: number
  radius: number
}

interface Traffic {
  sprite: Phaser.GameObjects.Sprite
  kind: "moto" | "car"
  x: number
  y: number
  angle: number
  speed: number
  road: number
  along: number
  dir: 1 | -1
  radius: number
}

interface Ped {
  sprite: Phaser.GameObjects.Sprite
  x: number
  y: number
  angle: number
  road: number
  along: number
  dir: 1 | -1
  side: number
  scare: number
  lastHit: number
}

interface Cop {
  sprite: Phaser.GameObjects.Sprite
  x: number
  y: number
  angle: number
  speed: number
  active: boolean
}

const PED_TINTS = [0x2f6b45, 0xc4491d, 0x2c6cb0, 0xf2c14e, 0x6b3a22, 0xf4f1ea, 0x1f4d63]

export class City extends Phaser.Scene {
  private player!: Phaser.GameObjects.Sprite
  private px = 0
  private py = 0
  private angle = 0
  private speed = 0
  private riding: Parked | null = null
  private parked: Parked[] = []
  private traffic: Traffic[] = []
  private peds: Ped[] = []
  private cops: Cop[] = []
  private rival!: Phaser.GameObjects.Sprite
  private ring!: Phaser.GameObjects.Graphics
  private reten!: Phaser.GameObjects.Graphics
  private tiles = new Map<string, Phaser.GameObjects.Image>()
  private labels: Phaser.GameObjects.Text[] = []
  private calm = 0
  private catch = 0
  private transitioning = false
  private camX = 0
  private camY = 0

  constructor() {
    super({ key: "city", active: false })
  }

  create(data: { mode?: "story" | "free" }) {
    this.cameras.main.setBackgroundColor("#d7c49a")
    this.cameras.main.setBounds(0, 0, world.width * SCALE, world.height * SCALE)
    this.parked = []
    this.traffic = []
    this.peds = []
    this.cops = []
    this.tiles.clear()
    this.labels = []
    this.riding = null
    this.speed = 0
    this.calm = 0
    this.catch = 0
    this.transitioning = false

    const start = world.landmark("bolivar")
    this.px = start.doorX
    this.py = start.doorY
    this.angle = -Math.PI / 2
    this.player = this.add.sprite(this.px * SCALE, this.py * SCALE, "player").setDepth(10)
    this.cameras.main.startFollow(this.player, true, 0.16, 0.16)
    this.cameras.main.centerOn(this.px * SCALE, this.py * SCALE)

    for (const spot of world.parking) {
      const key = spot.kind === "moto" ? "moto" : "car"
      const sprite = this.add.sprite(spot.x * SCALE, spot.y * SCALE, key).setDepth(8)
      sprite.setRotation(spot.angle)
      this.parked.push({
        sprite,
        kind: spot.kind,
        x: spot.x,
        y: spot.y,
        angle: spot.angle,
        radius: spot.kind === "moto" ? 1.05 : 1.55,
      })
    }

    for (let i = 0; i < 3; i++) {
      const sprite = this.add.sprite(0, 0, "moto-police").setDepth(12).setVisible(false)
      this.cops.push({ sprite, x: 0, y: 0, angle: 0, speed: 0, active: false })
    }
    this.rival = this.add.sprite(0, 0, "moto-rival").setDepth(11).setVisible(false)

    this.spawnCrowd()
    this.makeLabels()
    this.ring = this.add.graphics().setDepth(3)
    this.reten = this.add.graphics().setDepth(4)
    this.drawReten()
    this.refreshTiles(true)

    this.events.off("wake", this.onWake, this)
    this.events.on("wake", this.onWake, this)

    session.place = "Cartago, Valle del Cauca"
    session.riding = false
    session.vehicleKind = ""
    if (data.mode === "free") missions.startFree()
    else missions.startStory()

    if (new URLSearchParams(location.search).has("dev")) {
      const hook = window as unknown as { __cartago?: unknown }
      hook.__cartago = {
        teleport: (x: number, y: number) => {
          this.px = x
          this.py = y
          this.speed = 0
        },
        state: () => ({ ...session, x: this.px, y: this.py }),
        vehicles: () => this.parked.map((v) => ({ x: v.x, y: v.y, kind: v.kind })),
        press: () => missions.tryAction(),
      }
    }
  }

  private onWake() {
    this.transitioning = false
    session.wantEnter = false
    session.inside = false
    session.place = "Cartago, Valle del Cauca"
  }

  update(_time: number, dtMs: number) {
    const dt = Math.min(0.05, dtMs / 1000)
    audio.tickMusic(dt)
    if (session.ensureRide) {
      session.ensureRide = false
      this.offerMoto()
    }
    if (!session.paused && !this.transitioning) {
      const action = takeAction()
      const horn = takeHorn()
      this.movePlayer(dt)
      this.moveTraffic(dt)
      this.movePeds(dt)
      this.moveCops(dt)
      this.publish()
      missions.tick(dt)
      const used = action && missions.tryAction()
      if (action && !used && !session.paused) this.useAction()
      if (horn) this.honk()
      if (session.wantEnter) void this.goInside()
    } else {
      takeAction()
      takeHorn()
      this.publish()
    }
    this.updateCamera(dt)
    this.refreshTiles(false)
    this.drawRing()
    this.placeLabels()
    this.placeRival()
    this.publishArrow()
  }

  private publish() {
    session.px = this.px
    session.py = this.py
    session.angle = this.angle
    session.speed = Math.abs(this.speed)
    session.riding = !!this.riding
    session.vehicleKind = this.riding?.kind ?? ""
    session.kmh = this.riding ? Math.round(Math.abs(this.speed) * 3.6) : 0
    this.player.setVisible(!this.riding)
    this.player.setPosition(this.px * SCALE, this.py * SCALE)
    this.player.setRotation(this.angle)
    this.player.setDepth(20 + this.py)
    if (this.riding) {
      this.riding.x = this.px
      this.riding.y = this.py
      this.riding.angle = this.angle
      this.riding.sprite.setPosition(this.px * SCALE, this.py * SCALE)
      this.riding.sprite.setRotation(this.angle)
      this.riding.sprite.setDepth(20 + this.py)
      this.cameras.main.startFollow(this.riding.sprite, true, 0.16, 0.16)
    } else {
      this.cameras.main.startFollow(this.player, true, 0.16, 0.16)
    }
    this.refreshPrompt()
  }

  private movePlayer(dt: number) {
    const axes = readAxes()
    const radius = this.riding ? this.riding.radius : 0.45
    if (!this.riding) {
      const len = Math.hypot(axes.x, axes.y) || 1
      const nx = axes.x === 0 && axes.y === 0 ? 0 : axes.x / len
      const ny = axes.x === 0 && axes.y === 0 ? 0 : -axes.y / len
      this.speed = axes.x === 0 && axes.y === 0 ? 0 : WALK_SPEED
      if (this.speed > 0) this.angle = Math.atan2(ny, nx)
      const next = slide(this.px, this.py, nx * this.speed * dt, ny * this.speed * dt, radius)
      this.px = next.x
      this.py = next.y
      this.separateParked()
      return
    }
    const max = this.riding.kind === "moto" ? MOTO_MAX : CAR_MAX
    const accel = this.riding.kind === "moto" ? MOTO_ACCEL : CAR_ACCEL
    if (axes.y > 0) this.speed += accel * axes.y * dt
    else if (axes.y < 0) this.speed += BRAKE * axes.y * dt
    else this.speed *= Math.max(0, 1 - 1.4 * dt)
    this.speed = clamp(this.speed, -5.5, max)
    const turn = (this.riding.kind === "moto" ? 2.5 : 1.75) * clamp(Math.abs(this.speed) / 7, 0.35, 1)
    if (Math.abs(this.speed) > 0.4) this.angle += axes.x * turn * dt * (this.speed >= 0 ? 1 : -1)
    const dx = Math.cos(this.angle) * this.speed * dt
    const dy = Math.sin(this.angle) * this.speed * dt
    const before = this.speed
    const next = slide(this.px, this.py, dx, dy, radius)
    if (next.hit) this.speed *= 0.35
    this.px = next.x
    this.py = next.y
    this.bumpTraffic(before)
    this.bumpPeds(before)
  }

  private separateParked() {
    for (const v of this.parked) {
      if (v === this.riding) continue
      const d = Math.hypot(this.px - v.x, this.py - v.y)
      const need = 0.5 + v.radius
      if (d < need && d > 0.001) {
        const k = (need - d) / d
        this.px += (this.px - v.x) * k
        this.py += (this.py - v.y) * k
      }
    }
  }

  private bumpTraffic(speedBefore: number) {
    if (!this.riding) return
    for (const t of this.traffic) {
      const d = Math.hypot(this.px - t.x, this.py - t.y)
      const need = this.riding.radius + t.radius
      if (d < need && d > 0.001) {
        const k = (need - d) / d
        this.px += (this.px - t.x) * k
        this.py += (this.py - t.y) * k
        this.speed *= 0.45
        t.speed *= 0.4
        if (Math.abs(speedBefore) > 8) audio.bump()
      }
    }
  }

  private bumpPeds(speedBefore: number) {
    if (!this.riding || Math.abs(speedBefore) < 7) return
    const now = performance.now()
    for (const ped of this.peds) {
      const d = Math.hypot(this.px - ped.x, this.py - ped.y)
      if (d > this.riding.radius + 0.7) continue
      if (now - ped.lastHit < 2500) continue
      ped.lastHit = now
      ped.scare = 0.45
      session.stars = Math.min(3, session.stars + 1)
      const lines = ["¡Uy, la moto!", "¡Pilas!", "¡Eso no se hace, mijo!", "¡Casi me lleva!"]
      toast(lines[(Math.random() * lines.length) | 0])
      audio.bump()
    }
  }

  private moveTraffic(dt: number) {
    for (const t of this.traffic) {
      const road = world.roads[t.road]
      if (!road) continue
      let blockedAhead = false
      const look = world.sampleRoad(road, t.along + t.dir * 7)
      if (Math.hypot(look.x - this.px, look.y - this.py) < (this.riding ? 7 : 3)) blockedAhead = true
      for (const o of this.traffic) {
        if (o === t) continue
        if (Math.hypot(o.x - look.x, o.y - look.y) < 5) blockedAhead = true
      }
      const goal = blockedAhead ? 1.2 : t.kind === "moto" ? 11 : 8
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
      t.y = p.y
      t.angle = p.angle + (t.dir === 1 ? 0 : Math.PI)
      t.sprite.setPosition(t.x * SCALE, t.y * SCALE)
      t.sprite.setRotation(t.angle)
      t.sprite.setDepth(15 + t.y)
      if (Math.hypot(t.x - this.px, t.y - this.py) > 230) this.respawnTraffic(t)
    }
  }

  private movePeds(dt: number) {
    for (const ped of this.peds) {
      const road = world.roads[ped.road]
      if (!road) continue
      ped.scare = Math.max(0, ped.scare - dt)
      const pace = ped.scare > 0 ? 3.2 : 1.25
      ped.along += pace * ped.dir * dt
      if (ped.along > road.len - 2) {
        ped.along = road.len - 2
        ped.dir = -1
      }
      if (ped.along < 2) {
        ped.along = 2
        ped.dir = 1
      }
      const p = world.sampleRoad(road, ped.along)
      const side = ped.scare > 0 ? ped.side * 1.8 : ped.side
      const ox = Math.cos(p.angle + Math.PI / 2) * side
      const oy = Math.sin(p.angle + Math.PI / 2) * side
      let x = p.x + ox
      let y = p.y + oy
      if (world.blocked(x, y)) {
        ped.side *= -1
        x = p.x
        y = p.y
      }
      ped.x = x
      ped.y = y
      ped.angle = p.angle + (ped.dir === 1 ? 0 : Math.PI)
      ped.sprite.setPosition(x * SCALE, y * SCALE)
      ped.sprite.setRotation(ped.angle)
      ped.sprite.setDepth(14 + y)
      if (Math.hypot(x - this.px, y - this.py) > 200) this.respawnPed(ped)
    }
  }

  private moveCops(dt: number) {
    const want = session.stars
    let nearest = Infinity
    let activeCount = 0
    for (const cop of this.cops) {
      if (activeCount >= want) {
        cop.active = false
        cop.sprite.setVisible(false)
        continue
      }
      if (!cop.active) this.placeCop(cop)
      activeCount++
      cop.sprite.setVisible(true)
      const dx = this.px - cop.x
      const dy = this.py - cop.y
      const d = Math.hypot(dx, dy) || 0.001
      nearest = Math.min(nearest, d)
      const desired = Math.atan2(dy, dx)
      let diff = desired - cop.angle
      while (diff > Math.PI) diff -= Math.PI * 2
      while (diff < -Math.PI) diff += Math.PI * 2
      cop.angle += clamp(diff, -2.4 * dt, 2.4 * dt)
      const goal = d > 40 ? 22 : d < 8 ? 15 : 19
      cop.speed += (goal - cop.speed) * Math.min(1, dt * 2)
      const nx = cop.x + Math.cos(cop.angle) * cop.speed * dt
      const ny = cop.y + Math.sin(cop.angle) * cop.speed * dt
      const moved = slide(cop.x, cop.y, nx - cop.x, ny - cop.y, 0.9)
      cop.x = moved.x
      cop.y = moved.y
      cop.sprite.setPosition(cop.x * SCALE, cop.y * SCALE)
      cop.sprite.setRotation(cop.angle)
      cop.sprite.setDepth(18 + cop.y)
      if (d < 2.3 && session.stars > 0) this.catch += dt
      else this.catch = Math.max(0, this.catch - dt)
    }
    if (activeCount === 0) {
      this.calm = 0
      this.catch = 0
      return
    }
    if (this.catch > 1.05 && session.stars > 0) {
      this.catch = 0
      for (const cop of this.cops) {
        cop.active = false
        cop.sprite.setVisible(false)
      }
      missions.caught()
      return
    }
    if (nearest > 78) this.calm += dt
    else this.calm = 0
    if (this.calm > 6 && session.stars > 0) {
      session.stars -= 1
      this.calm = 0
      if (session.stars === 0) toast("Se les perdió entre las cuadras.")
    }
  }

  private placeCop(cop: Cop) {
    cop.active = true
    const back = this.angle + Math.PI + (Math.random() - 0.5)
    const dist = 28 + Math.random() * 16
    const spot = findOpen(this.px + Math.cos(back) * dist, this.py + Math.sin(back) * dist, 1)
    cop.x = spot.x
    cop.y = spot.y
    cop.angle = Math.atan2(this.py - cop.y, this.px - cop.x)
    cop.speed = 12
  }

  private useAction() {
    const door = world.landmark("santiago")
    const atDoor = Math.hypot(this.px - door.doorX, this.py - door.doorY) < 10
    if (this.riding) {
      if (atDoor) toast("Bájese para entrar al centro comercial.")
      if (Math.abs(this.speed) > 3.2) {
        toast("Frene para bajarse.")
        return
      }
      this.dismount()
      return
    }
    if (atDoor) {
      session.wantEnter = true
      if (session.phase === "goto") {
        session.phase = "inside"
        session.objective = "Siga la alfombra hasta la tarima"
        session.target = null
      }
      return
    }
    const near = this.nearestParked(3.2)
    if (near) this.mount(near)
    else toast("No hay nada a la mano. Acérquese a una moto o a una puerta.")
  }

  private mount(v: Parked) {
    this.riding = v
    this.px = v.x
    this.py = v.y
    this.angle = v.angle
    this.speed = 0
    toast(v.kind === "moto" ? "Se montó en la moto." : "Se subió al carro.")
  }

  private dismount() {
    if (!this.riding) return
    const v = this.riding
    const side = this.angle + Math.PI / 2
    let spot = findOpen(this.px + Math.cos(side) * 1.8, this.py + Math.sin(side) * 1.8, 0.5)
    if (world.blocked(spot.x, spot.y)) {
      spot = findOpen(this.px - Math.cos(side) * 1.8, this.py - Math.sin(side) * 1.8, 0.5)
    }
    v.x = this.px
    v.y = this.py
    v.angle = this.angle
    v.sprite.setPosition(v.x * SCALE, v.y * SCALE)
    v.sprite.setRotation(v.angle)
    this.riding = null
    this.px = spot.x
    this.py = spot.y
    this.speed = 0
  }

  private honk() {
    audio.horn()
    for (const ped of this.peds) {
      if (Math.hypot(ped.x - this.px, ped.y - this.py) < 8) ped.scare = 0.6
    }
  }

  private offerMoto() {
    if (this.riding) return
    let best: Parked | null = null
    let bestD = Infinity
    for (const v of this.parked) {
      if (v.kind !== "moto") continue
      const d = Math.hypot(v.x - this.px, v.y - this.py)
      if (d < bestD) {
        best = v
        bestD = d
      }
    }
    if (!best || bestD < 26) return
    const spot = findOpen(this.px + 7, this.py + 2, 1.1)
    best.x = spot.x
    best.y = spot.y
    best.angle = this.angle
    best.sprite.setPosition(best.x * SCALE, best.y * SCALE)
    best.sprite.setRotation(best.angle)
    toast("Le dejaron una moto a la mano, por si la caminata se alarga.")
  }

  private nearestParked(max: number): Parked | null {
    let best: Parked | null = null
    let bestD = max
    for (const v of this.parked) {
      if (v === this.riding) continue
      const d = Math.hypot(v.x - this.px, v.y - this.py)
      if (d < bestD) {
        best = v
        bestD = d
      }
    }
    return best
  }

  private refreshPrompt() {
    const door = world.landmark("santiago")
    const atDoor = !this.riding && Math.hypot(this.px - door.doorX, this.py - door.doorY) < 10
    const phase = session.phase
    if ((phase === "pickup" || phase === "deliver") && session.target && Math.hypot(this.px - session.target.x, this.py - session.target.y) < 9) {
      session.actionLabel = phase === "pickup" ? "Recoger" : "Entregar"
      session.actionReady = session.speed < 6
      session.hint = session.actionReady ? "E o el botón grande" : "Frene para usar el botón"
      return
    }
    if (atDoor || (phase === "goto" && session.target && Math.hypot(this.px - session.target.x, this.py - session.target.y) < 10 && !this.riding)) {
      session.actionLabel = "Entrar"
      session.actionReady = true
      session.hint = "Entre al Santiago Plaza"
      return
    }
    if (this.riding) {
      session.actionLabel = "Bajar"
      session.actionReady = Math.abs(this.speed) < 3.2
      session.hint = session.actionReady ? "E para bajarse · Espacio bocina" : "Frene para bajarse"
      return
    }
    const near = this.nearestParked(3.2)
    if (near) {
      session.actionLabel = "Montar"
      session.actionReady = true
      session.hint = near.kind === "moto" ? "Hay una moto parqueada" : "Hay un carro parqueado"
      return
    }
    session.actionLabel = "Montar"
    session.actionReady = false
    session.hint = "WASD o flechas · E acción · Espacio bocina"
  }

  private async goInside() {
    if (this.transitioning) return
    this.transitioning = true
    session.wantEnter = false
    session.inside = true
    session.arrow = null
    const fade = document.getElementById("fade")
    fade?.classList.add("show")
    await wait(280)
    session.place = "Auditorio del Santiago Plaza"
    this.scene.sleep()
    this.scene.launch("auditorio")
    window.setTimeout(() => fade?.classList.remove("show"), 180)
  }

  private spawnCrowd() {
    const colors = [0xb9c0b4, 0xc9a36a, 0x8d99ae, 0xd7c4a8, 0x6d6875]
    for (let i = 0; i < 10; i++) {
      const kind: "moto" | "car" = i < 4 ? "moto" : "car"
      const spot = world.roadSpot(this.px, this.py, 40, 170)
      if (!spot) continue
      const key = kind === "moto" ? "moto" : "car-traffic"
      const sprite = this.add.sprite(spot.x * SCALE, spot.y * SCALE, key)
      if (kind === "car") sprite.setTint(colors[i % colors.length])
      else sprite.setTint(colors[(i + 2) % colors.length])
      this.traffic.push({
        sprite,
        kind,
        x: spot.x,
        y: spot.y,
        angle: spot.angle,
        speed: kind === "moto" ? 10 : 7.5,
        road: spot.road,
        along: spot.along,
        dir: 1,
        radius: kind === "moto" ? 1 : 1.5,
      })
    }
    for (let i = 0; i < 14; i++) {
      const spot = world.roadSpot(this.px, this.py, 20, 150)
      if (!spot) continue
      const sprite = this.add.sprite(spot.x * SCALE, spot.y * SCALE, "ped")
      sprite.setTint(PED_TINTS[i % PED_TINTS.length])
      this.peds.push({
        sprite,
        x: spot.x,
        y: spot.y,
        angle: spot.angle,
        road: spot.road,
        along: spot.along,
        dir: Math.random() > 0.5 ? 1 : -1,
        side: Math.random() > 0.5 ? 3.1 : -3.1,
        scare: 0,
        lastHit: 0,
      })
    }
  }

  private respawnTraffic(t: Traffic) {
    const spot = world.roadSpot(this.px, this.py, 70, 180)
    if (!spot) return
    t.road = spot.road
    t.along = spot.along
    t.x = spot.x
    t.y = spot.y
    t.dir = 1
  }

  private respawnPed(ped: Ped) {
    const spot = world.roadSpot(this.px, this.py, 40, 140)
    if (!spot) return
    ped.road = spot.road
    ped.along = spot.along
    ped.x = spot.x
    ped.y = spot.y
  }

  private makeLabels() {
    for (const lm of world.landmarks) {
      const key = this.textures.exists(`facade-${lm.facade}`) ? `facade-${lm.facade}` : `billboard-${lm.facade}`
      const board = this.add.image(lm.x * SCALE, lm.y * SCALE, key).setDepth(30)
      board.setData("lx", lm.x)
      board.setData("ly", lm.y)
      board.setData("kind", "board")
      const text = this.add
        .text(lm.x * SCALE, lm.y * SCALE, lm.name, {
          fontFamily: "Trebuchet MS, Segoe UI, sans-serif",
          fontSize: lm.id === "santiago" ? "20px" : "15px",
          color: "#241814",
          backgroundColor: "rgba(244,241,234,.92)",
          padding: { x: 6, y: 3 },
        })
        .setOrigin(0.5, 1)
        .setDepth(31)
      text.setData("lx", lm.doorX)
      text.setData("ly", lm.doorY)
      text.setData("kind", "label")
      this.labels.push(text)
      this.labels.push(board as unknown as Phaser.GameObjects.Text)
    }
    const door = world.landmark("santiago")
    const entrada = this.add
      .text(door.doorX * SCALE, door.doorY * SCALE, "ENTRADA", {
        fontFamily: "Trebuchet MS, Segoe UI, sans-serif",
        fontSize: "16px",
        color: "#f4efe4",
        backgroundColor: "#1f4d63",
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5, 1)
      .setDepth(32)
    entrada.setData("lx", door.doorX)
    entrada.setData("ly", door.doorY)
    entrada.setData("kind", "entrada")
    this.labels.push(entrada)
  }

  private placeLabels() {
    const z = this.cameras.main.zoom || 1
    for (const label of this.labels) {
      const x = label.getData("lx") as number
      const y = label.getData("ly") as number
      const kind = label.getData("kind") as string
      const lift = kind === "board" ? 92 : kind === "entrada" ? 28 : 6
      label.setPosition(x * SCALE, y * SCALE - lift)
      label.setScale(kind === "board" ? 0.55 / z : 1 / z)
    }
  }

  private placeRival() {
    if (!session.rivalActive || world.routeLength("race") < 1) {
      this.rival.setVisible(false)
      return
    }
    const p = world.sampleRoute("race", session.rivalDist)
    this.rival.setVisible(true)
    this.rival.setPosition(p.x * SCALE, p.y * SCALE)
    this.rival.setRotation(p.angle)
    this.rival.setDepth(19 + p.y)
  }

  private drawRing() {
    this.ring.clear()
    const t = session.target
    if (!t || session.phase === "inside") return
    const pulse = 0.35 + 0.25 * Math.sin(performance.now() / 180)
    this.ring.lineStyle(4, 0xf2c14e, 0.95)
    this.ring.strokeCircle(t.x * SCALE, t.y * SCALE, t.r * SCALE)
    this.ring.fillStyle(0xf2c14e, pulse * 0.35)
    this.ring.fillCircle(t.x * SCALE, t.y * SCALE, t.r * SCALE * 0.45)
  }

  private drawReten() {
    const c = world.checkpoint
    if (!c) return
    this.reten.clear()
    const ang = c.angle + Math.PI / 2
    const x1 = (c.x + Math.cos(ang) * 8) * SCALE
    const y1 = (c.y + Math.sin(ang) * 8) * SCALE
    const x2 = (c.x - Math.cos(ang) * 8) * SCALE
    const y2 = (c.y - Math.sin(ang) * 8) * SCALE
    this.reten.lineStyle(8, 0xf0a202, 0.9)
    this.reten.beginPath()
    this.reten.moveTo(x1, y1)
    this.reten.lineTo(x2, y2)
    this.reten.strokePath()
    const sign = this.add
      .text(c.x * SCALE, c.y * SCALE, "RETÉN", {
        fontFamily: "Trebuchet MS, Segoe UI, sans-serif",
        fontSize: "14px",
        color: "#241814",
        backgroundColor: "#f0a202",
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5, 1)
      .setDepth(33)
    sign.setData("lx", c.x)
    sign.setData("ly", c.y)
    sign.setData("kind", "label")
    this.labels.push(sign)
  }

  private publishArrow() {
    const t = session.target
    if (!t || session.inside || session.phase === "intro" || session.phase === "success" || session.phase === "free") {
      session.arrow = null
      return
    }
    const cam = this.cameras.main
    const wv = cam.worldView
    const sx = ((t.x * SCALE - wv.x) / wv.width) * cam.width
    const sy = ((t.y * SCALE - wv.y) / wv.height) * cam.height
    const margin = 72
    const onScreen = sx > margin && sy > 110 && sx < cam.width - margin && sy < cam.height - margin
    const distM = Math.hypot(t.x - this.px, t.y - this.py)
    if (onScreen) {
      session.arrow = null
      return
    }
    const cx = cam.width / 2
    const cy = cam.height / 2
    const ang = Math.atan2(sy - cy, sx - cx)
    const maxX = cam.width / 2 - 78
    const maxY = cam.height / 2 - 96
    const cos = Math.cos(ang)
    const sin = Math.sin(ang)
    let reach = Infinity
    if (Math.abs(cos) > 0.001) reach = Math.min(reach, maxX / Math.abs(cos))
    if (Math.abs(sin) > 0.001) reach = Math.min(reach, maxY / Math.abs(sin))
    session.arrow = {
      x: cx + cos * reach,
      y: cy + sin * reach,
      deg: (ang * 180) / Math.PI,
      text: metros(distM),
    }
  }

  private updateCamera(dt: number) {
    const w = this.scale.width
    const foot = clamp(w / 780, 0.72, 1.15)
    const rideBase = this.riding?.kind === "car" ? 0.5 : 0.58
    const ride = clamp(rideBase * clamp(w / 1000, 0.7, 1), 0.4, rideBase)
    const target = this.riding ? ride : foot
    const cam = this.cameras.main
    cam.setZoom(cam.zoom + (target - cam.zoom) * Math.min(1, dt * 3))
  }

  private refreshTiles(force: boolean) {
    const cam = this.cameras.main
    const view = cam.worldView
    const pad = TILE
    const x0 = Math.floor((view.x - pad) / TILE)
    const y0 = Math.floor((view.y - pad) / TILE)
    const x1 = Math.floor((view.right + pad) / TILE)
    const y1 = Math.floor((view.bottom + pad) / TILE)
    const need = new Set<string>()
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (tx < 0 || ty < 0) continue
        if (tx * TILE > world.width * SCALE || ty * TILE > world.height * SCALE) continue
        need.add(`${tx},${ty}`)
      }
    }
    const moved = Math.hypot(view.centerX - this.camX, view.centerY - this.camY) > 36
    let missing = force
    if (!missing) {
      for (const key of need) {
        if (!this.tiles.has(key)) missing = true
      }
    }
    if (!missing && !moved) return
    this.camX = view.centerX
    this.camY = view.centerY
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (tx < 0 || ty < 0) continue
        if (tx * TILE > world.width * SCALE || ty * TILE > world.height * SCALE) continue
        const key = `${tx},${ty}`
        need.add(key)
        if (this.tiles.has(key)) continue
        const canvas = document.createElement("canvas")
        canvas.width = TILE
        canvas.height = TILE
        world.paintTile(canvas, (tx * TILE) / SCALE, (ty * TILE) / SCALE, TILE, SCALE)
        const tex = `tile-${key}`
        if (this.textures.exists(tex)) this.textures.remove(tex)
        this.textures.addCanvas(tex, canvas)
        const img = this.add.image(tx * TILE, ty * TILE, tex).setOrigin(0, 0).setDepth(0)
        img.setDisplaySize(TILE + 2, TILE + 2)
        this.tiles.set(key, img)
      }
    }
    if (this.tiles.size > 48) {
      for (const [key, img] of this.tiles) {
        if (need.has(key)) continue
        const [sx, sy] = key.split(",").map(Number)
        const cx = (sx + 0.5) * TILE
        const cy = (sy + 0.5) * TILE
        if (Math.hypot(cx - view.centerX, cy - view.centerY) < 900) continue
        img.destroy()
        const tex = `tile-${key}`
        if (this.textures.exists(tex)) this.textures.remove(tex)
        this.tiles.delete(key)
      }
    }
  }
}

function slide(x: number, y: number, dx: number, dy: number, radius: number) {
  if (!circleBlocked(x + dx, y + dy, radius)) return { x: x + dx, y: y + dy, hit: false }
  if (!circleBlocked(x + dx, y, radius)) return { x: x + dx, y, hit: true }
  if (!circleBlocked(x, y + dy, radius)) return { x, y: y + dy, hit: true }
  return { x, y, hit: true }
}

function circleBlocked(x: number, y: number, radius: number) {
  if (world.blocked(x, y)) return true
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    if (world.blocked(x + Math.cos(a) * radius, y + Math.sin(a) * radius)) return true
  }
  return false
}

function findOpen(x: number, y: number, radius: number) {
  if (!circleBlocked(x, y, radius)) return { x, y }
  for (let r = 1; r <= 18; r++) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      const px = x + Math.cos(a) * r
      const py = y + Math.sin(a) * r
      if (!circleBlocked(px, py, radius)) return { x: px, y: py }
    }
  }
  return { x, y }
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

export type { Road }
