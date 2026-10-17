-- ============================================================================
-- Traspaso de anfitrión y salida de sala.
--
-- Quién es el anfitrión lo deciden los clientes mirando presence: manda el
-- hueco (slot) más bajo que siga conectado. Postgres no ve las desconexiones,
-- así que aquí solo se comprueba que quien reclama esté en la sala; la
-- coordinación la hacen los clientes. En cooperativo contra la máquina, el
-- riesgo de que un compañero "robe" el anfitrionazgo es irrelevante.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.claim_host(p_room uuid)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid  uuid := (SELECT auth.uid());
  v_room public.rooms;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'auth required';
  END IF;

  SELECT * INTO v_room FROM public.rooms WHERE id = p_room FOR UPDATE;
  IF v_room.id IS NULL THEN
    RAISE EXCEPTION 'room not found';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.room_players
     WHERE room_id = p_room AND user_id = v_uid
  ) THEN
    RAISE EXCEPTION 'not a member of this room';
  END IF;

  IF v_room.host_id = v_uid THEN
    RETURN to_jsonb(v_room);   -- ya lo eras
  END IF;

  UPDATE public.rooms SET host_id = v_uid WHERE id = p_room
  RETURNING * INTO v_room;

  RETURN to_jsonb(v_room);
END;
$$;

-- Salir de la sala. Si se va el último, la sala se marca abandonada para que
-- no queden lobbies fantasma ocupando códigos.
CREATE OR REPLACE FUNCTION public.leave_room(p_room uuid)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid  uuid := (SELECT auth.uid());
  v_left int;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'auth required';
  END IF;

  DELETE FROM public.room_players
   WHERE room_id = p_room AND user_id = v_uid;

  SELECT count(*) INTO v_left
    FROM public.room_players WHERE room_id = p_room;

  IF v_left = 0 THEN
    UPDATE public.rooms
       SET status = 'abandoned', ended_at = now()
     WHERE id = p_room AND status <> 'finished';
  END IF;

  RETURN jsonb_build_object('remaining', v_left);
END;
$$;

-- Cambiar de misión y arrancar la partida: solo el anfitrión, y solo desde el
-- lobby. Va por RPC para que no dependa de la política de UPDATE de rooms.
CREATE OR REPLACE FUNCTION public.set_room_mission(p_room uuid, p_mission text)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_room public.rooms;
BEGIN
  UPDATE public.rooms
     SET mission_id = p_mission
   WHERE id = p_room
     AND host_id = (SELECT auth.uid())
     AND status = 'lobby'
  RETURNING * INTO v_room;

  IF v_room.id IS NULL THEN
    RAISE EXCEPTION 'not the host, or run already started';
  END IF;
  RETURN to_jsonb(v_room);
END;
$$;

CREATE OR REPLACE FUNCTION public.start_run(p_room uuid)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_room public.rooms;
BEGIN
  UPDATE public.rooms
     SET status = 'playing', started_at = now(),
         seed = (floor(random() * 2147483647))::bigint
   WHERE id = p_room
     AND host_id = (SELECT auth.uid())
     AND status = 'lobby'
  RETURNING * INTO v_room;

  IF v_room.id IS NULL THEN
    RAISE EXCEPTION 'not the host, or run already started';
  END IF;
  RETURN to_jsonb(v_room);
END;
$$;

-- Volver al lobby tras terminar, para encadenar misiones sin recrear la sala.
CREATE OR REPLACE FUNCTION public.reopen_lobby(p_room uuid)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_room public.rooms;
BEGIN
  UPDATE public.rooms
     SET status = 'lobby', started_at = NULL, ended_at = NULL
   WHERE id = p_room
     AND host_id = (SELECT auth.uid())
     AND status IN ('playing','finished')
  RETURNING * INTO v_room;

  IF v_room.id IS NULL THEN
    RAISE EXCEPTION 'not the host';
  END IF;
  RETURN to_jsonb(v_room);
END;
$$;
