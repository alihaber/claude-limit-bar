import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { AltAjan, ContextFill, Limit, ModelTokens } from '../types'
import { dialSvg } from './dial'
import { buildGauges, fmtTokens } from './gauges'
import type { Gauge } from './gauges'

// Alt ajan (Codex vb.) durumu: kullanıcının `altAjanDosyasi` ayarında verdiği JSON dosyasını bant 3 sn'de bir okur
// (biçim README'de). Ayar boşsa alt ajan satırı hiç çizilmez. Dosya yolu koda gömülmez.
const altAjan = atom({ plugin: 'limit-bar', key: 'altAjan' } as const, null as AltAjan | null)
const ALT_ADLAR: Record<string, string> = { calisiyor: 'çalışıyor', 'kod yaziyor': 'kod yazıyor', takildi: 'TAKILDI', bitti: 'bitti', 'surec yok': 'süreç yok' }
function altRenk(d: string): string {
  if (d === 'takildi' || d === 'surec yok') return 'error'
  if (d === 'kod yaziyor') return 'success'
  return d === 'bitti' ? 'subtle' : 'warning'
}

const limits = atom({ plugin: 'limit-bar', key: 'limits' } as const, [] as Limit[], { shape: 'limits-1' })
const byModel = atom({ plugin: 'limit-bar', key: 'byModel' } as const, {} as ModelTokens, { shape: 'models-1' })
const context = atom({ plugin: 'limit-bar', key: 'context' } as const, null as ContextFill | null, { shape: 'context-1' })
const costUsd = atom({ plugin: 'limit-bar', key: 'costUsd' } as const, 0)
const isHidden = atom({ plugin: 'limit-bar', key: 'isHidden' } as const, false)

const BAR_WIDTH = 6
const DIAL_PX = 40

function shortModel(id: string): string {
  for (const name of ['opus', 'sonnet', 'haiku', 'fable']) {
    if (id.toLowerCase().includes(name)) return name.charAt(0).toUpperCase() + name.slice(1)
  }
  return id
}

// Terminalde kadran çizilemediği için kullanılan metin çubuğu.
function bar(p: number): string {
  const full = Math.max(0, Math.min(BAR_WIDTH, Math.round((p / 100) * BAR_WIDTH)))
  return '█'.repeat(full) + '░'.repeat(BAR_WIDTH - full)
}

function percentText(g: Gauge): string {
  return g.percent === null ? '–' : `${g.percent}%`
}

type Measurement = {
  rateLimits: { kind: string; percentUsed: number; resetsAt?: string }[]
  context: { tokens?: number; window: number; percent?: number }
}

// Motorun ölçümünü (session.usage / session.measure) bandın durumuna yazar; ikisi de aynı biçimi verir.
async function storeMeasurement($: EngineInterface, m: Measurement) {
  await update($, limits, () => m.rateLimits.map(r => ({ kind: r.kind, percentUsed: r.percentUsed, resetsAt: r.resetsAt })))
  await update($, context, () => ({ tokens: m.context.tokens, window: m.context.window, percent: m.context.percent }))
}

async function refresh($: EngineInterface) {
  const u = await $.session.usage()
  await storeMeasurement($, u)
  if (u.cost) await update($, costUsd, () => u.cost!.usd)
}

export const register: Register = (on, options) => {
  let sonAltAjanMetni = ''
  const altAjanDosyasi = String((options as Record<string, unknown> | undefined)?.altAjanDosyasi ?? '').trim()

  on('session.start', async ($, e, next) => {
    // Alt ajan dosyasını 3 sn'de bir oku; yalnız içerik değişince yaz (gereksiz yeniden çizim olmasın).
    if (altAjanDosyasi) {
      $.clock.every(3000, async () => {
        let metin = ''
        try {
          metin = await $.fs.read(altAjanDosyasi)
        } catch {
          metin = ''
        }
        if (metin === sonAltAjanMetni) return
        sonAltAjanMetni = metin
        let d: AltAjan | null = null
        try {
          d = metin ? (JSON.parse(metin) as AltAjan) : null
        } catch {
          d = null
        }
        await update($, altAjan, () => d)
      })
    }
    await $.command.register({ name: 'limitbar', description: 'Limit barını göster/gizle' })
    const r = await next(e)
    await refresh($)
    return r
  })

  on('command.run', { command: 'limitbar' }, async $ => {
    const hidden = await update($, isHidden, h => !h)
    return { text: hidden ? 'Limit barı gizlendi.' : 'Limit barı gösteriliyor.' }
  })

  on('session.measure', async ($, e, next) => {
    await storeMeasurement($, e)
    return next(e)
  })

  // Ana oturum ve alt ajan turlarının token'larını modele göre topla.
  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    const u = e.usage
    if (u) {
      const total = u.input_tokens + u.output_tokens + u.cache_creation_input_tokens + u.cache_read_input_tokens
      const name = shortModel(u.model)
      await update($, byModel, m => ({ ...m, [name]: (m[name] ?? 0) + total }))
    }
    await refresh($)
    return r
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || (await read($, isHidden))) return next(e)

    const ui = $.ui.resolve(e)
    const { Box, Text, Button } = ui
    // Svg yalnız masaüstü, VS Code ve mobil yüzeylerde var; terminalde metin çubuğuna düşülür.
    const Svg = 'Svg' in ui ? ui.Svg : null

    const now = await $.clock.now()
    const gauges = buildGauges(await read($, limits), await read($, context), now)
    const models = await read($, byModel)
    const cost = await read($, costUsd)

    // Kadran hücresi: solda 3B kadran, sağda iki satır: "5 saat 45%" ve "↻14:20 ⚠16:40".
    const dialCell = (g: Gauge) =>
      Svg ? (
        <Box key={g.key} gap={1} alignItems="center">
          <Svg source={dialSvg(g.percent, g.tone, g.dialLabel)} alt={`${g.label} ${percentText(g)}`} width={DIAL_PX} height={DIAL_PX} />
          <Box flexDirection="column">
            <Box gap={1}>
              <Text dimColor>{g.label}</Text>
              <Text color={g.tone} bold>{percentText(g)}</Text>
            </Box>
            <Box gap={1}>
              <Text dimColor>{g.detail}</Text>
              {g.forecast ? <Text color="warning">{g.forecast}</Text> : null}
            </Box>
          </Box>
        </Box>
      ) : null

    // Metin hücresi: "5 saat ██░░░░ 45% ↻14:20 ⚠16:40".
    const textCell = (g: Gauge) => (
      <Box key={g.key}>
        <Text>{g.label} </Text>
        <Text color={g.tone}>{g.percent === null ? '' : `${bar(g.percent)} `}{percentText(g)}</Text>
        {g.detail ? <Text dimColor> {g.detail}</Text> : null}
        {g.forecast ? <Text color="warning"> {g.forecast}</Text> : null}
      </Box>
    )

    const separator = (i: number) => <Text key={`sep${i}`} dimColor> │ </Text>
    const cells = Svg
      ? gauges.map(dialCell)
      : gauges.flatMap((g, i) => (i === 0 ? [textCell(g)] : [separator(i), textCell(g)]))

    // Alt ajan satırı: bitmiş kayıt 10 dk, izleyicisi durmuş çalışan kayıt 2 dk sonra eski sayılır.
    const aa = await read($, altAjan)
    let altSatir = null
    if (aa) {
      const yasSn = (now - Date.parse(aa.guncelleme)) / 1000
      const bitmis = aa.durum === 'bitti' || aa.durum === 'surec yok'
      if (Number.isFinite(yasSn) && !(bitmis && yasSn > 600)) {
        const durdu = !bitmis && yasSn > 120
        const ad = ALT_ADLAR[aa.durum] ?? aa.durum
        altSatir = (
          <Box key="altajan">
            <Text>Alt ajan {aa.ad} </Text>
            <Text color={durdu ? 'warning' : altRenk(aa.durum)}>{durdu ? `${ad} (izleyici durdu)` : ad}</Text>
            <Text dimColor> · {aa.cikti_kb} KB{aa.token ? ` · ${aa.token} token` : ''} · {aa.kod_dosyasi} kod dosyası · {Math.floor(aa.sure_sn / 60)} dk</Text>
          </Box>
        )
      }
    }

    const modelText = Object.entries(models)
      .sort((a, b) => b[1] - a[1])
      .map(([m, t]) => `${m} ${fmtTokens(t)}`)
      .join(' · ')

    return (
      <Box flexDirection="column">
        <Box gap={Svg ? 3 : 0} alignItems="center">
          {cells}
          <Button key="hide" label="Gizle" onPress={() => update($, isHidden, () => true)} />
        </Box>
        {altSatir}
        <Text dimColor>{modelText || 'henüz token yok'}{cost ? ` · $${cost.toFixed(2)}` : ''}</Text>
      </Box>
    )
  })
}
