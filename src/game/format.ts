export function pesos(n: number): string {
  const v = Math.round(n)
  const sign = v < 0 ? "-" : ""
  return sign + "$ " + Math.abs(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")
}

export function reloj(seconds: number): string {
  const t = Math.max(0, Math.ceil(seconds))
  const m = Math.floor(t / 60)
  const s = t % 60
  return `${m}:${s.toString().padStart(2, "0")}`
}

export function metros(m: number): string {
  if (m < 950) return `${Math.round(m)} m`
  return `${(m / 1000).toFixed(1)} km`
}

export function clamp(n: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, n))
}
