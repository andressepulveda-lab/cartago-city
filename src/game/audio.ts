import { session } from "./session"

let ctx: AudioContext | null = null
let step = 0
let musicTimer = 0.2
const NOTES = [220, 262, 294, 330, 294, 262, 247, 262]

function ac(): AudioContext | null {
  if (session.muted) return null
  if (!ctx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    ctx = new Ctor()
  }
  if (ctx.state === "suspended") void ctx.resume()
  return ctx
}

function tone(freq: number, dur: number, type: OscillatorType, gain: number) {
  const a = ac()
  if (!a) return
  const o = a.createOscillator()
  const g = a.createGain()
  o.type = type
  o.frequency.value = freq
  g.gain.setValueAtTime(gain, a.currentTime)
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur)
  o.connect(g)
  g.connect(a.destination)
  o.start()
  o.stop(a.currentTime + dur)
}

export const audio = {
  unlock() {
    ac()
  },
  horn() {
    tone(494, 0.12, "square", 0.04)
    window.setTimeout(() => tone(392, 0.14, "square", 0.035), 120)
  },
  ok() {
    tone(523, 0.1, "triangle", 0.05)
    window.setTimeout(() => tone(659, 0.1, "triangle", 0.05), 90)
    window.setTimeout(() => tone(784, 0.16, "triangle", 0.05), 180)
  },
  bump() {
    tone(110, 0.12, "sawtooth", 0.03)
  },
  tickMusic(dt: number) {
    if (!session.musicOn) return
    musicTimer -= dt
    if (musicTimer > 0) return
    tone(NOTES[step % NOTES.length], 0.16, "triangle", 0.025)
    step++
    musicTimer = 0.32
  },
}
