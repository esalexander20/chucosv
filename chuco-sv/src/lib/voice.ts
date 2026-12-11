// Voz del agente: OpenAI TTS vía /api/tts; si no hay key/red → voz del navegador.
// Un único <audio> reutilizado: se "desbloquea" con el primer toque (iOS exige gesto).
const el = typeof Audio !== 'undefined' ? new Audio() : null
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA='
const cache = new Map<string, string>()
let cloud = true
let token = 0

export function unlockAudio() {
  if (el) {
    el.src = SILENT
    el.play().catch(() => {})
  }
  globalThis.speechSynthesis?.speak(new SpeechSynthesisUtterance(''))
}

export function stop() {
  token++
  el?.pause()
  globalThis.speechSynthesis?.cancel()
}

export function setVolume(v: number) {
  if (el) el.volume = v
}

export async function speak(text: string, vol: number, onSpeaking: (s: boolean) => void) {
  stop()
  const my = token
  if (!vol || !text) return onSpeaking(false)
  onSpeaking(true)
  const done = () => my === token && onSpeaking(false)
  try {
    if (!cloud || !el) throw 0
    let url = cache.get(text)
    if (!url) {
      const r = await fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) })
      if (!r.ok || !r.headers.get('content-type')?.includes('audio')) {
        cloud = false // sin voz OpenAI disponible → voz del navegador el resto de la sesión
        throw 0
      }
      url = URL.createObjectURL(await r.blob())
      cache.set(text, url)
    }
    if (my !== token) return
    el.src = url
    el.volume = vol
    el.onended = done
    await el.play()
  } catch {
    if (my !== token) return
    const s = globalThis.speechSynthesis
    if (!s) return onSpeaking(false)
    const u = new SpeechSynthesisUtterance(text)
    const v = s.getVoices().find(v => v.lang.startsWith('es'))
    u.lang = v?.lang ?? 'es-MX'
    if (v) u.voice = v
    u.rate = 0.92
    u.volume = vol
    u.onend = u.onerror = done
    s.speak(u)
  }
}
