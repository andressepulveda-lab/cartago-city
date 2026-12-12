import Phaser from "phaser"
import { loadFacades, makeTextures } from "./assets"
import { ui } from "./ui"
import { world, type MapFile } from "./world"

export class Boot extends Phaser.Scene {
  constructor() {
    super("boot")
  }

  create() {
    void this.loadAll()
  }

  private async loadAll() {
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}map/cartago.json`)
      if (!res.ok) throw new Error("No se pudo leer el mapa.")
      const data = (await res.json()) as MapFile
      world.init(data)
      makeTextures(this)
      await loadFacades(this)
      ui.setReady()
    } catch (err) {
      ui.setError(err instanceof Error ? err.message : "No se pudo abrir el mapa.")
    }
  }
}
