import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { GHOST_NAMES } from '../data/scams'

export type Pos = { lat: number; lng: number }
export type Hunter = Pos & { user_id: string; handle: string; in_raid?: boolean; ghost?: boolean }

type Game = {
  id: string
  handle: string
  xp: number
  wins: number
  streak: number
  online: boolean // sesión Supabase activa
  threatIds: Record<string, string> // vector → threats.id
  light: boolean
  demo: boolean
  pos: Pos | null
  hunters: Hunter[]
  age: string | null
  guide: boolean
  muted: boolean
  volume: number
  setProfile: (age: string, guide: boolean) => void
  setGuide: (g: boolean) => void
  setMuted: (m: boolean) => void
  setVolume: (v: number) => void
  setPos: (p: Pos) => void
  setDemo: (d: boolean) => void
  setLight: (l: boolean) => void
  setHunters: (h: Hunter[]) => void
  addXp: (n: number, won: boolean) => void
}

const rid = () => globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)
const lowEnd = (navigator.hardwareConcurrency ?? 8) <= 4

export const useGame = create<Game>()(
  persist(
    set => ({
      id: rid(),
      handle: `${GHOST_NAMES[Math.floor(Math.random() * GHOST_NAMES.length)].split('_')[0]}-${Math.floor(1000 + Math.random() * 9000)}`,
      xp: 0,
      wins: 0,
      streak: 0,
      online: false,
      threatIds: {},
      light: lowEnd,
      demo: new URLSearchParams(location.search).has('demo'),
      pos: null,
      hunters: [],
      age: null,
      guide: false,
      muted: false,
      volume: 1,
      setProfile: (age, guide) => set({ age, guide }),
      setGuide: guide => set({ guide }),
      setMuted: muted => set({ muted }),
      setVolume: volume => set({ volume }),
      setPos: pos => set({ pos }),
      setDemo: demo => set({ demo }),
      setLight: light => set({ light }),
      setHunters: hunters => set({ hunters }),
      addXp: (n, won) => set(s => ({ xp: s.xp + n, wins: s.wins + (won ? 1 : 0) })),
    }),
    { name: 'chucosv', partialize: s => ({ id: s.id, handle: s.handle, xp: s.xp, wins: s.wins, light: s.light, age: s.age, guide: s.guide, muted: s.muted, volume: s.volume }) },
  ),
)
