import { useState } from 'react'
import { motion } from 'motion/react'
import { Volume2, VolumeX, Minus, Plus, RotateCcw, MessageCircleQuestion, ChevronUp, X, Send } from 'lucide-react'
import { useGame } from '../../store/game'
import { useGuide } from '../../store/guide'
import { setVolume as setAudioVolume, stop } from '../../lib/voice'

const QUICK = ['¿Qué tengo que hacer?', '¿Por qué esto es una estafa?', '¿Qué hago si me llega este mensaje?']

/** Lupita: agente guía con voz. `floating` en el mapa; inline (en el flujo) dentro del raid. */
export function GuideAgent({ floating = false }: { floating?: boolean }) {
  const { guide, muted, volume, setMuted, setVolume } = useGame()
  const { msg, speaking, thinking, open, repeat, ask, setOpen } = useGuide()
  const [asking, setAsking] = useState(false)
  const [q, setQ] = useState('')
  if (!guide) return null

  const avatar = (
    <span className={`relative grid size-12 shrink-0 place-items-center rounded-full bg-guide/20 text-2xl ${speaking ? 'ring-4 ring-guide/60' : ''}`} aria-hidden>
      👩🏽‍🏫
      {speaking && <span className="absolute inset-0 animate-ping rounded-full border-2 border-guide" />}
    </span>
  )

  if (!open)
    return (
      <button
        onClick={() => setOpen(true)}
        aria-label="Abrir a Lupita, tu guía"
        className={`${floating ? 'fixed left-3 top-[212px] z-[55]' : 'mx-4 my-1 self-start'} flex items-center gap-2 rounded-full border border-guide/50 bg-black/80 py-1 pl-1 pr-3`}
      >
        {avatar}
        <span className="font-bold text-guide">Lupita</span>
        <ChevronUp size={16} className="text-guide" />
      </button>
    )

  const vol = (d: number) => {
    const v = Math.min(1, Math.max(0.25, volume + d))
    setVolume(v)
    setAudioVolume(v)
    if (muted) {
      setMuted(false)
      setTimeout(repeat)
    }
  }
  const toggleMute = () => {
    if (muted) {
      setMuted(false)
      setTimeout(repeat) // al reactivar, vuelve a decir el último mensaje
    } else {
      setMuted(true)
      stop()
      useGuide.setState({ speaking: false })
    }
  }
  const send = (text: string) => {
    if (!text.trim() || thinking) return
    setQ('')
    setAsking(false)
    ask(text.trim())
  }

  const ctrl = 'flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl border text-[11px] font-semibold active:scale-95 transition'

  return (
    <motion.section
      aria-label="Lupita, tu guía"
      aria-live="polite"
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`${floating ? 'fixed inset-x-3 top-[212px] z-[55]' : 'mx-4 my-1'} rounded-2xl border-2 border-guide/50 bg-[#16121a]/95 p-3 shadow-[0_0_24px_rgb(255_200_87/0.2)] backdrop-blur`}
    >
      <div className="flex items-start gap-3">
        {avatar}
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10px] uppercase tracking-widest text-guide">Lupita · tu guía</p>
          <p className="max-h-28 overflow-y-auto text-[17px] leading-snug">{thinking ? 'Dejame pensar… 🤔' : msg}</p>
        </div>
        <button onClick={() => setOpen(false)} aria-label="Minimizar guía" className="p-1 text-white/50">
          <X size={18} />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-5 gap-1.5">
        <button onClick={toggleMute} className={`${ctrl} ${muted ? 'border-threat/60 bg-threat/15 text-threat' : 'border-guide/50 bg-guide/10 text-guide'}`}>
          {muted ? <VolumeX size={22} /> : <Volume2 size={22} />}
          {muted ? 'Sin voz' : 'Silenciar'}
        </button>
        <button onClick={() => vol(-0.25)} aria-label="Bajar volumen" className={`${ctrl} border-white/15`}>
          <Minus size={22} />
          Bajar
        </button>
        <button onClick={() => vol(0.25)} aria-label="Subir volumen" className={`${ctrl} border-white/15`}>
          <Plus size={22} />
          Subir
        </button>
        <button onClick={repeat} className={`${ctrl} border-white/15`}>
          <RotateCcw size={22} />
          Repetir
        </button>
        <button onClick={() => setAsking(!asking)} className={`${ctrl} ${asking ? 'border-neon bg-neon/15 text-neon' : 'border-white/15'}`}>
          <MessageCircleQuestion size={22} />
          Preguntar
        </button>
      </div>

      <div className="mt-2 flex gap-1" aria-label={`Volumen ${Math.round(volume * 100)}%`}>
        {[0.25, 0.5, 0.75, 1].map(s => (
          <span key={s} className={`h-1.5 flex-1 rounded-full ${!muted && volume >= s ? 'bg-guide' : 'bg-white/15'}`} />
        ))}
      </div>

      {asking && (
        <div className="mt-3 space-y-2">
          {QUICK.map(t => (
            <button key={t} onClick={() => send(t)} className="block w-full rounded-xl border border-neon/30 bg-neon/5 px-3 py-2.5 text-left text-[15px]">
              {t}
            </button>
          ))}
          <form
            onSubmit={e => {
              e.preventDefault()
              send(q)
            }}
            className="flex gap-2"
          >
            <input
              value={q}
              onChange={e => setQ(e.target.value)}
              maxLength={300}
              placeholder="Escribí tu pregunta…"
              className="min-w-0 flex-1 rounded-xl border border-white/20 bg-black/40 px-3 py-2.5 text-[16px] outline-none focus:border-neon"
            />
            <button type="submit" aria-label="Enviar pregunta" className="grid w-12 place-items-center rounded-xl bg-neon text-ink">
              <Send size={18} />
            </button>
          </form>
        </div>
      )}
    </motion.section>
  )
}
