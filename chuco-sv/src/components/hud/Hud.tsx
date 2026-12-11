import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { MapPin, QrCode, Users, Zap, X } from 'lucide-react'
import { useGame } from '../../store/game'
import { useGuide } from '../../store/guide'
import { stop } from '../../lib/voice'
import { DEMO_SPOTS, rankOf } from '../../data/scams'
import { supabase } from '../../lib/supabase'

const btn = (on: boolean) =>
  `grid size-10 place-items-center rounded-xl border backdrop-blur transition ${on ? 'border-neon bg-neon/20 text-neon' : 'border-white/15 bg-black/50 text-white/70'}`

export function Hud({ raiding }: { raiding: boolean }) {
  const { handle, xp, demo, light, hunters, guide, setDemo, setLight, setPos, setGuide } = useGame()
  const toggleGuide = () => {
    setGuide(!guide)
    if (guide) stop()
    else useGuide.getState().say('¡Aquí estoy! Soy Lupita. Si tenés dudas, tocá "Preguntar" y te explico con calma.')
  }
  const [qr, setQr] = useState<string | null>(null)
  const rank = rankOf(xp)
  const live = hunters.filter(h => !h.ghost).length

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start gap-2 p-3 pt-[max(env(safe-area-inset-top),12px)]">
        <div className="pointer-events-auto flex-1 rounded-2xl border border-neon/30 bg-black/60 p-3 backdrop-blur">
          <div className="flex items-baseline justify-between gap-2">
            <p className="truncate font-bold">{handle}</p>
            <p className="font-mono text-[10px] uppercase tracking-widest text-neon">{rank.name}</p>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full bg-neon shadow-[0_0_8px_var(--color-neon)] transition-all" style={{ width: `${rank.pct * 100}%` }} />
          </div>
          <div className="mt-1.5 flex justify-between font-mono text-[10px] text-white/60">
            <span>{xp} XP</span>
            <span className="flex items-center gap-1 text-ally">
              <Users size={11} /> {hunters.length + 1} cazadores {supabase ? `· ${live + 1} en vivo` : '· modo solo'}
            </span>
          </div>
        </div>
        <div className="pointer-events-auto flex flex-col gap-2">
          <button className={btn(!!qr)} aria-label="Invitar con QR" onClick={async () => setQr(await QRCode.toDataURL(location.origin, { width: 320, margin: 2 }))}>
            <QrCode size={18} />
          </button>
          <button className={btn(demo)} aria-label="Modo demo" onClick={() => setDemo(!demo)}>
            <MapPin size={18} />
          </button>
          <button className={btn(light)} aria-label="Modo ligero" onClick={() => setLight(!light)}>
            <Zap size={18} />
          </button>
          <button
            className={`${btn(guide)} ${guide ? 'border-guide! bg-guide/20! text-guide!' : ''} text-xl`}
            aria-label={guide ? 'Apagar a Lupita, la guía' : 'Activar a Lupita, la guía con voz'}
            onClick={toggleGuide}
          >
            👩🏽‍🏫
          </button>
        </div>
      </div>

      {demo && !raiding && (
        <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+170px)] z-20 flex gap-2 overflow-x-auto px-3 pb-1">
          <span className="shrink-0 self-center font-mono text-[10px] uppercase text-neon">Demo ▸</span>
          {DEMO_SPOTS.map(s => (
            <button key={s.name} onClick={() => setPos(s)} className="shrink-0 rounded-full border border-neon/40 bg-black/70 px-3 py-1.5 text-xs backdrop-blur">
              {s.name}
            </button>
          ))}
        </div>
      )}

      {qr && <QrSheet src={qr} onClose={() => setQr(null)} />}
    </>
  )
}

function QrSheet({ src, onClose }: { src: string; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/85 p-6" onClick={onClose}>
      <div className="relative w-full max-w-xs rounded-2xl border border-neon/40 bg-ink p-5 text-center" onClick={e => e.stopPropagation()}>
        <button onClick={onClose} aria-label="Cerrar" className="absolute right-3 top-3 text-white/60">
          <X size={18} />
        </button>
        <p className="font-mono text-[10px] uppercase tracking-widest text-neon">Reclutá cazadores</p>
        <h3 className="mb-3 text-lg font-bold">Escaneá y jugá</h3>
        <img src={src} alt="Código QR para unirse a ChucoSV" className="mx-auto w-full rounded-xl" />
        <p className="mt-3 break-all font-mono text-xs text-white/60">{location.origin}</p>
      </div>
    </div>
  )
}
