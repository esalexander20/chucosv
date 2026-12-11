import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { Crosshair } from 'lucide-react'
import { TacticalMap } from './components/map/TacticalMap'
import { RaidModal } from './components/raid/RaidModal'
import { Hud } from './components/hud/Hud'
import { AgeGate } from './components/hud/AgeGate'
import { GuideAgent } from './components/guide/GuideAgent'
import { useWorld } from './hooks/useWorld'
import { useGame, type Pos } from './store/game'
import { useGuide } from './store/guide'
import { cellOf, scamForCell } from './data/scams'
import { connectAccount } from './lib/account'

// La estafa aparece a ~45 m de donde estás, fija por zona (~550 m).
const spawns: Record<string, Pos> = {}

const INTRO =
  '¡Hola! Soy Lupita y te voy a acompañar. Este juego te enseña a reconocer estafas que llegan por mensaje al celular. En el mapa, el diamante rojo es una estafa cerca de vos. Cuando estés listo, tocá el botón rojo que dice ATACAR.'

export default function App() {
  const [raid, setRaid] = useState(0) // 0 = cerrado; cambia la key para reintentar
  const age = useGame(s => s.age)
  const guide = useGame(s => s.guide)
  useWorld(raid > 0, !!age)
  const pos = useGame(s => s.pos)

  const cell = pos ? cellOf(pos.lat, pos.lng) : null
  const scam = cell ? scamForCell(cell) : null
  const spawn = cell && pos ? (spawns[cell] ??= { lat: pos.lat + 0.00032, lng: pos.lng + 0.00028 }) : null
  const open = () => {
    useGuide.getState().setOpen(true)
    setRaid(r => r + 1)
  }

  // Cuenta anónima en Supabase al pasar el formulario de edad
  useEffect(() => {
    if (age) connectAccount()
  }, [age])

  // Contexto del agente en el mapa
  useEffect(() => {
    if (raid === 0 && scam)
      useGuide.getState().setContext(`Pantalla: mapa. Hay una estafa cerca llamada "${scam.title}" (${scam.vector}). Para jugar hay que tocar el botón rojo ATACAR.`)
  }, [raid, scam])

  // Al volver al mapa con la guía activa y sin mensaje, saludar
  useEffect(() => {
    if (age && guide && raid === 0 && !useGuide.getState().msg) useGuide.getState().say(INTRO)
  }, [age, guide, raid])

  return (
    <main className="fixed inset-0 overflow-hidden bg-ink text-white">
      <TacticalMap spawn={spawn} bossName={scam?.title ?? ''} onBoss={open} />
      <Hud raiding={raid > 0} />
      {raid === 0 && <GuideAgent floating />}

      {!age && <AgeGate onDone={g => g && useGuide.getState().say(INTRO)} />}

      {age && !pos && (
        <div className="fixed inset-0 z-30 grid place-items-center bg-ink">
          <div className="text-center">
            <div className="mx-auto mb-4 size-24 animate-ping rounded-full border-2 border-neon" />
            <p className="text-2xl font-black tracking-tight">
              Chuco<span className="text-neon">SV</span>
            </p>
            <p className="mt-1 font-mono text-xs text-white/60">Escaneando estafas en tu zona…</p>
          </div>
        </div>
      )}

      {scam && raid === 0 && (
        <motion.button
          onClick={open}
          initial={{ y: 80 }}
          animate={{ y: 0 }}
          className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+64px)] z-20 flex items-center gap-3 rounded-2xl border border-threat/60 bg-black/80 p-4 text-left shadow-[0_0_30px_rgba(255,59,59,.35)] backdrop-blur"
        >
          <span className="grid size-11 shrink-0 animate-pulse place-items-center rounded-xl bg-threat/20 text-threat">
            <Crosshair />
          </span>
          <span className="flex-1">
            <span className="block font-mono text-[10px] uppercase tracking-widest text-threat">Estafa detectada a 45 m</span>
            <span className="block font-bold">{scam.title}</span>
            <span className="block text-xs text-white/60">{scam.vector}</span>
          </span>
          <span className="rounded-lg bg-threat px-3 py-2 text-sm font-black">ATACAR</span>
        </motion.button>
      )}

      {raid > 0 && scam && cell && <RaidModal key={raid} scam={scam} cell={cell} onClose={() => setRaid(0)} />}
    </main>
  )
}
