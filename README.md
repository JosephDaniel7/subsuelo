# SUBSUELO — Instalación 7

Survival horror en primera persona. Motor propio (raycasting), sin dependencias
ni conexión: todo el arte, las texturas y el sonido se generan por código al arrancar.

## Cómo jugar

Haz doble clic en **`index.html`**. Se abre en el navegador y funciona sin servidor.

> Usa auriculares. La mitad del juego es el sonido: la criatura gruñe con volumen y
> posición estéreo reales, y la oyes golpear puertas antes de verla.

## Controles

| Tecla | Acción |
|---|---|
| `W` `A` `S` `D` | Moverse |
| `Ratón` | Mirar |
| `Shift` | Correr (gasta aliento y **hace mucho ruido**) |
| `Ctrl` / `C` | Agacharse (casi silencioso, más difícil de ver) |
| `E` | Interactuar: coger objetos, abrir/**cerrar** puertas, leer notas |
| `F` | Linterna |
| `Clic derecho` | Enfocar el haz (más alcance, gasta pila 3× más rápido) |
| `Q` | Usar botiquín |
| `Esc` | Pausa |

El menú (**Partida rápida · Campaña · Campaña cooperativa · Configuración ·
Controles · Salir**) se maneja con ratón o con flechas y Enter.

- **Partida rápida**: una noche suelta, monstruo y mapa al azar.
- **Campaña**: las 8 misiones en solitario. Funciona sin conexión; el progreso
  se guarda en tu navegador y, si has entrado con nombre alguna vez, se fusiona
  con el del servidor para que lo superado en cooperativo también cuente.
- **Campaña cooperativa**: lo mismo de 1 a 4 jugadores, con sala y código.

En Configuración: dificultad, resolución, sensibilidad, volumen e invertir eje Y.
También se abre desde la pausa.

## Objetivos

Cada misión pide algo distinto, y siempre termina llegando a la salida:

- **Fusibles** — reunirlos y llevarlos al cuadro C-7.
- **Purga** — quemar los nidos (mantener `E` sobre cada uno).
- **Rescate** — estabilizar a los heridos del turno anterior.
- **Aguantar** — sobrevivir hasta que la compuerta se abra sola.

Mantener pulsado te deja quieto y hace ruido. Ahí está la gracia.

## Lo que oyes

El sonido no es decorado: es información.

- **Los pasos de la criatura** suenan a través de las paredes, amortiguados y más
  flojos, pero suenan. Cojea, así que alterna una pisada seca con un pie
  arrastrado: ese ritmo es lo que la identifica antes de verla.
- **Está a la izquierda o a la derecha** de verdad — todo va panoramizado según
  su posición respecto a hacia dónde miras.
- **Respira** cuando la tienes a menos de 6 metros, aunque no la veas.
- **Tus propios pasos** cambian con lo que haces: talón, peso del cuerpo y roce
  de suela. Agachado casi no suenan. Corriendo se oyen desde la otra punta.
- **Jadeas** cuando te quedas sin aliento o vas malherido. Tú lo oyes, y ella
  también sabe dónde estás.
- El **latido** acelera con la tensión y con las heridas.

## Lo que hay ahí abajo

**Cada partida baja un habitante distinto, y no se te dice cuál.** Lo averiguas
por cómo suena y por lo que deja de funcionarte. Al morir (o al salir) se te
revela con quién estuviste.

| | Cómo se comporta |
|---|---|
| **EL COSIDO** | Losa de carne grapada con un ojo único. El haz enfocado lo paraliza y su ojo devuelve la luz. El equilibrado. |
| **EL DESGARRADO** | Se abrió por el esternón. Rápido y errático. **Lanza gritos señuelo** desde otro punto del mapa imitando a los que se comió. La luz no le hace nada, pero te pierde rápido si le rompes la línea de visión. |
| **EL CIEGO** | Mole sin ojos. **La linterna deja de importar**: llévala encendida. Oye a más del doble de distancia y revienta puertas en medio segundo. Gira despacio: dobla esquinas. |
| **EL SABUESO** | A cuatro patas, con lo que le queda del uniforme. **El más rápido: correr deja de servirte.** Rastrea por dónde has pasado, pero las puertas lo frenan cinco segundos. |
| **EL SECO** | Madera muerta. **Silencio absoluto: el sonido deja de avisarte.** Se queda quieto mientras lo mires y recupera todo el terreno en cuanto apartas la vista o se te agota la pila. No sabe abrir puertas — enciérrate. |
| **EL HORNO** | Le arde el vientre. **Alumbra**, así que lo ves llegar por el pasillo… y siempre sabe dónde estás. Funde las puertas. Esconderse deja de funcionar. |
| **EL COLOSO** | Lleva puesto un cráneo con colmillos. **Dos golpes y se acabó.** Lento — lo dejas atrás andando — pero sus pasos retumban por toda la planta. |
| **LOS AHOGADOS** | **Vienen tres desde el principio.** Lentísimos y flojos de uno en uno; el peligro es que te cierran los pasillos entre varios. |

En **Configuración → Dificultad** eliges de qué grupo sale (Fácil / Normal /
Difícil) o lo dejas en **Aleatoria** para que pueda tocar cualquiera.

Puedes verlos todos con su ficha abriendo **`bestiario.html`**.

## El rastro

En cada mapa hay un reguero de arrastre que va desde donde empiezas hasta la
sala peor parada. Se puede seguir. No es buena idea.

## Evacuación (cooperativo)

Llegar a la salida **no acaba la misión**: te pone a salvo y arranca una cuenta
atrás de **60 segundos** para el resto. Quien no suba a tiempo le cuesta una
vida al equipo, pero **en la misión siguiente**, no en la que acabáis de jugar.
Si salís todos, termina al instante y sin penalización.

Mientras esperas arriba no te pueden alcanzar, y los monstruos dejan de tenerte
en cuenta: van a por los que siguen dentro.

## Las linternas se ven

La linterna de un compañero **alumbra de verdad para los demás**: proyecta luz
por delante de él y no atraviesa las paredes. Si te quedas sin pila, sigue la
luz de otro — medido, da casi cinco veces más claridad que la oscuridad total.

## Reglas del terror

- **No hay armas.** Solo puedes huir, esconderte y cerrar puertas.
- **Las puertas se cierran con `E`** y frenan a la criatura unos segundos mientras
  la revienta. Una puerta reventada ya no vuelve a cerrarse.
- **El haz enfocado la paraliza** un instante si la iluminas de frente a distancia.
  De cerca ya no le importa.
- **Su ojo refleja tu linterna.** Barre los pasillos largos con el haz enfocado
  antes de entrar: si algo te devuelve un destello, no entres.
- **Te oye.** Correr se oye a ~9 m, andar a ~5 m, agachado a ~2 m.
- **La linterna te delata**: aumenta el radio en que la criatura te detecta.
- **La pila se agota.** Hay recambios repartidos por el mapa.
- Leer una nota **no pausa el mundo**.

## Estructura

```
index.html        Carcasa, HUD y menús
bestiario.html    Ficha visual de los 8 monstruos (no forma parte del juego)
src/util.js       Utilidades matemáticas y RNG determinista
src/audio.js      Motor de sonido procedural (WebAudio): ambiente, gruñidos,
                  latidos, pasos del jugador y de la criatura (con amortiguación
                  tras los muros), jadeo, respiración húmeda, puertas, gritos
src/art.js        Generación de texturas y sprites por código (hormigón, azulejo,
                  metal, puertas, cuadro eléctrico, paredes ensangrentadas,
                  10 calcomanías de gore, cadáveres, la criatura en 9
                  fotogramas y salpicaduras de lente)
src/level.js      Generador de mapas: 4 planos, puertas, luces con oclusión real,
                  objetos, gore y pathfinding (BFS). Todo desde la semilla
src/bestiary.js   Los 8 monstruos: dibujo, lore, comportamiento y sonidos
src/campaign.js   Campaña en solitario: catálogo local y progreso del navegador
src/net.js        Sesión de invitado, salas y canal realtime (InsForge)
src/mp.js         Sincronización en partida, derribo y reanimación
src/lobby.js      Sala cooperativa: crear/entrar, elegir misión, encadenar
src/touch.js      Controles táctiles para móvil
src/render.js     Raycaster: paredes texturizadas, suelo/techo proyectados con
                  calcomanías de sangre, linterna cónica, luces de punto,
                  sprites con z-buffer, viñeta, grano, estática y sangre
                  en la lente
src/game.js       Jugador, IA de la criatura, objetos, objetivos y bucle
```

## Rendimiento

Se renderiza a resolución interna baja (por defecto 480×270) y se escala sin
suavizado, a propósito, para el aspecto sucio de PSX. Medido en este equipo:
**~6 ms/frame a 480×270** (~8,3 con EL HORNO, que arrastra su propia luz) y
**~11,5 ms/frame a 640×360**. Si va justo, baja la resolución en Configuración.

## Depuración

Desde la consola del navegador:

```js
SH.debug.start()            // nueva partida sin pasar por el menú
SH.debug.tick(1/60)         // avanzar un fotograma
SH.debug.state()            // estado completo (jugador, enemigos, nivel)
SH.debug.teleport(x, y, a)  // moverse a una celda del mapa
```
