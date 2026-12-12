import { audio } from "./audio"
import { pesos } from "./format"
import { session, toast } from "./session"
import { world } from "./world"

interface Def {
  id: string
  title: string
  intro: string
  time: number
  reward: number
  success: string
  kind: "fetch" | "passenger" | "race" | "checkpoint" | "talk"
  pickup?: string
  drop?: string
}

export const STORY: Def[] = [
  {
    id: "pandebono",
    title: "Pandebono caliente",
    intro: "En la iglesia de San Jorge acaban de sacar pandebonos del horno. Llévelos a la Casa del Virrey antes de que se enfríen. Queda cerquita: puede ir a pie.",
    time: 80,
    reward: 12_000,
    success: "Llegaron calientes. En la Casa del Virrey le pagan y le dicen «que Dios le pague».",
    kind: "fetch",
    pickup: "sanjorge",
    drop: "virrey",
  },
  {
    id: "cholado",
    title: "Cholado de la galería",
    intro: "En la galería le apartaron un cholado bien cargado de hielo. Llévelo a la Plaza de Bolívar antes de que se vuelva agua. En moto se alcanza. A pie, se le derrite.",
    time: 140,
    reward: 20_000,
    success: "El cholado llegó con hielo. En la plaza alguien aplaude. O eso parece.",
    kind: "fetch",
    pickup: "galeria",
    drop: "bolivar",
  },
  {
    id: "pasajero",
    title: "Doña Maruja",
    intro: "Doña Maruja sale de la Alcaldía y va para la Casa del Virrey. No camina: dice que el sol está bravísimo. Súbala a la moto o al carro y llévela hasta la puerta.",
    time: 120,
    reward: 18_000,
    success: "Doña Maruja se baja feliz. «Mijo, qué carrera tan suave», dice, y le deja el pasaje.",
    kind: "passenger",
    pickup: "alcaldia",
    drop: "virrey",
  },
  {
    id: "carrera",
    title: "Carrera al puente",
    intro: "La moto rayada lo reta: el primero en cruzar el Puente del río La Vieja se queda con el prestigio. El puente queda al norte, por donde la vía se va para Cerritos.",
    time: 180,
    reward: 25_000,
    success: "Cruzó el río primero. Desde el puente se ve La Vieja: el río, no la señora.",
    kind: "race",
  },
  {
    id: "reten",
    title: "El retén",
    intro: "Hay un retén de tránsito en la vía del puente. Si pasa despacio, lo saludan y sigue. Si se lo vuela, le toca esconderse en el Parque La Isleta hasta que lo pierdan. Aquí no hay disparos: hay multa.",
    time: 160,
    reward: 8_000,
    success: "Buenas tardes, siga derecho. Ni multa ni susto.",
    kind: "checkpoint",
  },
  {
    id: "charla",
    title: "Llega a la charla a tiempo",
    intro: "Lo están esperando en el auditorio del Santiago Plaza, calle 14. Entre por la fachada, cruce entre las sillas y suba a la tarima antes de que lo presenten. La ciudad es grande: vaya en moto.",
    time: 200,
    reward: 30_000,
    success: "Llegó a tiempo. Tarima, sillas y pantalla: desde aquí se cuenta cómo se armaron estas calles.",
    kind: "talk",
  },
]

let slowHold = 0
let fleeHold = 0
let blasted = false
let stageTold = false
const RIVAL_SPEED = 14.2

function current(): Def | null {
  if (session.phase === "free" || session.phase === "idle" || session.phase === "boot") return null
  return STORY[session.missionIndex] ?? null
}

function aimDoor(id: string, r: number, text: string) {
  const l = world.landmark(id)
  session.target = { x: l.doorX, y: l.doorY, r }
  session.objective = text
}

function show(modal: sessionModal) {
  session.modal = modal
  session.paused = true
}

type sessionModal = NonNullable<typeof session.modal>

export const missions = {
  startStory() {
    session.mode = "story"
    session.oneShot = false
    session.missionIndex = 0
    session.money = 20_000
    session.stars = 0
    session.riding = false
    this.openIntro()
  },

  startFree() {
    session.mode = "free"
    session.oneShot = false
    session.phase = "free"
    session.paused = false
    session.timerOn = false
    session.modal = null
    session.target = null
    session.rivalActive = false
    session.title = "Paseo libre"
    session.objective = "Monte una moto, cruce el río o entre al Santiago Plaza."
    session.money = 20_000
    session.stars = 0
  },

  startOne(index: number) {
    session.mode = "free"
    session.oneShot = true
    session.missionIndex = index
    session.stars = 0
    this.openIntro()
  },

  openIntro() {
    if (session.inside) session.wantExit = true
    const m = STORY[session.missionIndex]
    session.phase = "intro"
    session.timerOn = false
    session.rivalActive = false
    session.target = null
    session.title = m.title
    session.objective = "Lea el mandado"
    slowHold = 0
    fleeHold = 0
    blasted = false
    show({
      kicker: session.oneShot ? "Mandado suelto" : `Mandado ${session.missionIndex + 1} de ${STORY.length}`,
      title: m.title,
      body: m.intro,
      buttons: [{ label: "Listo", id: "start" }],
    })
  },

  onModal(id: string) {
    session.modal = null
    if (id === "start") this.begin()
    else if (id === "next") {
      session.missionIndex += 1
      if (session.missionIndex >= STORY.length) this.victory()
      else this.openIntro()
    } else if (id === "retry") this.retry()
    else if (id === "skip") {
      if (session.oneShot || session.missionIndex >= STORY.length - 1) this.backToFree()
      else {
        session.missionIndex += 1
        this.openIntro()
      }
    } else if (id === "free" || id === "roam") this.backToFree()
    else if (id === "stay") {
      session.phase = "free"
      session.mode = "free"
      session.paused = false
      session.timerOn = false
      session.target = null
      session.title = "En la tarima"
      session.objective = "Quédese un rato. La salida está atrás."
    } else if (id === "again") {
      this.startStory()
    }
  },

  begin() {
    const m = STORY[session.missionIndex]
    session.paused = false
    session.timer = m.time
    session.timerOn = true
    session.title = m.title
    session.rivalActive = false
    session.rivalDist = 0
    session.ensureRide = m.kind !== "fetch" || m.id === "cholado"
    if (m.kind === "fetch") {
      session.phase = "pickup"
      aimDoor(m.pickup!, 12, m.id === "cholado" ? "Recoja el cholado en la galería" : "Recoja los pandebonos en San Jorge")
    } else if (m.kind === "passenger") {
      session.phase = "pickup"
      aimDoor("alcaldia", 12, "Recoja a doña Maruja en la Alcaldía")
    } else if (m.kind === "race") {
      session.phase = "race"
      session.rivalActive = true
      session.rivalDist = 0
      aimDoor("puente", 18, "Llegue primero al Puente del río La Vieja")
    } else if (m.kind === "checkpoint") {
      session.phase = "checkpoint"
      const c = world.checkpoint
      session.target = c ? { x: c.x, y: c.y, r: 14 } : null
      session.objective = "Llegue al retén y pase despacio"
    } else {
      session.phase = "goto"
      aimDoor("santiago", 10, "Llega a la charla a tiempo: entre al Santiago Plaza")
    }
  },

  retry() {
    const m = STORY[session.missionIndex]
    session.paused = false
    session.timer = session.phase === "inside" || session.phase === "fail" ? m.time : m.time
    session.timerOn = true
    slowHold = 0
    fleeHold = 0
    blasted = false
    session.rivalDist = 0
    if (m.kind === "talk" && session.phase === "fail" && session.place.includes("Auditorio")) {
      session.phase = "inside"
      session.objective = "Siga la alfombra hasta la tarima"
      session.target = null
      return
    }
    this.begin()
  },

  tick(dt: number) {
    if (session.paused) return
    if (session.phase === "free" || session.phase === "intro" || session.phase === "success" || session.phase === "fail" || session.phase === "idle") {
      return
    }
    this.tickTimer(dt)
    if (session.paused) return
    const m = current()
    if (!m) return

    if (m.kind === "race" && session.phase === "race") {
      if (closeTo("puente", 18)) {
        this.win(m.success, m.reward)
        return
      }
      session.rivalDist += RIVAL_SPEED * dt
      if (session.rivalDist >= world.routeLength("race") && world.routeLength("race") > 0) {
        this.lose("La moto rayada cruzó primero. En Cartago la moto no perdona. ¿Otra vez?")
      }
    }

    if (m.kind === "checkpoint" && session.phase === "checkpoint" && world.checkpoint) {
      const c = world.checkpoint
      const d = Math.hypot(session.px - c.x, session.py - c.y)
      if (d < 13) {
        if (session.speed > 8 && !blasted) {
          blasted = true
          session.phase = "flee"
          session.stars = Math.max(session.stars, 2)
          const park = world.landmark("isleta")
          session.target = { x: park.x, y: park.y, r: 26 }
          session.objective = "Se voló el retén. Escóndase en La Isleta."
          toast("¡El tránsito lo vio! Para el parque, sin mirar atrás.")
          audio.bump()
        } else if (session.speed < 2.2 && !blasted) {
          slowHold += dt
          session.objective = "Así, despacito…"
          if (slowHold >= 1.15) this.win(m.success, m.reward)
        } else {
          slowHold = 0
        }
      } else {
        slowHold = 0
      }
    }

    if (session.phase === "flee") {
      const park = world.landmark("isleta")
      const d = Math.hypot(session.px - park.x, session.py - park.y)
      if (d < 26 && session.speed < 7) {
        fleeHold += dt
        session.objective = "Quédese quieto entre los árboles"
        if (fleeHold >= 2.4) {
          this.win("Entre los árboles de La Isleta se les perdió. El río hace el resto.", 15_000)
        }
      } else {
        fleeHold = Math.max(0, fleeHold - dt * 0.5)
      }
    }
  },

  tickTimer(dt: number) {
    if (session.paused || !session.timerOn) return
    if (session.phase === "fail" || session.phase === "success" || session.phase === "intro" || session.phase === "free") return
    session.timer -= dt
    if (session.timer <= 0) {
      const talk = current()?.kind === "talk"
      this.lose(talk ? "Se acabó el tiempo. La charla empezó sin usted." : "Se acabó el tiempo.")
    }
  },

  tryAction(): boolean {
    if (session.paused) return false
    const m = current()
    if (!m) return false
    if ((m.kind === "fetch" || m.kind === "passenger") && session.phase === "pickup") {
      if (!closeTo(m.pickup!, 9)) return false
      if (session.speed > 6) {
        toast("Frene un poquito, que se le riega.")
        return true
      }
      if (m.kind === "passenger" && !session.riding) {
        toast("Doña Maruja no se va a pie. Monte en algo.")
        return true
      }
      session.phase = "deliver"
      const dropText =
        m.kind === "passenger"
          ? "Lleve a doña Maruja a la Casa del Virrey"
          : m.id === "cholado"
            ? "Lleve el cholado a la Plaza de Bolívar"
            : "Lleve los pandebonos a la Casa del Virrey"
      aimDoor(m.drop!, 12, dropText)
      toast(m.kind === "passenger" ? "Doña Maruja se acomoda. «Sin afán, pero sin pausa.»" : "Listo el pedido. Ahora sí, a entregarlo.")
      audio.ok()
      return true
    }
    if ((m.kind === "fetch" || m.kind === "passenger") && session.phase === "deliver") {
      if (!closeTo(m.drop!, 9)) return false
      if (session.speed > 6) {
        toast("Frene para entregar.")
        return true
      }
      if (m.kind === "passenger" && !session.riding) {
        toast("¿Y doña Maruja? Tiene que llegar en el vehículo.")
        return true
      }
      this.win(m.success, m.reward)
      return true
    }
    if (m.kind === "talk" && session.phase === "goto") {
      if (!closeTo("santiago", 11)) return false
      if (session.riding) {
        toast("Bájese para entrar al centro comercial.")
        return false
      }
      session.phase = "inside"
      session.objective = "Siga la alfombra hasta la tarima"
      session.target = null
      session.wantEnter = true
      return true
    }
    return false
  },

  reachStage() {
    const m = current()
    if (m?.kind === "talk" && session.phase === "inside") {
      this.win(m.success, m.reward)
      return
    }
    if (!stageTold) {
      stageTold = true
      toast("Se paró en la tarima del Santiago Plaza. Si esto fuera la charla, aquí es donde saludan.")
      audio.ok()
    }
  },

  win(text: string, reward: number) {
    if (session.phase === "success" || session.phase === "fail") return
    session.phase = "success"
    session.timerOn = false
    session.rivalActive = false
    session.money += reward
    session.target = null
    audio.ok()
    const last = !session.oneShot && session.missionIndex >= STORY.length - 1
    const buttons = last
      ? [
          { label: "Quedarme en la tarima", id: "stay" },
          { label: "Salir a pasear", id: "free" },
          { label: "Otra vez desde el principio", id: "again" },
        ]
      : session.oneShot
        ? [{ label: "Seguir paseando", id: "roam" }]
        : [{ label: "Siguiente mandado", id: "next" }]
    show({
      kicker: last ? "Recorrido listo" : "Mandado cumplido",
      title: last ? "Llegó a la charla" : STORY[session.missionIndex].title,
      body: `${text}\n\nLe pagan ${pesos(reward)}. Lleva ${pesos(session.money)}.`,
      buttons,
    })
  },

  lose(text: string) {
    if (session.phase === "success" || session.phase === "fail" || session.phase === "intro") return
    session.phase = "fail"
    session.timerOn = false
    session.rivalActive = false
    session.paused = true
    audio.bump()
    show({
      kicker: "Todavía no",
      title: STORY[session.missionIndex]?.title ?? "Mandado",
      body: text,
      buttons: [
        { label: "Reintentar", id: "retry" },
        { label: "Saltar mandado", id: "skip" },
      ],
    })
  },

  victory() {
    session.phase = "free"
    session.timerOn = false
    session.paused = true
    show({
      kicker: "Cartago",
      title: "Eso era todo",
      body: "Recorrió la villa: del pandebono al puente, y del puente a la tarima. La ciudad sigue abierta.",
      buttons: [{ label: "Seguir paseando", id: "free" }],
    })
  },

  backToFree() {
    session.mode = "free"
    session.oneShot = false
    session.phase = "free"
    session.paused = false
    session.timerOn = false
    session.modal = null
    session.target = null
    session.rivalActive = false
    session.title = "Paseo libre"
    session.objective = "La ciudad es suya. El auditorio del Santiago Plaza sigue abierto."
    if (session.inside) session.wantExit = true
  },

  caught() {
    const fine = 10_000
    session.money = Math.max(0, session.money - fine)
    session.stars = 0
    const extra = session.phase === "flee" ? " La Isleta sigue siendo la salida." : ""
    toast(`Multa de tránsito: ${pesos(fine)}. Siga con juicio.${extra}`)
    audio.bump()
  },
}

function closeTo(id: string, r: number) {
  const l = world.landmark(id)
  return Math.hypot(session.px - l.doorX, session.py - l.doorY) <= r
}
