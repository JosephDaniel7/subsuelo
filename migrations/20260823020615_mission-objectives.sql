-- ============================================================================
-- Cada misión con su propio objetivo.
--
--   fusibles  reunir N fusibles y llevarlos al cuadro C-7
--   purga     quemar N nidos (mantener pulsado sobre cada uno)
--   rescate   estabilizar a N heridos del turno anterior
--   aguantar  sobrevivir hasta que se abra la salida
--
-- El mapa también cambia: `layout` sale del orden de la misión, así que cada
-- una se juega en un plano distinto.
-- ============================================================================

ALTER TABLE public.missions
  ADD COLUMN IF NOT EXISTS objective text NOT NULL DEFAULT 'fusibles';

ALTER TABLE public.missions
  DROP CONSTRAINT IF EXISTS missions_objective_check;

ALTER TABLE public.missions
  ADD CONSTRAINT missions_objective_check
  CHECK (objective IN ('fusibles', 'purga', 'rescate', 'aguantar'));

-- El campo `fuses` pasa a significar "cuántos objetivos hay" sea cual sea el
-- tipo, así que se renombra su sentido en los textos pero no la columna.

UPDATE public.missions SET
  objective = v.objective,
  name      = v.name,
  briefing  = v.briefing,
  fuses     = v.fuses
FROM (VALUES
  ('m1', 'fusibles', 'TURNO DE NOCHE',
   'Corte de corriente en el nivel −2. Reunid los 3 fusibles, dadle al cuadro C-7 y subid. Rutina.', 3),

  ('m2', 'rescate', 'NO QUEDA NADIE',
   'Tres del turno anterior siguen vivos ahí abajo. Estabilizadlos y salid. Mantened [E] sobre cada uno.', 3),

  ('m3', 'fusibles', 'SIN CORRIENTE',
   'Las luces de emergencia también han caído. Cuatro fusibles, y vais con lo que llevéis en la mano.', 4),

  ('m4', 'purga', 'DESINFECCIÓN',
   'Han encontrado nidos pegados al suelo en cuatro salas. Quemadlos todos antes de que revienten.', 4),

  ('m5', 'fusibles', 'CUARENTENA',
   'Cinco fusibles y dos firmas térmicas moviéndose por plantas distintas. No os separéis. O sí.', 5),

  ('m6', 'aguantar', 'APAGÓN TOTAL',
   'La compuerta se abre sola en seis minutos. Sin botiquines y con la pila a la mitad. Aguantad.', 1),

  ('m7', 'purga', 'DESALOJO',
   'Cinco nidos y ocho minutos antes de que sellen el sector con vosotros dentro.', 5),

  ('m8', 'rescate', 'NIVEL −4',
   'Cuatro supervivientes. No hace ruido, no enciende y no perdona. Traedlos a todos.', 4)
) AS v(id, objective, name, briefing, fuses)
WHERE public.missions.id = v.id;

-- 'aguantar' usa time_limit_s como cuenta atrás para ABRIR la salida, no para
-- fallar: se le da holgura.
UPDATE public.missions SET time_limit_s = 360 WHERE id = 'm6';
