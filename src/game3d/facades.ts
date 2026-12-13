import type { Group } from "three"
import { paintFacade, type FacadeAnchor } from "./citymesh"

interface Slot {
  city: Group
  anchor: FacadeAnchor
  mesh: ReturnType<typeof paintFacade>
  revision: number
}
const slots = new Map<string, Slot>()

function dispose(slot: Slot) {
  const mesh = slot.mesh
  if (!mesh) return
  mesh.removeFromParent()
  mesh.geometry.dispose()
  mesh.material.map?.dispose()
  mesh.material.dispose()
  slot.mesh = null
}

/** Llamada única del motor al construir la ciudad. Ambos alias comparten el mismo plano. */
export function bindFacades(city: Group, anchors: FacadeAnchor[]) {
  for (const slot of new Set(slots.values())) {
    slot.revision++
    dispose(slot)
  }
  slots.clear()
  for (const anchor of anchors) {
    const slot = { city, anchor, mesh: null, revision: 0 }
    slots.set(anchor.id, slot)
    slots.set(anchor.facade, slot)
  }
}

export function listFacadeIds() {
  return Array.from(new Set(slots.values()), ({anchor}) => anchor.facade)
}

function replace(slot: Slot, image: HTMLImageElement) {
  const mesh = paintFacade(slot.anchor, image)
  if (!mesh) return false
  dispose(slot)
  slot.mesh = mesh
  slot.city.add(mesh)
  return true
}

// Una foto opcional del arranque nunca pisa una solicitud posterior.
export function setDefaultFacade(id: string, image: HTMLImageElement) {
  const slot = slots.get(id)
  return !!slot && slot.revision === 0 && replace(slot, image)
}

/** Solo fotos propias o con licencia para texturizar. null restaura la pared base. */
export async function applyFacadeTexture(buildingId: string, url: string | null): Promise<boolean> {
  const slot = slots.get(buildingId)
  if (!slot) return false
  const revision = ++slot.revision
  if (url === null) {
    dispose(slot)
    return true
  }
  if (!url.trim()) return false
  try {
    const image = new Image()
    image.crossOrigin = "anonymous"
    image.src = url
    await image.decode()
    return revision === slot.revision && replace(slot, image)
  } catch {
    return false
  }
}

/** Grupo de la ciudad donde viven las fachadas. Solo lectura: lo usa src/streetview/facadeLoader.ts para añadir sus cuadros. */
export function facadeParent(): Group | null {
  for (const slot of slots.values()) return slot.city
  return null
}
