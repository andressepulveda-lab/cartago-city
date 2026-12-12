import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type MeshStandardMaterialParameters } from "three"

function canvas(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas")
  c.width = w
  c.height = h
  const ctx = c.getContext("2d")
  if (!ctx) return new CanvasTexture(c)
  draw(ctx)
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  tex.wrapS = RepeatWrapping
  tex.wrapT = RepeatWrapping
  tex.anisotropy = 8
  return tex
}

function noise(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number) {
  const img = ctx.getImageData(0, 0, w, h)
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * amount
    img.data[i] = Math.max(0, Math.min(255, img.data[i] + n))
    img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + n))
    img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + n))
  }
  ctx.putImageData(img, 0, 0)
}

/** Muro de un piso: pañete y una ventana. Se repite en la fachada. */
export function wallTexture(base: string, frame: string) {
  return canvas(128, 128, (ctx) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, 128, 128)
    ctx.fillStyle = "#6a6258"
    ctx.fillRect(0, 108, 128, 20)
    ctx.fillStyle = frame
    ctx.fillRect(34, 28, 60, 62)
    ctx.fillStyle = "#d8e8ee"
    ctx.fillRect(40, 34, 22, 24)
    ctx.fillRect(66, 34, 22, 24)
    ctx.fillRect(40, 62, 22, 22)
    ctx.fillRect(66, 62, 22, 22)
    ctx.fillStyle = "rgba(255,255,255,.18)"
    ctx.fillRect(42, 36, 8, 14)
    noise(ctx, 128, 128, 14)
  })
}

export function roofTexture() {
  return canvas(128, 128, (ctx) => {
    ctx.fillStyle = "#a84832"
    ctx.fillRect(0, 0, 128, 128)
    ctx.strokeStyle = "#7a3224"
    ctx.lineWidth = 2
    for (let y = 8; y < 128; y += 16) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(128, y)
      ctx.stroke()
    }
    for (let x = 4; x < 128; x += 22) {
      ctx.strokeStyle = "rgba(60,20,14,.35)"
      ctx.strokeRect(x, 2, 16, 12)
      ctx.strokeRect(x - 8, 18, 16, 12)
    }
    noise(ctx, 128, 128, 18)
  })
}

export function stoneTexture() {
  return canvas(128, 128, (ctx) => {
    ctx.fillStyle = "#d9d3c6"
    ctx.fillRect(0, 0, 128, 128)
    ctx.strokeStyle = "#b7b0a2"
    ctx.lineWidth = 3
    for (let y = 0; y < 128; y += 32) {
      ctx.strokeRect(0, y, 128, 32)
      ctx.strokeRect(0, y, 64, 32)
      ctx.strokeRect(32, y + 16, 64, 16)
    }
    noise(ctx, 128, 128, 12)
  })
}

export const wallParams = {
  roughness: 0.86,
  metalness: 0.02,
} satisfies MeshStandardMaterialParameters

export const roofParams = {
  roughness: 0.78,
  metalness: 0.04,
} satisfies MeshStandardMaterialParameters
