export type Limit = { kind: string; percentUsed: number; resetsAt?: string }
export type ModelTokens = Record<string, number>
export type AltAjan = { ad: string; durum: string; cikti_kb: number; kod_dosyasi: number; token: string | null; sure_sn: number; guncelleme: string }
/** Bağlam penceresinin doluluğu; ilk yanıta kadar tokens ve percent yoktur. */
export type ContextFill = { tokens?: number; window: number; percent?: number }

declare module 'claude-code' {
  interface PluginState {
    'limit-bar': {
      limits: Shaped<Limit[]>
      byModel: Shaped<ModelTokens>
      context: Shaped<ContextFill | null>
      costUsd: number
      isHidden: boolean
      altAjan: AltAjan | null
    }
  }
}
