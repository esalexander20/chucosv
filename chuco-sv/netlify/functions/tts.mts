// POST /api/tts { text } → audio/mpeg (voz de OpenAI)
export default async (req: Request) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  // Key propia (CHUCO_OPENAI_KEY) → OpenAI directo; si no, la que inyecta Netlify AI Gateway.
  const own = process.env.CHUCO_OPENAI_KEY
  const key = own ?? process.env.OPENAI_API_KEY
  const base = own ? "https://api.openai.com/v1" : (process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1")
  if (!key) return Response.json({ error: 'no-key' }, { status: 503 })

  const { text = '' } = await req.json().catch(() => ({}))
  if (!text) return Response.json({ error: 'empty' }, { status: 400 })

  const r = await fetch(`${base}/audio/speech`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: process.env.OPENAI_TTS_MODEL ?? 'gpt-4o-mini-tts',
      voice: process.env.OPENAI_TTS_VOICE ?? 'coral',
      input: String(text).slice(0, 600),
      instructions: 'Hablá en español centroamericano, con voz cálida, pausada y muy clara, como explicándole algo con paciencia a una persona mayor.',
      response_format: 'mp3',
    }),
  })
  if (!r.ok) return Response.json({ error: 'upstream', status: r.status }, { status: 502 })
  return new Response(r.body, { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'public, max-age=86400' } })
}

export const config = { path: '/api/tts' }
