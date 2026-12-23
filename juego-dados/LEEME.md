# Mesa de dados 3D · prueba técnica

Juego de dados para los clientes de Ichiraku: se juega en el teléfono, **solo en horizontal**, en una mesa
cara a cara contra una rival que hace caras y habla. Esta carpeta es la **prueba técnica**: no está
conectada a la carta, a la caja, a la base ni a los puntos reales.

## Qué hay aquí

| Carpeta | Qué es |
| --- | --- |
| `web/` | La prueba hecha directo para el navegador (three.js recortado). Trae las reglas actuales, tres aspectos de mesa (barra de ramen, café dulce y sala de juegos) y la guía del primer minuto. |
| `godot/` | La primera mesa de prueba hecha en Godot 4.6 (renderizador Compatibility, export web de un solo hilo), para comparar peso y fluidez. **No tiene las reglas nuevas.** |
| `herramientas/` | Servidor local, el robot que juega solo, las comprobaciones y los pasos para rehacer texturas, plantillas y exportar. |
| `guia-personaje/` | La plantilla de pantalla completa para dibujar a una rival a la medida de la mesa, con un maniquí de medidas (ver su `LEEME.md`). |
| `informe/` | La página de resumen para Edgar. |
| `propuestas/` | La página con las tres propuestas de reglas para que el juego sea de estrategia (23/12/2026). Todavía no hay nada de eso programado en el juego. |

## Ya decidido por Edgar (encuesta del 23/12/2026)

- **Versión liviana** (`web/`): con esa se sigue. La de Godot queda solo como referencia de la comparación.
- **Cada rival con su mesa:** Miso en la barra de ramen, Dango en el café dulce e Imo en la sala de juegos.
- **Pantalla aprobada:** Imo de la cintura para arriba, mano de 5 dados abajo, la mano de Imo frente a ella
  y corazones de vida.
- **Duración de la partida:** se deja como está por ahora (12 dados el jugador y 10 Imo) hasta que la pruebe.
- **Descartes:** 4 por partida; los dados descartados se lanzan otra vez en la mano.
- **Habilidad de Imo:** el «−1» va a un dado de la mano del jugador, marcado desde antes.
- **La rival, en un lienzo de toda la pantalla** (ver `guia-personaje/`).
- **Pantalla nueva aprobada** (segunda encuesta del 23/12): los dados con su resultado en la mano, «Saco» y
  «Descartar» junto a la vida y la marca «−1».
- **Los efectos de la suma, así están bien** de fuerza y de duración.
- **Imo no descarta por ahora:** los descartes de la rival quedan para niveles más difíciles.
- **Más posturas del maniquí** para la guía del personaje: Edgar eligió ocho más (golpea la mesa, se deja caer,
  codos en la mesa, recoge sus dados, celebra, brazos cruzados, en guardia y pensando). Ya están medidas.

## Las reglas que se están probando (Edgar, 23/12/2026)

Están en `web/js/reglas.js`, sin dibujos, para que el servidor del local pueda usar el mismo archivo.

- Cada jugador tiene **5 de vida**, una **mano de 5 dados** y el resto en su **saco**. Cada dado se usa una vez.
- **Los dados de la mano ya muestran lo que valen.** Lo que muestra cada dado sale al azar cuando llega a la mano,
  y se lanza con ese mismo resultado.
- **Descartar:** el jugador elige dados de su mano y pulsa «Descartar»: se lanzan otra vez ahí mismo. Tiene
  **4 descartes por partida**; cada uso gasta 1, sean 1 o 5 dados. Los descartes que quedan y los dados del saco
  se ven junto a la vida.
- En tu turno eliges: **atacar** (tocas de 1 a 5 dados de tu mano y los lanzas; el otro ve tu total y responde
  con los suyos) o **sacar del saco** (rellenas tu mano, ese turno no atacas y el rival ve esos dados con «?»).
- **Primero las sumas:** los números + la jugada de póker (par +1, doble par +2, trío +3, escalera +4, full +5,
  póker +6, repóker +7) y, si hay estrella, todo por 2. La suma se anima dado por dado y cada efecto tiene el suyo.
- **Luego los ataques:** quien saca menos baja **1 de vida**, sin importar por cuánto pierda. Con una calavera
  en la mesa, quien gana quita 2. El escudo para un golpe entero.
- Si gana quien atacaba, puede lanzar **1 dado más** que muestre calavera o escudo, por su efecto, y termina su turno.
- Si a los dos se les acaban los dados, gana quien tenga más vida.
- **Cada rival tiene una habilidad.** La de Imo se llama «Lag»: en cada turno, un dado de la mano del jugador queda
  marcado con «−1» y vale 1 menos si se lanza en ese turno (puede romper un par… o formarlo).

| Dado | Caras | Efecto |
| --- | --- | --- |
| Normal | 1 al 6 | Suma el número que muestra. |
| Calavera | 1, 2, 3 y calavera (1 de cada 4) | Si ganas el choque con calavera, quitas 2 de vida. |
| Moneda | 3 estrellas y 3 vacías | Con estrella, la suma de tus otros dados vale el doble. |
| Verde | 3, 4, 5, 6 y 2 tréboles | Si lo lanzas con trébol, tus dados con 1 o 2 se lanzan otra vez. |
| Escudo | 3 escudos y 3 vacías | Con escudo, te salvas del próximo golpe. |

Decisiones mías que Edgar puede cambiar: la calavera, la estrella, el trébol y el escudo valen 0 en la suma;
el dado verde lleva 3, 4, 5 y 6 en sus otras caras; el escudo se guarda hasta que llega un golpe; los sacos
de prueba tienen 12 dados (jugador) y 10 (Imo); por ahora solo descarta el jugador (Imo no); la marca «−1» cae en
un dado que muestre un número y cambia de dado en cada turno; un dado marcado no baja de 0.

## Propuestas para que sea un juego de estrategia (23/12/2026, sin decidir)

Edgar pidió propuestas porque con las reglas de arriba «el juego tiene el mínimo sentido». Antes de proponer se
midieron con robots (`herramientas/laboratorio-de-reglas.mjs`, 400 partidas por juego de reglas):

| Reglas | Termina por vida | Empates | Dura | El que piensa le gana al de sentido común |
| --- | --- | --- | --- | --- |
| Las de hoy | 8 de 100 (el resto, por quedarse sin dados) | 14 de 100 | 11,5 turnos | 93, con un solo truco: atacar con 1 dado y guardar |
| A · Tres líneas | 100 de 100 | 0 | 3 rondas, 15 dados por jugador | 85 |
| B · Farol | 98 de 100 | 1 de 100 | 7 rondas | no se puede medir con robots (manda leer a la rival) |
| C · Choque a la vez | 100 de 100 | 0 | 7,5 choques | 73 |

- **A · Tres líneas** (la recomendada): cada ronda se reparte la mano de 5 dados entre tres líneas, un dado por
  turno y hasta 3 por lado en cada línea. Se cuentan de izquierda a derecha: quien suma más en una línea golpea 1
  (2 con calavera; el escudo lo para), y quien gana más líneas golpea 1 más. Los dados usados vuelven al saco.
- **B · Farol**: 5 dados tapados por ronda, la ronda vale 1 de vida y cualquiera la sube a 2; el otro acepta o se
  retira (pierde 1). Al destapar gana la mejor jugada de póker.
- **C · Choque a la vez**: sin atacar ni responder. Los dos eligen en secreto de 1 a 3 dados y lanzan a la vez;
  quien suma más golpea 1 (2 si gana por 5 o más). Cada uno roba 2 dados y los usados vuelven al saco.

Se probaron y se descartaron: el duelo con iniciativa (si la mano se rellena sola no queda nada que decidir), las
tres líneas llenando siempre las tres (30 a 40 dados por jugador: demasiado larga) y el choque robando 1 solo dado.
La página para Edgar está en `propuestas/index.html`. **Falta que Edgar elija cuál se arma jugable.**

## Cómo funciona el tiro (para que nadie haga trampa)

Lo que muestra cada dado **se decide cuando llega a la mano** (y otra vez al descartarlo, o al relanzar por el
trébol). En el juego real lo decidirá y lo guardará el servidor del local; aquí lo hace
`web/js/servidor-de-prueba.js`. Al lanzar, el teléfono solo anima: el vuelo se calcula hacia atrás, parte de cómo
debe quedar el dado y arma un vuelo, dos rebotes y unas vueltas que terminan exactamente ahí (`planearTiro` en
`web/js/dados.js`, `_planear` en `godot/main.gd`). La pantalla comprueba que el dado cayó en lo decidido.

## Solo horizontal

- Navegador en horizontal: ocupa toda la pantalla.
- Teléfono en vertical, o con el giro de pantalla bloqueado: el juego se dibuja girado y basta con voltear
  el teléfono (iPhone no deja bloquear el giro desde una página, por eso no se depende de eso).
- Computadora con una ventana alta: una franja horizontal centrada.

## La rival

Imo usa su sticker animado original con la bandeja (`assets/imo/imo-bandeja.webp`) y, cuando gana, su dibujo
con la consola (recorte de `assets/maids/imo.webp`). Se ve de la cintura para arriba. En la versión web va en
una capa propia **detrás** de la mesa 3D: en ese mismo lugar puede ir después un modelo Live2D sin tocar la mesa.
Cambia de cara con gestos del cuerpo, una etiqueta, los ojos cerrados (un cuadro del mismo sticker) y frases.

Una rival nueva se puede dibujar en un **lienzo de pantalla completa** (1920 × 1080 px, con el borde de la mesa en
y = 623) y traer dos capas: «detrás» de la mesa y «encima» de la mesa (manos apoyadas, un brazo que señala al
jugador…). El juego ya las coloca (`web/js/rival.js`). La plantilla, las medidas y un maniquí de prueba están en
`guia-personaje/` (once posturas); se ven en el juego con el botón de prueba «Rival» (arriba a la derecha), con
`?pose=<postura>` o `?plantilla=1`, o, en la página publicada, con `#maniqui-<postura>` o `#plantilla`.

## Probar en la computadora

```bash
node herramientas/servidor.js web 8082          # y abrir http://localhost:8082
```

Direcciones útiles: el juego abre en la mesa de la rival (Imo: sala de juegos); `#ramen`, `#cafe`, `#arcade` o
`#prueba` al final eligen otra; `?calidad=0`, `1` o `2` fija
la calidad (2 es el modo liviano). Para sacar capturas de una jugada concreta están `?mano=`, `?rival=`,
`?caras=`, `?re=`, `?descarte=`, `?lag=`, `?imo=` e `?ia=saca` (explicados al principio de `web/js/main.js`).

Comprobaciones:

```bash
node herramientas/comprobar-reglas.mjs                 # todas las combinaciones de dados contra otra calculadora
node herramientas/comprobar-tiros.js <url>             # miles de tiros de todos los dados: caen en lo decidido y no se hunden
node herramientas/jugar-solo.js "<url>?vel=4" 10       # un robot juega 10 partidas y revisa cada jugada
node herramientas/capturas-informe.js <url> <carpeta>  # las capturas del informe
node herramientas/hacer-plantillas.js <url> guia-personaje   # rehace la plantilla, el maniquí y las medidas
node herramientas/laboratorio-de-reglas.mjs 400 10 hoy,repartoBono,choque,farol   # robots que comparan juegos de reglas, sin dibujar nada
```

Para Godot hace falta Godot 4.6 y sus plantillas web (ver `godot/export_presets.cfg`):

```bash
godot --headless --path godot -- --auto          # juega 6 choques sin pantalla y revisa los resultados
herramientas/exportar-godot.sh <godot> <salida>  # exporta para la web
```

## Lo medido (22/12/2026, Chromium sin tarjeta gráfica)

| | Versión web | Versión Godot |
| --- | --- | --- |
| Descarga la primera vez | 0,8 MB | 10,8 MB (10,5 si el hosting comprime) |
| Lista para jugar | 0,2 s | 1,6 s |
| Lista para jugar con un procesador 4 veces más lento | 0,5 s | 5,3 s |
| Cuadros por segundo en esta máquina de prueba | 58 | 20 |

Los cuadros por segundo de esta tabla sirven para comparar una versión con la otra; en un teléfono real
(con su tarjeta gráfica) las dos van más rápido.

Estas medidas son de la primera mesa de prueba (22/12). Las reglas nuevas solo añaden unos pocos dados más
a la versión web; su peso apenas cambia.

## Live2D

- La extensión de Live2D para Godot (GDCubism) funciona en Windows, macOS, Linux, iOS y Android, pero
  **no en la web**.
- En la web, Live2D se usa con su kit oficial para navegadores, que encaja en la capa de la rival de `web/`.
- El kit de Live2D pide una licencia de publicación según los ingresos del negocio: hay que revisarla en
  la página de Live2D antes de publicar un juego con sus modelos.

## Anotado para después

- Iniciar sesión con Google para el cliente que ya pidió, y un QR aparte para jugar sin haber pedido.
- Los demás dados con poder del plan (fuego, dulce, doble, espejo, ladrón, crítico, picante), la tienda y los premios.
- Pasar las reglas nuevas a la versión de Godot, si se decide seguir con Godot.
- Que el servidor del local decida los tiros y guarde las partidas.
- La animación de la rival: Edgar quiere que sus movimientos parezcan técnicas de anime (23/12/2026). Es para cuando se anime al personaje; no cambia la mesa ni las tablas de la guía. Con nombres y efectos propios, sin copiar los de ninguna serie.
