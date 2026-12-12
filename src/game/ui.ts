import Phaser from "phaser"
import { audio } from "./audio"
import { pesos, reloj } from "./format"
import { attachKeyboard, controls } from "./input"
import { STORY, missions } from "./missions"
import { session } from "./session"
import { world } from "./world"

let game: Phaser.Game | null = null
let shownModal: typeof session.modal = null
let stickPointer: number | null = null
let stickOrigin = { x: 0, y: 0 }

function el<T extends HTMLElement>(id: string) {
  const node = document.getElementById(id)
  if (!node) throw new Error(`falta #${id}`)
  return node as T
}

export const ui = {
  mount(g: Phaser.Game) {
    game = g
    attachKeyboard()
    bindMenu()
    bindHud()
    bindTouch()
    watchPointer()
    requestAnimationFrame(loop)
  },
  setReady() {
    session.ready = true
    el("play-story").removeAttribute("disabled")
    el("play-free").removeAttribute("disabled")
    el<HTMLParagraphElement>("load-note").textContent = "Listo. Las calles ya están en el computador, sin internet."
  },
  setError(message: string) {
    session.error = message
    el<HTMLParagraphElement>("load-note").textContent = message
  },
}

function bindMenu() {
  el("play-story").addEventListener("click", () => start("story"))
  el("play-free").addEventListener("click", () => start("free"))
  el("how").addEventListener("click", () => {
    const how = el("howto")
    how.hidden = !how.hidden
  })
}

function start(mode: "story" | "free") {
  if (!game || !session.ready) return
  audio.unlock()
  el("menu").hidden = true
  el("hud").hidden = false
  if (game.scene.isActive("auditorio") || game.scene.isSleeping("auditorio")) game.scene.stop("auditorio")
  if (game.scene.isActive("city") || game.scene.isSleeping("city")) game.scene.stop("city")
  game.scene.start("city", { mode })
}

function bindHud() {
  el("sound").addEventListener("click", () => {
    audio.unlock()
    session.muted = !session.muted
    session.musicOn = !session.muted
  })
  el("mandados").addEventListener("click", () => {
    if (session.phase !== "free" || session.paused) return
    session.paused = true
    session.modal = {
      kicker: "Paseo libre",
      title: "Mandados",
      body: "Elija uno. Puede seguir paseando si lo salta.",
      buttons: STORY.map((m, i) => ({ label: m.title, id: `job-${i}` })),
    }
  })
}

function bindTouch() {
  const zone = el("stick-zone")
  const stick = el("stick")
  const knob = el("knob")
  zone.addEventListener("pointerdown", (e) => {
    stickPointer = e.pointerId
    stickOrigin = { x: e.clientX, y: e.clientY }
    stick.style.display = "block"
    stick.style.left = `${e.clientX - 54}px`
    stick.style.top = `${e.clientY - 54}px`
    zone.setPointerCapture(e.pointerId)
    moveStick(e, knob)
  })
  zone.addEventListener("pointermove", (e) => {
    if (e.pointerId !== stickPointer) return
    moveStick(e, knob)
  })
  const end = (e: PointerEvent) => {
    if (e.pointerId !== stickPointer) return
    stickPointer = null
    controls.x = 0
    controls.y = 0
    stick.style.display = "none"
    knob.style.left = "31px"
    knob.style.top = "31px"
  }
  zone.addEventListener("pointerup", end)
  zone.addEventListener("pointercancel", end)

  el("btn-action").addEventListener("pointerdown", (e) => {
    e.preventDefault()
    controls.actionEdge = true
    audio.unlock()
  })
  el("btn-horn").addEventListener("pointerdown", (e) => {
    e.preventDefault()
    controls.hornEdge = true
    audio.unlock()
  })
}

function moveStick(e: PointerEvent, knob: HTMLElement) {
  const dx = e.clientX - stickOrigin.x
  const dy = e.clientY - stickOrigin.y
  const len = Math.hypot(dx, dy) || 1
  const max = 46
  const clamped = Math.min(max, len)
  const nx = (dx / len) * clamped
  const ny = (dy / len) * clamped
  knob.style.left = `${31 + nx}px`
  knob.style.top = `${31 + ny}px`
  const mag = clamped / max
  const dead = mag < 0.18 ? 0 : mag
  controls.x = (dx / len) * dead
  controls.y = -(dy / len) * dead
}

function watchPointer() {
  const apply = () => {
    const coarse = window.matchMedia("(pointer: coarse)").matches
    document.body.classList.toggle("touch", coarse || window.innerWidth < 860)
  }
  apply()
  window.addEventListener("resize", apply)
  window.addEventListener("touchstart", () => document.body.classList.add("touch"), { once: true })
}

function loop() {
  paint()
  requestAnimationFrame(loop)
}

function paint() {
  if (el("hud").hidden) return
  el("money").textContent = pesos(session.money)
  el("mission-title").textContent = session.title
  el("mission-obj").textContent = session.objective
  el("place").textContent = session.place
  el("hint").textContent = session.hint
  const stars = "★".repeat(session.stars) + "☆".repeat(Math.max(0, 3 - session.stars))
  el("stars").textContent = session.stars > 0 ? stars : ""
  el("timer").textContent = session.timerOn ? reloj(session.timer) : ""
  el("speed").textContent = session.riding ? `${session.kmh} km/h` : ""
  el<HTMLButtonElement>("sound").textContent = session.muted ? "Silencio" : "Sonido"
  el<HTMLButtonElement>("mandados").hidden = session.phase !== "free"
  const action = el("btn-action")
  action.textContent = session.actionLabel
  action.classList.toggle("ready", session.actionReady)

  const toastBox = el("toast")
  const showToast = session.toast && performance.now() < session.toastUntil
  toastBox.hidden = !showToast
  if (showToast) toastBox.textContent = session.toast

  const arrow = el("arrow")
  if (session.arrow) {
    arrow.hidden = false
    arrow.style.left = `${session.arrow.x}px`
    arrow.style.top = `${session.arrow.y}px`
    el("arrow-ico").style.transform = `rotate(${session.arrow.deg}deg)`
    el("arrow-txt").textContent = session.arrow.text
  } else {
    arrow.hidden = true
  }

  paintModal()
  paintMini()
}

function paintModal() {
  const modal = el("modal")
  if (session.modal === shownModal) return
  shownModal = session.modal
  if (!session.modal) {
    modal.hidden = true
    return
  }
  modal.hidden = false
  el("modal-kicker").textContent = session.modal.kicker
  el("modal-title").textContent = session.modal.title
  el("modal-body").textContent = session.modal.body
  const box = el("modal-actions")
  box.replaceChildren()
  for (const button of session.modal.buttons) {
    const node = document.createElement("button")
    node.type = "button"
    node.textContent = button.label
    if (button.id === "start" || button.id === "next" || button.id === "stay") node.className = "primary"
    node.addEventListener("click", () => {
      audio.unlock()
      const id = button.id
      if (id.startsWith("job-")) {
        const index = Number(id.slice(4))
        session.modal = null
        shownModal = null
        modal.hidden = true
        missions.startOne(index)
        return
      }
      missions.onModal(id)
    })
    box.appendChild(node)
  }
}

function paintMini() {
  const canvas = el<HTMLCanvasElement>("minimap")
  const ctx = canvas.getContext("2d")
  if (!ctx || !world.mini || world.width <= 1) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(world.mini, 0, 0, canvas.width, canvas.height)
  const sx = (session.px / world.width) * canvas.width
  const sy = (session.py / world.height) * canvas.height
  ctx.save()
  ctx.translate(sx, sy)
  ctx.rotate(session.angle)
  ctx.fillStyle = "#c4491d"
  ctx.beginPath()
  ctx.moveTo(7, 0)
  ctx.lineTo(-5, 4)
  ctx.lineTo(-5, -4)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  if (session.target && !session.inside) {
    ctx.fillStyle = "#f2c14e"
    ctx.beginPath()
    ctx.arc((session.target.x / world.width) * canvas.width, (session.target.y / world.height) * canvas.height, 3.5, 0, Math.PI * 2)
    ctx.fill()
  }
}
