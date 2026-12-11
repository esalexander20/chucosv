export type Flag = { id: string; label: string; why: string }
export type Scam = {
  id: string
  db: 'smishing_bancario' | 'empleo_whatsapp' | 'paqueteria' | 'marketplace_comprobante' // enum scam_vector en Postgres
  title: string
  vector: string
  channel: 'WhatsApp' | 'SMS' | 'Marketplace'
  sender: string
  messages: string[] // {{fX}} = bandera roja tocable
  flags: Flag[]
  lesson: string
}

export const SCAMS: Scam[] = [
  {
    id: 'smishing-banco',
    db: 'smishing_bancario',
    title: 'El Phisher Bancario',
    vector: 'Smishing bancario',
    channel: 'SMS',
    sender: '+503 7612-4490',
    messages: ['BANCO SV: Su cuenta ha sido {{f1}}. Valide sus datos en {{f2}} antes de {{f3}} o perderá su saldo.'],
    flags: [
      { id: 'f1', label: 'BLOQUEADA', why: 'Urgencia artificial para que actúes sin pensar.' },
      { id: 'f2', label: 'bancosv-verifica.top', why: 'Dominio falso: tu banco nunca usa .top ni links por SMS.' },
      { id: 'f3', label: '24 horas', why: 'Plazo límite = presión clásica de estafa.' },
    ],
    lesson: 'Tu banco nunca te pide validar datos por un link en SMS. Llamá al número oficial de la tarjeta.',
  },
  {
    id: 'empleo-wa',
    db: 'empleo_whatsapp',
    title: 'El Reclutador Fantasma',
    vector: 'Falso empleo por WhatsApp',
    channel: 'WhatsApp',
    sender: '+62 812-5531-0098',
    messages: [
      'Hola 👋 Soy Andrea de RR.HH. ({{f1}}). Te ofrecemos trabajo desde casa: {{f2}} solo por dar likes a videos.',
      'Para activar tu cuenta debés hacer un {{f3}} de $20 que te devolvemos hoy mismo.',
    ],
    flags: [
      { id: 'f1', label: 'número +62', why: 'Número de Indonesia (+62): nadie contrata salvadoreños así.' },
      { id: 'f2', label: '$150 diarios', why: 'Pago irreal por una tarea trivial.' },
      { id: 'f3', label: 'depósito inicial', why: 'Si tenés que pagar para trabajar, es estafa.' },
    ],
    lesson: 'Ningún empleo real te cobra por empezar. Bloqueá y reportá números +62 / +234 que ofrecen trabajo.',
  },
  {
    id: 'paquete',
    db: 'paqueteria',
    title: 'El Courier Chuco',
    vector: 'Paquetería retenida',
    channel: 'SMS',
    sender: 'CORREOS-SV',
    messages: ['Su paquete está {{f1}} en aduana. Pague {{f2}} de liberación aquí: {{f3}}'],
    flags: [
      { id: 'f1', label: 'RETENIDO', why: '¿Esperabas un paquete? El miedo a perderlo es el anzuelo.' },
      { id: 'f2', label: '$1.99', why: 'Monto pequeño para robar los datos de tu tarjeta completa.' },
      { id: 'f3', label: 'correos-sv.delivery-pay.cc', why: 'URL que imita una institución con un dominio raro.' },
    ],
    lesson: 'Rastreá tus envíos solo en la web oficial del courier. Nunca pagues desde un link por SMS.',
  },
  {
    id: 'marketplace',
    db: 'marketplace_comprobante',
    title: 'El Comprobante Falso',
    vector: 'Comprobante falso de Marketplace',
    channel: 'Marketplace',
    sender: 'Carlos M. (perfil de 3 días)',
    messages: [
      'Ya te transferí los $350 del celular 📲 aquí está el {{f1}}.',
      'Mandá el producto con mi primo {{f2}}, ando fuera del país. Si no aparece el dinero es que el banco {{f3}}.',
    ],
    flags: [
      { id: 'f1', label: 'comprobante (captura)', why: 'Una captura se edita en segundos. Verificá en TU app del banco.' },
      { id: 'f2', label: 'ya mismo', why: 'Prisa para que entregues antes de comprobar el pago.' },
      { id: 'f3', label: 'tarda 72h', why: 'Excusa típica: las transferencias locales son inmediatas.' },
    ],
    lesson: 'No entregues nada hasta ver el dinero en tu propia cuenta. Las capturas de pantalla no son prueba.',
  },
]

export const DEMO_SPOTS = [
  { name: 'Metrocentro', lat: 13.7058, lng: -89.2125 },
  { name: 'UES', lat: 13.7192, lng: -89.203 },
  { name: 'UCA', lat: 13.6808, lng: -89.2357 },
  { name: 'UDB', lat: 13.7155, lng: -89.1525 },
  { name: 'Escalón', lat: 13.701, lng: -89.241 },
  { name: 'Salvador del Mundo', lat: 13.7012, lng: -89.2244 },
]

export const GHOST_NAMES = ['Chele_Hacker', 'LaNiña_UES', 'Cipote404', 'GuanacoSec', 'PupusaByte', 'Vigía_Soya', 'Bicho_Root', 'Cheje_Cyber']

// ~550 m por celda: todos los cercanos comparten la misma estafa y el mismo raid.
export const cellOf = (lat: number, lng: number) => `${Math.round(lat * 200)}_${Math.round(lng * 200)}`
export const scamForCell = (cell: string) => {
  let h = 0
  for (const c of cell) h = (h * 31 + c.charCodeAt(0)) | 0
  return SCAMS[Math.abs(h) % SCAMS.length]
}

export const RANKS = [
  { min: 0, name: 'Novato' },
  { min: 200, name: 'Vigía' },
  { min: 500, name: 'Cazador' },
  { min: 1000, name: 'Centinela' },
  { min: 2000, name: 'Guardián Cuscatleco' },
]
export const rankOf = (xp: number) => {
  let i = 0
  while (i + 1 < RANKS.length && xp >= RANKS[i + 1].min) i++
  const next = RANKS[i + 1]
  return { name: RANKS[i].name, pct: next ? (xp - RANKS[i].min) / (next.min - RANKS[i].min) : 1 }
}
