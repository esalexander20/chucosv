# ChucoSV — Planning (MVP Hackathon 48h)

PWA mobile-first multijugador de ciberseguridad cívica para El Salvador. Detectar estafas digitales = combate táctico sobre un mapa real del AMSS.

**Base actual:** scaffold Vite 8 + React 19 + TypeScript 6 (sin dependencias extra todavía). Tareas en [`tasks.md`](./tasks.md).

---

## 1. Arquitectura de alto nivel

```
┌──────────────────────────── Cliente (PWA) ─────────────────────────────┐
│                                                                        │
│  React UI ──────────────► Zustand stores ◄──────── hooks/              │
│   ├─ components/hud       (player, world,          ├─ useAuth          │
│   ├─ components/map  ◄──── raid, settings)          ├─ useGeo (GPS/Demo)│
│   │   MapLibre GL          ▲      ▲                 ├─ usePresence      │
│   └─ components/raid       │      │                 ├─ useRaidChannel   │
│       R3F Canvas (lazy)    │      │                 └─ useGhosts        │
│                            │      │                                    │
└────────────────────────────┼──────┼────────────────────────────────────┘
                             │      │
          ┌──────────────────┘      └───────────────────┐
          ▼                                             ▼
  Supabase Realtime                              Supabase Postgres
  ├─ Presence  canal `world:amss`                ├─ profiles      (XP, racha, rango)
  │   → ubicación + estado de cazadores          ├─ threats       (catálogo de nodos)
  └─ Broadcast canal `raid:{threat_id}`          └─ raid_sessions (resultado final)
      → raid_hit / red_flag_ping / round_sync    RPC: finish_raid(), vista leaderboard
          (efímero, nunca toca la BD)
  Supabase Auth: Anonymous Sign-In (sin formulario)
```

**Regla de oro:** todo lo que ocurre más de 1 vez por segundo (golpes, pings, timers, posición) viaja por Realtime. Postgres solo recibe 1 escritura por jugador al final de cada Raid.

### Flujo de datos
1. **Arranque:** `signInAnonymously()` en paralelo con la carga del mapa → `profiles` se crea vía trigger en `auth.users` con handle aleatorio (`Cazador-4821`).
2. **Mapa:** los `threats` activos se cargan 1 vez (select) y se pintan como capa GeoJSON. La posición propia viene de `useGeo` (GPS real o Demo).
3. **Presence:** el cliente hace `track()` de su `user_location` en `world:amss` (throttle 3 s). `presenceState()` → store `world.hunters` → capa GeoJSON de jugadores.
4. **Raid:** al tocar un nodo se une al canal `raid:{threat_id}` (Broadcast + Presence propia del raid). Se elige un **host** determinista (menor `user_id` presente). El host emite `round_sync` cada 1 s (HP autoritativo, tiempo restante, fase) y simula Jugadores Fantasma si hay menos de 3 humanos.
5. **Fin:** cada cliente llama `finish_raid(threat_id, won, flags_found, damage)` (RPC `security definer` que valida y limita el XP).

### Autoridad del HP (evitar desincronización)
- Cada cliente aplica su propio golpe de forma optimista (feedback instantáneo).
- El host suma todos los `raid_hit` recibidos y publica `round_sync.hp` como verdad. Los clientes hacen *lerp* hacia ese valor.
- Si el host se va, la Presence del raid se recalcula y el siguiente `user_id` menor asume. No hay estado que migrar: el HP viaja en cada `round_sync`.

---

## 2. Estructura de carpetas

```
chuco-sv/
├─ public/                  # íconos PWA (192, 512, maskable), favicon
├─ supabase/
│  ├─ migrations/0001_init.sql   # tablas, RLS, trigger, RPC, vista
│  └─ seed.sql                   # nodos de San Salvador
├─ src/
│  ├─ components/
│  │  ├─ hud/      # TopBar (XP, rango, racha), DemoPanel, SettingsSheet, Leaderboard, Toasts
│  │  ├─ map/      # TacticalMap, capas (threats, hunters, me), RadarPulse, NodeSheet
│  │  └─ raid/     # RaidModal, ScamEvidence (chat/SMS falso con banderas tocables),
│  │                 BossHPBar, RaidTimer, CoreScene (R3F, lazy), RaidResult, ShareWhatsApp
│  ├─ hooks/       # useAuth, useGeo, usePresence, useRaidChannel, useGhosts, useLightMode
│  ├─ lib/         # supabase.ts, geo.ts (haversine), realtime-types.ts, xp.ts, share.ts
│  ├─ store/       # player.ts, world.ts, raid.ts, settings.ts (Zustand)
│  ├─ data/        # demo-locations.ts, ghost-names.ts, threats.fallback.ts
│  ├─ App.tsx
│  ├─ main.tsx
│  └─ index.css    # Tailwind v4 + tokens del HUD
├─ planning.md
└─ tasks.md
```

`data/threats.fallback.ts` replica el seed: si Supabase falla en pleno demo, el juego sigue funcionando en modo local.

---

## 3. Esquema de Base de Datos

```sql
-- ===== Tipos =====
create type public.scam_vector as enum
  ('smishing_bancario','empleo_whatsapp','paqueteria','marketplace_comprobante');

-- ===== profiles =====
create table public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  handle       text not null check (char_length(handle) between 3 and 24),
  xp           int  not null default 0 check (xp >= 0),
  streak_days  int  not null default 0,
  last_raid_on date,
  raids_won    int  not null default 0,
  created_at   timestamptz not null default now()
);

-- ===== threats (catálogo de Nodos Chucos) =====
create table public.threats (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  vector     public.scam_vector not null,
  zone       text not null,                 -- 'UES', 'Metrocentro', ...
  lat        double precision not null,
  lng        double precision not null,
  is_boss    boolean not null default false,
  max_hp     int not null default 1000,
  evidence   jsonb not null,                -- formato abajo
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- ===== raid_sessions (solo resultados finales, 1 fila por jugador por raid) =====
create table public.raid_sessions (
  id           uuid primary key default gen_random_uuid(),
  threat_id    uuid not null references public.threats(id),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  result       text not null check (result in ('won','lost')),
  flags_found  int  not null default 0 check (flags_found between 0 and 10),
  damage       int  not null default 0 check (damage between 0 and 5000),
  xp_awarded   int  not null default 0,
  created_at   timestamptz not null default now()
);
create index on public.raid_sessions (user_id, created_at desc);

-- ===== Trigger: perfil automático al entrar anónimo =====
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, handle)
  values (new.id, 'Cazador-' || lpad((floor(random()*10000))::int::text, 4, '0'));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ===== RLS =====
alter table public.profiles      enable row level security;
alter table public.threats       enable row level security;
alter table public.raid_sessions enable row level security;

create policy "perfiles visibles" on public.profiles
  for select to authenticated using (true);
create policy "editar mi perfil" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
-- xp/racha NO se editan directo: solo vía finish_raid()
revoke update on public.profiles from authenticated;
grant  update (handle) on public.profiles to authenticated;

create policy "threats activos" on public.threats
  for select to authenticated using (active);

create policy "resultados visibles" on public.raid_sessions
  for select to authenticated using (true);
-- sin policy de insert: solo la RPC escribe

-- ===== RPC: cierre de raid (anti-trampa básico) =====
create function public.finish_raid(p_threat uuid, p_won boolean, p_flags int, p_damage int)
returns int language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_xp int; v_last date;
begin
  if v_uid is null then raise exception 'no auth'; end if;
  -- máx. 1 resultado por jugador/threat cada 60 s
  if exists (select 1 from public.raid_sessions
             where user_id = v_uid and threat_id = p_threat
               and created_at > now() - interval '60 seconds') then
    return 0;
  end if;
  v_xp := least(50 + least(p_flags,10) * 20 + least(p_damage,2000) / 20
                + case when p_won then 100 else 0 end, 400);
  insert into public.raid_sessions (threat_id, user_id, result, flags_found, damage, xp_awarded)
  values (p_threat, v_uid, case when p_won then 'won' else 'lost' end,
          least(p_flags,10), least(greatest(p_damage,0),5000), v_xp);
  select last_raid_on into v_last from public.profiles where id = v_uid;
  update public.profiles set
    xp          = xp + v_xp,
    raids_won   = raids_won + p_won::int,
    streak_days = case when v_last = current_date     then streak_days
                       when v_last = current_date - 1 then streak_days + 1
                       else 1 end,
    last_raid_on = current_date
  where id = v_uid;
  return v_xp;
end $$;
revoke execute on function public.finish_raid from public, anon;
grant  execute on function public.finish_raid to authenticated;

-- ===== Leaderboard =====
create view public.leaderboard with (security_invoker = on) as
  select id, handle, xp, streak_days, raids_won
  from public.profiles order by xp desc limit 50;
```

> Nota: los usuarios anónimos de Supabase usan el rol `authenticated` (con `is_anonymous = true` en el JWT), por eso las policies apuntan a `authenticated`.

### Formato de `threats.evidence` (jsonb)
La "captura" se renderiza como HTML (burbuja de WhatsApp/SMS), no como imagen: cada bandera roja es un `<span>` tocable y el registro pesa ~1 KB.
```json
{
  "channel": "sms",
  "sender": "+503 7XXX-XXXX",
  "messages": [
    { "text": "BAC: Su cuenta ha sido {{f1}}. Valide en {{f2}} antes de {{f3}}." }
  ],
  "red_flags": [
    { "id": "f1", "label": "BLOQUEADA",           "why": "Urgencia artificial para que actúes sin pensar." },
    { "id": "f2", "label": "bac-sv-verifica.top", "why": "Dominio falso: el banco nunca usa .top." },
    { "id": "f3", "label": "24 horas",            "why": "Plazo límite = presión clásica de estafa." }
  ],
  "lesson": "Tu banco nunca te pide validar por link en SMS. Llamá al número oficial."
}
```

### Seed de San Salvador (coordenadas aproximadas, verificar en el mapa)
| Zona | lat | lng | Vector | Boss |
|---|---|---|---|---|
| Metrocentro | 13.7058 | -89.2125 | marketplace_comprobante | ✅ |
| UES (Ciudad Universitaria) | 13.7192 | -89.2030 | empleo_whatsapp (+62 / +234) | ✅ |
| UCA | 13.6808 | -89.2357 | smishing_bancario | |
| UDB (Soyapango) | 13.7155 | -89.1525 | paqueteria | |
| Paseo General Escalón | 13.7010 | -89.2410 | smishing_bancario | |
| Salvador del Mundo | 13.7012 | -89.2244 | paqueteria | ✅ |

Las mismas 6 posiciones alimentan `data/demo-locations.ts` (teletransporte del Modo Demo). Las evidencias son recreaciones de patrones reales, sin datos personales ni marcas reales en los dominios.

---

## 4. Contrato de Eventos Realtime

Todos los payloads llevan `v: 1` para versionar sin romper clientes. Los tipos viven en `src/lib/realtime-types.ts` como unión discriminada por `type`.

### Canal `world:amss` — Presence
`channel.track(payload)` como máximo cada 3 s (o al moverse más de 25 m). La key de presence es el `user_id`.

**`user_location`** (lo que publica cada cliente):
```json
{
  "v": 1,
  "type": "user_location",
  "user_id": "uuid",
  "handle": "Cazador-4821",
  "rank": "Vigía",
  "lat": 13.7058,
  "lng": -89.2125,
  "status": "roaming",
  "raid_id": null,
  "is_demo": true,
  "ts": 1765400000000
}
```
`status`: `"roaming" | "in_raid"`. `raid_id`: `threat_id` cuando `status = "in_raid"`.

**`active_hunters`** (vista derivada en el cliente a partir de `presenceState()` + fantasmas; no se emite):
```json
{
  "v": 1,
  "type": "active_hunters",
  "count": 7,
  "real": 3,
  "ghosts": 4,
  "by_raid": { "threat-uuid": 2 },
  "hunters": [
    { "user_id": "uuid", "handle": "Cazador-4821", "lat": 13.70, "lng": -89.21, "status": "roaming", "ghost": false }
  ]
}
```

### Canal `raid:{threat_id}` — Broadcast + Presence del raid
Config: `{ broadcast: { self: false, ack: false }, presence: { key: user_id } }`. Con `self: false` el golpe propio se aplica localmente de forma optimista y no rebota.

**`raid_hit`**: cada toque al jefe (throttle en el cliente: máx. 8/s):
```json
{
  "v": 1,
  "type": "raid_hit",
  "user_id": "uuid",
  "handle": "Cazador-4821",
  "damage": 12,
  "crit": false,
  "x": 0.42,
  "y": 0.61,
  "ghost": false,
  "ts": 1765400000000
}
```
`damage`: 10 base, ×1.2 por cada bandera que el equipo ya encontró. `x/y`: coordenadas normalizadas (0–1) para el efecto visual en otros clientes.

**`red_flag_ping`**: un jugador descubre una bandera roja y los demás la ven resaltada:
```json
{
  "v": 1,
  "type": "red_flag_ping",
  "user_id": "uuid",
  "handle": "Cazador-4821",
  "flag_id": "f2",
  "bonus_damage": 120,
  "ghost": false,
  "ts": 1765400000000
}
```

**`round_sync`**: solo lo emite el host, cada 1 s:
```json
{
  "v": 1,
  "type": "round_sync",
  "host_id": "uuid",
  "phase": "fight",
  "hp": 640,
  "max_hp": 1000,
  "ends_at": 1765400045000,
  "flags_found": ["f1", "f2"],
  "players": 4,
  "ghosts": 2,
  "ts": 1765400000000
}
```
`phase`: `"lobby"` (5 s) → `"fight"` (45 s) → `"won" | "lost"`. Victoria: `hp <= 0` antes de `ends_at`. El host emite el `round_sync` final y cada cliente llama `finish_raid()`. El tiempo restante se calcula como `ends_at - (Date.now() + offset)`, donde `offset` se estima con el `ts` del primer `round_sync`.

---

## 5. Estrategia UX/HUD y Rendimiento

### TTV < 15 s
| t | Qué pasa |
|---|---|
| 0–2 s | PWA desde caché (service worker) y splash con logo neón. |
| 1–4 s | `signInAnonymously()` y carga del estilo del mapa **en paralelo**. Sin formularios ni permisos bloqueantes. |
| 3–6 s | Mapa visible con nodos (de Supabase o del fallback local). El Modo Demo se activa solo si el GPS tarda más de 3 s o se deniega. |
| 6–12 s | Coachmark único: "Tocá un Nodo Chuco 🔴" → primer Raid. |

- El permiso de GPS se pide **después** de mostrar el mapa, nunca antes.
- Handle aleatorio, editable más tarde. La sesión anónima persiste en `localStorage` (el mismo jugador al recargar).

### HUD táctico
- Tema oscuro neón (cian = jugador, magenta/rojo = amenazas, verde = aliados) con tokens en `@theme` de Tailwind v4.
- Barra superior fija: rango + barra de XP, racha 🔥 y contador de cazadores en vivo.
- Nodos: capas `circle` de MapLibre con pulso animado (más baratas que marcadores DOM). Boss = radio mayor + anillo.
- Raid a pantalla completa: evidencia arriba (tocar banderas), núcleo 3D al centro (tocar = golpe), HP + timer.
- Framer Motion (paquete `motion`, import `motion/react`) solo en el HUD: números flotantes de daño, shake y transiciones de hojas.
- Vibración `navigator.vibrate(15)` en los golpes, donde exista.
- Final: resultado + XP ganado + lección + botón **"Alertar a mi familia por WhatsApp"** → `https://wa.me/?text=` con mensaje prearmado y link a la PWA.

### Modo Demo (jurado)
- Switch visible en el HUD (`?demo=1` en la URL lo activa de entrada).
- Panel con 6 botones de teletransporte (UES, UCA, UDB, Metrocentro, Escalón, Salvador del Mundo) → `flyTo` animado y `user_location` actualizado con `is_demo: true`.
- En demo, la distancia al nodo no bloquea el Raid (fuera de demo: radio de 300 m, configurable).

### Cero cuartos vacíos (Jugadores Fantasma)
- `useGhosts`: si hay menos de 5 cazadores reales, genera fantasmas con nombres locales (`ghost-names.ts`) que deambulan entre zonas con random walk. Solo existen en el cliente (no se publican en Presence), así cada quien ve su propio mapa vivo.
- En el Raid, el **host** genera golpes y pings fantasma (`ghost: true`) por Broadcast para que todos los humanos vean la misma pelea. El ritmo está calibrado para que un jugador solo gane si marca al menos 2 banderas.
- Los fantasmas nunca escriben en la BD.

### Modo Ligero (Android gama media/baja)
- R3F: solo geometría procedural (`octahedronGeometry` en wireframe + `Points` para partículas), `dpr={[1, 1.5]}`, sin sombras ni postprocesado pesado.
- `CoreScene` se carga con `React.lazy`, así three.js no entra en el bundle inicial.
- **Auto-detección:** Modo Ligero si `navigator.hardwareConcurrency <= 4`, `deviceMemory <= 3` o el FPS medido en los primeros 2 s del Raid es menor a 30. Se guarda en `localStorage` y hay un switch manual en Ajustes.
- En Modo Ligero no hay Canvas: el jefe es un SVG/CSS animado con el mismo feedback de golpe.
- Mapa: `maxPitch` bajo, sin edificios 3D y actualizaciones de jugadores con throttle.

### Riesgos conocidos
- `vite-plugin-pwa` con Vite 8: verificar los peer deps al instalar. Si falla, usar `--legacy-peer-deps` o un manifest + SW manual mínimo.
- Anonymous Sign-In debe habilitarse en el dashboard de Supabase (Auth → Providers). Revisar el rate limit de sign-ins anónimos por IP (todo el jurado estará en el mismo Wi-Fi).
- Tiles gratuitos: Carto Dark Matter (`https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json`) como primario y OpenFreeMap como respaldo.
