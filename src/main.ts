import Phaser from "phaser"
import "./style.css"
import { Auditorio } from "./game/auditorio"
import { Boot } from "./game/boot"
import { City } from "./game/city"
import { ui } from "./game/ui"

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  backgroundColor: "#d7c49a",
  banner: false,
  scale: {
    mode: Phaser.Scale.RESIZE,
    width: window.innerWidth,
    height: window.innerHeight,
  },
  render: { antialias: true, powerPreference: "high-performance" },
  scene: [Boot, City, Auditorio],
})

ui.mount(game)
