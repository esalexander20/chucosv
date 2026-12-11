-- ChucoSV: esquema persistente (ver planning.md §3).
-- Lo efímero (golpes, ubicación) va por Realtime; aquí solo perfiles, catálogo y resultados.

-- ===== Tipos =====
create type public.scam_vector as enum
  ('smishing_bancario', 'empleo_whatsapp', 'paqueteria', 'marketplace_comprobante');

-- ===== profiles =====
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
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
  zone       text not null,
  lat        double precision not null,
  lng        double precision not null,
  is_boss    boolean not null default false,
  max_hp     int not null default 1000,
  evidence   jsonb not null,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- ===== raid_sessions (solo resultados finales) =====
create table public.raid_sessions (
  id          uuid primary key default gen_random_uuid(),
  threat_id   uuid not null references public.threats (id),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  result      text not null check (result in ('won', 'lost')),
  flags_found int  not null default 0 check (flags_found between 0 and 10),
  damage      int  not null default 0 check (damage between 0 and 5000),
  xp_awarded  int  not null default 0,
  created_at  timestamptz not null default now()
);
create index raid_sessions_user_created_idx on public.raid_sessions (user_id, created_at desc);
create index raid_sessions_threat_idx on public.raid_sessions (threat_id);
create index profiles_xp_idx on public.profiles (xp desc);

-- ===== Trigger: perfil automático al entrar (incluye usuarios anónimos) =====
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, handle)
  values (new.id, 'Cazador-' || lpad((floor(random() * 10000))::int::text, 4, '0'));
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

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
-- xp / racha NO se editan directo: solo vía finish_raid()
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (handle) on public.profiles to authenticated;

create policy "threats activos" on public.threats
  for select to authenticated using (active);
revoke insert, update, delete on public.threats from anon, authenticated;

create policy "resultados visibles" on public.raid_sessions
  for select to authenticated using (true);
-- sin policy de insert: solo la RPC escribe
revoke insert, update, delete on public.raid_sessions from anon, authenticated;

-- ===== RPC: cierre de raid (anti-trampa básico) =====
create function public.finish_raid(p_threat uuid, p_won boolean, p_flags int, p_damage int)
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := auth.uid();
  v_xp   int;
  v_last date;
begin
  if v_uid is null then raise exception 'no auth'; end if;
  -- máx. 1 resultado por jugador/threat cada 60 s
  if exists (select 1 from public.raid_sessions
             where user_id = v_uid and threat_id = p_threat
               and created_at > now() - interval '60 seconds') then
    return 0;
  end if;
  v_xp := least(50 + least(greatest(p_flags, 0), 10) * 20 + least(greatest(p_damage, 0), 2000) / 20
                + case when p_won then 100 else 0 end, 400);
  insert into public.raid_sessions (threat_id, user_id, result, flags_found, damage, xp_awarded)
  values (p_threat, v_uid, case when p_won then 'won' else 'lost' end,
          least(greatest(p_flags, 0), 10), least(greatest(p_damage, 0), 5000), v_xp);
  select last_raid_on into v_last from public.profiles where id = v_uid;
  update public.profiles set
    xp           = xp + v_xp,
    raids_won    = raids_won + p_won::int,
    streak_days  = case when v_last = current_date     then streak_days
                        when v_last = current_date - 1 then streak_days + 1
                        else 1 end,
    last_raid_on = current_date
  where id = v_uid;
  return v_xp;
end $$;
revoke execute on function public.finish_raid(uuid, boolean, int, int) from public, anon;
grant  execute on function public.finish_raid(uuid, boolean, int, int) to authenticated;

-- ===== Leaderboard =====
create view public.leaderboard with (security_invoker = on) as
  select id, handle, xp, streak_days, raids_won
  from public.profiles order by xp desc limit 50;

-- ===== Seed: Nodos Chucos de San Salvador (coords aproximadas) =====
insert into public.threats (title, vector, zone, lat, lng, is_boss, max_hp, evidence) values
  ('El Comprobante Falso', 'marketplace_comprobante', 'Metrocentro', 13.7058, -89.2125, true, 1500,
   '{"channel":"Marketplace","sender":"Carlos M. (perfil de 3 días)","messages":["Ya te transferí los $350 del celular 📲 aquí está el {{f1}}.","Mandá el producto con mi primo {{f2}}, ando fuera del país. Si no aparece el dinero es que el banco {{f3}}."],"red_flags":[{"id":"f1","label":"comprobante (captura)","why":"Una captura se edita en segundos. Verificá en TU app del banco."},{"id":"f2","label":"ya mismo","why":"Prisa para que entregues antes de comprobar el pago."},{"id":"f3","label":"tarda 72h","why":"Excusa típica: las transferencias locales son inmediatas."}],"lesson":"No entregues nada hasta ver el dinero en tu propia cuenta. Las capturas de pantalla no son prueba."}'),
  ('El Reclutador Fantasma', 'empleo_whatsapp', 'UES', 13.7192, -89.2030, true, 1500,
   '{"channel":"WhatsApp","sender":"+62 812-5531-0098","messages":["Hola 👋 Soy Andrea de RR.HH. ({{f1}}). Te ofrecemos trabajo desde casa: {{f2}} solo por dar likes a videos.","Para activar tu cuenta debés hacer un {{f3}} de $20 que te devolvemos hoy mismo."],"red_flags":[{"id":"f1","label":"número +62","why":"Número de Indonesia (+62): nadie contrata salvadoreños así."},{"id":"f2","label":"$150 diarios","why":"Pago irreal por una tarea trivial."},{"id":"f3","label":"depósito inicial","why":"Si tenés que pagar para trabajar, es estafa."}],"lesson":"Ningún empleo real te cobra por empezar. Bloqueá y reportá números +62 / +234 que ofrecen trabajo."}'),
  ('El Phisher Bancario', 'smishing_bancario', 'UCA', 13.6808, -89.2357, false, 1000,
   '{"channel":"SMS","sender":"+503 7612-4490","messages":["BANCO SV: Su cuenta ha sido {{f1}}. Valide sus datos en {{f2}} antes de {{f3}} o perderá su saldo."],"red_flags":[{"id":"f1","label":"BLOQUEADA","why":"Urgencia artificial para que actúes sin pensar."},{"id":"f2","label":"bancosv-verifica.top","why":"Dominio falso: tu banco nunca usa .top ni links por SMS."},{"id":"f3","label":"24 horas","why":"Plazo límite = presión clásica de estafa."}],"lesson":"Tu banco nunca te pide validar datos por un link en SMS. Llamá al número oficial de la tarjeta."}'),
  ('El Courier Chuco', 'paqueteria', 'UDB', 13.7155, -89.1525, false, 1000,
   '{"channel":"SMS","sender":"CORREOS-SV","messages":["Su paquete está {{f1}} en aduana. Pague {{f2}} de liberación aquí: {{f3}}"],"red_flags":[{"id":"f1","label":"RETENIDO","why":"¿Esperabas un paquete? El miedo a perderlo es el anzuelo."},{"id":"f2","label":"$1.99","why":"Monto pequeño para robar los datos de tu tarjeta completa."},{"id":"f3","label":"correos-sv.delivery-pay.cc","why":"URL que imita una institución con un dominio raro."}],"lesson":"Rastreá tus envíos solo en la web oficial del courier. Nunca pagues desde un link por SMS."}'),
  ('El Phisher Bancario', 'smishing_bancario', 'Paseo Escalón', 13.7010, -89.2410, false, 1000,
   '{"channel":"SMS","sender":"+503 7612-4490","messages":["BANCO SV: Su cuenta ha sido {{f1}}. Valide sus datos en {{f2}} antes de {{f3}} o perderá su saldo."],"red_flags":[{"id":"f1","label":"BLOQUEADA","why":"Urgencia artificial para que actúes sin pensar."},{"id":"f2","label":"bancosv-verifica.top","why":"Dominio falso: tu banco nunca usa .top ni links por SMS."},{"id":"f3","label":"24 horas","why":"Plazo límite = presión clásica de estafa."}],"lesson":"Tu banco nunca te pide validar datos por un link en SMS. Llamá al número oficial de la tarjeta."}'),
  ('El Courier Chuco', 'paqueteria', 'Salvador del Mundo', 13.7012, -89.2244, true, 1500,
   '{"channel":"SMS","sender":"CORREOS-SV","messages":["Su paquete está {{f1}} en aduana. Pague {{f2}} de liberación aquí: {{f3}}"],"red_flags":[{"id":"f1","label":"RETENIDO","why":"¿Esperabas un paquete? El miedo a perderlo es el anzuelo."},{"id":"f2","label":"$1.99","why":"Monto pequeño para robar los datos de tu tarjeta completa."},{"id":"f3","label":"correos-sv.delivery-pay.cc","why":"URL que imita una institución con un dominio raro."}],"lesson":"Rastreá tus envíos solo en la web oficial del courier. Nunca pagues desde un link por SMS."}');
