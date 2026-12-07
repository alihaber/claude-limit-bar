import { expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'limit-bar',
  component: 'AbovePrompt',
  requestId: 'band',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const

// Altta motor yok: saati ve ölçümü testin kendisi yanıtlar.
function standInForEngine(on: (...args: never[]) => unknown) {
  const hook = on as unknown as (event: string, fn: (...a: never[]) => unknown) => void
  hook('clock.now', () => ({ value: Date.now() }))
  hook('session.measure', ((_: unknown, e: { changed: string[] }) => ({ changed: e.changed })) as never)
}

const IN_HOURS = (h: number) => new Date(Date.now() + h * 3600_000).toISOString()

const MEASUREMENT = {
  context: { tokens: 58_000, window: 1_000_000, percent: 6 },
  rateLimits: [
    { kind: 'five_hour', percentUsed: 45, resetsAt: IN_HOURS(3) },
    { kind: 'seven_day', percentUsed: 12, resetsAt: IN_HOURS(100) },
  ],
  changed: ['context', 'rateLimits'],
} as const

test('VS Code draws a dial for the 5-hour limit, the week and the context', async ($, on) => {
  standInForEngine(on as never)
  await $.session.measure(MEASUREMENT as never)
  const ui = await $.ui.mount({ ...BAND, surface: 'vscode' })

  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /^45%$/ }))?.text).toBe('45%')
  expect((await ui.find({ type: 'Text', text: /^12%$/ }))?.text).toBe('12%')
  expect((await ui.find({ type: 'Text', text: /^6%$/ }))?.text).toBe('6%')
  expect((await ui.find({ type: 'Text', text: /58K\/1\.0M/ }))?.text).toBe('58K/1.0M')
  await ui.unmount()
})

test('the terminal falls back to a text bar with the same figures', async ($, on) => {
  standInForEngine(on as never)
  await $.session.measure(MEASUREMENT as never)
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })

  expect(await ui.find({ type: 'Text', text: /45%/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /6%/ })).toBeDefined()
  await ui.unmount()
})

test('before the first reply the context shows a dash, not a number', async ($, on) => {
  standInForEngine(on as never)
  const ui = await $.ui.mount({ ...BAND, surface: 'vscode' })

  expect((await ui.find({ type: 'Text', text: /^–$/ }))?.text).toBe('–')
  await ui.unmount()
})
