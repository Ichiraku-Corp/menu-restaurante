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
| `propuestas/` | La página de propuestas para Edgar. Arriba, la del 23/12 por la tarde: «La cinta», para que cada choque sea una decisión (todavía no está programada). Al final, guardadas, las tres propuestas de reglas de la mañana (Edgar eligió «Choque a la vez», que es lo que hay en `web/`). |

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
- **Reglas nuevas: «Choque a la vez»** (tercera encuesta del 23/12). Edgar dijo que con las reglas anteriores «el
  juego tiene el mínimo sentido», pidió propuestas y eligió la C para probarla jugable.
- **Una partida debe durar 1 o 2 minutos** (tercera encuesta del 23/12).
- **Pantalla del «Choque a la vez» aprobada** (cuarta encuesta del 23/12): Imo empuja sus dados tapados, el jugador
  elige hasta 3 y los dos lanzan a la vez.
- **Sin escalera de 3** (cuarta encuesta): con 3 dados por choque las jugadas son solo par (+1) y trío (+3). Lo demás
  que se añadió al armar el choque se queda: se ve cuántos dados empuja Imo y un golpe puede quitar hasta 3.
- **La dificultad de Imo se queda como está** (cuarta encuesta).
- **La animación de la rival debe parecer técnica de anime.** Es para cuando se anime al personaje; no cambia la mesa
  ni las tablas de la guía.
- **Más dados con poder** (quinta encuesta del 23/12): los 7 del plan, armados en el saco de prueba; **el ladrón se
  queda con el dado que roba** (lo lanza una vez y vuelve al saco de su dueño); e **Imo también lleva dados nuevos,
  como en el plan** (doble, espejo y crítico).
- **Los siete dados con poder, aprobados** como quedaron en el juego (sexta encuesta del 23/12). Lo siguiente que
  eligió: **afinar lo que ya hay**.
- **Edgar pidió una mecánica original que haga decidir** (23/12, después de la sexta encuesta): «necesitamos hacerlos
  sentir que perdieron porque no jugaron bien sus opciones, y no porque el juego sea aburrido o tenga un solo camino».
  La propuesta está más abajo («La cinta»); **falta su respuesta**.

## Las reglas que se están probando: «Choque a la vez» (23/12/2026)

Están en `web/js/reglas.js`, sin dibujos, para que el servidor del local pueda usar el mismo archivo.

- Cada jugador tiene **5 de vida**, una **mano de 5 dados** y el resto en su **saco**.
- **Los dados de la mano ya muestran lo que valen.** Lo que muestra cada dado sale al azar cuando llega a la mano,
  y se lanza con ese mismo resultado. Los de la rival se ven **tapados** (un cubo con «?»).
- **Descartar:** el jugador elige dados de su mano y pulsa «Descartar»: se lanzan otra vez ahí mismo. Tiene
  **4 descartes por partida**; cada uso gasta 1, sean 1 o 5 dados.
- **El choque.** Ya no hay atacar y responder:
  1. La rival elige primero, a escondidas, y **empuja sus dados tapados**: se ve cuántos son, no cuáles. Ya no los
     cambia (no sabe lo que va a lanzar el jugador). La cara que pone es una pista: confiada si va fuerte, preocupada
     si va floja. Imo dice la verdad 4 de cada 5 veces (`sincera: 0.8` en `web/js/rival.js`).
  2. El jugador elige **de 1 a 3 dados**.
  3. **Los dos lanzan a la vez.**
- **Primero las sumas:** los números + la jugada (par +1, trío +3) y, si hay estrella,
  todo por 2. La suma se anima dado por dado, la de los dos al mismo tiempo, y cada efecto tiene el suyo.
- **Luego el golpe:** quien saca menos baja **1 de vida**. El golpe quita 1 más si quien gana tiene una calavera en
  la mesa, y 1 más si gana **por 5 o más («golpe fuerte»)**. Un escudo guardado para el golpe entero.
- **Después de cada choque cada uno roba 2 dados** (la mano no pasa de 5): lanzar 3 gana hoy, pero deja la mano
  corta. Cuando un saco se vacía, vuelven a él los dados usados, barajados: **la partida solo termina por vida.**
- **Cada rival tiene una habilidad.** La de Imo se llama «Lag»: en cada choque, un dado de la mano del jugador queda
  marcado con «−1» y vale 1 menos si se lanza en ese choque (puede romper un par… o formarlo).
- Ya no existen «sacar del saco», el dado extra ni el botón «Siguiente turno» (el juego sigue solo).

| Dado | Caras | Efecto |
| --- | --- | --- |
| Normal | 1 al 6 | Suma el número que muestra. |
| Calavera | 1, 2, 3 y calavera (1 de cada 4) | Si ganas el choque con calavera, tu golpe quita 1 de vida más. |
| Moneda | 3 estrellas y 3 vacías | Con estrella, la suma de tus otros dados vale el doble. |
| Verde | 3, 4, 5, 6 y 2 tréboles | Si lo lanzas con trébol, tus dados con 1 o 2 se lanzan otra vez. |
| Escudo | 3 escudos y 3 vacías | Con escudo, te salvas del próximo golpe. |
| **Espejo** | 6 espejos | Vale lo mismo que el dado más alto que lanzó tu rival en ese choque (el rayo cuenta como 10). Si no lanzó números, no vale nada. |
| **Ladrón** | 1 al 6 | Suma su número. Si ganas el choque con él en la mesa, robas un dado al azar de la mano de tu rival: pasa a tu mano, lo lanzas una vez y vuelve al saco de su dueño. |
| **Dulce** | 1 al 6 | Suma su número. Si ganas el choque con él en la mesa, recuperas 1 de vida (sin pasar de 5). |
| **Fuego** | 1 al 6 | Suma su número. Si ganas el choque con él en la mesa, quemas el escudo de tu rival: el golpe pega igual. |
| **Crítico** | 20 caras: tres veces del 1 al 6, y 2 rayos | El rayo vale 10. |
| **Picante** | 3, 4, 4, 5, 5 y 6 | Nunca saca menos de 3. |
| **Doble** | 4 caras: 2, 4, 6 y 8 | Sus números ya vienen dobles. |

**Los siete dados con poder** (en negrita) son los del plan original, adaptados al choque. Antes de armarlos se
probaron en el laboratorio (`node herramientas/laboratorio-de-reglas.mjs poder`: jugador atento contra Imo, 6.000
partidas por dado, cambiando un dado normal por el nuevo):

| Dado | Cuánto ayuda (partidas más de cada 100) | Nota |
| --- | --- | --- |
| Doble | +4 | El más fuerte de los sencillos. |
| Ladrón | +3 (quedándose el dado) · +2 (quitándolo) | Edgar eligió que se lo quede. |
| Crítico | +2 | El rayo sale 1 de cada 10 tiros. |
| Picante | +2 | |
| Dulce | +2 | Cura unas 0,5 veces por partida. |
| Fuego | +2 | Solo importa cuando el rival tiene un escudo guardado (se ve en su placa). |
| Espejo | 0 lanzado sin mirar · +1 a +3 leyendo la cara de la rival | El dado que premia leer a la rival. |

- **Lo que cambió del plan, y por qué.** En el plan el poder iba «si gana»; probado con el poder en una cara aparte
  (sin número), fuego, dulce y ladrón **empeoraban** el saco (−5 de cada 100): la cara del símbolo no suma y casi nunca
  llegaba a usarse. Por eso el poder va con el dado entero, que además trae su número del 1 al 6. El crítico pasó de
  «un 20 gana solo» a «el rayo vale 10», para que todo siga siendo una suma. El doble trae los números ya doblados
  en vez de multiplicar.
- **Detalles.** La marca «−1» de Imo solo resta a caras con número (no al espejo ni al rayo). El espejo copia la cara
  que se ve en el dado del rival, aunque ese dado lleve el «−1». Un espejo que copia un 6 hace par con otro 6. El fuego
  quema un escudo y el golpe entra entero. El dulce y el ladrón no actúan si el choque ya terminó la partida. Un dado
  robado conserva su color: se ve de quién es. Si Imo te roba un dado, queda a la vista en su mano.
- **Los sacos de prueba.** El jugador: 16 dados (5 normales, calavera, moneda, verde, escudo y los 7 con poder; en la
  primera partida la primera mano es normal, espejo, ladrón, normal y dulce). Imo: 10 dados (4 normales, calavera,
  moneda, verde, escudo y doble, espejo y crítico).
- **Qué tan difícil queda** (`node herramientas/laboratorio-de-reglas.mjs sacos`, 8.000 partidas por fila, jugador
  atento): antes, 79 de cada 100; con el saco de antes contra la Imo del plan, 67; **hoy, saco nuevo contra la Imo del
  plan, 87** (89 leyendo su cara para el espejo). El saco de prueba es muy fuerte porque lleva los siete dados: un
  saco de tienda tendría menos.

Decisiones mías que Edgar puede cambiar: la calavera, la estrella, el trébol y el escudo valen 0 en la suma;
el dado verde lleva 3, 4, 5 y 6 en sus otras caras; el escudo se guarda hasta que llega un golpe; los sacos
de prueba tienen 12 dados (jugador) y 10 (Imo); por ahora solo descarta el jugador (Imo no); la marca «−1» cae en
un dado que muestre un número y cambia de dado en cada choque; un dado marcado no baja de 0; el espejo de Imo lo
estima en 4 al elegir (no sabe lo que vas a lanzar). **Nuevas con el
choque, aceptadas por Edgar el 23/12:** la calavera y el golpe fuerte se suman (un golpe puede quitar hasta 3); se ve
cuántos dados empuja la rival antes de elegir; para descartar se pueden elegir hasta los 5 dados, pero al choque van 3.
También se probó una escalera de 3 seguidos (+2) y Edgar pidió quitarla.

**Cómo juega Imo (nivel 1):** la mitad de las veces lanza sus dos mejores dados (y un tercero solo si de verdad
suma); 1 de cada 5 veces va con todo; a veces suelta su peor dado o un escudo y guarda los buenos; y a veces juega
sin pensar. En el laboratorio, quien juega con sentido común le gana 81 de cada 100 partidas (el laboratorio no
cuenta su habilidad «Lag», así que en el juego le gana algo menos). El robot, que juega al azar, le ganó 5 de 20.

**Lo medido con estas reglas** (23/12/2026), ya con los dados con poder: 34 partidas y 225 choques del
robot, 0 fallos (unos 6 choques por partida); en 18 de esas partidas Imo llevaba también ladrón, dulce y fuego, para
probar que ella robe, se cure y queme escudos. (En otra pasada el robot marcó 4 avisos que eran de su propia regla,
demasiado estricta: un dado de Imo que el jugador le robó y ella recupera queda a la vista, porque ya se conoce.) 12.900 tiros de todos los dados caen en lo decidido; 37.362 cuentas
cuadran. Antes de los dados nuevos el robot había jugado otras 39 partidas (235 choques), también sin fallos. A
velocidad normal, con un robot que «piensa» 3 segundos por jugada, las partidas duraron 43 s, 1 min 2 s y 1 min 41 s
(4, 6 y 9 choques). Cada choque son unos 7,5 segundos de animación (algo más cuando actúa un poder).

## Que cada choque sea una decisión: lo medido y la propuesta «La cinta» (23/12/2026, falta la respuesta de Edgar)

Medido con `herramientas/laboratorio-de-decisiones.mjs` (800 partidas por casilla contra Imo, margen de ±3). Juegan
tres robots: **en automático** (siempre sus dos mejores dados y un tercero solo si suma mucho), **con tres consejos**
que se ven en la mesa, y **el que piensa** (antes de cada choque imagina muchas partidas posibles con cada jugada; no
ve nada oculto). La suerte va aparte de las decisiones: cada dado tiene su destino (qué marcará y en qué orden sale
del saco), así que se puede repetir una misma partida con otro jugador y ver de quién era la derrota.

| De cada 100 partidas (saco parejo de 12 dados) | Hoy | La cinta | La olla |
| --- | --- | --- | --- |
| Gana jugando en automático | 68 | 54 | 63 (57 usando la olla sin cuidado) |
| Gana con los tres consejos | 77 | 66 | 75 |
| Gana pensando cada choque | 93 | 92 | 96 |
| Derrotas del automático que se podían ganar con la misma suerte | 83 | 87 | 91 |
| Dura (en automático / pensando) | 8,1 / 6,5 choques | 8,3 / 7,4 | 8,1 / 6,2 |

- **Lo que salió del juego de hoy.** Ya premia pensar (93 contra 68), pero lo esconde: el que piensa lanza 1, 2 o 3
  dados más o menos un tercio de las veces cada uno (suelta poco cuando el choque está perdido, gana con lo justo
  cuando está fácil y va con todo cuando importa) y el automático lanza 2 casi siempre; en la mesa todos los choques
  se ven iguales. Y **con el saco de prueba de 16 dados el automático gana 88 de cada 100**: casi no hace falta decidir.
- **«La cinta» (la recomendada).** Por el centro de la mesa pasa una cinta con premios: cada choque se juega por el
  premio del centro y se ven los dos que vienen. Tres premios para empezar: golpe (quita 1), golpe doble (quita 2) y
  ladrón (quita 1 y roba un dado), en proporción 3 · 4 · 2. Desaparece el «golpe fuerte» por ganar por 5: el premio dice
  desde antes cuánto vale el choque. Imo mira la cinta: va con todo al premio que le importa y guarda cuando el que
  viene es mejor. Con el saco de prueba de 16: en automático 75, con los consejos 85, pensando 97.
- **Los tres consejos** (los que sigue el segundo robot): 1) si la rival empuja 1 solo dado, gánale con lo justo y
  guarda los buenos; 2) si viene fuerte y no le ganas ni con tus tres mejores, suelta un escudo o tu peor dado;
  3) si no, tus dos mejores, y un tercero cuando el premio es grande o ella empujó 2 o 3.
- **«La olla» (la otra opción).** Un dado apartado sube 2 por choque (hasta +6), se sirve cuando se quiera como un dado
  más y se pierde si a su dueño le entra un golpe. Da decisiones claras, pero trae un botón y un lugar nuevos.
- **Piezas opcionales:** «Dónde se te fue» (al final, los choques que más costaron), ver qué dados empuja la rival sin
  ver lo que marcan (el que piensa sube de 92 a 95) y elegir 3 dados con poder entre 5 antes de la partida (sin medir).
- **Se probó y no se propone:** la cinta con premios de vida y escudo (la partida se alarga a 12 choques), quitar el
  golpe fuerte sin nada a cambio (11,6 choques), la mesa abierta (viendo la mano de la rival el que piensa gana 99: Imo
  queda resuelta) y jugadas más fuertes (par +3, trío +8: casi no cambia nada).
- **Para afinar** (`node herramientas/laboratorio-de-reglas.mjs afinar`): el golpe fuerte sale en 52 de cada 100
  choques ganados (por 7 o más saldría en 34). Una Imo que nunca juega sin pensar y con mejor saco todavía pierde 66 de
  cada 100 contra el automático con el saco de 16: lo que desequilibra la prueba es ese saco.
- **Avisos.** El que piensa conoce a Imo como quien ya jugó muchas veces contra ella; Imo es de nivel 1 y se deja leer;
  y los robots miden cuánto espacio hay para decidir, no si se disfruta. La página para Edgar: `propuestas/index.html`.

## Propuestas para que fuera un juego de estrategia (23/12/2026: Edgar eligió la C)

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
La página para Edgar está en `propuestas/index.html`. **Edgar eligió la C, «Choque a la vez»**, y es lo que ahora
está en `web/` (las reglas anteriores quedaron en el historial de git, hasta el commit `b0a6182`). Al armarla se
añadió algo que no estaba en la propuesta: que se vea cuántos dados empuja la rival.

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
`?caras=`, `?re=`, `?descarte=`, `?lag=` e `?imo=` (explicados al principio de `web/js/main.js`).

Comprobaciones:

```bash
node herramientas/comprobar-reglas.mjs                 # todas las combinaciones de dados contra otra calculadora
node herramientas/comprobar-tiros.js <url>             # miles de tiros de todos los dados: caen en lo decidido y no se hunden
node herramientas/jugar-solo.js "<url>?vel=4" 10       # un robot juega 10 partidas y revisa cada jugada
node herramientas/jugar-solo.js "<url>" 3 3000         # a velocidad normal y «pensando» 3 s: lo que dura una partida
node herramientas/capturas-informe.js <url> <carpeta>  # las capturas del informe
node herramientas/hacer-plantillas.js <url> guia-personaje   # rehace la plantilla, el maniquí y las medidas
node herramientas/laboratorio-de-reglas.mjs 400 10 hoy,repartoBono,choque,farol   # robots que comparan juegos de reglas, sin dibujar nada
node herramientas/laboratorio-de-decisiones.mjs hoy,cintaFinal,olla 800 16 3 sencillo   # cuánto pesa decidir bien con cada idea (añadir «tabla» para ver cómo juega el que piensa)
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
- La tienda (comprar dados con puntos, con un precio según lo que ayuda cada dado) y los premios.
- Dar a cada rival su saco y su forma de jugar. Imo figura como «Nivel 1» pero ya lleva los dados del plan, donde era el nivel 3.
- Pasar las reglas nuevas a la versión de Godot, si se decide seguir con Godot.
- Que el servidor del local decida los tiros y guarde las partidas.
- La animación de la rival: Edgar quiere que sus movimientos parezcan técnicas de anime (23/12/2026). Es para cuando se anime al personaje; no cambia la mesa ni las tablas de la guía. Con nombres y efectos propios, sin copiar los de ninguna serie.
