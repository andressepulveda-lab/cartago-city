import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshStandardMaterial, SRGBColorSpace, TextureLoader } from "three"
import { applyFacadeTexture, facadeParent } from "../game3d/facades"

/**
 * Fachadas privadas de Street View, solo para la charla.
 * Si /private-facades/map.json no existe (la compilación pública), no hace nada.
 * Las imágenes viven en public/private-facades/, que git ignora, y nunca se suben.
 */

interface MapEntry {
  id: string
  url: string
}
interface MapFile {
  attribution?: string
  entries?: MapEntry[]
}
interface StreetQuad {
  a: number
  x: number
  z: number
  nx: number
  nz: number
  w: number
  y0: number
  y1: number
  u0: number
  u1: number
  v0: number
  v1: number
}
interface StreetFile {
  attribution?: string
  atlases: { url: string }[]
  quads: StreetQuad[]
}

const base = () => import.meta.env.BASE_URL + "private-facades/"

/** Vite devuelve index.html con 200 para rutas que no existen: solo vale un JSON de verdad. */
async function readJson<T>(name: string): Promise<T | null> {
  try {
    const res = await fetch(base() + name, { cache: "no-store" })
    if (!res.ok) return null
    if (!(res.headers.get("content-type") ?? "").includes("json")) return null
    return (await res.json()) as T
  } catch {
    return null
  }
}

function showAttribution(text: string) {
  if (document.getElementById("sv-private-attribution")) return
  const el = document.createElement("div")
  el.id = "sv-private-attribution"
  el.textContent = text
  el.style.cssText =
    "position:fixed;left:10px;bottom:8px;z-index:30;padding:3px 8px;font:11px/1.3 system-ui,sans-serif;" +
    "color:#fff;background:rgba(0,0,0,.55);border-radius:4px;pointer-events:none"
  document.body.appendChild(el)
}

function addStreetFacades(street: StreetFile) {
  const parent = facadeParent()
  if (!parent || street.quads.length === 0) return 0
  const loader = new TextureLoader()
  const byAtlas = new Map<number, StreetQuad[]>()
  for (const q of street.quads) {
    const list = byAtlas.get(q.a) ?? []
    list.push(q)
    byAtlas.set(q.a, list)
  }
  let count = 0
  for (const [index, quads] of byAtlas) {
    const atlas = street.atlases[index]
    if (!atlas) continue
    const pos: number[] = []
    const nor: number[] = []
    const uv: number[] = []
    for (const q of quads) {
      // el plano de Three crece hacia (nz, -nx) mirando desde afuera; 7 cm separan el cuadro de la pared
      const rx = q.nz
      const rz = -q.nx
      const cx = q.x + q.nx * 0.07
      const cz = q.z + q.nz * 0.07
      const lx = cx - (rx * q.w) / 2
      const lz = cz - (rz * q.w) / 2
      const rxp = cx + (rx * q.w) / 2
      const rzp = cz + (rz * q.w) / 2
      const bl = [lx, q.y0, lz, q.u0, q.v0]
      const br = [rxp, q.y0, rzp, q.u1, q.v0]
      const tr = [rxp, q.y1, rzp, q.u1, q.v1]
      const tl = [lx, q.y1, lz, q.u0, q.v1]
      for (const p of [bl, br, tr, bl, tr, tl]) {
        pos.push(p[0], p[1], p[2])
        nor.push(q.nx, 0, q.nz)
        uv.push(p[3], p[4])
      }
      count++
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3))
    geometry.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3))
    geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2))
    const map = loader.load(base() + atlas.url)
    map.colorSpace = SRGBColorSpace
    map.anisotropy = 8
    const material = new MeshStandardMaterial({
      map,
      // la foto ya trae su luz: un poco de emisión evita que la escena la oscurezca
      emissive: 0xffffff,
      emissiveMap: map,
      emissiveIntensity: 0.4,
      roughness: 0.9,
      metalness: 0,
      side: DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
    const mesh = new Mesh(geometry, material)
    mesh.name = "sv-calle-" + index
    mesh.receiveShadow = true
    parent.add(mesh)
  }
  return count
}

/** Llamar una vez, después de boot3d. Devuelve cuántas fachadas con foto quedaron activas. */
export async function loadPrivateFacades(): Promise<number> {
  const map = await readJson<MapFile>("map.json")
  const street = await readJson<StreetFile>("street.json")
  if (!map && !street) return 0
  let active = 0
  for (const entry of map?.entries ?? []) {
    if (await applyFacadeTexture(entry.id, base() + entry.url)) active++
  }
  if (street) active += addStreetFacades(street)
  if (active > 0) showAttribution(map?.attribution ?? street?.attribution ?? "Imágenes © Google Street View")
  return active
}
