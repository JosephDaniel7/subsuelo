-- ============================================================================
-- SUBSUELO — campaña cooperativa online (1 a 4 jugadores)
--
-- Modelo: una SALA por partida, con código corto para que entren los amigos.
-- El anfitrión simula el mundo (bichos, puertas, objetos) y lo difunde por el
-- canal realtime `room:<código>`. Postgres guarda lo que debe sobrevivir a la
-- partida: quién eres, qué misiones llevas superadas y cómo acabó cada intento.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------- perfiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id           uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 24),
  runs_played  int  NOT NULL DEFAULT 0,
  runs_won     int  NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- misiones
-- Contenido de la campaña. Vive en la base de datos para poder reequilibrar
-- sin volver a publicar el juego.
CREATE TABLE IF NOT EXISTS public.missions (
  id           text PRIMARY KEY,
  order_index  int  NOT NULL UNIQUE,
  name         text NOT NULL,
  briefing     text NOT NULL,
  beast_tier   smallint NOT NULL DEFAULT 1,   -- 0 fácil · 1 normal · 2 difícil · 3 aleatoria
  beast_id     text,                          -- fija una especie; NULL = sorteo dentro del tier
  beast_count  int  NOT NULL DEFAULT 1 CHECK (beast_count BETWEEN 1 AND 5),
  fuses        int  NOT NULL DEFAULT 4 CHECK (fuses BETWEEN 1 AND 8),
  team_lives   int  NOT NULL DEFAULT 3 CHECK (team_lives BETWEEN 1 AND 9),
  time_limit_s int,                           -- NULL = sin límite
  modifiers    jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- salas
CREATE TABLE IF NOT EXISTS public.rooms (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code        text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9]{5}$'),
  host_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mission_id  text NOT NULL REFERENCES public.missions(id),
  status      text NOT NULL DEFAULT 'lobby'
              CHECK (status IN ('lobby','playing','finished','abandoned')),
  max_players int  NOT NULL DEFAULT 4 CHECK (max_players BETWEEN 1 AND 4),
  seed        bigint NOT NULL DEFAULT (floor(random() * 2147483647))::bigint,
  created_at  timestamptz NOT NULL DEFAULT now(),
  started_at  timestamptz,
  ended_at    timestamptz
);
CREATE INDEX IF NOT EXISTS rooms_status_idx ON public.rooms(status, created_at DESC);
CREATE INDEX IF NOT EXISTS rooms_host_idx   ON public.rooms(host_id);

-- ---------------------------------------------------------------- ocupantes
CREATE TABLE IF NOT EXISTS public.room_players (
  room_id      uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  slot         smallint NOT NULL CHECK (slot BETWEEN 0 AND 3),
  display_name text NOT NULL,
  ready        boolean NOT NULL DEFAULT false,
  joined_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id),
  UNIQUE (room_id, slot)
);
CREATE INDEX IF NOT EXISTS room_players_user_idx ON public.room_players(user_id);

-- ---------------------------------------------------------------- progreso
CREATE TABLE IF NOT EXISTS public.campaign_progress (
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mission_id  text NOT NULL REFERENCES public.missions(id) ON DELETE CASCADE,
  completed   boolean NOT NULL DEFAULT false,
  best_time_s numeric,
  attempts    int NOT NULL DEFAULT 0,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, mission_id)
);

-- ---------------------------------------------------------------- historial
CREATE TABLE IF NOT EXISTS public.runs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id      uuid,
  mission_id   text REFERENCES public.missions(id),
  beast_id     text,
  outcome      text NOT NULL CHECK (outcome IN ('win','wipe','timeout','abandoned')),
  duration_s   numeric,
  player_count int,
  players      jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS runs_mission_idx ON public.runs(mission_id, created_at DESC);

-- ============================================================================
-- Ayudantes para RLS. SECURITY DEFINER porque consultan tablas con RLS y si no
-- las políticas se llamarían entre ellas en bucle.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_room_member(p_room uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.room_players
    WHERE room_id = p_room AND user_id = (SELECT auth.uid())
  );
$$;

CREATE OR REPLACE FUNCTION public.is_room_host(p_room uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.rooms
    WHERE id = p_room AND host_id = (SELECT auth.uid())
  );
$$;

-- Nombre de sala -> id, para las políticas del canal realtime `room:XXXXX`
CREATE OR REPLACE FUNCTION public.room_id_by_code(p_code text)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT id FROM public.rooms WHERE code = upper(p_code);
$$;

-- ============================================================================
-- Crear y entrar en sala. Van como RPC para que la asignación de hueco sea
-- atómica: cuatro jugadores entrando a la vez no pueden coger el mismo slot.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_room(p_mission text, p_name text)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid  uuid := (SELECT auth.uid());
  v_code text;
  v_room public.rooms;
  i int;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'auth required';
  END IF;

  INSERT INTO public.profiles (id, display_name)
  VALUES (v_uid, coalesce(nullif(trim(p_name), ''), 'SUPERVIVIENTE'))
  ON CONFLICT (id) DO UPDATE SET display_name = EXCLUDED.display_name;

  -- código corto sin caracteres que se confundan (0/O, 1/I/L)
  FOR i IN 1..12 LOOP
    SELECT string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789',
                             1 + floor(random() * 31)::int, 1), '')
      INTO v_code
      FROM generate_series(1, 5);
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.rooms WHERE code = v_code);
    v_code := NULL;
  END LOOP;

  IF v_code IS NULL THEN
    RAISE EXCEPTION 'could not allocate room code';
  END IF;

  INSERT INTO public.rooms (code, host_id, mission_id)
  VALUES (v_code, v_uid, p_mission)
  RETURNING * INTO v_room;

  INSERT INTO public.room_players (room_id, user_id, slot, display_name)
  VALUES (v_room.id, v_uid, 0, coalesce(nullif(trim(p_name), ''), 'SUPERVIVIENTE'));

  RETURN to_jsonb(v_room);
END;
$$;

CREATE OR REPLACE FUNCTION public.join_room(p_code text, p_name text)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid  uuid := (SELECT auth.uid());
  v_room public.rooms;
  v_slot smallint;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'auth required';
  END IF;

  -- bloquea la sala mientras repartimos hueco
  SELECT * INTO v_room FROM public.rooms
   WHERE code = upper(trim(p_code)) FOR UPDATE;

  IF v_room.id IS NULL THEN
    RAISE EXCEPTION 'room not found';
  END IF;
  IF v_room.status <> 'lobby' THEN
    RAISE EXCEPTION 'room already started';
  END IF;

  INSERT INTO public.profiles (id, display_name)
  VALUES (v_uid, coalesce(nullif(trim(p_name), ''), 'SUPERVIVIENTE'))
  ON CONFLICT (id) DO UPDATE SET display_name = EXCLUDED.display_name;

  -- ¿ya estaba dentro? entonces solo vuelve
  SELECT slot INTO v_slot FROM public.room_players
   WHERE room_id = v_room.id AND user_id = v_uid;

  IF v_slot IS NULL THEN
    SELECT s INTO v_slot
      FROM generate_series(0, v_room.max_players - 1) AS s
     WHERE NOT EXISTS (
       SELECT 1 FROM public.room_players
        WHERE room_id = v_room.id AND slot = s
     )
     ORDER BY s LIMIT 1;

    IF v_slot IS NULL THEN
      RAISE EXCEPTION 'room full';
    END IF;

    INSERT INTO public.room_players (room_id, user_id, slot, display_name)
    VALUES (v_room.id, v_uid, v_slot,
            coalesce(nullif(trim(p_name), ''), 'SUPERVIVIENTE'));
  END IF;

  RETURN jsonb_build_object('room', to_jsonb(v_room), 'slot', v_slot);
END;
$$;

-- Cierre de partida: guarda historial y progreso de todos los que estaban.
CREATE OR REPLACE FUNCTION public.finish_run(
  p_room uuid, p_outcome text, p_duration numeric, p_beast text
)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_room    public.rooms;
  v_players jsonb;
  v_run     public.runs;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE id = p_room;
  IF v_room.id IS NULL THEN
    RAISE EXCEPTION 'room not found';
  END IF;
  IF v_room.host_id <> (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'only the host closes a run';
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'user_id', user_id, 'name', display_name, 'slot', slot)), '[]'::jsonb)
    INTO v_players
    FROM public.room_players WHERE room_id = p_room;

  INSERT INTO public.runs (room_id, mission_id, beast_id, outcome,
                           duration_s, player_count, players)
  VALUES (p_room, v_room.mission_id, p_beast, p_outcome,
          p_duration, jsonb_array_length(v_players), v_players)
  RETURNING * INTO v_run;

  UPDATE public.rooms
     SET status = 'finished', ended_at = now()
   WHERE id = p_room;

  INSERT INTO public.campaign_progress (user_id, mission_id, completed, best_time_s, attempts)
  SELECT rp.user_id, v_room.mission_id, p_outcome = 'win',
         CASE WHEN p_outcome = 'win' THEN p_duration END, 1
    FROM public.room_players rp WHERE rp.room_id = p_room
  ON CONFLICT (user_id, mission_id) DO UPDATE
     SET completed   = public.campaign_progress.completed OR EXCLUDED.completed,
         best_time_s = LEAST(
           coalesce(public.campaign_progress.best_time_s, EXCLUDED.best_time_s),
           coalesce(EXCLUDED.best_time_s, public.campaign_progress.best_time_s)),
         attempts    = public.campaign_progress.attempts + 1,
         updated_at  = now();

  UPDATE public.profiles p
     SET runs_played = p.runs_played + 1,
         runs_won    = p.runs_won + CASE WHEN p_outcome = 'win' THEN 1 ELSE 0 END
   WHERE p.id IN (SELECT user_id FROM public.room_players WHERE room_id = p_room);

  RETURN to_jsonb(v_run);
END;
$$;

-- ============================================================================
-- RLS
-- ============================================================================

ALTER TABLE public.profiles          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.missions          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_players      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.runs              ENABLE ROW LEVEL SECURITY;

-- perfiles: cada uno el suyo; los nombres de los compañeros se leen vía room_players
DROP POLICY IF EXISTS profiles_self_read ON public.profiles;
CREATE POLICY profiles_self_read ON public.profiles
  FOR SELECT TO authenticated USING (id = (SELECT auth.uid()));
DROP POLICY IF EXISTS profiles_self_write ON public.profiles;
CREATE POLICY profiles_self_write ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));

-- misiones: catálogo público, solo lectura
DROP POLICY IF EXISTS missions_read ON public.missions;
CREATE POLICY missions_read ON public.missions
  FOR SELECT TO authenticated, anon USING (true);
REVOKE INSERT, UPDATE, DELETE ON public.missions FROM authenticated, anon;

-- salas: se ven las del lobby (para entrar con código) y en las que ya estás
DROP POLICY IF EXISTS rooms_read ON public.rooms;
CREATE POLICY rooms_read ON public.rooms
  FOR SELECT TO authenticated
  USING (status = 'lobby' OR public.is_room_member(id));
DROP POLICY IF EXISTS rooms_host_update ON public.rooms;
CREATE POLICY rooms_host_update ON public.rooms
  FOR UPDATE TO authenticated
  USING (host_id = (SELECT auth.uid()))
  WITH CHECK (host_id = (SELECT auth.uid()));
-- crear sala solo por RPC (create_room); nada de INSERT directo
REVOKE INSERT ON public.rooms FROM authenticated, anon;

-- ocupantes: los ves si estás en esa sala
DROP POLICY IF EXISTS room_players_read ON public.room_players;
CREATE POLICY room_players_read ON public.room_players
  FOR SELECT TO authenticated USING (public.is_room_member(room_id));
DROP POLICY IF EXISTS room_players_self_update ON public.room_players;
CREATE POLICY room_players_self_update ON public.room_players
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS room_players_self_leave ON public.room_players;
CREATE POLICY room_players_self_leave ON public.room_players
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_room_host(room_id));
REVOKE INSERT ON public.room_players FROM authenticated, anon;

-- progreso: privado
DROP POLICY IF EXISTS progress_self ON public.campaign_progress;
CREATE POLICY progress_self ON public.campaign_progress
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
REVOKE INSERT, UPDATE, DELETE ON public.campaign_progress FROM authenticated, anon;

-- historial: legible (sirve de marcador), solo se escribe desde finish_run
DROP POLICY IF EXISTS runs_read ON public.runs;
CREATE POLICY runs_read ON public.runs
  FOR SELECT TO authenticated USING (true);
REVOKE INSERT, UPDATE, DELETE ON public.runs FROM authenticated, anon;

-- ============================================================================
-- Realtime: un canal por sala, `room:CÓDIGO`
-- ============================================================================

INSERT INTO realtime.channels (pattern, description, enabled)
VALUES ('room:%', 'Estado de partida y lobby de cada sala', true)
ON CONFLICT (pattern) DO UPDATE
SET description = EXCLUDED.description, enabled = EXCLUDED.enabled;

ALTER TABLE realtime.channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;

-- solo se suscribe quien está en esa sala
DROP POLICY IF EXISTS room_members_subscribe ON realtime.channels;
CREATE POLICY room_members_subscribe ON realtime.channels
  FOR SELECT TO authenticated
  USING (
    pattern = 'room:%'
    AND public.is_room_member(
      public.room_id_by_code(split_part(realtime.channel_name(), ':', 2))
    )
  );

-- y solo publica quien está en esa sala
DROP POLICY IF EXISTS room_members_publish ON realtime.messages;
CREATE POLICY room_members_publish ON realtime.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    channel_name LIKE 'room:%'
    AND public.is_room_member(
      public.room_id_by_code(split_part(channel_name, ':', 2))
    )
  );

-- ============================================================================
-- La campaña: ocho misiones que van apretando
-- ============================================================================

INSERT INTO public.missions
  (id, order_index, name, briefing, beast_tier, beast_id, beast_count, fuses, team_lives, time_limit_s, modifiers)
VALUES
  ('m1', 1, 'TURNO DE NOCHE',
   'Corte de corriente en el nivel −2. Reunid los fusibles y volved a subir. Rutina.',
   0, NULL, 1, 3, 4, NULL, '{}'),

  ('m2', 2, 'PROTOCOLO DE CIERRE',
   'Han sellado el sector. Hay algo dentro con vosotros y no consta en el parte.',
   0, NULL, 1, 4, 3, NULL, '{}'),

  ('m3', 3, 'SIN CORRIENTE',
   'Las luces de emergencia también han caído. Vais con lo que llevéis en la mano.',
   1, NULL, 1, 4, 3, NULL, '{"battery_start": 60}'),

  ('m4', 4, 'RUIDO EN EL CONDUCTO',
   'Diez minutos antes de que cierren las compuertas por protocolo. Corred.',
   1, NULL, 1, 5, 3, 600, '{}'),

  ('m5', 5, 'CUARENTENA',
   'Dos firmas térmicas moviéndose por plantas distintas. No os separéis. O sí.',
   1, NULL, 2, 5, 2, NULL, '{}'),

  ('m6', 6, 'APAGÓN TOTAL',
   'Sin botiquines, sin recambios y con la pila a la mitad. Suerte.',
   2, NULL, 1, 5, 2, NULL, '{"battery_start": 45, "no_medkits": true}'),

  ('m7', 7, 'DESALOJO',
   'Ocho minutos. Dos de ellos. Seis fusibles. Alguien no sube.',
   2, NULL, 2, 6, 2, 480, '{}'),

  ('m8', 8, 'NIVEL −4',
   'Nunca debisteis perforar tan abajo. No hace ruido. No enciende. No perdona.',
   2, 'seco', 2, 6, 1, 420, '{"battery_start": 40, "no_medkits": true}')
ON CONFLICT (id) DO UPDATE SET
  order_index  = EXCLUDED.order_index,
  name         = EXCLUDED.name,
  briefing     = EXCLUDED.briefing,
  beast_tier   = EXCLUDED.beast_tier,
  beast_id     = EXCLUDED.beast_id,
  beast_count  = EXCLUDED.beast_count,
  fuses        = EXCLUDED.fuses,
  team_lives   = EXCLUDED.team_lives,
  time_limit_s = EXCLUDED.time_limit_s,
  modifiers    = EXCLUDED.modifiers;
