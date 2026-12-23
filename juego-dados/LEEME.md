# Mesa de dados 3D · prueba técnica

Juego de dados para los clientes de Ichiraku: se juega en el teléfono, **solo en horizontal**, en una mesa
cara a cara contra una rival que hace caras y habla. Esta carpeta es la **prueba técnica**: no está
conectada a la carta, a la caja, a la base ni a los puntos reales.

## Qué hay aquí

| Carpeta | Qué es |
| --- | --- |
| `web/` | La prueba hecha directo para el navegador (three.js recortado). Trae las reglas actuales («Choque a la vez» con la cinta de premios y los dados de póker), la pantalla para elegir 3 dados especiales, tres aspectos de mesa (barra de ramen, café dulce y sala de juegos) y la guía del primer minuto. |
| `godot/` | La primera mesa de prueba hecha en Godot 4.6 (renderizador Compatibility, export web de un solo hilo), para comparar peso y fluidez. **No tiene las reglas nuevas.** |
| `herramientas/` | Servidor local, el robot que juega solo, las comprobaciones y los pasos para rehacer texturas, plantillas y exportar. |
| `guia-personaje/` | La plantilla de pantalla completa para dibujar a cada jefe (rival) a la medida de la mesa, con un maniquí de medidas, la mesa limpia de Miso, Dango e Imo y la hoja de encargo para el diseñador, `encargo-jefes.pdf` (ver su `LEEME.md`). |
| `informe/` | La página de resumen para Edgar. |
| `propuestas/` | La página de propuestas para Edgar. Arriba, la del 23/12 por la tarde: «La cinta», para que cada choque sea una decisión (Edgar la eligió y ya está en `web/`). Al final, guardadas, las tres propuestas de reglas de la mañana (eligió «Choque a la vez»). |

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
- **«La cinta»** (séptima encuesta del 23/12): es la mecánica elegida. De las piezas opcionales eligió **ver qué dados
  empuja Imo** y **elegir 3 dados antes de jugar** (no eligió «Dónde se te fue»). Dificultad: **«Más difícil»**: jugando
  en automático se pierde casi siempre; hay que pensar para ganar.
- **Idea de Edgar: los dados son cartas de póker** (23/12, mientras se armaba la cinta): «cada uno tiene valores
  distintos, de color y número; un deck normal debe tener tantos con caras que den una baraja de póker estándar».
- **Octava encuesta del 23/12:** las pantallas de la cinta, **aprobadas**; la dificultad, **«así, y la pruebo»**; y los
  dados de póker, **«ármala: se suma como hoy»** (hasta 3 dados: los números se suman y el color y la escalera dan
  puntos extra). Ya está armado en `web/` (ver abajo).
- **La mano se queda en 5 dados por ahora.** Edgar propuso que la mano permitiera hasta 7 y enseguida lo retiró:
  «primero entrégame para jugar y luego decido si se amplía o no la mano».
- **El diseño de los jefes** (23/12, por la noche): Edgar pidió la plantilla para mandar a hacer el diseño de los jefes
  y dio la referencia de movimiento: **como en «Drunken Goddess Reflux»**. De esa referencia se toma solo la manera de
  moverse (una rival viva al otro lado de la mesa, que actúa todo el tiempo); ni su personaje, ni su diseño, ni su tono.
  El paquete está en `guia-personaje/`.
- **Novena encuesta del 23/12:**
  - Las pantallas de los dados de póker: **«la pruebo y te digo»**. No están aprobadas todavía.
  - El reparto de la baraja: **«probaremos primero opción A y luego la opción B; me lo envías en 2 opciones distintas a
    ver cuál es más divertida»**. Hay dos versiones para jugar: A (palos mezclados) y B (un dado por palo).
  - Los jefes: **«los cuatro, con Shibu»** (Miso, Dango, Imo y Shibu, la mascota). La mesa de Shibu está por definir.

## Las reglas que se están probando: «Choque a la vez» con la cinta de premios y los dados de póker (23/12/2026)

Están en `web/js/reglas.js`, sin dibujos, para que el servidor del local pueda usar el mismo archivo.

- **Los dados son cartas** (idea de Edgar). Cada cara de un dado de la baraja lleva **un número y un palo**. La baraja
  son **9 dados**: entre todos tienen las **52 cartas y 2 comodines** (54 caras).
  - **4 dados de cartas impares** (1, 3, 5, 7, 9 y 11) y **4 de cartas pares** (2, 4, 6, 8, 10 y 12). Cada carta está
    en un solo dado. Al lanzarlo sale una de sus seis cartas.
  - **Hay dos repartos en prueba**, para que Edgar juegue los dos y elija (`REPARTO`, en `reglas.js`):
    **A, palos mezclados** (cada dado trae cartas de los cuatro palos) y **B, un dado por palo** (dos dados de picas,
    dos de corazones, dos de diamantes y dos de tréboles). Todo lo demás es igual. Lo que cambia: con 3 dados de cartas
    al azar, en el A sale color 5,6 de cada 100 veces; en el B, nunca: el color solo sale con el dado de reyes (un rey
    de ese palo o el comodín). En el B se sabe de qué palo es cada dado, también los que empuja Imo (su tapa lleva el
    palo). La dificultad medida es la misma en los dos (en automático 25 y 24 de cada 100; con consejos 42 y 41).
    Cada reparto tiene su página de vista previa (privadas, de Edgar): «Mesa de dados 3D · Opción A (palos mezclados)»
    y «Mesa de dados 3D · Opción B (un dado por palo)». La B lleva los mismos archivos de `web/`, con `js/baraja.js`
    en 'B'.
  - El **dado de reyes**: los cuatro reyes (valen 13, cada uno con su palo) y dos **comodines**. El comodín copia tu
    dado más alto de ese choque, con su número y su palo; si va solo, vale 13.
  - Los palos van en cuatro colores, para verlos de un vistazo: picas (azul noche), corazones (rosa), diamantes (azul)
    y tréboles (verde). Los dados de la baraja son de color crema; los de la rival, amarillo claro.
- **Antes de la partida eliges 3 dados especiales** entre 5 que se te ofrecen (de los 11). Van a tu saco junto a los
  9 dados de tu baraja: 12 dados.
- Cada jugador tiene **5 de vida**, una **mano de 5 dados** y el resto en su **saco**.
- **Los dados de la mano ya muestran lo que valen.** Lo que muestra cada dado sale al azar cuando llega a la mano,
  y se lanza con ese mismo resultado. Los de la rival se ven **tapados** (un cubo con «?»).
- **Descartar:** el jugador elige dados de su mano y pulsa «Descartar»: se lanzan otra vez ahí mismo. Tiene
  **4 descartes por partida**; cada uso gasta 1, sean 1 o 5 dados. Con la baraja, descartar sirve además para
  **buscar un color o una escalera**, como pedir cartas.
- **La cinta.** Cada choque se juega por un **premio que está a la vista**, y se ven **los dos que vienen**. Quien gana
  el choque se lo lleva. Hay tres: **golpe** (quita 1 de vida), **golpe doble** (quita 2) y **ladrón** (quita 1 y roba
  un dado de la otra mano). De cada 9 premios salen 3 golpes, 4 golpes dobles y 2 ladrones. Si hay empate, el premio
  pasa de largo. Los dados buenos son el dinero: cada uno decide en qué premio los gasta.
- **El choque:**
  1. La rival elige primero, a escondidas (antes puede descartar), y **empuja sus dados tapados**: se ve cuántos son y
     **cuáles son** (la tapa toma el color del dado y lleva su marca: un naipe si es de cartas, una corona si es el de
     reyes, o la marca de su dado especial), pero no lo que marcan. Ya no los cambia. La cara que pone es una pista:
     confiada si va fuerte **para la cantidad de dados que empujó**, preocupada si va floja. Imo dice la verdad 4 de
     cada 5 veces.
  2. El jugador elige **de 1 a 3 dados**. El botón de lanzar le dice cuánto suman y qué jugada arman
     («Color +6 · suman 35»).
  3. **Los dos lanzan a la vez.**
- **Primero las sumas («se suma como hoy»):** los números + la jugada y, si hay estrella, todo por 2.

  | Jugada | Con qué | Suma |
  | --- | --- | --- |
  | Par | 2 iguales | +2 |
  | Color | 3 del mismo palo | +6 |
  | Escalera | 3 seguidos | +8 |
  | Trío | 3 iguales | +10 |
  | Escalera de color | 3 seguidos del mismo palo | +20 |

  El color y la escalera piden justo 3 dados con número. Los dados especiales no tienen palo: sus números hacen par,
  trío y escalera, pero nunca color. Al lanzar 3 dados de cartas al azar sale par 20 de cada 100 veces, color 5,6,
  escalera 3,6, trío 0,4 y escalera de color 0,3 (`comprobar-reglas.mjs`).
- **Luego el golpe:** quien saca menos pierde **la vida que diga el premio** (1, o 2 con el golpe doble), y 1 más si
  quien gana tiene una calavera en la mesa. Un escudo guardado para el golpe entero.
- **Después de cada choque la cinta avanza y cada uno roba 2 dados** (la mano no pasa de 5). Cuando un saco se vacía,
  vuelven a él los dados usados, barajados: **la partida solo termina por vida.**
- **Cada rival tiene una habilidad.** La de Imo se llama «Lag»: en cada choque, un dado de la mano del jugador queda
  marcado con «−1» y vale 1 menos si se lanza en ese choque. Con las cartas, ese «−1» cambia el número del dado: puede
  romper un par o una escalera… o formarlos. El palo no cambia.
- **Imo, en esta prueba «más difícil»** (`web/js/rival.js`): lleva 16 dados (su baraja de 9 y los 7 dados con poder),
  **empieza con 1 escudo**, **tiene 2 descartes** (si tiene 2 o más dados flojos, de 4 o menos, los lanza otra vez; se
  ve que lo hace, no lo que le sale) y **mira la cinta**: con un golpe doble en juego va más veces con todo; si el
  golpe doble es el que viene, suelta poco y guarda. Nunca juega sin pensar. En su placa dice «Nivel 3».

**Los 11 dados especiales.** Sus números valen el doble que antes de la baraja, para ir a la par de las cartas (que
llegan a 13). Los cuatro primeros son los de símbolo; los otros siete, los dados con poder del plan.

| Dado | Caras | Efecto |
| --- | --- | --- |
| Calavera | 2, 4, 6 y calavera (1 de cada 4) | Si ganas el choque con calavera, tu golpe quita 1 de vida más. |
| Moneda | 3 estrellas y 3 vacías | Con estrella, la suma de tus otros dados vale el doble. |
| Verde | 6, 8, 10, 12 y 2 tréboles | Si lo lanzas con trébol, tus dados con 4 o menos se lanzan otra vez. |
| Escudo | 3 escudos y 3 vacías | Con escudo, te salvas del próximo golpe. |
| Espejo | 6 espejos | Vale lo mismo que el dado más alto que lanzó tu rival en ese choque (el rayo cuenta 20 y un rey 13). Copia el número, no el palo. Si no lanzó números, no vale nada. |
| Ladrón | 2, 4, 6, 8, 10 y 12 | Suma su número. Si ganas el choque con él en la mesa, robas un dado al azar de la mano de tu rival: pasa a tu mano, lo lanzas una vez y vuelve al saco de su dueño. |
| Dulce | 2, 4, 6, 8, 10 y 12 | Suma su número. Si ganas el choque con él en la mesa, recuperas 1 de vida (sin pasar de 5). |
| Fuego | 2, 4, 6, 8, 10 y 12 | Suma su número. Si ganas el choque con él en la mesa, quemas el escudo de tu rival: el golpe pega igual. |
| Crítico | 20 caras: tres veces cada par del 2 al 12, y 2 rayos | El rayo vale 20. |
| Picante | 6, 8, 8, 10, 10 y 12 | Nunca saca menos de 6. |
| Doble | 4 caras: 4, 8, 12 y 16 | Sus números ya vienen dobles. |

- **Detalles.** La marca «−1» de Imo solo resta a caras con número (no a los reyes, al comodín, al espejo ni al rayo).
  El espejo copia la cara que se ve en el dado del rival, aunque ese dado lleve el «−1». El comodín copia lo que vale
  mi dado más alto, ya con su marca. Un espejo que copia un 8 hace par con otro 8. El fuego quema un escudo y el golpe
  entra entero. El dulce y el ladrón no actúan si el choque ya terminó la partida. Un dado robado conserva su color: se
  ve de quién es. Si Imo te roba un dado, queda a la vista en su mano.
- **Los sacos.** El jugador: 12 dados (los 9 de su baraja y los 3 especiales que elige; en la primera partida sus 3
  elegidos salen en la primera mano). Imo: 16 dados (su baraja de 9 y picante, doble, espejo, crítico, ladrón, fuego y
  dulce).
- **Qué tan difícil queda** (`node herramientas/laboratorio-de-decisiones.mjs juego 400 14 3 elige`, 400 partidas,
  eligiendo al azar 3 de los 5 dados ofrecidos; margen de ±5): jugando **en automático se gana 27 de cada 100**;
  siguiendo los tres consejos, 42; **pensando cada choque, 74**. De las partidas que pierde el automático, 68 de cada
  100 se podían ganar con la misma suerte. Dura 6 o 7 choques. Es la misma dificultad que Edgar aprobó con los dados
  de antes (26, 36 y 80); pensar pesa un poco menos porque las cartas tienen más suerte (del 1 al 13) y el laboratorio
  todavía no sabe descartar para buscar un color o una escalera, que es justo lo que hace una persona.
- **Cómo se afinó el saco de Imo.** Con la misma baraja para los dos, Imo ganaba de más o de menos según sus dados
  especiales: con su baraja sola el automático ganaba 37 de cada 100; con calavera, escudo y picante, 57; con los 7
  dados con poder, 25. Con 2 escudos de entrada bajaba a 18. Se quedó con los 7 dados con poder, 1 escudo y 2 descartes.
- **Falta medir de nuevo qué dados conviene elegir.** Lo medido antes (ladrón, dulce y fuego eran lo mejor con los
  consejos) era con 7 dados para elegir y los números de antes; ahora son 11.

Decisiones mías al armar los dados de póker, que Edgar puede cambiar:

- **El reparto de la baraja:** cuatro dados de impares, cuatro de pares y el de reyes. Mi recomendación es el A (cada
  dado mezcla los cuatro palos): tres dados del mismo palo aparecen seguido y descartar sirve para buscarlos. En el B
  (un dado por palo) se ve más ordenado, pero el color casi no sale. **Edgar va a jugar los dos antes de decidir.**
  Mientras tanto, la pantalla de elegir dados y la hoja de reglas dicen qué opción es («Baraja A · palos mezclados»).
- **Los puntos de las jugadas** (par +2, color +6, escalera +8, trío +10, escalera de color +20), ordenados de la más
  común a la más rara con 3 cartas.
- **Los reyes valen 13 y van juntos en un dado con los dos comodines**; el comodín copia mi dado más alto.
- **Los cuatro colores de los palos** y el crema de los dados de la baraja, iguales en las tres mesas.
- **Los números de los dados especiales valen el doble** que antes, y el rayo, 20.
- **Los cuatro dados de símbolo** (calavera, moneda, verde y escudo) ya no vienen en el saco: pasaron al grupo de los
  especiales, que ahora son 11 para elegir 3.
- **El «−1» de Imo se queda en −1** (Edgar lo definió así), aunque los números ahora sean más grandes: ya no pesa por
  lo que resta sino porque cambia el número de una carta.
- **La cara de Imo** depende de cuántos dados empujó: confiada si cree que suman 10, 20 o 33 o más (con 1, 2 o 3
  dados); preocupada si suman 3, 12 o 23 o menos. Salió de medir lo que suele sumar: más o menos 1 de cada 4 veces
  cada cara. Antes era un solo número y con 3 dados siempre ponía cara de confiada.
- **El botón de lanzar dice cuánto suman los dados elegidos y qué jugada arman**, para no hacer cuentas de cabeza con
  números hasta 13 y para descubrir las jugadas tocando. Si hay un espejo o un trébol, pone «?».
- **La hoja de reglas tiene dos páginas** (cómo se juega, con la baraja y las jugadas; y los dados especiales): en una
  sola ya no cabía.
- **La guía del primer minuto** ahora cuenta, en el tercer choque, que tres del mismo palo son color y tres seguidos
  escalera; y en el cuarto, que descartar sirve para buscarlos.

Decisiones mías al armar la cinta (siguen igual): la cinta va sobre el botón de lanzar (abajo, el premio de este
choque; arriba, pequeños, los dos que vienen) y al empezar cada choque el premio aparece grande en medio de la mesa y
vuela a su sitio; en pantallas menos anchas la cinta se queda en las fichas, sin nombre, para no tapar los dados de
Imo; los dados que Imo empuja salen de su bandeja y se ponen en fila, más grandes, con «?» arriba y su marca en la cara
que mira al jugador; en la primera partida, con la guía, los tres primeros premios son golpe, golpe doble y ladrón; si
alguien gana el premio ladrón llevando además el dado ladrón, roba un solo dado; Imo descarta al empezar el choque,
antes de elegir, y nunca descarta menos de 2 dados.

Otras decisiones mías que Edgar puede cambiar: la calavera, la estrella, el trébol y el escudo valen 0 en la suma; el
escudo se guarda hasta que llega un golpe; la marca «−1» cae en un dado que muestre un número y cambia de dado en cada
choque; un dado marcado no baja de 0; el espejo de Imo lo estima en 8 al elegir (no sabe lo que vas a lanzar).
**Aceptadas por Edgar el 23/12:** la calavera se suma al golpe (con el golpe doble puede quitar hasta 3); se ve cuántos
dados empuja la rival antes de elegir; para descartar se pueden elegir hasta los 5 dados, pero al choque van 3.

**Cómo juega Imo (nivel 3):** casi siempre lanza sus dos mejores dados y un tercero si suma 6 o más; 1 de cada 5
veces va con todo; pocas veces suelta su peor dado (o un escudo) y guarda los buenos. Con un golpe doble en juego va
con todo casi la mitad de las veces; si el golpe doble es el premio que viene, suelta y guarda 1 de cada 3. Cuenta sus
jugadas: si tiene un color o una escalera, los ve. Los números están en `web/js/rival.js` (`juega` y `pista`), para que
cada rival tenga los suyos.

**Lo medido con estas reglas** (23/12/2026, por la noche): el robot jugó 42 partidas y 196 choques con los dados de póker, sin
fallos (28 partidas y 136 choques, con la versión final; 14 eligiendo sus 3 dados en la pantalla cada vez). Juega al
azar y perdió las 42: contra esta Imo, sin pensar no se gana. Vio 72 pares, 16 escaleras, 5 colores, 4 tríos y 1
escalera de color, 25 comodines y 51 reyes. A velocidad normal, «pensando» 3 segundos por jugada, dos partidas duraron
1 min 3 s y 1 min 35 s. Lo que el robot casi no llegó a ver, porque casi nunca gana un choque con esos dados: el
fuego quemando un escudo (0 veces), el dulce curando (1) y el trébol relanzando (1); esas reglas no cambiaron con la
baraja, salvo que el trébol ahora relanza los dados con 4 o menos (revisado en `comprobar-reglas.mjs`). Después, con
los dos repartos de la baraja en el código, jugó 8 partidas más con el A (35 choques) y 22 con el B (112 choques, 3 de
ellas en la página armada para la vista previa del B), también sin fallos. Revisa, con su propia calculadora y su propia
copia de la baraja escrita carta por carta: la oferta de 5 dados especiales, que el saco sean los 9 de la baraja y los
3 elegidos, el palo de cada dado lanzado, los reyes, el comodín, la jugada y el total, el premio de la cinta, el golpe,
el robo, el escudo y los descartes de Imo, y que de sus dados empujados se vea el tipo correcto. Las reglas:
322.648 cuentas cuadran en cada reparto (`comprobar-reglas.mjs`, y con `BARAJA=B` delante para el B: la baraja completa,
todas las combinaciones de 1, 2 y 3 cartas, los dados sin palo, los reyes, el comodín, el espejo, el trébol y la marca
«−1»). Los tiros: 8.340 tiros de todos los
dados, incluidos los 9 de la baraja, cayeron en lo decidido, sin ningún cuadro hundido en la mesa
(`comprobar-tiros.js`). En un teléfono en vertical (girado) y en una pantalla menos ancha (667 × 375) la mano, la cinta
y el botón se ven completos. **No medido:** los cuadros por segundo en un teléfono de verdad, y la dificultad con una
persona jugando (lo de arriba son robots).

**Los números de antes de la baraja** (dados del 1 al 6, par +1 y trío +3; el robot jugó 27 partidas y 149 choques
con la cinta y 39.367 cuentas cuadraban) están en la historia de este archivo y en la página de propuestas.

## Que cada choque sea una decisión: lo medido y la propuesta «La cinta» (23/12/2026: Edgar la eligió)

**Estos números son de antes de la baraja** (dados del 1 al 6, par +1 y trío +3): son los que Edgar vio al elegir la
cinta. El laboratorio ya va en la escala de las cartas, así que hoy da otros (los de ahora están en la sección de
arriba).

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

Los dos repartos de la baraja: la página abre con el que diga `web/js/baraja.js` (aquí, el A; la página de vista previa
de la opción B lleva ese archivo con una 'B'); `?baraja=b` abre el B. En las herramientas sin pantalla, `BARAJA=B` delante:
`BARAJA=B node herramientas/comprobar-reglas.mjs`. El robot le pregunta al juego qué reparto está puesto. Los dados de
cartas se llaman distinto en cada uno: `impar1`…`impar4` y `par1`…`par4` en el A; `picasImpar`, `picasPar`,
`corazonesImpar`… en el B.

Direcciones útiles: el juego abre en la mesa de la rival (Imo: sala de juegos); `#ramen`, `#cafe`, `#arcade` o
`#prueba` al final eligen otra; `?calidad=0`, `1` o `2` fija
la calidad (2 es el modo liviano). Para sacar capturas de una jugada concreta están `?mano=`, `?rival=`,
`?caras=`, `?re=`, `?descarte=`, `?lag=`, `?imo=`, `?dados=` (mis 3 dados, sin pasar por la pantalla de elegir),
`?oferta=` y `?cinta=` (explicados al principio de `web/js/main.js`).

Comprobaciones:

```bash
node herramientas/comprobar-reglas.mjs                 # todas las combinaciones de dados contra otra calculadora
node herramientas/comprobar-tiros.js <url>             # miles de tiros de todos los dados: caen en lo decidido y no se hunden
node herramientas/jugar-solo.js "<url>?vel=4" 10       # un robot juega 10 partidas y revisa cada jugada
node herramientas/jugar-solo.js "<url>" 3 3000         # a velocidad normal y «pensando» 3 s: lo que dura una partida
node herramientas/capturas-informe.js <url> <carpeta> poker   # las capturas de los dados de póker (los otros grupos son de antes de la baraja)
node herramientas/hacer-plantillas.js <url> guia-personaje   # rehace la plantilla, el maniquí y las medidas
node herramientas/mesas-limpias.js <url> guia-personaje      # la mesa limpia de cada jefe (Miso, Dango e Imo), a pantalla completa
node herramientas/hacer-encargo.js                           # pasa la hoja de encargo de los jefes a PDF
node herramientas/laboratorio-de-reglas.mjs 400 10 hoy,repartoBono,choque,farol   # robots que comparan juegos de reglas, sin dibujar nada
node herramientas/laboratorio-de-decisiones.mjs juego 400 14 3 elige                    # cuánto pesa decidir bien con lo que hay en el juego, eligiendo 3 dados al azar (añadir «tabla» para ver cómo juega el que piensa)
node herramientas/laboratorio-de-decisiones.mjs juego 1000 14 3 elige corto jugadas     # rápido: solo el automático y los consejos, cada cuánto sale cada jugada y lo que suele sumar Imo
node herramientas/laboratorio-de-decisiones.mjs juego 1000 14 3 elige corto sacoImo=picante+doble escudoImo=2   # probar otro saco y otras ventajas para Imo
node herramientas/laboratorio-de-decisiones.mjs hoy,cintaFinal,olla 800 16 3 sencillo   # las ideas de antes (golpe fuerte, la olla…), ahora con los dados de póker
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
- **Que Edgar pruebe los dados de póker** y decida: cuál de los dos repartos de la baraja es más divertido (A o B; al
  elegir, quitar el otro de `reglas.js`, la etiqueta de la pantalla de elegir y la segunda página de vista previa), si
  la mano se amplía (propuso hasta 7 dados), si los puntos de las jugadas le gustan, y la dificultad.
- Que el laboratorio sepa descartar para buscar un color o una escalera, y volver a medir qué dados conviene elegir.
- «Dónde se te fue» (al terminar, los choques que más costaron): Edgar no la eligió por ahora. «La olla»: para otra rival.
- Rehacer entero el informe (`informe/`) con capturas de las reglas nuevas: hoy trae un apartado con los dados de póker y otro con la cinta; las demás capturas son de antes (y los grupos viejos de `capturas-informe.js` todavía piden el dado normal).
- La tienda (comprar dados con puntos, con un precio según lo que ayuda cada dado) y los premios. Elegir 3 dados entre
  5 antes de la partida es su primer paso.
- Dar a cada rival su saco y su forma de jugar (los números de Imo ya están aparte, en `rival.js`). Un nivel más fácil para quien empieza.
- Pasar las reglas nuevas a la versión de Godot, si se decide seguir con Godot.
- Que el servidor del local decida los tiros y guarde las partidas.
- La animación de los jefes: Edgar quiere que sus movimientos parezcan técnica de anime, con la referencia de «Drunken Goddess Reflux» solo para la manera de moverse (23/12/2026). El encargo para el diseñador ya está (`guia-personaje/encargo-jefes.pdf`); falta que llegue el arte y ponerlo en el juego. Con nombres y efectos propios, sin copiar personajes ni poses de nadie.
- Las mesas de Miso y Dango ya existen; faltan sus sacos, su habilidad y sus frases (hoy la única rival armada es Imo). Shibu también es jefe (novena encuesta) y está en el encargo: falta que Edgar diga en qué mesa juega.
