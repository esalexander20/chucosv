import { lazy, Suspense, useEffect, useRef, useState, type PointerEvent } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { X, Share2, Timer, Users } from 'lucide-react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { useGame } from '../../store/game'
import { GHOST_NAMES, type Scam } from '../../data/scams'
import { useGuide } from '../../store/guide'
import { GuideAgent } from '../guide/GuideAgent'
import { localXp, submitRaid } from '../../lib/account'

const CoreScene = lazy(() => import('./CoreScene'))

const MAX_HP = 1500
const say = (t: string) => useGuide.getState().say(t)
type Hit = { handle: string; dmg: number; flag?: string }

export function RaidModal({ scam, cell, onClose }: { scam: Scam; cell: string; onClose: () => void }) {
  const { id, handle, light, addXp } = useGame()
  const [hp, setHp] = useState(MAX_HP)
  // Con guía (adultos mayores): el doble de tiempo, sin prisa.
  const [endsAt] = useState(() => Date.now() + (useGame.getState().guide ? 90_000 : 45_000))
  const [now, setNow] = useState(() => Date.now())
  const [found, setFound] = useState<Record<string, string>>({})
  const [feed, setFeed] = useState<string[]>([])
  const [floats, setFloats] = useState<{ k: number; x: number; y: number; dmg: number }[]>([])
  const [players, setPlayers] = useState(1)
  const [hit, setHit] = useState(0)
  const [result, setResult] = useState<{ won: boolean; xp: number } | null>(null)
  const ch = useRef<RealtimeChannel | null>(null)
  const mine = useRef({ dmg: 0, flags: 0 })

  const apply = (h: Hit) => {
    setHp(v => Math.max(0, v - h.dmg))
    setHit(t => t + 1)
    if (h.flag) setFound(f => (f[h.flag!] ? f : { ...f, [h.flag!]: h.handle }))
    setFeed(f => [`${h.handle} ${h.flag ? '🚩' : '⚔'} −${h.dmg}`, ...f].slice(0, 4))
  }

  // El agente explica el mensaje falso al entrar
  useEffect(() => {
    const text = scam.messages.join(' ').replace(/\{\{(\w+)\}\}/g, (_, id) => scam.flags.find(f => f.id === id)?.label ?? '')
    useGuide
      .getState()
      .setContext(
        `Pantalla: combate contra la estafa "${scam.title}" (${scam.vector}). Mensaje falso recibido por ${scam.channel} de ${scam.sender}: "${text}". ` +
          `Señales de estafa: ${scam.flags.map(f => `${f.label} (${f.why})`).join('; ')}. Lección: ${scam.lesson}. ` +
          'Cómo se juega: tocar las palabras subrayadas sospechosas y tocar la figura del centro para golpear a la estafa.',
      )
    say(
      `Este es un mensaje falso de ${scam.vector.toLowerCase()}. Leelo con calma. Las palabras subrayadas pueden ser trampas: tocá las que te parezcan sospechosas. Después tocá la figura del centro para golpear a la estafa. Tenés tiempo, sin prisa.`,
    )
  }, [scam])

  // Broadcast (golpes) + Presence (cuántos humanos en este raid)
  useEffect(() => {
    if (!supabase) return
    const c = supabase.channel(`raid-${cell}`, { config: { broadcast: { self: false }, presence: { key: id } } })
    c.on('broadcast', { event: 'hit' }, ({ payload }) => apply(payload as Hit))
      .on('presence', { event: 'sync' }, () => setPlayers(Math.max(1, Object.keys(c.presenceState()).length)))
      .subscribe(s => {
        if (s === 'SUBSCRIBED') {
          ch.current = c
          c.track({ handle })
        }
      })
    return () => {
      ch.current = null
      supabase!.removeChannel(c)
    }
  }, [cell, id, handle])

  // Reloj + fantasmas (solo si hay < 3 humanos; nunca se transmiten)
  useEffect(() => {
    if (result) return
    const t = setInterval(() => setNow(Date.now()), 200)
    const g = setInterval(() => {
      if (players < 3) apply({ handle: GHOST_NAMES[Math.floor(Math.random() * GHOST_NAMES.length)], dmg: 6 + Math.floor(Math.random() * 7) })
    }, 800)
    return () => (clearInterval(t), clearInterval(g))
  }, [result, players])

  // Victoria / derrota → XP del servidor (finish_raid); sin conexión, XP local con la misma fórmula.
  useEffect(() => {
    if (result) return
    const won = hp <= 0
    if (!won && now < endsAt) return
    const { flags, dmg } = mine.current
    const est = localXp(won, flags, dmg)
    setResult({ won, xp: est })
    submitRaid(scam.db, won, flags, dmg).then(xp => {
      if (xp === null) addXp(est, won)
      else setResult(r => r && { ...r, xp })
    })
    if (won) {
      navigator.vibrate?.([40, 60, 120])
      say(`¡Lo lograste, derrotaste la estafa! Recordá esto: ${scam.lesson} Si querés, tocá el botón verde para avisarle a tu familia por WhatsApp.`)
    } else say(`No pasa nada, lo importante es aprender. ${scam.lesson} Podés intentarlo otra vez cuando quieras.`)
  }, [hp, now, endsAt, result, addXp, scam])

  const send = (h: Hit) => {
    apply(h)
    mine.current.dmg += h.dmg
    ch.current?.send({ type: 'broadcast', event: 'hit', payload: h })
  }

  const strike = (e: PointerEvent<HTMLDivElement>) => {
    if (result) return
    const r = e.currentTarget.getBoundingClientRect()
    const crit = Math.random() < 0.1
    const dmg = Math.round(10 * (1 + 0.25 * Object.keys(found).length) * (crit ? 2 : 1))
    send({ handle, dmg })
    navigator.vibrate?.(12)
    const k = Math.random()
    setFloats(f => [...f, { k, x: e.clientX - r.left, y: e.clientY - r.top, dmg }])
    setTimeout(() => setFloats(f => f.filter(x => x.k !== k)), 700)
  }

  const flag = (fid: string) => {
    if (result || found[fid]) return
    mine.current.flags++
    send({ handle, dmg: 120, flag: fid })
    navigator.vibrate?.(30)
    const f = scam.flags.find(x => x.id === fid)!
    const left = scam.flags.length - Object.keys(found).length - 1
    say(`¡Muy bien! "${f.label}": ${f.why} ${left > 0 ? `Quedan ${left} trampas más.` : 'Encontraste todas. Ahora golpeá la figura del centro.'}`)
  }

  const hpPct = hp / MAX_HP
  const secs = Math.max(0, Math.ceil((endsAt - now) / 1000))
  const share = `https://wa.me/?text=${encodeURIComponent(
    `🚨 Alerta ChucoSV: cuidado con "${scam.vector}". ${scam.lesson}\n\nEntrená tu ojo anti-estafas: ${location.origin}`,
  )}`

  return (
    <motion.div
      className="fixed inset-0 z-50 flex flex-col bg-ink/95 backdrop-blur"
      initial={{ opacity: 0, scale: 1.05 }}
      animate={{ opacity: 1, scale: 1 }}
    >
      {/* Cabecera */}
      <div className="flex items-center gap-3 px-4 pt-[max(env(safe-area-inset-top),12px)] pb-2">
        <div className="flex-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-threat">Raid · {scam.vector}</p>
          <h2 className="text-lg font-bold">{scam.title}</h2>
        </div>
        <span className="flex items-center gap-1 font-mono text-sm text-ally">
          <Users size={14} /> {players}
        </span>
        <span className={`flex items-center gap-1 font-mono text-sm ${secs <= 10 ? 'text-threat' : 'text-neon'}`}>
          <Timer size={14} /> {secs}s
        </span>
        <button onClick={onClose} aria-label="Salir del raid" className="rounded-full p-2 hover:bg-white/10">
          <X size={20} />
        </button>
      </div>

      {/* HP */}
      <div className="mx-4 h-3 overflow-hidden rounded-full border border-threat/40 bg-black">
        <motion.div className="h-full bg-gradient-to-r from-threat to-fuchsia-500" animate={{ width: `${hpPct * 100}%` }} transition={{ duration: 0.15 }} />
      </div>
      <p className="mx-4 mt-1 text-right font-mono text-[10px] text-white/50">
        HP {hp}/{MAX_HP}
      </p>

      {/* Evidencia: tocá las banderas rojas */}
      <div className="mx-4 mt-2 rounded-xl border border-white/10 bg-[#0b141a] p-3">
        <p className="mb-2 font-mono text-[10px] text-white/50">
          {scam.channel} · {scam.sender}
        </p>
        {scam.messages.map((m, i) => (
          <p key={i} className="mb-2 w-fit max-w-[92%] rounded-lg rounded-tl-none bg-[#202c33] px-3 py-2 text-sm leading-relaxed">
            {m.split(/\{\{(\w+)\}\}/).map((part, j) => {
              if (j % 2 === 0) return part
              const f = scam.flags.find(x => x.id === part)!
              return (
                <button
                  key={j}
                  onClick={() => flag(part)}
                  className={`mx-0.5 rounded px-1 transition ${found[part] ? 'bg-threat/80 text-white line-through decoration-2' : 'underline decoration-dotted underline-offset-4 active:bg-threat/40'}`}
                >
                  {f.label}
                </button>
              )
            })}
          </p>
        ))}
        <p className="font-mono text-[10px] text-neon">
          🚩 Banderas: {Object.keys(found).length}/{scam.flags.length} · cada una = +25% daño
        </p>
      </div>

      <GuideAgent />

      {/* Jefe: tocar = atacar */}
      <div onPointerDown={strike} className="relative mx-4 my-2 min-h-[140px] flex-1 touch-manipulation select-none overflow-hidden rounded-2xl border border-neon/20">
        {light ? (
          <div className="grid h-full place-items-center">
            <motion.div
              key={hit}
              initial={{ scale: 1.2 }}
              animate={{ scale: 1, rotate: 45 }}
              className="size-32 border-4 border-threat shadow-[0_0_40px_#ff3b3b]"
              style={{ opacity: 0.4 + hpPct * 0.6 }}
            />
          </div>
        ) : (
          <Suspense fallback={<div className="grid h-full place-items-center text-white/40">Cargando núcleo…</div>}>
            <CoreScene hit={hit} hpPct={hpPct} />
          </Suspense>
        )}
        <p className="pointer-events-none absolute inset-x-0 bottom-3 text-center font-mono text-xs uppercase tracking-widest text-white/60">
          ¡Tocá el núcleo para atacar!
        </p>
        <div className="pointer-events-none absolute left-3 top-3 space-y-0.5 font-mono text-[11px] text-ally/90">
          {feed.map((f, i) => (
            <p key={i} style={{ opacity: 1 - i * 0.22 }}>
              {f}
            </p>
          ))}
        </div>
        <AnimatePresence>
          {floats.map(f => (
            <motion.span
              key={f.k}
              className="pointer-events-none absolute font-mono text-lg font-bold text-neon"
              style={{ left: f.x, top: f.y }}
              initial={{ opacity: 1, y: 0 }}
              animate={{ opacity: 0, y: -50 }}
              exit={{ opacity: 0 }}
            >
              −{f.dmg}
            </motion.span>
          ))}
        </AnimatePresence>
      </div>

      {/* Resultado */}
      <AnimatePresence>
        {result && (
          <motion.div
            className="absolute inset-0 z-10 flex flex-col items-center gap-4 overflow-y-auto bg-ink/95 p-6 pt-[max(env(safe-area-inset-top),24px)] text-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            <div className="w-full max-w-sm text-left [&>*]:mx-0">
              <GuideAgent />
            </div>
            <p className="text-5xl">{result.won ? '🛡️' : '💀'}</p>
            <h3 className="text-2xl font-black">{result.won ? '¡Estafa derrotada!' : 'La estafa escapó'}</h3>
            {result.xp > 0 ? (
              <p className="font-mono text-xl text-neon">+{result.xp} XP</p>
            ) : (
              <p className="font-mono text-sm text-white/60">⏳ Ya sumaste XP con esta estafa hace un momento. Probá otra zona.</p>
            )}
            <div className="max-w-sm space-y-2 text-left text-sm">
              {scam.flags.map(f => (
                <p key={f.id}>
                  <span className="text-threat">🚩 {f.label}:</span> <span className="text-white/80">{f.why}</span>
                </p>
              ))}
            </div>
            <p className="max-w-sm rounded-xl border border-neon/30 bg-neon/5 p-3 text-sm">{scam.lesson}</p>
            <a href={share} target="_blank" rel="noreferrer" className="flex w-full max-w-sm items-center justify-center gap-2 rounded-xl bg-[#25D366] py-3 font-bold text-black">
              <Share2 size={18} /> Alertar a mi familia por WhatsApp
            </a>
            <button onClick={onClose} className="w-full max-w-sm rounded-xl border border-white/20 py-3">
              {result.won ? 'Volver al mapa' : 'Reintentar'}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
