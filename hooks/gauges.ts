import type { ContextFill, Limit } from '../types'

/** Göstergenin durum rengi; ekran renk adlarıyla (success/warning/error) aynıdır. */
export type Tone = 'success' | 'warning' | 'error' | 'subtle'

/** Bandın tek göstergesi: ekrandan bağımsız, çizime hazır veri (5 saat, hafta, bağlam). */
export type Gauge = {
  key: string
  label: string
  /** Kadran yüzündeki 3 harflik kısa ad. */
  dialLabel: string
  /** 0–100; bilinmiyorsa null (ilk yanıta kadar bağlamda olduğu gibi). */
  percent: number | null
  tone: Tone
  /** Sıfırlanma saati veya token sayısı. */
  detail: string
  /** Bu hızla limit sıfırlanmadan dolacaksa tahmini dolma saati; yoksa boş. */
  forecast: string
}

const HOUR = 3600_000
const DAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt']
const WINDOWS: Record<string, { label: string; dialLabel: string; ms: number }> = {
  five_hour: { label: '5 saat', dialLabel: '5sa', ms: 5 * HOUR },
  seven_day: { label: 'Hafta', dialLabel: 'Hft', ms: 7 * 24 * HOUR },
}

export function fmtTokens(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`
  if (n >= 1e3) return `${Math.round(n / 1e3)}K`
  return String(n)
}

export function fmtTime(ms: number, now: number): string {
  const d = new Date(ms)
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return new Date(now).toDateString() === d.toDateString() ? hm : `${DAYS[d.getDay()]} ${hm}`
}

// Limit ve bağlam aynı eşiklerle renklenir: %70 altı yeşil, %90 altı sarı, üstü kırmızı.
export function toneFor(percent: number): Tone {
  return percent >= 90 ? 'error' : percent >= 70 ? 'warning' : 'success'
}

// Bu hızla giderse limit ne zaman dolar? Pencere sıfırlanmadan dolmuyorsa null.
function projectEnd(l: Limit, windowMs: number, now: number): number | null {
  if (!l.resetsAt || l.percentUsed <= 0) return null
  const reset = Date.parse(l.resetsAt)
  if (!Number.isFinite(reset)) return null
  const elapsed = now - (reset - windowMs)
  if (elapsed < windowMs * 0.02) return null
  const end = now + ((100 - l.percentUsed) * elapsed) / l.percentUsed
  return end < reset ? end : null
}

function limitGauge(l: Limit, now: number): Gauge {
  const w = WINDOWS[l.kind]!
  const end = projectEnd(l, w.ms, now)
  return {
    key: l.kind,
    label: w.label,
    dialLabel: w.dialLabel,
    percent: l.percentUsed,
    tone: toneFor(l.percentUsed),
    detail: l.resetsAt ? `↻${fmtTime(Date.parse(l.resetsAt), now)}` : '',
    forecast: end === null ? '' : `⚠${fmtTime(end, now)}`,
  }
}

function contextGauge(ctx: ContextFill | null): Gauge {
  const known = ctx !== null && ctx.percent !== undefined && ctx.tokens !== undefined
  return {
    key: 'context',
    label: 'Bağlam',
    dialLabel: 'Bağ',
    percent: known ? ctx.percent! : null,
    tone: known ? toneFor(ctx.percent!) : 'subtle',
    detail: known ? `${fmtTokens(ctx.tokens!)}/${fmtTokens(ctx.window)}` : '',
    forecast: '',
  }
}

/** Limit verisinden ve bağlam doluluğundan, çizilecek göstergeleri sırayla üretir; bağlam hep sondadır. */
export function buildGauges(limits: Limit[], ctx: ContextFill | null, now: number): Gauge[] {
  const known = limits.filter(l => WINDOWS[l.kind] !== undefined)
  return [...known.map(l => limitGauge(l, now)), contextGauge(ctx)]
}
