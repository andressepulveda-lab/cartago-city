import "./style.css"
import { world, type MapFile } from "./game/world"
import { ui } from "./game/ui"
import { begin, boot3d } from "./game3d/play"
import { loadPrivateFacades } from "./streetview/facadeLoader"

const parent = document.getElementById("game")
if (!parent) throw new Error("falta el lienzo")

void boot()

async function boot() {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}map/cartago.json`)
    if (!res.ok) throw new Error("No se pudo leer el mapa.")
    world.init((await res.json()) as MapFile)
    await boot3d(parent!)
    void loadPrivateFacades()
    ui.mount({ start: begin })
    ui.setReady()
  } catch (err) {
    ui.setError(err instanceof Error ? err.message : "No se pudo abrir la ciudad.")
  }
}
