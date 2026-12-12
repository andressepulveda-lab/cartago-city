import { Group, Object3D } from "three"
import type { Landmark } from "../game/world"

interface SplatEntry {
  id: string
  file: string
}

/**
 * Ganchos para escaneos gaussianos (Spark / three.js).
 * Si public/splats/manifest.json lista un lugar, se crea un grupo vacío
 * `splat:<id>` en la coordenada del hito. Más adelante se monta el splat ahí
 * sin mover el resto de la ciudad. Ver public/splats/LEEME.txt.
 */
export async function prepareSplatHooks(parent: Object3D, landmarks: Landmark[]) {
  const root = new Group()
  root.name = "splat-hooks"
  let listed: SplatEntry[] = []
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}splats/manifest.json`)
    if (res.ok) listed = (await res.json()) as SplatEntry[]
  } catch {
    listed = []
  }
  for (const item of listed) {
    const lm = landmarks.find((l) => l.facade === item.id || l.id === item.id)
    if (!lm) continue
    const hook = new Group()
    hook.name = `splat:${item.id}`
    hook.position.set(lm.x, 0, lm.y)
    hook.userData.splatFile = `${import.meta.env.BASE_URL}splats/${item.file}`
    root.add(hook)
  }
  parent.add(root)
  return root
}
