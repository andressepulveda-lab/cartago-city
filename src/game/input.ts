export const controls = {
  x: 0,
  y: 0,
  actionEdge: false,
  hornEdge: false,
}

const keys = new Set<string>()

export function releaseControls() {
  keys.clear()
  controls.x = controls.y = 0
  controls.actionEdge = controls.hornEdge = false
}

export function attachKeyboard(suspended: () => boolean = () => false) {
  window.addEventListener("keydown", (e) => {
    if (suspended() || e.repeat) return
    if (e.code === "KeyE" || e.code === "Enter") {
      controls.actionEdge = true
      e.preventDefault()
    }
    if (e.code === "Space") {
      controls.hornEdge = true
      e.preventDefault()
    }
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault()
    keys.add(e.code)
  })
  window.addEventListener("keyup", (e) => {
    keys.delete(e.code)
  })
  window.addEventListener("blur", () => keys.clear())
}

export function readAxes() {
  let x = 0
  let y = 0
  if (keys.has("KeyA") || keys.has("ArrowLeft")) x -= 1
  if (keys.has("KeyD") || keys.has("ArrowRight")) x += 1
  if (keys.has("KeyW") || keys.has("ArrowUp")) y += 1
  if (keys.has("KeyS") || keys.has("ArrowDown")) y -= 1
  if (controls.x !== 0 || controls.y !== 0) {
    x = controls.x
    y = controls.y
  }
  return { x, y }
}

export function takeAction() {
  const v = controls.actionEdge
  controls.actionEdge = false
  return v
}

export function takeHorn() {
  const v = controls.hornEdge
  controls.hornEdge = false
  return v
}
