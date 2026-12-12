import { importLibrary, setOptions } from "@googlemaps/js-api-loader"
import { toast } from "../game/session"
import { world } from "../game/world"
import { STREET_LANDMARKS, type StreetLandmark } from "./landmarks"
import "./overlay.css"

/** Texto exacto cuando no hay clave. El juego sigue funcionando. */
export const STREET_VIEW_UNCONFIGURED = "Street View no configurado"

const NO_COVERAGE = "Por aquí no hay fotos de Street View. Puede que Google todavía no haya pasado cerca de este punto."
const REQUEST_FAILED = "No se pudo abrir Street View. Revise la conexión. El juego sigue donde lo dejó."
const SEARCHING = "Buscando la panorámica más cercana…"

const HELD_KEYS = ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "KeyE", "Enter"]

let holds = false
let playing = false
let blocked = false
let nearest: StreetLandmark | null = null
let mounted = false
let optionsReady = false
let requestToken = 0
let panorama: google.maps.StreetViewPanorama | null = null

let root: HTMLElement
let titleEl: HTMLElement
let subEl: HTMLElement
let statusEl: HTMLElement
let statusText: HTMLElement
let panoEl: HTMLElement
let copyEl: HTMLElement
let chip: HTMLButtonElement
let chipName: HTMLElement

export function streetViewHoldsWorld() {
  return holds
}

export function tickStreetView(state: { x: number; z: number; playing: boolean; blocked: boolean }) {
  if (!mounted) mount()
  playing = state.playing
  blocked = state.blocked
  nearest = state.playing && !state.blocked && !holds ? findNearest(state.x, state.z) : null
  chip.hidden = !nearest
  if (nearest) chipName.textContent = nearest.name
}

function mapsApiKey() {
  const raw = import.meta.env.VITE_GOOGLE_MAPS_API_KEY
  return typeof raw === "string" ? raw.trim() : ""
}

function findNearest(x: number, z: number) {
  let best: StreetLandmark | null = null
  let bestD = Infinity
  for (const place of STREET_LANDMARKS) {
    const spot = world.landmarks.find((l) => l.facade === place.id || l.id === place.gameId)
    if (!spot) continue
    const distance = Math.hypot(spot.doorX - x, spot.doorY - z)
    if (distance <= place.approach && distance < bestD) {
      best = place
      bestD = distance
    }
  }
  return best
}

function mount() {
  mounted = true
  root = document.createElement("div")
  root.id = "streetview-root"
  root.hidden = true
  root.setAttribute("role", "dialog")
  root.setAttribute("aria-modal", "true")
  root.setAttribute("aria-labelledby", "sv-title")
  root.innerHTML = `
    <div class="sv-bar">
      <div>
        <p class="sv-kicker">Calle real · Google Street View</p>
        <h2 id="sv-title"></h2>
        <p id="sv-sub"></p>
      </div>
      <button class="sv-close" type="button">Volver al juego</button>
    </div>
    <div id="sv-stage">
      <div id="sv-pano"></div>
      <div id="sv-status" role="status"><p></p></div>
    </div>
    <p class="sv-legal">Las fotos, cuando hay cobertura, las pide en vivo el visor oficial de Google. El juego no las descarga ni las guarda. El logo y la atribución de Google permanecen visibles.</p>
  `
  document.body.appendChild(root)
  titleEl = root.querySelector("#sv-title") as HTMLElement
  subEl = root.querySelector("#sv-sub") as HTMLElement
  statusEl = root.querySelector("#sv-status") as HTMLElement
  statusText = statusEl.querySelector("p") as HTMLElement
  panoEl = root.querySelector("#sv-pano") as HTMLElement
  copyEl = root.querySelector(".sv-legal") as HTMLElement
  root.querySelector(".sv-close")?.addEventListener("click", closeStreetView)

  chip = document.createElement("button")
  chip.id = "streetview-chip"
  chip.type = "button"
  chip.hidden = true
  chip.innerHTML = `<span>V · Calle real</span><strong></strong>`
  chipName = chip.querySelector("strong") as HTMLElement
  chip.addEventListener("click", () => {
    void openStreetView()
  })
  document.body.appendChild(chip)

  window.addEventListener("keydown", onKey, true)
  window.addEventListener("resize", () => {
    if (!holds || !panorama || typeof google === "undefined") return
    google.maps.event.trigger(panorama, "resize")
  })
}

function onKey(event: KeyboardEvent) {
  if (event.repeat) return
  if (event.code === "Escape") {
    if (!holds) return
    event.preventDefault()
    closeStreetView()
    return
  }
  if (event.code !== "KeyV") return
  event.preventDefault()
  if (holds) closeStreetView()
  else void openStreetView()
}

function releaseHeldKeys() {
  for (const code of HELD_KEYS) {
    window.dispatchEvent(new KeyboardEvent("keyup", { code, bubbles: true }))
  }
}

async function openStreetView() {
  if (holds || !playing || blocked) return
  if (!nearest) {
    toast("Acérquese a un lugar emblemático y pulse V para ver la calle real.")
    return
  }
  const place = nearest
  holds = true
  requestToken += 1
  const token = requestToken
  releaseHeldKeys()
  chip.hidden = true
  titleEl.textContent = place.name
  subEl.textContent = "Coordenadas aproximadas. Se busca el panorama más cercano."
  copyEl.textContent = "Las fotos, cuando hay cobertura, las pide en vivo el visor oficial de Google. El juego no las descarga ni las guarda. El logo y la atribución de Google permanecen visibles."
  root.hidden = false
  root.dataset.state = "loading"
  showStatus(SEARCHING)
  const closeBtn = root.querySelector(".sv-close")
  if (closeBtn instanceof HTMLElement) closeBtn.focus()

  if (!mapsApiKey()) {
    root.dataset.state = "unconfigured"
    showStatus(STREET_VIEW_UNCONFIGURED)
    return
  }

  try {
    await showLivePanorama(place, token)
  } catch {
    if (token !== requestToken) return
    root.dataset.state = "error"
    showStatus(REQUEST_FAILED)
  }
}

function closeStreetView() {
  if (!holds) return
  holds = false
  requestToken += 1
  root.hidden = true
  root.dataset.state = "closed"
  panorama?.setVisible(false)
  releaseHeldKeys()
}

function showStatus(text: string) {
  statusText.textContent = text
  statusEl.hidden = false
  panorama?.setVisible(false)
}

async function showLivePanorama(place: StreetLandmark, token: number) {
  const street = await loadStreetLibrary()
  if (token !== requestToken) return
  if (!panorama) {
    panorama = new street.StreetViewPanorama(panoEl, {
      visible: false,
      addressControl: true,
      linksControl: true,
      panControl: true,
      zoomControl: true,
      fullscreenControl: false,
      imageDateControl: true,
      showRoadLabels: true,
      disableDefaultUI: false,
      clickToGo: true,
      motionTracking: false,
      motionTrackingControl: false,
    })
  }

  // El id de panorama solo vive en el visor, durante esta apertura.
  // No se escribe en disco, en caché del juego ni en el repositorio.
  const service = new street.StreetViewService()
  let reported = false
  const pending = service.getPanorama(
    {
      location: { lat: place.lat, lng: place.lng },
      radius: place.radius,
      preference: street.StreetViewPreference.NEAREST,
      sources: [street.StreetViewSource.OUTDOOR],
    },
    (data, status) => {
      if (token !== requestToken) return
      reported = true
      const panoId = data?.location?.pano
      if (status === street.StreetViewStatus.OK && panoId && panorama) {
        const from = data.location?.latLng
        panorama.setPano(panoId)
        panorama.setPov({
          heading: from ? headingToward(from.lat(), from.lng(), place.lat, place.lng) : (data.tiles?.centerHeading ?? 0),
          pitch: 2,
        })
        panorama.setZoom(1)
        panorama.setVisible(true)
        statusEl.hidden = true
        root.dataset.state = "live"
        const where = data.location?.shortDescription || data.location?.description
        if (where) subEl.textContent = where
        if (data.copyright) copyEl.textContent = `${data.copyright} · El logo de Google se deja visible. Las fotos no se guardan en el juego.`
        requestAnimationFrame(() => {
          if (panorama && typeof google !== "undefined") google.maps.event.trigger(panorama, "resize")
        })
        return
      }
      const empty = status === street.StreetViewStatus.ZERO_RESULTS || (status === street.StreetViewStatus.OK && !panoId)
      root.dataset.state = empty ? "empty" : "error"
      showStatus(empty ? NO_COVERAGE : REQUEST_FAILED)
    },
  )
  try {
    await pending
  } catch {
    if (token !== requestToken || reported) return
    root.dataset.state = "error"
    showStatus(REQUEST_FAILED)
  }
}

async function loadStreetLibrary() {
  const key = mapsApiKey()
  if (!key) throw new Error("sin clave")
  if (!optionsReady) {
    setOptions({ key, v: "weekly", language: "es", region: "CO" })
    optionsReady = true
  }
  return importLibrary("streetView")
}

function headingToward(fromLat: number, fromLng: number, toLat: number, toLng: number) {
  const φ1 = (fromLat * Math.PI) / 180
  const φ2 = (toLat * Math.PI) / 180
  const Δλ = ((toLng - fromLng) * Math.PI) / 180
  const y = Math.sin(Δλ) * Math.cos(φ2)
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ)
  return (Math.atan2(y, x) * 180) / Math.PI
}
