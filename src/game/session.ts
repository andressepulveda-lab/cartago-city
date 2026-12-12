export type Phase =
  | "boot"
  | "idle"
  | "intro"
  | "pickup"
  | "deliver"
  | "race"
  | "checkpoint"
  | "flee"
  | "goto"
  | "inside"
  | "success"
  | "fail"
  | "free"

export interface ModalButton {
  label: string
  id: string
}

export interface ModalData {
  kicker: string
  title: string
  body: string
  buttons: ModalButton[]
}

export interface Target {
  x: number
  y: number
  r: number
}

export const session = {
  ready: false,
  error: "",
  paused: false,
  mode: "story" as "story" | "free",
  oneShot: false,
  missionIndex: 0,
  phase: "boot" as Phase,
  money: 20_000,
  stars: 0,
  timer: 0,
  timerOn: false,
  title: "Cartago",
  objective: "Cargando las calles…",
  actionLabel: "Acción",
  actionReady: false,
  hint: "",
  riding: false,
  vehicleKind: "" as "" | "moto" | "car",
  speed: 0,
  px: 0,
  py: 0,
  angle: 0,
  target: null as Target | null,
  place: "Cartago, Valle del Cauca",
  toast: "",
  toastUntil: 0,
  modal: null as ModalData | null,
  wantEnter: false,
  ensureRide: false,
  rivalActive: false,
  rivalDist: 0,
  kmh: 0,
  musicOn: false,
  muted: false,
  inside: false,
  wantExit: false,
  arrow: null as null | { x: number; y: number; deg: number; text: string },
}

export function toast(text: string, ms = 2600) {
  session.toast = text
  session.toastUntil = performance.now() + ms
}
