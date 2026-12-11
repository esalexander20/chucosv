import { useEffect, useRef } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { useGame, type Hunter } from '../store/game'
import { DEMO_SPOTS, GHOST_NAMES } from '../data/scams'

/** GPS real (o Metrocentro si falla/tarda) + Presence `world` + fantasmas. */
export function useWorld(inRaid: boolean, enabled: boolean) {
  const { id, handle, demo, pos, setPos, setDemo, setHunters } = useGame()
  const ch = useRef<RealtimeChannel | null>(null)
  const real = useRef<Hunter[]>([])
  const ghosts = useRef<Hunter[]>([])

  // --- GPS ---
  useEffect(() => {
    if (!enabled) return // no pedir GPS hasta pasar el formulario de edad
    if (demo) {
      if (!useGame.getState().pos) setPos(DEMO_SPOTS[0])
      return
    }
    const fallback = () => {
      if (!useGame.getState().pos) {
        setDemo(true)
        setPos(DEMO_SPOTS[0])
      }
    }
    if (!navigator.geolocation) return fallback()
    const t = setTimeout(fallback, 5000)
    const w = navigator.geolocation.watchPosition(
      p => {
        clearTimeout(t)
        if (!useGame.getState().demo) setPos({ lat: p.coords.latitude, lng: p.coords.longitude })
      },
      fallback,
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 8000 },
    )
    return () => {
      clearTimeout(t)
      navigator.geolocation.clearWatch(w)
    }
  }, [enabled, demo, setPos, setDemo])

  const publish = () => setHunters([...real.current, ...(real.current.length < 5 ? ghosts.current : [])])

  // --- Presence ---
  useEffect(() => {
    if (!supabase) return
    const c = supabase.channel('world', { config: { presence: { key: id } } })
    c.on('presence', { event: 'sync' }, () => {
      real.current = Object.values(c.presenceState<Hunter>())
        .map(a => a[0])
        .filter(h => h.user_id !== id)
      publish()
    }).subscribe(s => {
      if (s === 'SUBSCRIBED') {
        ch.current = c
        const p = useGame.getState().pos
        if (p) c.track({ user_id: id, handle, lat: p.lat, lng: p.lng, in_raid: false })
      }
    })
    return () => {
      ch.current = null
      supabase!.removeChannel(c)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // ponytail: re-track en cada cambio de pos/raid; throttle si hay cientos de jugadores
  useEffect(() => {
    if (pos) ch.current?.track({ user_id: id, handle, lat: pos.lat, lng: pos.lng, in_raid: inRaid })
  }, [pos, inRaid, id, handle])

  // --- Jugadores fantasma (solo cliente) ---
  useEffect(() => {
    if (!pos) return
    ghosts.current = GHOST_NAMES.slice(0, 5).map((n, i) => ({
      user_id: `ghost-${i}`,
      handle: n,
      ghost: true,
      lat: pos.lat + (Math.random() - 0.5) * 0.006,
      lng: pos.lng + (Math.random() - 0.5) * 0.006,
    }))
    publish()
    const t = setInterval(() => {
      ghosts.current = ghosts.current.map(g => ({
        ...g,
        lat: g.lat + (Math.random() - 0.5) * 0.0004,
        lng: g.lng + (Math.random() - 0.5) * 0.0004,
      }))
      publish()
    }, 2500)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos?.lat, pos?.lng])
}
