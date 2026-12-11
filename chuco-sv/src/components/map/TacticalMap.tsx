import { useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { useGame, type Pos } from '../../store/game'

maplibregl.setWorkerUrl(workerUrl)

const STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'

const el = (cls: string, html = '') => {
  const d = document.createElement('div')
  d.className = cls
  d.innerHTML = html
  return d
}

export function TacticalMap({ spawn, bossName, onBoss }: { spawn: Pos | null; bossName: string; onBoss: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const me = useRef<maplibregl.Marker | null>(null)
  const boss = useRef<maplibregl.Marker | null>(null)
  const others = useRef(new Map<string, maplibregl.Marker>())
  const onBossRef = useRef(onBoss)
  useEffect(() => {
    onBossRef.current = onBoss
  })
  const pos = useGame(s => s.pos)
  const hunters = useGame(s => s.hunters)

  useEffect(() => {
    const m = new maplibregl.Map({
      container: box.current!,
      style: STYLE,
      center: [-89.2125, 13.7058],
      zoom: 16,
      maxPitch: 30,
      attributionControl: { compact: true },
    })
    map.current = m
    const o = others.current
    return () => {
      m.remove()
      map.current = me.current = boss.current = null
      o.clear()
    }
  }, [])

  useEffect(() => {
    const m = map.current
    if (!pos || !m) return
    const ll: [number, number] = [pos.lng, pos.lat]
    if (!me.current) me.current = new maplibregl.Marker({ element: el('mk-me') }).setLngLat(ll).addTo(m)
    else me.current.setLngLat(ll)
    // Con la guía abierta arriba, se centra más abajo para que jugador y estafa queden visibles.
    const top = useGame.getState().guide ? 470 : 120
    m.easeTo({ center: ll, zoom: 16.5, duration: 1200, padding: { top, bottom: 220, left: 0, right: 0 } })
  }, [pos])

  useEffect(() => {
    const m = map.current
    if (!spawn || !m) return
    const ll: [number, number] = [spawn.lng, spawn.lat]
    if (!boss.current) {
      const e = el('mk-boss', `<span class="mk-boss-core">☠</span><span class="mk-label mk-label-boss"></span>`)
      e.addEventListener('click', () => onBossRef.current())
      boss.current = new maplibregl.Marker({ element: e }).setLngLat(ll).addTo(m)
    } else boss.current.setLngLat(ll)
    boss.current.getElement().querySelector('.mk-label')!.textContent = bossName
  }, [spawn, bossName])

  useEffect(() => {
    const m = map.current
    if (!m) return
    const seen = new Set<string>()
    for (const h of hunters) {
      seen.add(h.user_id)
      const ll: [number, number] = [h.lng, h.lat]
      const mk = others.current.get(h.user_id)
      if (mk) mk.setLngLat(ll)
      else {
        const e = el(h.ghost ? 'mk-hunter mk-ghost' : 'mk-hunter', `<span class="mk-label"></span>`)
        e.querySelector('.mk-label')!.textContent = h.handle
        others.current.set(h.user_id, new maplibregl.Marker({ element: e }).setLngLat(ll).addTo(m))
      }
    }
    for (const [k, mk] of others.current)
      if (!seen.has(k)) {
        mk.remove()
        others.current.delete(k)
      }
  }, [hunters])

  return <div ref={box} className="h-full w-full" />
}
