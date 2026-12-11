import { create } from 'zustand'
import { speak, stop } from '../lib/voice'
import { useGame } from './game'

const OFFLINE =
  'Una regla de oro: si un mensaje te apura, te pide dinero o datos, o trae un enlace raro, es estafa. Antes de hacer nada, llamá vos al número oficial.'

type Guide = {
  msg: string
  speaking: boolean
  thinking: boolean
  open: boolean
  context: string
  say: (text: string) => void
  repeat: () => void
  ask: (q: string) => Promise<void>
  setContext: (c: string) => void
  setOpen: (o: boolean) => void
}

export const useGuide = create<Guide>((set, get) => ({
  msg: '',
  speaking: false,
  thinking: false,
  open: true,
  context: '',
  say: text => {
    const g = useGame.getState()
    if (!g.guide) return
    set({ msg: text, open: true })
    speak(text, g.muted ? 0 : g.volume, speaking => set({ speaking }))
  },
  repeat: () => get().say(get().msg),
  ask: async question => {
    stop()
    set({ thinking: true, msg: 'Dejame pensar…', speaking: false })
    let text = OFFLINE
    try {
      const r = await fetch('/api/guide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, context: get().context, age: useGame.getState().age }),
      })
      if (r.ok) text = (await r.json()).text || OFFLINE
    } catch {
      /* sin red → consejo offline */
    }
    set({ thinking: false })
    get().say(text)
  },
  setContext: context => set({ context }),
  setOpen: open => set({ open }),
}))
