// POST /api/guide { question, context, age } → { text }
// La API key vive solo aquí (variable de entorno de Netlify), nunca en el navegador.
const AGE: Record<string, string> = {
  '<18': 'un adolescente',
  '18-39': 'una persona joven adulta',
  '40-59': 'una persona adulta',
  '60+': 'una persona adulta mayor que quizás usa poco el celular',
}

export default async (req: Request) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  // Key propia (CHUCO_OPENAI_KEY) → OpenAI directo; si no, la que inyecta Netlify AI Gateway.
  const own = process.env.CHUCO_OPENAI_KEY
  const key = own ?? process.env.OPENAI_API_KEY
  const base = own ? "https://api.openai.com/v1" : (process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1")
  if (!key) return Response.json({ error: 'no-key' }, { status: 503 })

  const { question = '', context = '', age = '' } = await req.json().catch(() => ({}))
  const system = `Sos "Lupita", la guía amable de ChucoSV, un juego para aprender a detectar estafas digitales en El Salvador.
Le hablás a ${AGE[age] ?? 'una persona'}. Reglas:
- Español salvadoreño sencillo y cálido (voseo suave), frases cortas, MÁXIMO 3 oraciones.
- Nada de tecnicismos; si decís "link" o "dominio", explicalo con un ejemplo cotidiano.
- Explicá qué hacer en el juego cuando pregunten por la pantalla.
- Nunca pidas datos personales, contraseñas ni números de tarjeta.
- Si cuentan una estafa real, recomendá no responder, llamar al número oficial de su banco y denunciar a la PNC.`

  // ponytail: sin rate-limit por IP; añadir si se abusa del endpoint (Netlify Blobs o Upstash)
  const r = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL ?? 'gpt-4o-mini',
      max_tokens: 220,
      temperature: 0.6,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: `Pantalla actual: ${String(context).slice(0, 1500)}\n\nPregunta: ${String(question).slice(0, 400)}` },
      ],
    }),
  })
  if (!r.ok) return Response.json({ error: 'upstream', status: r.status }, { status: 502 })
  const j = await r.json()
  return Response.json({ text: j.choices?.[0]?.message?.content?.trim() ?? '' })
}

export const config = { path: '/api/guide' }
