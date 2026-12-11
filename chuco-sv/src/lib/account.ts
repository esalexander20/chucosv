// Cuenta anónima + progreso persistente en Supabase. Sin red/claves → el juego sigue local.
import { supabase } from './supabase'
import { useGame } from '../store/game'

export type Leader = { id: string; handle: string; xp: number; streak_days: number }

export async function connectAccount() {
  if (!supabase) return
  let session = (await supabase.auth.getSession()).data.session
  if (!session) {
    const r = await supabase.auth.signInAnonymously()
    if (r.error) return console.warn('auth:', r.error.message)
    session = r.data.session
  }
  if (!session) return
  useGame.setState({ id: session.user.id }) // misma identidad en Presence y en la BD
  await Promise.all([refreshProfile(), loadThreats()])
}

export async function refreshProfile() {
  if (!supabase) return
  const { data } = await supabase.from('profiles').select('handle,xp,streak_days,raids_won').eq('id', useGame.getState().id).single()
  if (data) useGame.setState({ handle: data.handle, xp: data.xp, streak: data.streak_days, wins: data.raids_won, online: true })
}

async function loadThreats() {
  const { data } = await supabase!.from('threats').select('id,vector')
  if (data) useGame.setState({ threatIds: Object.fromEntries(data.map(t => [t.vector, t.id])) })
}

/** XP otorgado por el servidor; null = sin conexión (el caller suma XP local). */
export async function submitRaid(vector: string, won: boolean, flags: number, damage: number): Promise<number | null> {
  const g = useGame.getState()
  const threat = g.threatIds[vector]
  if (!supabase || !g.online || !threat) return null
  const { data, error } = await supabase.rpc('finish_raid', { p_threat: threat, p_won: won, p_flags: flags, p_damage: damage })
  if (error) return null
  await refreshProfile()
  return data as number
}

export async function fetchLeaderboard(): Promise<Leader[] | null> {
  if (!supabase) return null
  const { data, error } = await supabase.from('leaderboard').select('id,handle,xp,streak_days').limit(10)
  return error ? null : data
}

/** Misma fórmula que finish_raid() en SQL, para el modo sin conexión. */
export const localXp = (won: boolean, flags: number, damage: number) =>
  Math.min(50 + Math.min(flags, 10) * 20 + Math.floor(Math.min(damage, 2000) / 20) + (won ? 100 : 0), 400)
