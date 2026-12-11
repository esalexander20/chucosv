import { useState } from 'react'
import { motion } from 'motion/react'
import { Volume2 } from 'lucide-react'
import { useGame } from '../../store/game'
import { unlockAudio } from '../../lib/voice'

const AGES = [
  { id: '<18', label: 'Menos de 18', emoji: '🧒' },
  { id: '18-39', label: '18 a 39', emoji: '🧑' },
  { id: '40-59', label: '40 a 59', emoji: '🧔' },
  { id: '60+', label: '60 o más', emoji: '👵' },
]

export function AgeGate({ onDone }: { onDone: (guide: boolean) => void }) {
  const [age, setAge] = useState<string | null>(null)
  const [guide, setGuide] = useState(false)

  const pick = (id: string) => {
    setAge(id)
    setGuide(id === '60+') // adultos mayores: guía con voz activada por defecto
  }
  const start = () => {
    if (!age) return
    unlockAudio() // este toque habilita el audio en iOS/Android
    useGame.getState().setProfile(age, guide)
    onDone(guide)
  }

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-ink bg-[radial-gradient(circle_at_50%_0%,rgb(34_229_255/0.18),transparent_60%)]">
      <div className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-5 px-5 py-8">
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="text-center">
          <p className="text-4xl font-black tracking-tight">
            Chuco<span className="text-neon">SV</span>
          </p>
          <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.25em] text-white/50">Cazadores de estafas</p>
        </motion.div>

        <div className="text-center">
          <h1 className="text-2xl font-bold">¿Cuántos años tenés?</h1>
          <p className="mt-1 text-white/60">Así adaptamos el juego para vos.</p>
        </div>

        <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Rango de edad">
          {AGES.map((a, i) => (
            <motion.button
              key={a.id}
              role="radio"
              aria-checked={age === a.id}
              onClick={() => pick(a.id)}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.05 * i }}
              whileTap={{ scale: 0.95 }}
              className={`flex h-32 flex-col items-center justify-center gap-2 rounded-2xl border-2 text-lg font-bold transition ${
                age === a.id ? 'border-neon bg-neon/15 shadow-[0_0_24px_rgb(34_229_255/0.4)]' : 'border-white/15 bg-white/5'
              }`}
            >
              <span className="text-5xl" aria-hidden>
                {a.emoji}
              </span>
              {a.label}
            </motion.button>
          ))}
        </div>

        <button
          role="switch"
          aria-checked={guide}
          onClick={() => setGuide(!guide)}
          className={`flex items-center gap-3 rounded-2xl border-2 p-4 text-left transition ${guide ? 'border-guide bg-guide/10' : 'border-white/15 bg-white/5'}`}
        >
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-guide/20 text-2xl" aria-hidden>
            👩🏽‍🏫
          </span>
          <span className="flex-1">
            <span className="block text-lg font-bold">Quiero que Lupita me guíe</span>
            <span className="flex items-center gap-1 text-sm text-white/60">
              <Volume2 size={14} /> Te explica todo con voz, paso a paso
            </span>
          </span>
          <span className={`relative h-8 w-14 shrink-0 rounded-full transition ${guide ? 'bg-guide' : 'bg-white/20'}`}>
            <span className={`absolute top-1 size-6 rounded-full bg-white transition-all ${guide ? 'left-7' : 'left-1'}`} />
          </span>
        </button>

        <motion.button
          onClick={start}
          disabled={!age}
          whileTap={{ scale: 0.97 }}
          className="rounded-2xl bg-neon py-5 text-xl font-black text-ink shadow-[0_0_30px_rgb(34_229_255/0.45)] transition disabled:opacity-30 disabled:shadow-none"
        >
          ¡Empezar a cazar! 🛡️
        </motion.button>

        <p className="text-center text-xs text-white/40">Tu edad se queda en este celular y solo sirve para adaptar el juego.</p>
      </div>
    </div>
  )
}
