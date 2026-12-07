import type { Tone } from './gauges'

// Kadran: çelik çerçeve, çökük iz kanalı, parlayan ilerleme yayı ve camlı yüz.
// Koordinatlar 64x64 görünüm kutusunda; merkez (32,32).
const CENTER = 32
const BEZEL_R = 28
const RING_R = 20
const RING_W = 5.5
const FACE_R = 16.6
const CIRCUMFERENCE = 2 * Math.PI * RING_R

type Palette = { light: string; base: string }
const PALETTES: Record<Tone, Palette> = {
  success: { light: '#8ae6c1', base: '#3fbf8f' },
  warning: { light: '#ffd98a', base: '#f0b64a' },
  error: { light: '#ffa79b', base: '#ef6a5b' },
  subtle: { light: '#9aa5b5', base: '#6b7686' },
}

const n = (v: number) => v.toFixed(2)

function polar(radius: number, degrees: number): { x: number; y: number } {
  const rad = (degrees * Math.PI) / 180
  return { x: CENTER + radius * Math.cos(rad), y: CENTER + radius * Math.sin(rad) }
}

// Saat gibi 12 ince çentik; çeyrek saatler biraz uzun.
function tickMarks(): string {
  return Array.from({ length: 12 }, (_, i) => {
    const inner = polar(i % 3 === 0 ? 23.8 : 24.8, i * 30)
    const outer = polar(26.6, i * 30)
    const width = i % 3 === 0 ? 0.9 : 0.6
    return `<line x1="${n(inner.x)}" y1="${n(inner.y)}" x2="${n(outer.x)}" y2="${n(outer.y)}" stroke="#141a24" stroke-opacity=".55" stroke-width="${width}" stroke-linecap="round"/>`
  }).join('')
}

// İlerleme yayı: önce bulanık bir parıltı, üstüne net yay, ucunda parlak boncuk.
function progressArc(percent: number, tone: Tone): string {
  const palette = PALETTES[tone]
  if (percent <= 0) return ''
  const dash = `${n((CIRCUMFERENCE * Math.min(percent, 100)) / 100)} ${n(CIRCUMFERENCE)}`
  const ring = (extra: string) =>
    `<circle cx="${CENTER}" cy="${CENTER}" r="${RING_R}" fill="none" stroke-width="${RING_W}" stroke-linecap="round" stroke-dasharray="${dash}" transform="rotate(-90 ${CENTER} ${CENTER})" ${extra}/>`
  const bead = polar(RING_R, -90 + 3.6 * Math.min(percent, 100))
  return (
    ring(`stroke="${palette.base}" stroke-opacity=".55" filter="url(#glow)"`) +
    ring(`stroke="url(#arc-${tone})"`) +
    `<circle cx="${n(bead.x)}" cy="${n(bead.y)}" r="2.9" fill="${palette.light}" stroke="#fff" stroke-opacity=".85" stroke-width=".6"/>` +
    `<circle cx="${n(bead.x - 0.8)}" cy="${n(bead.y - 0.9)}" r=".9" fill="#fff" fill-opacity=".9"/>`
  )
}

function defs(tone: Tone): string {
  const palette = PALETTES[tone]
  return (
    '<defs>' +
    '<linearGradient id="bezel" x1=".15" y1="0" x2=".85" y2="1"><stop offset="0" stop-color="#f4f7fb"/><stop offset=".35" stop-color="#a6b0bf"/><stop offset=".7" stop-color="#4a5260"/><stop offset="1" stop-color="#9aa5b5"/></linearGradient>' +
    '<linearGradient id="track" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04060a"/><stop offset="1" stop-color="#232a36"/></linearGradient>' +
    `<linearGradient id="arc-${tone}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${palette.light}"/><stop offset="1" stop-color="${palette.base}"/></linearGradient>` +
    '<radialGradient id="face" cx=".35" cy=".28" r=".85"><stop offset="0" stop-color="#3b4558"/><stop offset=".55" stop-color="#171c26"/><stop offset="1" stop-color="#0a0d13"/></radialGradient>' +
    '<linearGradient id="glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".30"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
    '<filter id="shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.6" flood-color="#000" flood-opacity=".5"/></filter>' +
    '<filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.8"/></filter>' +
    '</defs>'
  )
}

/**
 * Üç boyutlu görünümlü yuvarlak kadranın SVG metnini üretir.
 * @param percent Doluluk, 0–100; null ise yay çizilmez.
 * @param tone Yayın rengi.
 * @param label Kadran yüzündeki kısa ad.
 */
export function dialSvg(percent: number | null, tone: Tone, label: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">` +
    defs(tone) +
    `<circle cx="${CENTER}" cy="${CENTER}" r="${BEZEL_R}" fill="url(#bezel)" filter="url(#shadow)"/>` +
    `<circle cx="${CENTER}" cy="${CENTER}" r="${BEZEL_R}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width=".6"/>` +
    tickMarks() +
    `<circle cx="${CENTER}" cy="${CENTER}" r="${RING_R}" fill="none" stroke="url(#track)" stroke-width="${RING_W}"/>` +
    `<circle cx="${CENTER}" cy="${CENTER}" r="${n(RING_R + RING_W / 2)}" fill="none" stroke="#000" stroke-opacity=".55" stroke-width=".7"/>` +
    progressArc(percent ?? 0, tone) +
    `<circle cx="${CENTER}" cy="${CENTER}" r="${FACE_R}" fill="url(#face)" stroke="#fff" stroke-opacity=".08" stroke-width=".6"/>` +
    `<ellipse cx="27" cy="22.5" rx="9" ry="4.6" transform="rotate(-28 27 22.5)" fill="url(#glass)"/>` +
    `<text x="${CENTER}" y="36" text-anchor="middle" font-family="Segoe UI, system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#d7deea">${label}</text>` +
    '</svg>'
  )
}
