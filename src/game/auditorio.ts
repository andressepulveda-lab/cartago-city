import Phaser from "phaser"
import { audio } from "./audio"
import { WALK_SPEED } from "./const"
import { readAxes, takeAction } from "./input"
import { missions } from "./missions"
import { session } from "./session"
import { world } from "./world"

const RW = 32
const RH = 20
const S = 26

interface Seat {
  x: number
  y: number
  w: number
  h: number
}

const SEATS: Seat[] = []
for (const y of [8.1, 9.9, 11.7, 13.5, 15.3]) {
  for (let x = 2.1; x < 12.2; x += 1.35) SEATS.push({ x, y, w: 1.05, h: 0.9 })
  for (let x = 19.6; x < 29.8; x += 1.35) SEATS.push({ x, y, w: 1.05, h: 0.9 })
}

export class Auditorio extends Phaser.Scene {
  private px = 16
  private py = 18.3
  private angle = -Math.PI / 2
  private player!: Phaser.GameObjects.Sprite
  private celebrated = false
  private leaving = false

  constructor() {
    super({ key: "auditorio", active: false })
  }

  create() {
    this.celebrated = false
    this.leaving = false
    this.px = 16
    this.py = 18.3
    this.angle = -Math.PI / 2
    session.inside = true
    session.place = "Auditorio del Santiago Plaza"
    session.riding = false
    session.vehicleKind = ""
    session.kmh = 0
    session.speed = 0

    const bg = document.createElement("canvas")
    bg.width = RW * S
    bg.height = RH * S
    paintRoom(bg, this)
    if (this.textures.exists("auditorio-bg")) this.textures.remove("auditorio-bg")
    this.textures.addCanvas("auditorio-bg", bg)
    this.add.image(0, 0, "auditorio-bg").setOrigin(0, 0).setDepth(0)

    this.player = this.add.sprite(this.px * S, this.py * S, "player").setDepth(5)
    this.cameras.main.setBounds(0, 0, RW * S, RH * S)
    this.cameras.main.setBackgroundColor("#1b1412")
    this.cameras.main.centerOn(this.px * S, this.py * S)
    this.cameras.main.startFollow(this.player, true, 0.2, 0.2)
    this.fitZoom()
    session.objective = session.phase === "inside" ? "Siga la alfombra hasta la tarima" : "El auditorio del Santiago Plaza"
    session.hint = "Camine hasta la tarima. La salida está atrás."
  }

  update(_t: number, dtMs: number) {
    const dt = Math.min(0.05, dtMs / 1000)
    audio.tickMusic(dt)
    this.fitZoom()
    if (session.wantExit && !this.leaving) {
      session.wantExit = false
      this.leave()
      return
    }
    if (this.leaving) return
    if (!session.paused) {
      this.walk(dt)
      missions.tickTimer(dt)
      const onStage = this.px > 8 && this.px < 24 && this.py > 3.05 && this.py < 5.8
      if (onStage && !this.celebrated && (session.phase === "inside" || session.phase === "free")) {
        this.celebrated = true
        missions.reachStage()
      }
      const nearDoor = Math.hypot(this.px - 16, this.py - 18.6) < 1.7
      session.actionLabel = "Salir"
      session.actionReady = nearDoor
      session.hint = nearDoor ? "E para salir a la calle" : "Siga la alfombra roja hasta la tarima"
      if (takeAction() && nearDoor) this.leave()
    } else {
      takeAction()
    }
    this.player.setPosition(this.px * S, this.py * S)
    this.player.setRotation(this.angle)
    session.px = world.landmark("santiago").doorX
    session.py = world.landmark("santiago").doorY
    session.angle = this.angle
    session.speed = 0
  }

  private walk(dt: number) {
    const axes = readAxes()
    const len = Math.hypot(axes.x, axes.y)
    if (len < 0.05) return
    const nx = axes.x / len
    const ny = -axes.y / len
    this.angle = Math.atan2(ny, nx)
    const step = WALK_SPEED * dt
    const next = move(this.px, this.py, nx * step, ny * step)
    this.px = next.x
    this.py = next.y
  }

  private fitZoom() {
    const z = Math.min(this.scale.width / (RW * S) * 1.35, this.scale.height / (RH * S) * 1.45, 1.25)
    const floor = Math.max(0.72, Math.min(z, this.scale.width / 700))
    this.cameras.main.setZoom(floor)
  }

  private leave() {
    if (this.leaving) return
    this.leaving = true
    if (session.phase === "inside") {
      const door = world.landmark("santiago")
      session.phase = "goto"
      session.target = { x: door.doorX, y: door.doorY, r: 10 }
      session.objective = "La entrada del Santiago Plaza sigue abierta"
    }
    session.inside = false
    const fade = document.getElementById("fade")
    fade?.classList.add("show")
    window.setTimeout(() => {
      this.scene.stop()
      this.scene.wake("city")
      window.setTimeout(() => fade?.classList.remove("show"), 160)
    }, 220)
  }
}

function blocked(x: number, y: number) {
  const door = x > 14 && x < 18 && y > RH - 1.45
  if (door) return false
  if (x < 0.8 || y < 0.8 || x > RW - 0.8 || y > RH - 0.8) return true
  if (x > 9 && x < 23 && y > 1.05 && y < 2.45) return true
  if (y < 6.3 && (x < 6.1 || x > 25.9)) return true
  for (const seat of SEATS) {
    if (x > seat.x && x < seat.x + seat.w && y > seat.y && y < seat.y + seat.h) return true
  }
  return false
}

function hit(x: number, y: number) {
  if (blocked(x, y)) return true
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    if (blocked(x + Math.cos(a) * 0.38, y + Math.sin(a) * 0.38)) return true
  }
  return false
}

function move(x: number, y: number, dx: number, dy: number) {
  if (!hit(x + dx, y + dy)) return { x: x + dx, y: y + dy }
  if (!hit(x + dx, y)) return { x: x + dx, y }
  if (!hit(x, y + dy)) return { x, y: y + dy }
  return { x, y }
}

function paintRoom(canvas: HTMLCanvasElement, scene: Phaser.Scene) {
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  ctx.setTransform(S, 0, 0, S, 0, 0)
  ctx.fillStyle = "#2a2428"
  ctx.fillRect(0, 0, RW, RH)
  ctx.fillStyle = "#6b4226"
  ctx.fillRect(1, 1, RW - 2, RH - 2)
  ctx.fillStyle = "#8d2a32"
  ctx.fillRect(14.3, 6, 3.4, 12.6)
  ctx.fillStyle = "#c4894a"
  ctx.fillRect(6.2, 2.6, 19.6, 3.5)
  ctx.fillStyle = "#6e1c28"
  ctx.fillRect(1, 1, 5.2, 5.4)
  ctx.fillRect(RW - 6.2, 1, 5.2, 5.4)
  ctx.fillStyle = "#f4f0e6"
  ctx.fillRect(9.2, 1.15, 13.6, 1.7)
  const img = scene.textures.exists("facade-pantalla-charla")
    ? (scene.textures.get("facade-pantalla-charla").getSourceImage() as CanvasImageSource)
    : null
  if (img) ctx.drawImage(img, 9.35, 1.25, 13.3, 1.5)
  ctx.fillStyle = "#9c2f3a"
  for (const seat of SEATS) {
    ctx.fillRect(seat.x, seat.y, seat.w, seat.h)
    ctx.fillStyle = "#6e1c28"
    ctx.fillRect(seat.x, seat.y, seat.w, 0.22)
    ctx.fillStyle = "#9c2f3a"
  }
  ctx.fillStyle = "#f1c7a4"
  for (const seat of SEATS) {
    if ((seat.x * 10) % 3 < 1.2) continue
    ctx.beginPath()
    ctx.arc(seat.x + seat.w / 2, seat.y + 0.15, 0.18, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = "#241814"
  ctx.beginPath()
  ctx.arc(16, 4.15, 0.28, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = "#241814"
  ctx.lineWidth = 0.08
  ctx.beginPath()
  ctx.moveTo(16, 4.4)
  ctx.lineTo(16, 5.15)
  ctx.stroke()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.textAlign = "center"
  if (!img) {
    ctx.fillStyle = "#c4491d"
    ctx.font = "700 22px Trebuchet MS, Segoe UI, sans-serif"
    ctx.fillText("CARTAGO CITY", 16 * S, 1.75 * S)
    ctx.fillStyle = "#1f4d63"
    ctx.font = "600 15px Trebuchet MS, Segoe UI, sans-serif"
    ctx.fillText("La charla de esta tarde", 16 * S, 2.25 * S)
  }
  ctx.fillStyle = "#d8ffe4"
  ctx.font = "700 16px Trebuchet MS, Segoe UI, sans-serif"
  ctx.fillText("SALIDA", 16 * S, 19.2 * S)
}
