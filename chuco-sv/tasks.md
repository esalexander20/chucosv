# ChucoSV — Tasks (MVP 48h)

Checklist ejecutable por fases. Diseño y contratos en [`planning.md`](./planning.md). Cada fase termina con su **✅ Check** demostrable antes de pasar a la siguiente.

---

## Fase 1 — Configuración inicial, PWA, Tailwind v4
- [ ] Limpiar el scaffold de Vite (`App.css`, `assets/hero.png`, contenido demo de `App.tsx`).
- [ ] Instalar dependencias: `tailwindcss @tailwindcss/vite lucide-react motion zustand maplibre-gl @supabase/supabase-js three @react-three/fiber @react-three/drei` y dev `vite-plugin-pwa @types/three`.
- [ ] Registrar `@tailwindcss/vite` en `vite.config.ts`; `index.css` con `@import "tailwindcss"` + `@theme` (colores neón, fuente mono/display).
- [ ] Configurar `vite-plugin-pwa`: `registerType: 'autoUpdate'`, `display: 'fullscreen'`, `orientation: 'portrait'`, `theme_color`/`background_color` oscuros, íconos 192/512/maskable.
- [ ] Caché del SW: precache del app shell + `runtimeCaching` StaleWhileRevalidate para tiles/estilo del mapa.
- [ ] Generar íconos PWA en `public/` (logo neón ChucoSV).
- [ ] `index.html`: `lang="es"`, `viewport-fit=cover`, `theme-color`, título.
- [ ] Crear la estructura de carpetas de `planning.md §2`.
- [ ] `.env.example` con `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
- [ ] **✅ Check:** `npm run build` sin errores; la app se instala desde Chrome Android y abre a pantalla completa.

## Fase 2 — Supabase: esquema, RLS, seed y Auth anónimo
- [ ] Crear el proyecto Supabase y habilitar **Anonymous Sign-Ins** (Auth → Providers).
- [ ] `supabase/migrations/0001_init.sql` con enum, tablas, trigger, RLS, `finish_raid()` y la vista `leaderboard` (copiar de `planning.md §3`).
- [ ] `supabase/seed.sql` con los 6 nodos de San Salvador y su `evidence` (4 vectores: smishing bancario, empleo WhatsApp +62/+234, paquetería retenida, comprobante falso de Marketplace).
- [ ] Ejecutar la migración y el seed; verificar las policies con el usuario anónimo (no puede hacer `update xp` ni `insert` en `raid_sessions`).
- [ ] `src/lib/supabase.ts` (cliente único) y `src/data/threats.fallback.ts` (copia del seed en TS).
- [ ] `hooks/useAuth.ts`: `getSession()` → si no hay, `signInAnonymously()`; cargar el `profile` en `store/player.ts`.
- [ ] `hooks/useThreats` (o dentro de `store/world.ts`): select de `threats` con fallback local si falla o tarda más de 3 s.
- [ ] **✅ Check:** al abrir en incógnito aparece un `Cazador-XXXX` en `profiles` en menos de 3 s; al recargar es el mismo usuario.

## Fase 3 — Mapa táctico, GPS y Modo Demo
- [ ] `components/map/TacticalMap.tsx`: MapLibre con Carto Dark Matter (fallback OpenFreeMap), centrado en el AMSS, `maxPitch` bajo, sin controles innecesarios.
- [ ] Capa GeoJSON `threats` (círculos con pulso; Boss más grande con anillo) y capa `me` (radar cian).
- [ ] `hooks/useGeo.ts`: `watchPosition` (alta precisión, timeout) y paso automático a Demo si se deniega o tarda más de 3 s.
- [ ] `data/demo-locations.ts` + `components/hud/DemoPanel.tsx`: switch visible + 6 botones de teletransporte con `flyTo`; `?demo=1` lo activa al cargar.
- [ ] `lib/geo.ts`: haversine; el nodo es atacable a ≤ 300 m (siempre en Demo).
- [ ] `components/map/NodeSheet.tsx`: hoja inferior al tocar un nodo (vector, zona, cazadores en el raid, botón **Entrar al Raid**).
- [ ] **✅ Check:** en un teléfono, desde el arranque se ve el mapa oscuro con nodos en menos de 6 s; el teletransporte entre UES → Metrocentro → Escalón funciona sin GPS.

## Fase 4 — Presence en vivo y Jugadores Fantasma
- [ ] `lib/realtime-types.ts`: unión discriminada de todos los payloads (`user_location`, `active_hunters`, `raid_hit`, `red_flag_ping`, `round_sync`).
- [ ] `hooks/usePresence.ts`: canal `world:amss`, `track(user_location)` con throttle de 3 s / 25 m; `sync` → `store/world.hunters`.
- [ ] Capa GeoJSON `hunters` (verde neón, handle al hacer zoom).
- [ ] `data/ghost-names.ts` + `hooks/useGhosts.ts`: si hay menos de 5 reales, generar fantasmas con random walk entre zonas (solo en el cliente).
- [ ] Contador "N cazadores en línea" en la `TopBar` (reales + fantasmas).
- [ ] **✅ Check:** dos dispositivos se ven moverse mutuamente en menos de 3 s; con un solo dispositivo el mapa muestra 4 o más cazadores activos.

## Fase 5 — Raid cooperativo en tiempo real
- [ ] `store/raid.ts`: `phase`, `hp`, `maxHp`, `endsAt`, `flagsFound`, `myDamage`, `isHost`, feed de golpes.
- [ ] `hooks/useRaidChannel.ts`: canal `raid:{threat_id}` con Broadcast (`self: false`) + Presence; elección de host = menor `user_id`; reelección cuando sale el host.
- [ ] Lógica del host: fase `lobby` 5 s → `fight` 45 s; acumular `raid_hit`/`red_flag_ping`; emitir `round_sync` cada 1 s; generar golpes y pings fantasma (`ghost: true`) si hay menos de 3 humanos.
- [ ] Clientes: golpe optimista local + `send(raid_hit)` (throttle 8/s); lerp del HP hacia `round_sync.hp`; offset de reloj con `ts`.
- [ ] `components/raid/ScamEvidence.tsx`: render de `evidence` como chat de WhatsApp/SMS con `{{fX}}` → spans tocables; al acertar → `red_flag_ping` + tooltip con `why`.
- [ ] `RaidModal`, `BossHPBar`, `RaidTimer`, feed "Cazador-X golpeó −12" y números flotantes de daño (motion).
- [ ] Fin: pantalla `won/lost` → `finish_raid()` → mostrar el XP ganado + `lesson`.
- [ ] **✅ Check:** dos teléfonos en el mismo nodo ven la misma barra de HP (diferencia ≤ 1 s) y el mismo resultado; un jugador solo con fantasmas puede ganar marcando 2 o más banderas.

## Fase 6 — Núcleo 3D y Modo Ligero
- [ ] `components/raid/CoreScene.tsx` (lazy): octaedro wireframe neón + partículas `Points`; escala/rotación/flash reactivos a cada golpe (propio y remoto); color según % de HP.
- [ ] `<Canvas dpr={[1, 1.5]}>`, sin sombras ni postprocesado; desmontar al cerrar el Raid.
- [ ] `hooks/useLightMode.ts`: auto-detección (`hardwareConcurrency`, `deviceMemory`, FPS durante los primeros 2 s) + persistencia en `localStorage`.
- [ ] Fallback CSS/SVG del jefe para el Modo Ligero, con el mismo feedback de golpe.
- [ ] `components/hud/SettingsSheet.tsx`: switch Modo Ligero, switch Demo, editar handle.
- [ ] **✅ Check:** el chunk de three.js no está en el bundle inicial; en Android gama media el Raid se mantiene a 30 fps o más, o cae automáticamente al Modo Ligero.

## Fase 7 — Gamificación y viralidad
- [ ] `lib/xp.ts`: tabla de rangos (Novato → Vigía → Cazador → Centinela → Guardián Cuscatleco) y progreso dentro del rango.
- [ ] `TopBar`: barra de XP animada, rango y racha 🔥 (desde `profiles`).
- [ ] `components/hud/Leaderboard.tsx`: vista `leaderboard` (top 50), resaltar al jugador actual, refrescar al terminar un Raid.
- [ ] Animación de subida de rango al recibir XP.
- [ ] `lib/share.ts` + `ShareWhatsApp`: `https://wa.me/?text=` con la lección del vector + link a la PWA; usar `navigator.share` si existe.
- [ ] **✅ Check:** terminar un Raid sube el XP, actualiza la racha y mueve al jugador en el leaderboard; el botón abre WhatsApp con el mensaje prearmado.

## Fase 8 — Pulido, deploy y guion de demo
- [ ] Coachmark de primer uso ("Tocá un Nodo Chuco 🔴") y estados vacíos/errores (sin red → fallback local, toast).
- [ ] Revisión de accesibilidad básica: contraste, botones de 44 px o más, `aria-label` en íconos, `prefers-reduced-motion`.
- [ ] Deploy (Vercel/Netlify) con variables de entorno; añadir el dominio a las URLs permitidas en Supabase.
- [ ] Lighthouse PWA/Performance en móvil; corregir lo crítico.
- [ ] Prueba con 3 o más dispositivos reales en la misma red (rate limit de auth anónimo).
- [ ] QR para el jurado con `?demo=1`.
- [ ] Guion de demo de 3 min: entrada en menos de 15 s → teletransporte a la UES → Raid Boss cooperativo → victoria → XP/leaderboard → alerta por WhatsApp.
- [ ] **✅ Check:** demo completo ensayado de principio a fin dos veces sin intervención manual.
