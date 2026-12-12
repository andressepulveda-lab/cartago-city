import Phaser from "phaser"
import { world } from "./world"

const FACADE_IDS = [
  "plaza-de-bolivar",
  "casa-del-virrey",
  "catedral",
  "galeria",
  "puente",
  "coliseo",
  "alcaldia",
  "parque-isleta",
  "san-jorge",
  "santiago-plaza",
  "pantalla-charla",
]

function canvas(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas")
  c.width = w
  c.height = h
  const ctx = c.getContext("2d")
  if (!ctx) return c
  draw(ctx)
  return c
}

function add(scene: Phaser.Scene, key: string, source: HTMLCanvasElement) {
  if (scene.textures.exists(key)) scene.textures.remove(key)
  scene.textures.addCanvas(key, source)
}

export function makeTextures(scene: Phaser.Scene) {
  add(scene, "player", drawPlayer())
  add(scene, "moto", drawMoto("#e23b2f", "#2a2a2a"))
  add(scene, "moto-police", drawMoto("#f4f7f2", "#1f8a4c"))
  add(scene, "moto-rival", drawMoto("#c026d3", "#f6d34d"))
  add(scene, "car", drawCar("#2c6cb0"))
  add(scene, "car-traffic", drawCar("#d8d2c6"))
  add(scene, "ped", drawPed())
  add(scene, "cone", drawCone())
  for (const lm of world.landmarks) {
    add(scene, `billboard-${lm.facade}`, drawBillboard(lm.name, lm.id === "santiago"))
  }
}

export async function loadFacades(scene: Phaser.Scene) {
  await Promise.all(
    FACADE_IDS.map(async (id) => {
      for (const ext of ["png", "jpg", "jpeg", "webp"]) {
        const img = await tryImage(`${import.meta.env.BASE_URL}facades/${id}.${ext}`)
        if (!img) continue
        const key = `facade-${id}`
        if (scene.textures.exists(key)) scene.textures.remove(key)
        scene.textures.addImage(key, img)
        return
      }
    }),
  )
}

function tryImage(url: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img.naturalWidth > 0 ? img : null)
    img.onerror = () => resolve(null)
    img.src = url
  })
}

function drawPlayer() {
  return canvas(48, 48, (ctx) => {
    ctx.fillStyle = "rgba(40,30,20,.28)"
    ctx.beginPath()
    ctx.ellipse(24, 40, 12, 5, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = "#f2c14e"
    ctx.beginPath()
    ctx.arc(22, 26, 10, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = "#2a2118"
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = "#6b3a22"
    ctx.beginPath()
    ctx.arc(22, 16, 8, Math.PI, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = "#f1c7a4"
    ctx.beginPath()
    ctx.arc(22, 18, 7, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = "#2a2118"
    ctx.beginPath()
    ctx.moveTo(28, 18)
    ctx.lineTo(40, 20)
    ctx.lineTo(28, 23)
    ctx.fill()
  })
}

function drawMoto(body: string, accent: string) {
  return canvas(64, 36, (ctx) => {
    ctx.fillStyle = "rgba(40,30,20,.25)"
    ctx.beginPath()
    ctx.ellipse(32, 30, 22, 4, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = "#1b1b1b"
    ctx.beginPath()
    ctx.arc(14, 22, 7, 0, Math.PI * 2)
    ctx.arc(50, 22, 7, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = "#d9d4cc"
    ctx.beginPath()
    ctx.arc(14, 22, 3, 0, Math.PI * 2)
    ctx.arc(50, 22, 3, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = body
    ctx.beginPath()
    ctx.roundRect(16, 12, 30, 12, 5)
    ctx.fill()
    ctx.fillStyle = accent
    ctx.fillRect(18, 16, 26, 3)
    ctx.strokeStyle = "#241814"
    ctx.lineWidth = 2
    ctx.strokeRect(17, 13, 28, 10)
  })
}

function drawCar(color: string) {
  return canvas(78, 40, (ctx) => {
    ctx.fillStyle = "rgba(40,30,20,.25)"
    ctx.beginPath()
    ctx.ellipse(39, 34, 28, 4, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = "#1b1b1b"
    ctx.beginPath()
    ctx.arc(16, 26, 6, 0, Math.PI * 2)
    ctx.arc(62, 26, 6, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.roundRect(10, 10, 58, 18, 6)
    ctx.fill()
    ctx.fillStyle = "#d7eef8"
    ctx.beginPath()
    ctx.moveTo(40, 13)
    ctx.lineTo(58, 13)
    ctx.lineTo(54, 24)
    ctx.lineTo(40, 24)
    ctx.fill()
    ctx.strokeStyle = "#241814"
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.roundRect(10, 10, 58, 18, 6)
    ctx.stroke()
  })
}

function drawPed() {
  return canvas(28, 28, (ctx) => {
    ctx.fillStyle = "rgba(40,30,20,.25)"
    ctx.beginPath()
    ctx.ellipse(14, 24, 7, 3, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = "#f4f1ea"
    ctx.beginPath()
    ctx.arc(14, 15, 7, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = "#241814"
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = "#f1c7a4"
    ctx.beginPath()
    ctx.arc(14, 9, 4.5, 0, Math.PI * 2)
    ctx.fill()
  })
}

function drawCone() {
  return canvas(16, 20, (ctx) => {
    ctx.fillStyle = "#f0a202"
    ctx.beginPath()
    ctx.moveTo(8, 1)
    ctx.lineTo(15, 18)
    ctx.lineTo(1, 18)
    ctx.fill()
    ctx.fillStyle = "#f4f1ea"
    ctx.fillRect(3, 10, 10, 2)
  })
}

function drawBillboard(title: string, mall: boolean) {
  return canvas(120, 72, (ctx) => {
    ctx.fillStyle = mall ? "#1f4d63" : "#f4efe4"
    ctx.beginPath()
    ctx.roundRect(2, 2, 116, 68, 8)
    ctx.fill()
    ctx.strokeStyle = mall ? "#f4efe4" : "#6b3a22"
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.fillStyle = mall ? "#d7eef8" : "#c45c38"
    const windows = 3 + (title.length % 2)
    for (let i = 0; i < windows; i++) {
      ctx.fillRect(16 + i * 28, 16, 16, 18)
    }
    ctx.fillStyle = mall ? "#f2c14e" : "#6b3a22"
    ctx.fillRect(48, 42, 22, 22)
  })
}
