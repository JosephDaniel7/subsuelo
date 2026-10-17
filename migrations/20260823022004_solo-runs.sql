-- ============================================================================
-- Partidas de campaña en solitario.
--
-- No hay sala, así que `finish_run` no vale: pide anfitrión y room_id. Esta
-- guarda el intento de un único jugador y actualiza su progreso, de modo que
-- lo superado en solitario cuenta también para desbloquear en cooperativo (y
-- al revés).
--
-- Sin conexión el juego guarda el progreso en el navegador; esto solo añade la
-- copia del servidor cuando hay sesión.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.record_solo_run(
  p_mission text, p_outcome text, p_duration numeric, p_beast text
)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid  uuid := (SELECT auth.uid());
  v_name text;
  v_run  public.runs;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'auth required';
  END IF;
  IF p_outcome NOT IN ('win', 'wipe', 'timeout', 'abandoned') THEN
    RAISE EXCEPTION 'invalid outcome';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.missions WHERE id = p_mission) THEN
    RAISE EXCEPTION 'unknown mission';
  END IF;

  SELECT display_name INTO v_name FROM public.profiles WHERE id = v_uid;

  INSERT INTO public.runs (room_id, mission_id, beast_id, outcome,
                           duration_s, player_count, players)
  VALUES (NULL, p_mission, p_beast, p_outcome, p_duration, 1,
          jsonb_build_array(jsonb_build_object(
            'user_id', v_uid, 'name', coalesce(v_name, 'SUPERVIVIENTE'), 'slot', 0)))
  RETURNING * INTO v_run;

  INSERT INTO public.campaign_progress (user_id, mission_id, completed, best_time_s, attempts)
  VALUES (v_uid, p_mission, p_outcome = 'win',
          CASE WHEN p_outcome = 'win' THEN p_duration END, 1)
  ON CONFLICT (user_id, mission_id) DO UPDATE
     SET completed   = public.campaign_progress.completed OR EXCLUDED.completed,
         best_time_s = LEAST(
           coalesce(public.campaign_progress.best_time_s, EXCLUDED.best_time_s),
           coalesce(EXCLUDED.best_time_s, public.campaign_progress.best_time_s)),
         attempts    = public.campaign_progress.attempts + 1,
         updated_at  = now();

  UPDATE public.profiles
     SET runs_played = runs_played + 1,
         runs_won    = runs_won + CASE WHEN p_outcome = 'win' THEN 1 ELSE 0 END
   WHERE id = v_uid;

  RETURN to_jsonb(v_run);
END;
$$;
