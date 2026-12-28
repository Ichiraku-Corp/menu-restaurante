# Mesa de dados 3D · prueba técnica

Juego de dados para los clientes de Ichiraku: se juega en el teléfono, **solo en horizontal**, en una mesa
cara a cara contra una rival que hace caras y habla. Esta carpeta es la **prueba técnica**: no está
conectada a la carta, a la caja, a la base ni a los puntos reales.

## Qué hay aquí

| Carpeta | Qué es |
| --- | --- |
| `web/` | **El juego completo**, hecho directo para el navegador (three.js recortado): menú de inicio, una partida de 9 rondas de «El duelo» con dados de 20 caras (Imo tiene vida y un cuadro de 5 casillas con sus dados; 5 jugadas de hasta 5 dados, de una mano de 7 y un saco de 20 que se gasta; 3 vueltas por ronda para lanzar otra vez los dados de la mano; una jefa cada 3 rondas) con el premio de los tres (el ángel, el tío Johnny y el diablo) y la tienda entre ronda y ronda, fichas, objetos en pixel, logros y colección, la Imo nueva (lienzo de pantalla completa), música de fondo, efectos de sonido propios, pausa, pantalla completa y partida guardada. Pesa poco y abre rápido. |
| `godot/` | La primera mesa de prueba hecha en Godot 4.6 (renderizador Compatibility, export web de un solo hilo), para comparar peso y fluidez. **No tiene las reglas nuevas.** |
| `herramientas/` | Servidor local, el robot que juega solo (partidas enteras: rondas, premio, tienda, salir y continuar), el repaso de las reglas con otra calculadora, el laboratorio del duelo (robots sin pantalla que miden la dificultad), las capturas y los pasos para rehacer texturas, plantillas, el arte de una rival (`preparar-arte.py`) y el icono. |
| `guia-personaje/` | La plantilla de pantalla completa para dibujar a cada jefe (rival) a la medida de la mesa, con un maniquí de medidas, la mesa limpia de Miso, Dango e Imo y la hoja de encargo para el diseñador, `encargo-jefes.pdf` (ver su `LEEME.md`). |
| `informe/` | La página de resumen para Edgar. |
| `propuestas/` | La página de propuestas para Edgar. Arriba, la del 23/12 por la tarde: «La cinta», para que cada choque sea una decisión (Edgar la eligió y ya está en `web/`). Al final, guardadas, las tres propuestas de reglas de la mañana (eligió «Choque a la vez»). |

## Ya decidido por Edgar (encuesta del 23/12/2026)

- **Versión liviana** (`web/`): con esa se sigue. La de Godot queda solo como referencia de la comparación.
- **Cada rival con su mesa:** Miso en la barra de ramen, Dango en el café dulce e Imo en la sala de juegos.
- **Pantalla aprobada:** Imo de la cintura para arriba, mano de 5 dados abajo, la mano de Imo frente a ella
  y corazones de vida.
- **Duración de la partida:** se deja como está por ahora (12 dados el jugador y 10 Imo) hasta que la pruebe.
- **Descartes:** 4 por partida; los dados descartados se lanzan otra vez en la mano. *(Cambió el 23/12 por la noche:
  ahora eso se llama «girar», y «descartar» es cambiar los dados por otros del saco; 2 y 2. Ver al final de esta lista.)*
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
- **Edgar eligió el mazo B** (23/12, por la noche): «me gusta el mazo B, por ahora». Y: «jugaremos en el modo de
  práctica» (esta prueba, sin puntos ni premios, es el modo de práctica: lo confirmó en la undécima encuesta).
- **Corrección de Edgar a la baraja:** «si es un d6 con números de póker, la J, Q y K deberían de estar, y todas con el
  valor de 10, y la A con valor de 11». Preguntó cuántos dados de 6 caras hacen falta para la baraja entera: 9 justos
  (54 caras para 52 cartas); con las caras de habilidad que pidió, 12.
- **Girar y descartar** (Edgar): «debajo de descartar, debe ir girar dados; descartar es sacar los dados del juego y
  cambiarlos por nuevos; cada inicio de turno te llena tu bolsa de dados».
- **Caras de habilidad en cada dado** (Edgar): «deja 2 espacios o 1 espacio en cada dado para que tenga una cara de
  escudo, trébol o de otra habilidad, y distribúyelas equitativamente en el deck».
- **Décima encuesta del 23/12:** **5 habilidades, 4 de cada una** (escudo, trébol, estrella, calavera y comodín: una de
  cada una en cada palo); **2 descartes y 2 giros** por partida; y **«se llena el saco»** en cada turno (lo usado y lo
  descartado vuelve al saco; a la mano siguen llegando 2 dados).
- **Poco texto** (Edgar, después de la décima encuesta): «evita la cantidad excesiva de texto en el juego que cubren la
  pantalla, el juego debe entenderse por sí solo. Los dados visualmente hacen las cosas: si es suma, se suman entre
  ellos; si es rolear, se voltea y cambia el resultado. Todo debe ser más visual que texto».
- **Undécima encuesta (24/12, de madrugada), con el mazo de 12 dados ya armado:**
  - Las pantallas nuevas: **«la pruebo y te digo»**. No están aprobadas todavía.
  - El globo con lo que dice Imo: **«dejarlo así»** (es su personaje y sus frases son cortas).
  - «Modo de práctica»: **«sí, es esta prueba»**: partidas contra Imo que no dan ni quitan nada.
  - La página de vista previa de la opción A: **«borrarla»**. Ya está borrada; queda una sola página del juego, «Mesa de
    dados 3D · Mazo B (12 dados)».

- **Empezar desde cero, con tienda y 10 rondas** (Edgar, 24/12, después de probar el mazo de 12 dados): «me gusta. pero es
  mejor empezar desde 0 con dados normales, con espacios para agregar en esos huecos donde actualmente están las
  habilidades, los poderes, en una tienda cada ronda de 3 de vida. hazlo así para 10 rondas, en donde escala la
  dificultad. […] en la tienda se compran los escudos y todo lo demás, además de mejores dados, o duplicadores de dados.
  si tienes más ideas de qué otros cambios podemos ofrecer en tienda, dámelos».
- **La primera prueba del arte de los jefes** (Edgar, 24/12): envió `ICH_JEFES_Imo_para_el_juego_v1.zip`, hecho con la
  plantilla de `guia-personaje/`: Imo en el lienzo de 1920 × 1080 px con 8 dibujos quietos (base, ojos cerrados, feliz,
  apenada, pensando, victoria, y lanzando y derrotada en dos capas, detrás y encima de la mesa) y una espera animada
  (WebP de 192 cuadros, 8 s).
- **Un juego completo** (Edgar, 24/12): «esta es la primera prueba, úsala y crea un juego completo con dificultad y
  economía y su propio menú de inicio y opción a pantalla completa, envíame esa versión al WhatsApp cuando acabes.
  agrega esta música de fondo y asegúrate que todo el juego tenga efectos de sonido». La música es `Avila_night_2.mp3`
  (3 min 17 s).
- **El reto** (Edgar, 24/12, por la noche): quitó la cinta y las vidas; Imo juega primero y hay 5 jugadas de hasta 5
  dados para alcanzarla, con objetos en pixel. Encuesta 13: si se acaban las jugadas se acaba la partida; el «dado de
  la suerte» lleva el dibujo del Dado d20; el Calculabot se queda en ×3 y caro. Las pantallas: «la pruebo y te digo».
- **Elegir a cuál combinación atacar, con combos y dados de regalo** (Edgar, 24/12, después de probar el reto). Encuesta
  14: se gana destruyéndolas todas; la siguiente es la de al lado; si no alcanza, no pasa nada; el dado de Imo refuerza
  una combinación marcada.
- **Dados que suben de nivel, dados negativos, escudos que los paran y mano de 8** (Edgar, 25/12). Encuesta 15: se
  empieza con 12 dados de 4 caras; mano de 8 desde el principio; dados negativos que bloquean un dado, lo bajan al
  mínimo o lo sacan de la mano (además del que resta); el escudo que para uno se gasta.
- **El duelo** (Edgar, 26/12): un juego nuevo sobre la misma mesa: Imo con vida, su cuadro de 5 casillas, un saco de 20
  dados que se gasta, 5 jugadas y 3 descartes, el premio de los tres (el ángel, el diablo y el tío Johnny), fichas,
  una tienda nueva y una jefa cada 3 rondas. Encuesta 16: 9 rondas con jefa cada 3; una casilla por jugada; lo lanzado
  no vuelve hasta la otra ronda; las tres elecciones, antes de cada ronda. Ver «Antes: el duelo con dados de 6 caras»,
  más abajo.
- **El duelo con dados de 20 caras** (Edgar, 28/12, después de probar «El duelo»): todos los dados pasan a ser de 20
  caras, con las 13 cartas del póker y caras vacías para las habilidades; ya no hay descartes, solo dar la vuelta y
  jugar; y la escala se ajusta para que sea retador. Dio libertad para ajustar lo demás. Encuesta 17: las pantallas, «la
  pruebo y te digo»; cada habilidad ocupa 3 caras vacías; la dificultad, como está; y la versión de dados de 6 caras,
  en otra página para comparar. Ver la sección siguiente.

## El duelo con dados de 20 caras: 13 cartas, 7 caras vacías y «Dar la vuelta» (28/12/2026)

Edgar probó «El duelo» y pidió otra versión del mismo juego. Su mensaje, entero:

> «Probemos el mismo juego, pero con dados D20. Todas las caras del póker en el dado. Después de la J, Q, K, A serán
> espacios vacíos para meterle las habilidades. Solo el tope de 20 está en el dado. Ya no hay descarte de dados, solo
> dar la vuelta y jugar. Ajusta la escala para que sea retador. Tienes libertad para ajustar este juego según los
> parámetros que te entregué antes, para que sea un buen juego.»

Lo demás de «El duelo» sigue igual: Imo con vida, su cuadro de 5 casillas, las 5 jugadas, el saco de 20 dados que se
gasta, el premio de los tres, la tienda, las fichas, los objetos y la jefa cada 3 rondas. **La versión anterior, con
dados de 6 caras, quedó guardada en el commit `5ce8515`**, por si Edgar quiere volver a ella o comparar; su explicación
está en la sección siguiente.

### Lo que respondió Edgar (encuesta 17, 28/12/2026)

- **Las pantallas:** «la pruebo y te digo». Siguen sin aprobar.
- **Las habilidades:** 3 caras vacías cada una, como está.
- **La dificultad:** como está, hasta que la pruebe.
- **Comparar:** sí. La versión de dados de 6 caras está en su propia página privada de vista previa («Duelo de Dados ·
  dados de 6 caras (versión anterior)»). Son los archivos de `5ce8515`, con la música y la ilustración del tío Johnny,
  y con dos cambios para que no se pise con la versión nueva si comparten navegador: la partida se guarda como
  `dados-partida-d6` y la colección como `dados-coleccion-d6`. Esos dos cambios no están en el repositorio.

### Lo que cambió

1. **Todos los dados son de 20 caras.** Cada dado trae las **13 cartas de su palo** (2 al 10, J, Q, K y A) y **7 caras
   vacías**. Una cara vacía no vale nada. El saco sigue siendo de 20 dados, 5 de cada palo, y la mano, de 7.
2. **Las habilidades van en las caras vacías.** Cada habilidad ocupa **3 caras vacías** del dado que se elija, así que
   en un dado caben **2** (y le queda 1 cara vacía). Ya no reemplazan ninguna carta.
3. **«Dar la vuelta» en lugar de descartar** (3 por ronda): los dados que elija de mi mano se lanzan otra vez ahí
   mismo y cambia lo que muestran. Gasta 1 vuelta, sean 1 o 7 dados. Si toco el botón sin elegir nada, **elige él solo
   todas las caras vacías** de mi mano; otro toque les da la vuelta. Cuando hay caras vacías y me quedan vueltas, el
   botón late.
4. **Ya no se combinan dados** ni hay dados de otros tamaños: el de 20 es el único.
5. **Los dados de Imo también son de 20 caras** y muestran una carta. En las primeras rondas, cartas bajas (2 al 5); en
   las últimas, altas (del 7 a la A). Su escudo, su dado dorado y sus dados negativos siguen en cubo, con su símbolo
   grande, para reconocerlos de un vistazo.
6. **Los 8 dados especiales** pasaron a 20 caras (ver la tabla). No tienen palo, salvo el neón, que vale para
   cualquiera.
7. **Lo que daba descartes ahora da vueltas** (la ficha azul, «Ensayo y error», el dado dulce y la mejora de la
   tienda). **La ficha rosa y la Señorita mochi** cambiaron: un dado de mi mano queda mostrando **su cara más alta**
   (la A; en el dado electro, el rayo). **El trébol** relanza mis caras vacías lanzadas. **El «Dado de pan»**: mis
   caras vacías valen 5.
8. **El ángel** ya no «sube de nivel» un dado: le pone una habilidad (o da 3 de oro si a ninguno le cabe otra).
   **El diablo**, si ya no me caben objetos, da 6 de oro.
9. **La última jugada se nota** (era lo que faltaba de la lista de ideas del 26/12: que se note la tensión cuando
   quedan pocas jugadas). Cuando me queda una sola jugada y a Imo le queda vida, la música aprieta, el latido va más
   rápido, mi última jugada late en rojo e Imo lo dice. **No hay ningún reloj**: se puede pensar el tiempo que haga
   falta.
10. **Los dados de la mano van inclinados hacia el jugador.** En un dado de 20 caras, las caras de alrededor se ven
    casi tan bien como la de arriba; inclinado, la cara que cuenta queda de frente. Encima de cada dado sigue su
    etiqueta con lo que muestra (una cara vacía enseña un aro de trazos y, pequeño, el palo del dado).

### Cómo se juega ahora

1. **Imo tiene vida.** Gano la ronda si la dejo sin vida en mis **5 jugadas**.
2. **Su cuadro:** 5 casillas, una por cada jugada mía, a la vista desde el principio. En cada una, hasta 2 dados (a la
   jefa, 4) o ninguno. Una casilla puede traer además un **escudo** (en esa jugada solo le llega la mitad del daño), un
   **dado dorado** (si le hago daño en esa jugada, gano el oro que muestra) o, desde la ronda 5, un **dado negativo**
   (salta sobre mi mano: el candado cierra un dado por esa jugada, la flecha baja mi dado más alto a su carta más baja
   y la equis saca un dado de mi mano; un escudo en mi mano lo para, y se gasta).
3. **Mi mano:** 7 dados de mi saco de 20. Cada uno ya muestra lo que le tocó: una carta, una cara vacía o una
   habilidad.
4. **Dar la vuelta** (3 por ronda) a los dados que no me sirven.
5. **Mi jugada:** elijo de 1 a 5 dados y los lanzo: caen con lo que mostraban. Se suman (J, Q y K valen 10; la A, 11; la
   cara vacía, 0) y, si arman un combo de póker, ese combo se multiplica (par, doble par, color y escalera ×2; trío,
   full, póker y escalera de color ×3). Eso es mi **fuerza**. Antes de lanzar, el botón dice el combo y la fuerza, y la
   barra de vida marca lo que le voy a quitar.
6. **El choque:** mi fuerza menos la **defensa** de la casilla es el **daño**.
7. **Lo lanzado no vuelve** hasta la otra ronda. Mi mano se llena otra vez desde el saco. Si me quedo sin dados en la
   mano y en el saco, pierdo.
8. **Si la venzo**, cobro oro (4 por la ronda, 8 si era la jefa, y 1 por cada jugada que sobra), elijo mi premio y paso
   por la tienda. **Si se acaban las jugadas o los dados**, se acaba la partida, y la pantalla dice por qué y da un
   consejo (por ejemplo, si sobraron vueltas: que se les dé la vuelta a las caras vacías antes de lanzar).
9. **Cada 3 rondas, la jefa:** el doble de dados por casilla y más vida. La de la ronda 6 lleva el «Pase de arcade»
   (sus combos valen el doble) y la de la ronda 9, la «Segunda oportunidad» (al quedarse sin vida, revive con el 30 %).

### Las habilidades, los dados, las fichas y los objetos

**Habilidades** (cada una ocupa 3 caras vacías de un dado: sale 3 de cada 20 tiros; caben 2 por dado):

| Habilidad | Lo que hace | Precio |
| --- | --- | --- |
| Escudo | Lanzado, rompe el escudo de la rival. En mi mano, para un dado negativo | 1 |
| Trébol | Mis caras vacías lanzadas se lanzan otra vez | 1 |
| Calavera | Rompe el dado más alto de la casilla (o su escudo) | 1 |
| Comodín | Copia mi dado más alto | 2 |
| Estrella | Mi jugada vale el doble | 3 |

**Dados especiales** (8; de 20 caras; van al saco):

| Dado | Sus caras | Lo que hace | Precio |
| --- | --- | --- | --- |
| Dorado | 13 cartas y 7 vacías | +1 de oro cada vez que lo lanzo | 3 |
| Neón | 13 cartas y 7 vacías | Para el color, cuenta como del palo que más convenga | 3 |
| Electro | 13 cartas, 3 rayos y 4 vacías | El rayo vale 20 | 3 |
| Dulce | 13 cartas y 7 vacías | Al lanzarlo gano 1 vuelta | 3 |
| Espejo | 20 espejos | Vale lo que el dado más alto que le quede a la rival en su cuadro | 4 |
| Ladrón | 13 cartas y 7 vacías | Roba el dado más bajo de la casilla: se le resta a ella y se me suma a mí | 3 |
| Picante | 13 cartas, y otra vez del 8 a la A | No tiene caras vacías | 4 |
| Doble | 13 cartas y 7 vacías | La carta que saca vale el doble | 4 |

**Fichas** (caben 3; pasan de una ronda a otra; cada una se gasta al usarla, antes de lanzar):

| Ficha | Lo que hace | Precio |
| --- | --- | --- |
| Roja | Esta jugada vale el doble | 3 |
| Azul | +1 vuelta | 1 |
| Verde | Mis dados usados vuelven al saco | 2 |
| Negra | Rompe el dado más alto de la casilla (o su escudo) | 2 |
| Dorada | +1 jugada en esta ronda | 3 |
| Rosa | Un dado de mi mano muestra su cara más alta | 2 |

**Objetos** (24; caben 5; los dibujos en pixel de la tienda del local):

| Camino | Objetos (precio) |
| --- | --- |
| Iguales | Par: mis pares ×3 (3) · Trío: mis tríos y pókers ×4 (3) |
| Color y escalera | Familia: mis colores ×3 (4) · Número 3: mis escaleras ×3 (3) · El sol: corazones y diamantes +2 (4) · La luna: picas y tréboles +2 (4) |
| Un solo golpe | Calculabot: mi primer dado ×3 (8) · Despertador: mi primera jugada de la ronda ×2 (6) · Tarro de galletas: mi primera jugada, 25 más (3) · Número 2: las jugadas de 1 o 2 dados ×2 (5) · Guantelete de maid: si es mi único objeto, mis jugadas ×1,5 (5) |
| Oro | Dado de la suerte: +1 de oro por cada dado de tréboles que lance (5) · Jarra de propinas: +2 al ganar la ronda (4) · Gallina dorada: al ganar la ronda, +1 por cada 5 de oro guardados, hasta 3 (4) · Membresía: todo cuesta 1 menos (4) |
| Contra su cuadro | Extintor: su primera casilla queda vacía (3) · Guantes mágicos: su escudo no me quita daño (3) |
| Utilidad | Reloj de arena: +1 jugada por ronda (4) · Ensayo y error: +1 vuelta por ronda (3) · Bolso de otra dimensión: +1 dado en la mano (5) · Señorita mochi: una vez por ronda, un dado de mi mano muestra su cara más alta (4) · Libro de magia: una ficha al azar al empezar cada ronda (5) · Dado de pan: mis caras vacías valen 5 (3) · El rey de los juegos: J, Q y K valen 15 (4) |

**En la tienda** también se venden: un dado de póker de cualquier palo (3), el tinte (pinta un dado de otro palo, 1),
la tijera (saca un dado del saco, 1) y «+1 vuelta en cada ronda» (3, hasta 5 vueltas). El mostrador sigue igual: dos
objetos, dos fichas y tres dados o mejoras; cambiar las ofertas cuesta 1 de oro.

### El premio de los tres

| Quién | Pide | Da |
| --- | --- | --- |
| El ángel | 1 dado | Pone una habilidad en un dado mío (si a ninguno le cabe otra, 3 de oro) |
| El tío Johnny | 2 dados | Un trato: dos fichas y 2 de oro, o un dado especial y una ficha |
| El diablo | 3 dados | Un objeto (si ya no me caben, 6 de oro) |

El saco nunca baja de 12 dados.

### Lo que pone Imo en cada ronda (`NIVELES` en `web/js/rival.js`)

| Ronda | Vida | Sus cartas | Casillas con dados | Dados por casilla | Defensa de todo el cuadro | Escudos | Dorados | Negativos | Objeto |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 100 | 2 al 5 | 3 | 1 | 9 a 12 | 0 | 0 | 0 | |
| 2 | 140 | 2 al 7 | 4 | 1 o 2 | 22 a 32 | 0 | 1 | 0 | |
| **3 · jefa** | 165 | 2 al 6 | 5 | 2 a 4 | 73 a 104 | 1 | 1 | 0 | |
| 4 | 210 | 3 al 9 | 4 | 1 o 2 | 27 a 39 | 1 | 1 | 0 | |
| 5 | 245 | 4 al 10 | 5 | 1 o 2 | 35 a 48 | 1 | 1 | 1 | |
| **6 · jefa** | 280 | 4 al 10 | 5 | 2 a 4 | 125 a 190 | 2 | 1 | 1 | Pase de arcade |
| 7 | 300 | 6 a la Q | 4 | 2 | 51 a 67 | 1 | 1 | 1 | |
| 8 | 325 | 8 a la A | 5 | 2 | 56 a 66 | 2 | 1 | 1 | |
| **9 · jefa** | 330 | 7 a la K | 5 | 2 o 3 | 110 a 150 | 1 | 1 | 2 | Segunda oportunidad |

(En una casilla caben 2 dados, y 4 a la jefa, contando el escudo, el dorado y el negativo.)

### Lo que decidí yo (Edgar puede cambiarlo)

- **Cada habilidad ocupa 3 de las 7 caras vacías.** Si ocupara una sola, saldría 1 de cada 20 tiros y casi no se
  vería. Con 3 sale más o menos igual de seguido que antes (cuando era 1 cara de un dado de 6). La otra manera posible:
  que ocupe 1 cara, cueste menos y quepan 7 por dado. *(Encuesta 17: Edgar eligió dejarlo en 3.)*
- **3 vueltas por ronda**, como los 3 descartes de antes. Con cada vuelta se pueden voltear todos los dados que se
  quiera.
- **Las caras vacías cuentan como dados:** si las lanzo, se gastan igual. Sirven para «quemar» una casilla con escudo
  sin gastar cartas.
- **Quité «Combinar»** y el logro del dado de 20. El logro nuevo es «Dado cargado» (2 habilidades en un mismo dado).
- **La escala nueva:** con dados de 20 una jugada normal vale unos 50 puntos (con los de 6 valía unos 30), así que
  subí la vida de Imo (de 60–200 a 100–330) y su defensa. La jefa final lleva un solo escudo (antes, dos) para que su
  vida pueda ser la más alta de la partida.
- **Precios:** el dado de póker cuesta 3; el picante y el doble, 4; la ficha rosa, 2; la ficha dorada, 3 (antes 4); la
  calavera, 1 (antes 2); el Trío y el Número 3, 3 (antes 4); el Reloj de arena, 4 (antes 5). El Tarro de galletas da
  25 (antes 15).
- **Las partidas guardadas y el récord de la versión anterior no sirven** con estas reglas: el juego los ignora.
- **La cuenta regresiva no existe:** la tensión de la última jugada es música, latido y color, sin límite de tiempo.

### Qué tan difícil queda (`node herramientas/laboratorio-del-duelo.mjs`)

Robots sin pantalla que juegan con las reglas de verdad. Los porcentajes pueden variar unos 4 o 5 puntos.

**La primera ronda** (`primera n=500`). La idea de Edgar: «bien planificado, en un inicio se pueda ganar con una sola mano
o 2».

| Cómo juega | Con 1 jugada | Con 2 | Con 3 | Con 4 o 5 | La pierde |
| --- | --- | --- | --- | --- | --- |
| Piensa (da la vuelta y planea) | 5 % | 81 % | 12 % | 1 % | 0 % |
| Casual que da la vuelta a sus caras vacías | 6 % | 78 % | 15 % | 1 % | 0 % |
| Casual que nunca da la vuelta | 2 % | 19 % | 16 % | 10 % | 54 % |

Una jugada del que piensa vale 52 de media (la mitad de las veces, entre 38 y 66). **Quien no da la vuelta pierde la
primera ronda la mitad de las veces**: su mano se llena de caras vacías. Por eso lo primero que dice Imo es que se les
dé la vuelta, el botón late cuando hay caras vacías y, al perder con vueltas sin usar, el consejo lo recuerda.

**La partida entera** (`partidas n=400`):

| Cómo juega | Gana las 9 rondas | Llega a la ronda | Gana cada ronda, de la 1 a la 9 (%) |
| --- | --- | --- | --- |
| Piensa: da la vuelta, planea y compra | 18 % | 6,2 | 100 · 94 · 83 · 93 · 84 · 73 · 92 · 84 · 54 |
| Piensa, pero solo da la vuelta a las caras vacías | 8 % | 5,4 | 100 · 94 · 72 · 88 · 80 · 64 · 82 · 70 · 45 |
| Piensa, pero nunca da la vuelta | 0 % | 1,9 | 55 · 37 · 39 · … |
| Piensa, siempre con el diablo | 17 % | 6,1 | 100 · 93 · 81 · 94 · 84 · 68 · 93 · 85 · 54 |
| Piensa, siempre con el ángel | 15 % | 5,8 | 100 · 94 · 77 · 91 · 82 · 64 · 86 · 84 · 58 |
| Piensa, siempre con Johnny | 28 % | 7,2 | 100 · 97 · 94 · 97 · 93 · 72 · 91 · 90 · 59 |
| Piensa, pasa de los tres | 18 % | 6,0 | 100 · 93 · 78 · 93 · 91 · 64 · 91 · 92 · 55 |
| Piensa, sin objetos | 0 % | 4,5 | 100 · 93 · 74 · 80 · 50 · 24 · 42 · 27 · 0 |
| Compra al azar, juega bien | 5 % | 5,7 | 99 · 96 · 87 · 90 · 75 · 54 · 71 · 68 · 36 |
| No compra nada ni elige premio | 0 % | 3,1 | 100 · 84 · 31 · 19 · 0 |
| Casual que da la vuelta a sus caras vacías | 2 % | 4,7 | 100 · 95 · 67 · 82 · 70 · 32 · 72 · 68 · 30 |
| Casual que nunca da la vuelta | 0 % | 1,6 | 46 · 22 · 15 · … |

Lo que se ve:

- **Jugando con cabeza se gana más o menos 1 de cada 5 partidas** (con la versión anterior era 1 de cada 4 o 5). Las
  tres jefas son los muros: 83, 73 y 54 % para quien piensa; la ronda que sigue a cada una es más suave (93 y 92 %).
- **Dar la vuelta decide.** Darles la vuelta solo a las caras vacías ya permite jugar; pensar a qué más dársela (para
  buscar el color o el par) dobla las partidas ganadas (de 8 a 18 %).
- **Los objetos deciden**: sin objetos no se gana nunca, y comprar al azar gana 1 de cada 20.
- **El tío Johnny rinde más** (28 %) que ir siempre con el ángel (15 %) o con el diablo (17 %), y que pasar (18 %): sus
  fichas valen mucho y pide menos dados que el diablo. No lo toqué: lo que ofrece cada uno cambia en cada ronda y la
  decisión es del jugador. Si Edgar lo quiere más parejo, lo más fácil es quitarle a Johnny sus 2 de oro.

**Ronda por ronda** (`rondas n=500`, el que piensa):

| Ronda | Vida | La gana | Con cuántas jugadas | Su mejor jugada | Vueltas que usa | Habilidades que lleva | Se queda sin dados |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 100 | 100 % | 2,0 | 71 | 1,6 | 0 | 0 % |
| 2 | 140 | 94 % | 2,2 | 101 | 1,9 | 1 | 2 % |
| 3 · jefa | 165 | 81 % | 2,4 | 129 | 2,2 | 3 | 10 % |
| 4 | 210 | 93 % | 2,4 | 163 | 2,0 | 5 | 5 % |
| 5 | 245 | 85 % | 2,3 | 188 | 2,1 | 7 | 13 % |
| 6 · jefa | 280 | 73 % | 3,0 | 218 | 2,7 | 9 | 15 % |
| 7 | 300 | 91 % | 2,4 | 241 | 2,0 | 12 | 7 % |
| 8 | 325 | 84 % | 2,9 | 240 | 2,1 | 15 | 13 % |
| 9 · jefa | 330 | 55 % | 3,8 | 274 | 2,6 | 17 | 35 % |

Las rondas se ganan con 2 o 3 jugadas (la jefa final, con casi 4): el saco de 20 dados da para unas 3 jugadas llenas,
así que **lo que aprieta no son las 5 jugadas sino los dados**.

**Lo que aporta cada objeto** (`objetos n=250`: el jugador piensa pero no compra objetos; lleva uno desde el
principio). Sin objetos llega a la ronda 4,6. Con cada uno: Calculabot 8,1 (y gana el 18 % de las partidas él solo) ·
Guantelete de maid 7,5 (10 %) · Despertador 6,6 · Par y El rey de los juegos 5,7 · El sol 5,6 · Membresía 5,5 ·
Familia, La luna, Bolso y Señorita mochi 5,4 · Número 3 y Tarro de galletas 5,3 · Número 2, Dado de la suerte y Jarra
de propinas 5,2 · Extintor, Ensayo y error y Libro de magia 5,1 · Reloj de arena y Dado de pan 5,0 · Trío 4,9 ·
Guantes mágicos 4,8 · Gallina dorada 4,7. El Calculabot sigue siendo el más fuerte, y por eso el más caro (8). Los
objetos de oro valen por lo que dejan comprar, y esta medida no lo ve, porque aquí el jugador no compra objetos.

**Lo que aportan los dados, las habilidades y las fichas** (`dados n=250`: el jugador piensa pero no compra nada; sin
nada llega a la ronda 3,1). Con 4 dados especiales iguales: dulce y doble 4,1 · ladrón 3,9 · neón 3,8 · espejo y
picante 3,7 · electro 3,6 · dorado 3,4 (4 dados normales más: 3,4). Con una habilidad en 4 dados: estrella 3,6 ·
comodín 3,5 · escudo, trébol y calavera 3,1 (por eso cuestan 1). Con 3 fichas iguales: rosa 3,8 · roja y azul 3,7 ·
verde 3,4 · negra y dorada 3,2. Con 2 vueltas más por ronda: 3,7. **Con 4 dados menos (16 en el saco): 2,7**: dar dados
a los tres cuesta de verdad.

### Lo comprobado (28/12/2026) y lo que no

- **Las cuentas, contra otra calculadora** (`comprobar-reglas.mjs 120000`): **665.078 comprobaciones y ninguna
  diferencia**. La calculadora aparte se escribió de nuevo para los dados de 20 caras. Revisa las definiciones y los
  precios, 120.000 jugadas (42.655 con alguna cara vacía y 23.164 con alguna habilidad; combos vistos: par 18.850,
  escalera 4.093, color 3.253, trío 1.434, doble par 1.294, escalera de color 143, full 112 y póker 78), el trébol y
  las habilidades, 9.000 cuadros de la rival, 30.000 golpes enteros (11.482 con algún poder, 876 golpes brutales y 407
  segundas oportunidades), 40.000 dados negativos, las vueltas y el oro de cada ronda, 14.335 compras y 10.977 premios
  aceptados.
- **¿Sirve ese repaso?** Sembré 36 errores, uno por uno, en copias de las reglas (una habilidad que ocupa 2 caras, la
  cara vacía que vale sin el Dado de pan, el dado doble que no dobla, empezar con 4 vueltas, el dado dulce que no da
  vuelta, la cara «más alta» que es la más baja, el electro con 2 rayos, Imo con cartas más altas que las de su nivel,
  un precio cambiado…). **Cazó los 36.**
- **El robot** (`jugar-solo.mjs`) juega partidas enteras tocando dados y botones, y revisa cada jugada, cada golpe, el
  saco, dar la vuelta (que el botón elija justo las caras vacías, que cueste 1 y que solo cambien los dados elegidos),
  las fichas, la Señorita mochi, los dados negativos, la última jugada (el color y la música), el resumen, el premio,
  la tienda, los logros, el récord y **salir y continuar**. Tres tandas de tres robots a la vez (uno desde la ronda 1,
  otro desde la 5 con objetos, habilidades y dados especiales, y otro desde la 8 con un saco fuerte). **La mayor, con
  el juego ya terminado: 17 partidas, 56 rondas, 205 jugadas, 159 vueltas (352 dados volteados), 43 fichas, 101
  compras, 31 premios aceptados y 19 veces salir y continuar, sin un solo fallo.** Después del último retoque (el
  nombre corto del combo en el botón, ver «Las pantallas») corrió otra tanda corta: 6 partidas y 52 jugadas, también
  sin fallos. Entre las tres: 39 partidas, 122 rondas y 439 jugadas sin fallos; en cada tanda un robot ganó las 9
  rondas (la jefa final revivió con su «Segunda oportunidad» y volvió a caer).
- **¿Sirve el robot?** Sembré 43 errores en copias del juego (24 en las reglas y 19 en la pantalla: lo lanzado que
  vuelve al saco, dar la vuelta gratis, la vuelta que cambia otro dado, el botón que elige dados de más, el botón que
  anuncia otra fuerza, la vida desfasada, la ronda que cambia al continuar, la tienda que no se guarda, la última
  jugada que no se nota, la ficha rosa que no sube el dado, la mochi que sirve dos veces, el consejo de las vueltas
  que no sale…). A la primera detectó 39. Los otros 4 enseñaron huecos del propio robot, ya cerrados: nunca lanzaba un
  trébol junto a caras vacías, no llevaba su propia cuenta de las vueltas compradas y usaba pocas fichas. **Ahora
  detecta los 43.**
- **Los tiros** (`comprobar-tiros.js … 150`): 24.300 tiros de los 15 dados (150 por cada cara distinta); todos cayeron
  mostrando lo decidido y en su sitio; 2,3 millones de cuadros revisados y ninguno hundido en la mesa.
- **Las pantallas**: 87 capturas, a 844 × 390 y a 667 × 375, revisadas una por una. De ahí salieron tres arreglos:
  los dados de la mano inclinados hacia el jugador (antes costaba saber qué cara contaba); la etiqueta de un dado
  elegido, que tapaba la defensa de la casilla; y, en pantallas menos anchas (16:9), el botón de lanzar, que con el
  combo de nombre más largo tapaba medio dado de la mano: ahí escribe «Esc. color» en lugar de «Escalera de color».

Lo que **no** está comprobado:

- **Cómo se siente en un teléfono de verdad**: los toques, la fluidez, el sonido y la música (aquí todo se probó en un
  navegador sin tarjeta gráfica, y nadie lo oyó). Tampoco en iPhone. Los dados de 20 caras son más pesados de dibujar
  que los de 6: **no sé si un teléfono modesto los mueve con soltura**.
- **Si los dados de 20 caras se leen bien en una pantalla pequeña.** En las capturas se leen por la etiqueta de cada
  dado; la carta pintada en el dado es pequeña.
- **Cuánto dura una partida** a velocidad normal: no está medido. El robot juega acelerado.
- **La dificultad para una persona**: el laboratorio usa robots con reglas fijas. El robot de la pantalla juega peor
  que el del laboratorio: su papel es revisar, no medir.
- **Repetir una ronda sabiendo lo que viene**: al «Continuar» la ronda vuelve a empezar igual, y quien ya la jugó sabe
  lo que le toca. Lo impedirá el servidor del local, cuando lleve las partidas.
- **La hoja para encargar el arte de los jefes** (`guia-personaje/`) sigue marcando la zona de los dados de la rival
  como estaba antes de «El duelo». Hay que rehacerla antes de encargar más arte.
- Las pantallas **no están aprobadas por Edgar** todavía.

## Antes: el duelo con dados de 6 caras: Imo con vida, su cuadro de 5 casillas y un saco que se gasta (26/12/2026) · *sus dados cambiaron el 28/12: ver la sección de arriba; el cuadro, la vida, el premio de los tres, la tienda, las fichas y la jefa vienen de aquí*

*(Esta versión está en el commit `5ce8515`. Lo que sigue se cuenta como estaba el 26/12.)*

Edgar mandó un juego nuevo sobre la misma mesa. Lo demás —el menú, la pausa, la Imo nueva, la música, los objetos en
pixel— sigue, puesto al día. Su mensaje, entero:

> «Actualizamos el gameplay. Empezamos con una mano de dados. Y 30 dados en el saco, con un total de 5 jugadas y 3
> descartes. Mantendremos al mismo tiempo el concepto de la cinta, pero esta es una cinta que trae dados que dan
> beneficios, defensa o más dados para Imo al inicio o después de cada jugada. Visualicemos la cinta como un trayecto de
> 10 puntos entre el 1 y el 10, en donde cada jugada tiene la posibilidad de que Imo robe 2 dados, los cuales protegen
> sus puntos de vida, o simplemente nos dan un bono con un dado dorado si le hacemos daño en ese turno, o viene con
> escudo para hacerla resistir. O simplemente no suelta nada, o números normales. Esta nueva cinta ahora se verá como un
> cuadro de dados, con un total de 5 espacios, en donde a ella le pueden caer o no. Una vez superemos la jugada de estos
> dados, la diferencia se resta de los puntos de Imo, hasta vencerla. Con las 5 manos o menos. La idea es que, bien
> planificado, en un inicio se pueda ganar con una sola mano o 2. Tenemos pocos dados desde el principio. Creo que con
> unos 20 dados d6 al empezar está interesante. Unos 7 en mano para comenzar. Cada vez que se le vence, sigue la
> siguiente ronda, con mejores dados. Antes de entrar en una nueva ronda, se nos permite mejorar un dado con una
> habilidad, o nuevos ítems para el inventario gratis. Por cada jugada que sobra, uno de oro. Actualiza los ítems para
> que haya diferentes maneras de ganar el juego, haz que la tienda se vea parecida a lo que muestran tiendas como la de
> Balatro. Ítems de utilidad, con estrategias diferentes. Las 3 elecciones de bono te quitan x cantidad de dados al
> hacerte elegir: el ángel, el diablo y tío Johnny; usa la ilustración de Johnny R que tenemos por ahí para eso. Es
> todo. Asegúrate de que sea un juego profesional y con efectos de sonido propios. Hazle un flujo correcto de entrada y
> de salida, y establece estrategias de psicología del jugador para que sea adictivo. Ítems en mano como fichas de póker
> de distintos colores que hacen efectos en partida. O dados dorados, neón y electro, o dulces que alteren las jugadas.
> Cada 3 partidas, un boss que lanza el doble de dados y que se resiste más a ser derrotado.»

Con el mensaje llegó una aclaración (**la bolsa empieza con 20 dados de 6 caras, no 30**), el resumen de tres videos que
Edgar pidió tener en cuenta (que el reto vaya a la medida del jugador y que, al fallar, sepa cuándo y por qué; que se
note que mejora; que los controles se entiendan sin leer; y que no haya tiempos muertos) y unos límites: «adictivo» es
**enganche sano** (sin apuestas con dinero real, sin cajas de botín pagadas, sin cuentas regresivas para presionar y sin
castigos por no entrar); la tienda toma de las tiendas de ese estilo **solo la idea general** (objetos en espacios con
su precio, cambiar las ofertas, comprar y vender), con diseño propio de Ichiraku; el tío Johnny es un personaje
original de Ichiraku, y el ángel y el diablo llevan arte propio.

### Lo que respondió Edgar (encuesta 16, 26/12/2026)

- **Jefa:** 9 rondas, con jefa cada 3 (rondas 3, 6 y 9), y una ronda más suave después de cada jefa.
- **El cuadro:** una casilla por jugada. Son 5 casillas, con hasta 2 dados de Imo cada una, y se ven enteras antes de
  empezar. En cada jugada hay que superar los dados de esa casilla; la diferencia le quita vida.
- **El saco:** lo que se lanza o se descarta **no vuelve hasta la otra ronda**.
- **Las tres elecciones:** antes de cada ronda. El ángel, el diablo y el tío Johnny ofrecen cada uno algo distinto y
  piden dados a cambio; se puede pasar sin perder nada.

### Cómo se juega ahora

1. **Imo tiene vida** (una barra arriba, con su número). Gano la ronda si la dejo sin vida en mis **5 jugadas**.
2. **Su cuadro:** al empezar la ronda le caen sus dados en **5 casillas**, una por cada jugada mía, y se quedan a la
   vista. En cada casilla le pueden caer hasta 2 dados (a la jefa, 4) o ninguno. Cada casilla lleva su etiqueta: el
   número de la jugada, su defensa y lo que trae además.
3. **Mi saco:** 20 dados de 6 caras, 5 de cada palo. Tengo **7 en la mano**, y cada uno ya muestra lo que vale.
4. **Mi jugada:** elijo de 1 a 5 dados y los lanzo: caen con lo que mostraban. Se suman, y si arman un combo de póker,
   ese combo se multiplica (par, doble par, color y escalera ×2; trío, full, póker y escalera de color ×3). Eso es mi
   **fuerza**. Antes de lanzar, el botón dice el combo y la fuerza, y la barra de vida marca con rayas lo que le voy a
   quitar.
5. **El choque:** mi fuerza menos la **defensa** de la casilla (sus dados normales, con sus propios combos) es el
   **daño**, y se lo resto a su vida. Si no paso su defensa, el juego dice por cuánto: «Te faltaron 4».
6. **Lo lanzado no vuelve** hasta la otra ronda. Mi mano se vuelve a llenar desde el saco. Hay que repartir los dados:
   si me quedo sin dados en la mano y en el saco, pierdo.
7. **Descartar** (3 por ronda): los dados elegidos salen y llegan otros del saco. Tampoco vuelven.
8. **Combinar** (una vez por jugada): dos dados normales del mismo tamaño se funden en uno del tamaño siguiente
   (6 → 8 → 20 caras), para toda la partida. El de 20 trae J, Q, K y A. El saco nunca baja de 12 dados.
9. **Lo que puede traer una casilla** además de dados normales:
   - **escudo:** en esa jugada solo le llega la mitad del daño (redondeada hacia arriba);
   - **dado dorado:** si le hago daño en esa jugada, gano el oro que muestra (1, 2 o 3);
   - **dado negativo** (desde la ronda 5, nunca en la primera casilla): al bajar esa casilla salta sobre mi mano. El
     candado cierra un dado por esa jugada, la flecha baja mi dado más alto a su número más bajo y la equis saca un
     dado de mi mano. **Un escudo en mi mano lo para** (y se gasta).
10. **Si la venzo**, veo el resumen (con cuántas jugadas, mi mejor jugada, mi golpe más fuerte y lo que cobro), elijo
    mi premio y paso por la tienda. **Si se acaban las jugadas o los dados**, se acaba la partida, y la pantalla dice
    por qué y da un consejo.
11. **Cada 3 rondas, la jefa:** el doble de dados por casilla y mucha más vida. La de la ronda 6 lleva el «Pase de
    arcade» (sus combos valen el doble) y la de la ronda 9, la «Segunda oportunidad» (al quedarse sin vida, revive
    con el 30 %). La ronda que sigue a cada jefa es más suave.

El oro: **4 por ganar la ronda** (8 si era la jefa) y **1 por cada jugada que sobra**, más lo que den los dados dorados
y los objetos.

### Los dados, las caras, las fichas y los objetos

**Caras de habilidad** (reemplazan el número más bajo de un dado normal; al de 6 le caben 2, al de 8, 4, y al de 20, 8):

| Cara | Lo que hace | Precio |
| --- | --- | --- |
| Escudo | Lanzado, rompe el escudo de la rival. En mi mano, para un dado negativo | 1 |
| Trébol | Mis dados flojos (1 y 2) se lanzan otra vez | 1 |
| Calavera | Rompe el dado más alto de la casilla (o su escudo) | 2 |
| Comodín | Copia mi dado más alto | 2 |
| Estrella | Mi jugada vale el doble | 3 |

**Dados especiales** (8; van al saco; no se combinan):

| Dado | Lo que hace | Precio |
| --- | --- | --- |
| Dorado | +1 de oro cada vez que lo lanzo | 3 |
| Neón | Para el color, cuenta como del palo que más convenga | 3 |
| Electro | 20 caras: casi siempre saca del 1 al 6; el rayo (1 de cada 10) vale 20 | 3 |
| Dulce | Al lanzarlo gano 1 descarte | 3 |
| Espejo | Vale lo que el dado más alto que le quede a la rival en su cuadro | 4 |
| Ladrón | Roba el dado más bajo de la casilla: se le resta a ella y se me suma a mí | 3 |
| Picante | Nunca saca menos de 3 | 3 |
| Doble | 4 caras con números dobles: 2, 4, 6 y 8 | 3 |

**Fichas** («ítems en mano como fichas de póker de distintos colores»): caben 3, pasan de una ronda a otra y cada una
se gasta al usarla, antes de lanzar. Se toca una vez para ver lo que hace y otra para usarla.

| Ficha | Lo que hace | Precio |
| --- | --- | --- |
| Roja | Esta jugada vale el doble | 3 |
| Azul | +1 descarte | 1 |
| Verde | Mis dados usados vuelven al saco | 2 |
| Negra | Rompe el dado más alto de la casilla (o su escudo) | 2 |
| Dorada | +1 jugada en esta ronda | 4 |
| Rosa | Lanza otra vez los dados que elija de mi mano | 1 |

**Objetos** (24; caben 5; son los dibujos en pixel de la tienda del local, cada uno con un efecto propio de este juego).
Están pensados para que haya **maneras distintas de ganar**:

| Camino | Objetos (precio) |
| --- | --- |
| Iguales | Par: mis pares ×3 (3) · Trío: mis tríos y pókers ×4 (4) |
| Color y escalera | Familia: mis colores ×3 (4) · Número 3: mis escaleras ×3 (4) · El sol: corazones y diamantes +2 (4) · La luna: picas y tréboles +2 (4) |
| Un solo golpe | Calculabot: mi primer dado ×3 (8) · Despertador: mi primera jugada de la ronda ×2 (6) · Tarro de galletas: mi primera jugada, 15 más (3) · Número 2: las jugadas de 1 o 2 dados ×2 (5) · Guantelete de maid: si es mi único objeto, mis jugadas ×1,5 (5) |
| Oro | Dado de la suerte: +1 de oro por cada dado de tréboles que lance (5) · Jarra de propinas: +2 al ganar la ronda (4) · Gallina dorada: al ganar la ronda, +1 por cada 5 de oro guardados, hasta 3 (4) · Membresía: todo cuesta 1 menos (4) |
| Contra su cuadro | Extintor: su primera casilla queda vacía (3) · Guantes mágicos: su escudo no me quita daño (3) |
| Utilidad | Reloj de arena: +1 jugada por ronda (5) · Ensayo y error: +1 descarte por ronda (3) · Bolso de otra dimensión: +1 dado en la mano (5) · Señorita mochi: una vez por ronda, lanza otra vez los dados que elija (4) · Libro de magia: una ficha al azar al empezar cada ronda (5) · Dado de pan: mis 1 valen 5 (3) · El rey de los juegos: J, Q y K valen 15 (4) |

### El premio de los tres (antes de cada ronda, desde la segunda)

Cada uno ofrece algo gratis… a cambio de dados de mi saco, que elijo yo y que no vuelven. Se ve lo que da cada uno antes
de elegir, y se puede pasar. El saco nunca baja de 12.

| Quién | Pide | Da |
| --- | --- | --- |
| El ángel («Poco y seguro») | 1 dado | Mejora un dado mío: le pone una cara de habilidad o lo sube de nivel (de 6 a 8 caras, o de 8 a 20) |
| El tío Johnny («Un trato es un trato») | 2 dados | Un trato: dos fichas y 2 de oro, o un dado especial y una ficha |
| El diablo («Mucho… por mucho») | 3 dados | Un objeto (si ya no me caben, un dado de 20 caras) |

El tío Johnny lleva la ilustración que Edgar tiene en su Drive (`Johnny.jpeg`), recortada a su cara. **Ese archivo no
está en el repositorio** (que es público) hasta que Edgar lo decida: va solo en la página de vista previa; sin él, el
juego dibuja un Johnny de repuesto. El ángel y el diablo son dos dados con cara dibujados en el propio programa.

### La tienda

Un puesto nocturno con su toldo («Tienda ショップ»). En el mostrador cuelgan siete tablillas con su precio: **dos
objetos, dos fichas y tres dados o mejoras** (siempre, si cabe, una cara de habilidad). Se toca una tablilla para ver
lo que hace y se compra con el botón (o, si pide un dado mío, tocando el dado). Debajo, mi mochila: mis 5 sitios de
objetos y mis 3 de fichas (se tocan para venderlos: un objeto devuelve la mitad; una ficha, 1 de oro) y mi saco, dado
por dado. Cambiar las ofertas cuesta 1 de oro. Además de lo de arriba se venden dados normales de 6 (2) y de 8 (4), el
tinte (pinta un dado de otro palo, 1), la tijera (saca un dado del saco, 1) y «+1 descarte en cada ronda» (3, hasta 5).

### Lo que pone Imo en cada ronda (`NIVELES` en `web/js/rival.js`)

| Ronda | Vida | Sus dados | Casillas con dados | Defensa de todo el cuadro | Escudos | Dorados | Negativos | Objeto |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 60 | de 4 | 3 | 5 a 9 | 0 | 0 | 0 | |
| 2 | 85 | de 4 y de 6 | 4 | 10 a 16 | 0 | 1 | 0 | |
| **3 · jefa** | 100 | de 4 | 5 | 30 a 40 | 1 | 1 | 0 | |
| 4 | 110 | de 6 | 4 | 16 a 24 | 1 | 1 | 0 | |
| 5 | 130 | de 6 | 5 | 24 a 32 | 1 | 1 | 1 | |
| **6 · jefa** | 160 | de 6 | 5 | 56 a 72 | 2 | 1 | 1 | Pase de arcade |
| 7 | 170 | de 6 y de 8 | 4 | 28 a 38 | 1 | 1 | 1 | |
| 8 | 190 | de 8 | 5 | 36 a 48 | 2 | 1 | 1 | |
| **9 · jefa** | 200 | de 8 | 5 | 64 a 84 | 2 | 1 | 2 | Segunda oportunidad |

### Para que enganche (sin trampas)

Lo que pedían los videos, convertido en cosas del juego:

- **El reto, a la medida:** la primera ronda se gana casi siempre con 1 o 2 jugadas; la vida y la defensa de Imo suben
  a medida que mejoran mis dados; después de cada jefa viene una ronda más suave.
- **Al fallar, se sabe por qué:** «Te faltaron 4», «Sin daño», la mitad que se lleva su escudo se ve partirse, y el
  final de la partida dice el motivo (le quedó vida, o me quedé sin dados) y da un consejo según cómo perdí.
- **Se ve que mejoro:** el resumen de cada ronda (mi mejor jugada, mi golpe más fuerte), las marcas nuevas, el récord,
  12 logros y una colección de lo que ya descubrí.
- **Se entiende sin leer:** Imo explica cada cosa nueva la primera vez que aparece (una sola vez); el botón anuncia la
  jugada; la barra de vida anuncia el daño.
- **Sin tiempos muertos:** se puede tocar la mesa para apurar una jugada y hay un ajuste de «animaciones rápidas».
- **Tensión:** cuando a Imo le queda el 30 % de la vida o menos, la música se acelera y suena un latido; un golpe que
  le quita media vida de una vez es un «¡GOLPE BRUTAL!», con su sonido y su temblor.

Lo que **no** tiene, a propósito: dinero real, cajas de premio pagadas, cuentas regresivas, vidas que se recargan con
el tiempo ni castigos por no entrar.

### Lo que decidí yo (Edgar puede cambiarlo)

- **El saco nunca baja de 12 dados** (ni dándoselos a los tres, ni con la tijera, ni combinando): con menos, las
  partidas se perdían por quedarse sin dados y no por jugar mal.
- **El oro:** 4 por ronda, 8 por la jefa y 1 por cada jugada que sobra (esto último lo pidió Edgar).
- **Lo que pide y da cada uno de los tres** (1, 2 y 3 dados), y que el ángel sea quien «mejora un dado con una
  habilidad».
- **Se quedan dos ideas anteriores de Edgar** que encajan con el saco que se gasta: **combinar** dos dados para subir
  de tamaño, y **los dados negativos** con el escudo que los para.
- **Las jefas:** la de la ronda 3 no lleva objeto; la de la 6, «Pase de arcade»; la de la 9, «Segunda oportunidad».
  Por ahora la jefa es la propia Imo (el arte de los otros jefes está por hacer).
- **La suerte de cada ronda se guarda con la partida:** si se cierra el juego y se pulsa «Continuar», la ronda vuelve a
  empezar igual (el mismo cuadro, el saco barajado igual, las mismas caras). Salir y entrar no cambia lo que toca.
- **Los objetos nuevos** usan dibujos en pixel que ya estaban en la tienda del local.

### Qué tan difícil queda (`node herramientas/laboratorio-del-duelo.mjs`)

Robots sin pantalla que juegan con las reglas de verdad. Los porcentajes pueden variar unos 4 o 5 puntos.

**La primera ronda** (`primera n=600`). La idea de Edgar: «bien planificado, en un inicio se pueda ganar con una sola mano
o 2».

| Cómo juega | Con 1 jugada | Con 2 | Con 3 | La pierde |
| --- | --- | --- | --- | --- |
| Piensa (descarta y planea) | 13 % | 78 % | 9 % | 0 % |
| Casual (su mejor jugada, sin planear) | 12 % | 73 % | 15 % | 0 % |

**La partida entera** (`partidas n=500`):

| Cómo juega | Gana las 9 rondas | Llega a la ronda | Gana cada ronda, de la 1 a la 9 (%) |
| --- | --- | --- | --- |
| Piensa: descarta, planea, compra y combina | 20 % | 6,5 | 100 · 96 · 80 · 96 · 86 · 80 · 92 · 87 · 50 |
| Piensa, sin combinar dados | 31 % | 7,4 | 100 · 97 · 91 · 98 · 94 · 85 · 90 · 88 · 56 |
| Piensa, siempre con el ángel | 23 % | 6,6 | 100 · 96 · 82 · 94 · 90 · 78 · 91 · 87 · 55 |
| Piensa, siempre con Johnny | 26 % | 7,1 | 100 · 98 · 90 · 97 · 90 · 80 · 88 · 86 · 56 |
| Piensa, pasa de los tres | 23 % | 7,0 | 100 · 98 · 88 · 95 · 92 · 78 · 93 · 86 · 50 |
| Piensa, sin objetos | 0 % | 5,0 | 100 · 98 · 79 · 89 · 65 · 21 · 36 · 6 · 0 |
| Compra al azar, juega bien | 5 % | 6,0 | 100 · 97 · 85 · 89 · 84 · 58 · 76 · 64 · 31 |
| No compra nada ni elige premio | 0 % | 4,0 | 100 · 94 · 67 · 61 · 15 · 0 |
| Casual: su mejor jugada, sin descartar ni planear | 2 % | 5,1 | 100 · 99 · 71 · 87 · 73 · 39 · 78 · 73 · 16 |
| Casual que descarta | 7 % | 6,3 | 100 · 99 · 85 · 95 · 88 · 60 · 78 · 70 · 30 |

Lo que se ve:

- **Jugando con cabeza se gana 1 de cada 4 o 5 partidas; sin pensar, casi nunca**, pero se llega a la ronda 5 o 6. Las
  tres jefas se notan (80, 80 y 50 % para quien piensa) y la ronda que sigue a cada una es más suave (96 y 92 %).
- **Los objetos deciden**: sin objetos no se pasa de la ronda 6. Comprar al azar tampoco alcanza.
- **Los tres están parejos** (23 a 26 %), y pasar de ellos también es una manera de jugar (23 %).
- **Combinar a lo loco es una trampa**: el robot que combina siempre que puede gana menos (20 %) que el que nunca
  combina (31 %), porque cada combinación deja un dado menos en un saco que se gasta. Combinar bien es decisión del
  jugador.

**Ronda por ronda** (`rondas n=400`, el que piensa):

| Ronda | Vida | La gana | Con cuántas jugadas | Su mejor jugada | Se queda sin dados |
| --- | --- | --- | --- | --- | --- |
| 1 | 60 | 100 % | 1,8 | 47 | 0 % |
| 2 | 85 | 97 % | 2,0 | 65 | 3 % |
| 3 · jefa | 100 | 83 % | 2,4 | 75 | 12 % |
| 4 | 110 | 93 % | 1,9 | 98 | 6 % |
| 5 | 130 | 89 % | 2,1 | 106 | 10 % |
| 6 · jefa | 160 | 75 % | 2,7 | 125 | 13 % |
| 7 | 170 | 94 % | 2,0 | 150 | 6 % |
| 8 | 190 | 84 % | 2,4 | 160 | 10 % |
| 9 · jefa | 200 | 55 % | 3,9 | 164 | 18 % |

**Lo que aporta cada objeto** (`objetos n=250`: el jugador piensa pero no compra objetos; lleva uno desde el
principio). Sin objetos llega a la ronda 4,9. Con cada uno: Calculabot 8,3 (y gana el 18 % de las partidas él solo) ·
Guantelete de maid 8,2 (14 %) · Despertador 7,1 · El sol 6,8 · La luna 6,5 · Par 6,2 · Número 3 6,1 · Membresía 6,0 ·
Tarro de galletas 5,9 · Libro de magia 5,8 · Trío, Familia, Número 2 y Dado de la suerte 5,7 · Señorita mochi y Dado
de pan 5,6 · Jarra de propinas, Extintor y Bolso 5,5 · Reloj de arena 5,3 · Guantes mágicos 5,1 · Gallina dorada y
Ensayo y error 4,9. Por eso el Calculabot es el más caro (8), y por eso **bajé dos precios**: el Reloj de arena, de 6 a
5, y los Guantes mágicos, de 4 a 3. Los objetos de oro (Jarra, Gallina, Membresía, Dado de la suerte) valen por lo que
dejan comprar, y esta medida no lo ve, porque aquí el jugador no compra objetos. «El rey de los juegos» no entra en la
medida: solo sirve con dados de 20 caras.

### Lo comprobado (26/12/2026) y lo que no

- **Las cuentas, contra otra calculadora** (`comprobar-reglas.mjs 120000`): **606.728 comprobaciones y ninguna
  diferencia**. Revisa las definiciones y los precios, 120.000 jugadas (combos vistos: par 22.810, escalera 8.724,
  color 7.790, doble par 2.987, trío 2.972, escalera de color 657, full 436 y póker 228), el trébol, 9.000 cuadros de
  la rival, 30.000 golpes enteros (10.619 con algún poder, 1.738 golpes brutales y 524 segundas oportunidades), 40.000
  dados negativos, el oro de cada ronda, combinar, 13.884 compras y 10.904 premios aceptados.
- **¿Sirve ese repaso?** Sembré 22 errores, uno por uno, en copias de las reglas (el escudo que redondea hacia abajo,
  el dado dorado que paga sin daño, un precio cambiado, el ladrón que roba el dado alto…). A la primera cazó 19. Los
  otros 3 enseñaron huecos del propio repaso, ya cerrados: no revisaba qué relanza el trébol; no revisaba el oro fijo
  del trato de Johnny; y uno de mis errores estaba sembrado en una línea que el juego no usa. Ahora caza los 22.
- **El robot** (`jugar-solo.mjs`) juega partidas enteras tocando dados y botones, y revisa cada jugada, cada golpe,
  el saco, los dados negativos, descartar, combinar, las fichas, la Señorita mochi, el resumen, el premio, la tienda,
  los logros, el récord, la música tensa y **salir y continuar**. Tres tandas de tres robots a la vez (uno desde la
  ronda 1, otro desde la 5 con muchos objetos y dados especiales, y otro desde la 8, contra la jefa final). **La
  última, con el juego ya terminado: 20 partidas, 67 rondas, 226 jugadas, 77 descartes, 61 dados combinados, 45 fichas,
  142 compras, 28 premios aceptados y 24 veces salir y continuar, sin un solo fallo.** Entre las tres tandas: 58
  partidas, 188 rondas y 653 jugadas, también sin fallos; en cada tanda un robot ganó las 9 rondas (la jefa final
  revivió con su «Segunda oportunidad» y volvió a caer).
- **¿Sirve el robot?** Sembré 25 errores en copias del juego (15 en las reglas y 10 en la pantalla: lo lanzado que
  vuelve al saco, el candado que no se abre, descartar gratis, el botón que anuncia otra fuerza, la vida desfasada, la
  ronda que cambia al continuar, el Libro que regala fichas de más, la tienda que no se guarda, la música que no se
  tensa y el final que no dice el motivo). **Detectó los 25**: 23 a la primera, casi todos en menos de 15 segundos;
  uno (la tienda que no se guarda) en una segunda pasada, porque el robot no siempre compra; y otro (el trébol) cuando
  hice que el robot también lanzara tréboles, que antes no lanzaba nunca.
- **Los tiros** (`comprobar-tiros.js … 150`): 25.800 tiros de los 28 dados; todos cayeron mostrando lo decidido y en su
  sitio; 2,3 millones de cuadros revisados y ninguno hundido en la mesa.
- **Las pantallas**: 75 capturas, a 844 × 390 y a 667 × 375, revisadas una por una. De ahí salieron varios arreglos: las
  fichas de los dados que se montaban en el pago del premio, la marca de los dados normales que se salía de su
  recuadro en la tienda, la mano que quedaba debajo de los letreros en pantallas menos anchas y un botón de la portada
  que no cabía.
- **Arreglado por el camino**: el «Libro de magia» daba otra ficha cada vez que se salía y se pulsaba «Continuar» (ahora
  da una por ronda); y al continuar se sorteaba otra ronda (ahora es la misma). El sonido del dado picante no se usaba
  en ningún sitio: ya suena.

Lo que **no** está comprobado:

- **Cómo se siente en un teléfono de verdad**: los toques, la fluidez, el sonido y la música (aquí todo se probó en un
  navegador sin tarjeta gráfica, y nadie lo oyó). Tampoco en iPhone.
- **Cuánto dura una partida** a velocidad normal: no está medido. El robot juega acelerado.
- **La dificultad para una persona**: el laboratorio usa robots con reglas fijas. El robot de la pantalla juega peor
  que el del laboratorio (pierde casi siempre contra la primera jefa): su papel es revisar, no medir.
- **Repetir una ronda sabiendo lo que viene**: al «Continuar» la ronda vuelve a empezar igual, y quien ya la jugó sabe
  lo que le toca. Lo impedirá el servidor del local, cuando lleve las partidas.
- No hay captura nueva de «Combinar» (el robot lo usó 61 veces en la última tanda).
- Las pantallas **no están aprobadas por Edgar** todavía.

## Antes: el reto, segunda vuelta: elegir a cuál atacar, combos con dados de regalo, dados que suben de nivel y dados negativos (25/12/2026) · *sus reglas cambiaron el 26/12: ver «El duelo con dados de 6 caras», arriba; combinar, los dados negativos, los objetos en pixel y el menú vienen de aquí*

Edgar probó «El reto» y pidió dos cambios seguidos. Lo demás —menú, pausa, sonido, la Imo nueva, guardar la partida,
los objetos en pixel— sigue igual, y está contado más abajo.

> «Noté que Imo tenía varias combinaciones de dados en la mesa. Quiero que ahora se me permita seleccionar a cuál de
> todas atacaré, y si es solo una y aún es más fuerte que la siguiente, también la destruye y hace combo, y me permite
> lanzar un dado más. Si también la destruye, 2 dados más, y si también se destruye esa, 3 dados más, y así.»
>
> «Los dados pueden subirse de nivel desde la mano, combinándose. Desde dados de 4 caras hasta el de 20 caras. Se
> combinan desde la mano, pero se quedan así para siempre. Si un dado d6 se combina con otro d6, el resultado da un d8;
> 2 d8 dan un d20 […] esto es ya para escalas de juego más altas. También, introduce al juego los dados negativos.
> Ahora Imo no siempre juega para reforzar, también juega cosas para alterar tu mano, o restarle puntos a tu siguiente
> jugada. Acá le daremos utilidad a los dados de escudo: si se tienen en la mano, reaccionan a estos dados negativos y
> cancelan su efecto. Ella también puede tenerlos en sus jugadas. Otra cosa: un d6 siempre normalmente tiene del 1 al
> 6, 1 d8 tiene del 1 al 8, así que para llegar a usar jugadas altas de póker deben de ser d20. J, K, Q, A salen solo
> en dados d20. La mano del jugador ahora es de hasta 8 dados.»

### Lo que respondió Edgar (encuestas 14 y 15, 24 y 25/12/2026)

- **Se gana la ronda destruyendo todas las combinaciones** (ya no hay dos totales).
- **La siguiente es la de al lado** (a su derecha; después de la última va la primera).
- **Si la jugada no alcanza, no pasa nada**: se gasta la jugada y la combinación sigue igual.
- **El dado que Imo juega después de cada jugada refuerza una combinación**, y esa combinación se ve marcada antes.
- **Se empieza con 12 dados de 4 caras** (yo recomendaba empezar con dados de 6; eligió los de 4).
- **La mano es de 8 dados desde el principio.** Las jugadas siguen siendo de hasta 5.
- **Dados negativos que alteran la mano:** bloquear un dado, bajar un dado a su número más bajo y sacar un dado; y el
  que resta puntos a la siguiente jugada. No eligió «relanzar tu mejor dado».
- **El escudo que para un dado negativo se gasta.**

### Cómo se juega ahora

- **Imo juega primero:** pone en la mesa sus **combinaciones** (4 en la ronda 1; 7 en las últimas), cada una de 3 o 4
  dados, con **su número delante: lo que vale**. Las que arman un combo van sobre una base dorada.
- **Tengo 5 jugadas**, de **1 a 5 dados** de una **mano de 8**. En cada una elijo mis dados **y a cuál combinación
  ataco**. Antes de lanzar, el botón dice mi fuerza y las combinaciones que van a caer se ponen en verde.
- **Si mi fuerza iguala o supera lo que vale, la rompo.** Lo que sobra sigue con **la de al lado**: si también la
  rompe es **combo**, y con cada combo salen de mi saco **dados de regalo** que se suman a lo que sobra (1 dado con
  la segunda combinación rota, 2 con la tercera, 3 con la cuarta… hasta 5).
- **Si no alcanza, no pasa nada.** Gano la ronda cuando no queda ninguna en pie; si se me acaban las jugadas, se acaba
  la partida.
- **Después de cada jugada juega Imo.** Lo que va a hacer se ve desde antes, junto a sus objetos: **reforzar** (cae
  un dado suyo sobre la combinación marcada con «+») o **lanzar un dado negativo** sobre mi mano. Si rompo la
  combinación que iba a reforzar, se queda sin jugar.
- Girar (×2) y descartar (×2) siguen igual. Al ganar: 4 monedas y 1 más por cada jugada que sobró, y la tienda.

**Mis dados** (`TALLAS` en `web/js/reglas.js`). Empiezo con **12 dados de 4 caras**, tres de cada palo.

| Dado | Muestra | Huecos para caras de habilidad | Cuesta en la tienda |
| --- | --- | --- | --- |
| De 4 caras | 1 a 4 | 1 | 1 |
| De 6 caras | 1 a 6 | 2 | 2 |
| De 8 caras | 1 a 8 | 4 | 4 |
| De 20 caras | 2 a 10, J, Q, K y A (y otra vez 8, 9, 10, J, Q, K y A) | 8 | no se vende: solo combinando |

- **Combinar** (el botón nuevo, bajo Descartar y Girar): **dos dados normales del mismo tamaño** de mi mano se vuelven
  **uno del tamaño siguiente** (4 → 6 → 8 → 20), **para toda la partida**. Una vez por jugada. El dado nuevo es del
  palo del primero que toqué, hereda las caras de habilidad de los dos y aparece mostrando su número más alto. El
  otro sitio de la mano queda vacío hasta la jugada siguiente.
- J, Q y K valen 10 y la A vale 11, y **solo salen en dados de 20 caras**.
- Una cara de habilidad comprada reemplaza el número más bajo del dado.

**Los combos multiplican los dados que los forman** (cuenta solo el que más suma):

| Par | Doble par | Color (3 o más del palo) | Escalera (3 o más seguidos) | Trío | Full | Póker (4 o más iguales) | Escalera de color |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ×2 | ×2 | ×2 | ×2 | ×3 | trío ×3 y par ×2 | ×3 | ×3 |

La estrella dobla toda la jugada. *(Antes un combo sumaba puntos fijos: +4, +14… Lo cambié porque con 12 dados de 4
caras casi siempre sale póker o full, y un premio fijo hacía que combinar dados dejara al jugador más débil: ver «Lo
que decidí yo».)*

**Los poderes** actúan sobre **la combinación que ataco**, antes del golpe:

| | |
| --- | --- |
| Calavera | Rompe su dado más alto (la combinación vale menos, y puede perder su combo) |
| Dado ladrón | Le roba su dado más bajo: se le resta a ella y se me suma a mí |
| Dado fuego | Quema su combo |
| Dado espejo | Vale lo que su dado más alto |
| Escudo | **Lanzado:** Imo no juega después de esa jugada. **En mi mano:** para un dado negativo, y se gasta |
| Estrella, comodín, trébol, dulce, crítico, picante, doble | Como antes (el trébol relanza mis 1 y mis 2) |

**Sus dados negativos** (`negativoEnMano` en `web/js/reglas.js`): caen sobre mi mano al empezar mi jugada siguiente.

| Lo que muestra | Lo que hace |
| --- | --- |
| «−N» | Mi siguiente jugada vale N menos |
| Candado | Un dado mío no se puede lanzar en esa jugada |
| Flecha | Mi dado más alto queda mostrando su número más bajo |
| Equis | Un dado mío vuelve al saco |

Si tengo un dado mostrando **escudo** en la mano, salta y lo para (y vuelve al saco). En las combinaciones de Imo
también puede haber un escudo (para mi primer poder contra esa combinación) o una estrella (la combinación vale el doble).

### Los objetos, la tienda y lo que pone Imo

Mis 15 objetos son los mismos dibujos en pixel; cambió lo que hacen algunos para estas reglas:

| Objeto | Ahora | Precio |
| --- | --- | --- |
| Calculabot | Mi primer dado vale ×3 | 8 |
| Dado de la suerte (dibujo del Dado d20) | +1 moneda por cada dado de tréboles que lance | 5 |
| Señorita mochi | Una vez por ronda: 1 dado mío por 2 de Imo (no puede dejarle vacía una combinación) | 6 |
| Despertador | Mi primera jugada de la ronda vale ×2 | 6 |
| El rey de los juegos | J, Q y K valen 15 (solo se ofrece si ya tengo un dado de 20) | 4 |
| El sol / La luna | Corazones y diamantes valen +1 / picas y tréboles valen +1 | 4 |
| Dado de pan | Mis 1 valen 4 | 3 |
| Par / Trío | Mis pares valen ×3, no ×2 / mis tríos y pókers valen ×4, no ×3 | 3 / 4 |
| Reloj de arena | +1 jugada en cada ronda | 5 |
| Extintor | Apaga la primera jugada de Imo en cada ronda | 3 |
| Tarro de galletas | Mi primera jugada de la ronda vale 10 más | 3 |
| Jarra de propinas / Membresía | +2 monedas al ganar la ronda / todo cuesta 1 menos | 4 |

Los de Imo: Mando (un dado mío vale 1 menos), Control (juega 2 dados cada vez), Pase de arcade (sus combos valen el
doble), Omamori (su dado más alto no se puede romper, robar ni cambiar), Paraguas (para mi primer poder de la ronda) y
Segunda oportunidad (cuando le rompo la última combinación, pone otra).

**La tienda:** dados normales de 4, 6 y 8 caras de cada palo (1, 2 y 4 monedas), las 5 caras de habilidad (escudo 2,
trébol 1, estrella 3, calavera 2, comodín 2), los 7 dados especiales (3; el dulce y el espejo, 4; ahora van del 1 al
6 o del 1 al 8), tijera (1), +1 giro y +1 descarte (3) y los 15 objetos. De las 4 ofertas, la primera es un dado
normal, la segunda un objeto (si cabe) y la tercera una cara (si algún dado tiene un hueco libre). Se quitaron el
duplicador y la «Mano de 6».

**Lo que pone Imo** (`NIVELES` en `web/js/rival.js`; medido con `laboratorio-del-reto.mjs tableros`):

| Ronda | Combinaciones | Entre todas valen | Cada una | Sus dados | Juega un dado negativo | Objetos |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 4 | 70 a 90 | unos 20 | de 6 caras | nunca | – |
| 2 | 4 | 84 a 104 | unos 23 | de 6 y de 8 | 2 de cada 10 veces | – |
| 3 | 5 | 108 a 135 | unos 24 | de 6 y de 8 | 3 de cada 10 | Mando |
| 4 | 5 | 130 a 160 | unos 30 | de 8 | 3 de cada 10 | Mando + 1 |
| 5 | 5 | 150 a 185 | unos 34 | de 8 y de 20 | 4 de cada 10 | Mando + 1 |
| 6 | 6 | 172 a 210 | unos 33 | de 8 y de 20 | 4 de cada 10 | Mando + 1 |
| 7 | 6 | 188 a 228 | unos 36 | de 8 y de 20 | 4 de cada 10 | Mando + 2 |
| 8 | 6 | 202 a 245 | unos 39 | de 8 y de 20 | 5 de cada 10 | Mando + 2 |
| 9 | 7 | 220 a 268 | unos 38 | de 20 | 5 de cada 10 | Mando + 3 |
| 10 | 7 | 238 a 290 | unos 42 | de 20 | 5 de cada 10 | Mando + 3 |

(Con su Pase de arcade o con una estrella, una combinación puede valer más que eso.) *En la ronda 1 Imo ya no pone
«entre 80 y 120»: como ahora hay que romper combinación por combinación, la dejé en 70 a 90 para que la primera ronda
se gane casi siempre.*

### Lo que decidí yo (Edgar puede cambiarlo)

- **Los combos multiplican en lugar de sumar un premio fijo.** Con premios fijos, 12 dados de 4 caras hacían póker o
  full casi siempre (43 puntos por jugada) y al combinarlos en 6 dados de 6 la jugada **bajaba** a 35 (medido antes
  de cambiarlo, con un guion de prueba que no quedó en el repositorio). Multiplicando, cada mejora suma
  (`laboratorio-del-reto.mjs combos`, la mejor jugada de una mano de 8): con los 12 dados de 4, 38 puntos; con 8 de 6,
  47; con 8 de 8, 57; con 8 de 20, 90. Con los dados del principio, de cada 100 manos: full 52, póker 24, doble par 11,
  trío 6, escalera de color 4 y escalera 3.
- **Con un empate la rompo** (fuerza igual o mayor).
- **Los dados de regalo salen solos de mi saco** y se lanzan en el acto (no se eligen). Cuentan como una jugada
  pequeña, sin Calculabot, Despertador, galletas ni resta. Si el saco se acaba, vuelven a él los dados ya usados.
- **Combinar: una vez por jugada**, solo dados normales, y el dado nuevo aparece mostrando su número más alto.
- **El dado de 20 repite sus cartas altas** (8, 9, 10, J, Q, K, A salen el doble).
- **Un escudo lanzado frena a Imo; en mi mano para un dado negativo; en una combinación suya para mi primer poder**
  (antes que su Paraguas).
- **El candado dura una jugada.** La flecha baja mi dado más alto; el candado y la equis eligen un dado al azar.
- **Un dado mío que la Señorita mochi deja en su mesa cuenta para ella con lo que muestra:** un comodín va solo y
  le vale 10; una estrella le dobla la combinación.
- **Mis dados grandes se ven algo más pequeños al lanzarlos** y las dos filas de Imo van más al fondo, para que no se
  tapen (en las rondas altas ella tiene hasta 28 dados en la mesa).
- La hoja de reglas pasó a 4 páginas (cómo se juega, la tienda, tus objetos, Imo).
- Lo que cambié en los objetos (Pan, Sol, Luna, Par, Trío, Galletas, Extintor), los precios y los niveles de Imo.

### Qué tan difícil queda (`node herramientas/laboratorio-del-reto.mjs corrida partidas=300`, ±6 puntos)

De cada 100 partidas, las que ganan las 10 rondas, y hasta qué ronda llegan de media:

| | Gana | Llega a la ronda | De cada 100 que juegan cada ronda, la ganan |
| --- | --- | --- | --- |
| **Con cabeza; compra objetos, caras y dados especiales (no dados normales); combina siempre** | **32** | 7,1 | 100 98 93 79 85 93 88 86 86 87 |
| Con cabeza; compra de todo con sentido; combina cuando mejora su mano | 16 | 6,7 | 99 99 97 80 77 86 75 80 66 78 |
| Con cabeza; compra al azar; combina siempre | 14 | 6,7 | 100 98 97 82 79 83 71 77 67 71 |
| Con cabeza; compra de todo con sentido; **nunca combina** | 3 | 5,5 | 99 97 92 69 67 76 59 62 53 50 |
| Con cabeza; **sin objetos**; combina siempre | 1 | 5,7 | 100 99 97 74 69 69 43 42 11 – |
| Con cabeza; sin comprar nada; combina siempre | 0 | 3,8 | 100 94 77 19 5 0 |
| En automático; compra con sentido | 0 | 3,5 | 94 82 62 35 53 59 … |
| En automático; sin comprar | 0 | 3,0 | 94 79 35 4 0 |

- «Con cabeza»: antes de cada jugada busca la mejor (qué dados y contra cuál, contando la cadena de combos), gira o
  descarta sus dados flojos cuando su mejor jugada no rompe nada y usa la Señorita mochi.
- «En automático»: relanza si tiene 3 dados flojos o más, lanza sus 5 dados más altos contra la combinación que menos
  vale y nunca combina. Es alguien que juega sin pensar: gana la ronda 1 casi siempre y se queda en la 3 o la 4.
- **Combinar pesa:** sin combinar nunca, 3 de cada 100. **Los objetos pesan más:** sin objetos, 1 de cada 100.
- Comprar muchos dados normales no es la mejor compra: rinde más gastar en objetos y caras y mejorar los dados
  combinando (32 contra 12 a 16 de cada 100).
- El juego anterior (dos totales) lo ganaba 26 de cada 100 veces el jugador con cabeza.
- **Lo que más ayuda** (`… articulos nivel=5`: con los 12 dados del principio contra la rival de la ronda 5, que así
  se gana 3 de cada 100 veces): Calculabot +16 puntos por jugada (gana 61 de cada 100), Trío +9, Dado de pan +6, Sol o
  Luna +6, Despertador +4,5, cara estrella +3, Par +3. Cuatro dados espejo juntos dan +21 (copian el mismo dado: hacen
  póker): por eso el espejo subió de 3 a 4 monedas.
- Los niveles de Imo se bajaron dos veces durante las mediciones (las rondas 2 y 3, para que la subida sea más suave,
  y las rondas 6 a 10): con los primeros números el jugador con cabeza ganaba 9 de cada 100.

### Lo comprobado (25/12/2026) y lo que no

- `node herramientas/comprobar-reglas.mjs`: **715.488 cuentas** revisadas con otra calculadora (`calculadora-aparte.mjs`,
  reescrita para estas reglas): los dados y sus caras, combinar, los combos (todas las combinaciones de 2 y 3 cartas y
  160.000 manos de 4 a 7 dados al azar), 90.000 jugadas con objetos, **17.558 asaltos enteros** (7.880 con combo, 7.361 con dados de regalo,
  2.184 poderes parados por un escudo, el Paraguas o el Omamori), una mesa hecha a mano, 40.000 dados negativos, la
  tienda y los 10 niveles. **0 no cuadran.** *(El revisor avisó además de que, al afinar, la ronda 7 había quedado por
  debajo de la 6: se corrigió.)*
- **El revisor detecta errores:** se le metieron 8 a propósito a las reglas (un póker que multiplica ×2, la escalera
  tomando la carta más baja, el Paraguas antes que el escudo de la combinación, romper solo con más fuerza y no con
  igual, dados de regalo desde la primera combinación rota, la luna sumando a los palos rojos, la flecha bajando el
  dado más bajo y el dado combinado tomando el palo del segundo) y saltaron los 8 (entre 296 y 24.395 cuentas).
- `node herramientas/jugar-solo.mjs` (el robot, reescrito: juega partidas enteras tocando la pantalla y revisa cada
  jugada con la otra calculadora): en 36 tandas, **79 partidas** (251 rondas, 896 jugadas,
  1.144 combinaciones rotas, 480 combos con 410 tiros de dados de regalo, 151 poderes míos, 302 refuerzos y 198 dados
  negativos de Imo, 437 dados combinados, 295 giros, 192 descartes, 48 cambios de la Señorita mochi, 172 tiendas con
  437 compras y 36 ventas; 6 partidas ganadas enteras) y 0 errores de la página. Empezó partidas desde cero y en rondas
  altas, con poderes, con todos los objetos de Imo, con Imo lanzando solo dados negativos y con pocos dados para vaciar
  el saco. **Las últimas 20 partidas (66 rondas, 233 jugadas) se jugaron con todo ya corregido: 0 fallos** (las 6
  últimas, después del último retoque de pantalla: el código tal como quedó). Las 59 anteriores se jugaron mientras
  se corregía lo que el robot iba encontrando (abajo); en ellas saltaron 4 avisos, los de los puntos 2 y 3.
- **Lo que encontró el robot, ya corregido:**
  1. **Una jugada se quedaba colgada** cuando un combo largo pedía más dados de regalo de los que quedaban en el saco:
     el mismo dado salía dos veces en el mismo tiro. Ahora, si el saco se acaba, vuelven a él los dados ya usados,
     menos los de ese mismo tiro.
  2. **La resta de un dado negativo se quedaba apuntada** para otra jugada más si la jugada siguiente no valía nada
     (por ejemplo, lanzar solo un escudo). Ahora se gasta siempre en la jugada siguiente.
  3. Al descartar, el juego dejaba seguir un instante antes de que los dados nuevos tuvieran su ficha.
  4. Un caso que no estaba escrito: lo que vale para Imo un comodín mío que le deja la Señorita mochi (vale 10). Se
     escribió la regla y se añadió al revisor.
  - Y leyendo el código salió otro: si un dado negativo sacaba de mi mano un dado prestado de Imo, ese dado se quedaba
    en mi saco. Ahora desaparece, como cuando se lanza.
- **El robot detecta errores:** jugó contra 8 copias del juego, cada una con un error puesto a propósito (lo que sobra
  de un golpe, un dado de regalo de más, el dado combinado mostrando otra cara, el candado que no se abre, el refuerzo
  en otra combinación, un giro comprado que da 2, un dado de regalo repetido y la flecha que no baja el dado), y los
  detectó los 8.
- `node herramientas/comprobar-tiros.js`: 12.960 tiros de los 33 dados (los 16 normales, los especiales, el negativo…),
  todos cayeron en lo decidido; 0 cuadros hundidos de 1.176.464.
- **«Continuar»:** el robot sale al menú desde la pausa y continúa (misma ronda, monedas, dados y objetos). Aparte se
  probó continuar desde la tienda (vuelve a la misma tienda, con lo comprado y las mismas ofertas) y que una partida
  guardada con el formato de antes, rota o con un dado que ya no existe no se ofrece ni rompe la portada. El récord
  guardado es nuevo: el de las reglas anteriores ya no cuenta.
- **Cuánto dura:** no lo medí a velocidad normal. Por las partidas del robot (a velocidad ×6), una ronda son entre 1 y
  1,5 minutos de animaciones, sin contar lo que piense el jugador ni la tienda.
- Capturas de cada pantalla a 844 × 390 y 667 × 375 (`capturas-del-juego.js`): sin errores de la página. Con ellas se
  corrigieron tres cosas de la pantalla: mis dados grandes tapaban la fila de delante de Imo al lanzarlos, las
  combinaciones se confundían entre sí y la tercera página de reglas se salía del cuadro.
- **El laboratorio y el juego:** el robot jugando con cabeza en el juego de verdad llegó a las rondas 6, 4, 7, 4, 6, 4, 8 y 5 en 8 partidas (5,5 de
  media; combina solo cuando le sobran dados). El laboratorio dice entre 5,5 (si nunca combina) y 6,7 (si combina) para
  ese jugador. Son pocas partidas: sirve solo para ver que no dicen cosas distintas.
- **No lo pude comprobar:** cómo se siente jugarlo (es lo que tiene que decir Edgar), los cuadros por segundo en un
  iPhone de verdad, el sonido en un teléfono y si las combinaciones de Imo se leen bien en una pantalla pequeña en las
  rondas altas (van en dos filas, con hasta 28 dados).
- **No está hecho:** que el jugador elija sus dados de regalo; «mejorar dados» de otras maneras (cambiar el palo); las
  rivales Miso, Dango y Shibu; decidir los tiros en el servidor del local. **La plantilla de los jefes
  (`guia-personaje/`) marca la zona de los dados de la rival como estaba antes** (una fila corta delante de ella):
  ahora sus combinaciones ocupan todo el ancho de la mesa en una o dos filas, y habrá que rehacer esa hoja antes de
  encargar más arte. `hacer-plantillas.js`, `mesas-limpias.js` y `capturas-informe.js` no se han vuelto a pasar.

## Antes: el reto con dos totales (24/12/2026, por la noche) · *sus reglas cambiaron el 25/12: ver la sección de arriba; los objetos en pixel, la tienda y el menú vienen de aquí*

Edgar cambió las reglas del juego completo (lo demás —menú, pausa, sonido, la Imo nueva, guardar la partida— sigue
igual, y está contado en la sección siguiente):

> «Vamos a cambiar las reglas del juego. Elimina la cinta. Y en su lugar, ahora Imo inicialmente juega una cantidad
> de dados normales y de combo que da un aproximado entre 80 y 120 pts en la primera ronda. ¿Cuál es el truco? Pues,
> nosotros deberemos con 5 jugadas de dados igualar y superar esa puntuación de dados. Ajustaremos la lógica de los
> poderes a esto.»
>
> «Los items de la tienda, que irán justo donde iba la antigua cinta, nos dan mejoras. Usando los mismos items pixel
> de la tienda, pero con efectos diferentes… Calculabot multiplica en 3 el primer dado lanzado. Dado de la suerte:
> ganas 1$ por cada dado de trébol jugado. Señorita mochi: elige un dado de tu mano y 2 dados jugados de Imo:
> intercambien; se activa una vez por ronda… [Imo] tiene mejores dados y sus propios items aleatorios, para resistir
> y atacar nuestras jugadas.»
>
> «Podemos jugar manos de hasta 5 dados, pero cada jugada, Imo suelta un dado extra.»

### Cómo se juega ahora

- **Imo juega primero.** Al empezar la ronda pone sus dados en la mesa, en grupos de 3 (algunos arman un combo: van
  sobre una placa dorada). Lo que suman es **la puntuación a batir**. En la ronda 1, entre 80 y 120.
- **Tengo 5 jugadas**, de **1 a 5 dados** cada una, de una mano de 5. Lo que suma cada jugada se añade a mi total.
  Después de cada jugada la mano se vuelve a llenar. Girar (×2) y descartar (×2) siguen igual.
- **Si con una jugada igualo o supero su total, gano la ronda en el acto.** Si no, **Imo responde: suelta un dado
  más** y su total sube. Si se me acaban las jugadas, se acaba la partida.
- Los dos totales están siempre a la vista, en medio de la mesa: el mío (blanco; se pone verde cuando ya la alcanza) y
  el de ella (amarillo).
- Al ganar: **4 monedas y 1 más por cada jugada que me sobró**, y la tienda. Ya no hay vidas ni cinta.

**Los combos**, con hasta 5 dados (cuenta solo el mejor; una escalera o un color de 4 o 5 dados suman 6 más por dado):

| Par | Color (3 del palo) | Doble par | Escalera (3 seguidos) | Trío | Full | Escalera de color | Póker |
| --- | --- | --- | --- | --- | --- | --- | --- |
| +4 | +8 | +10 | +10 | +14 | +24 | +26 | +36 |

Con 5 dados de la baraja del principio al azar, de cada 100 jugadas: par 22, escalera 11, color 5, doble par 1,5,
trío 1, escalera de color 1, full y póker casi nunca; 59 no arman nada (`comprobar-reglas.mjs`). *(Antes, con 3 dados,
el par sumaba 2 y el trío 10: los subí porque ahora una jugada suma unos 30 puntos y un +2 no se notaba.)*

**Los poderes, en el reto:**

| | |
| --- | --- |
| Estrella | La jugada vale el doble |
| Comodín | Copia mi dado más alto de la jugada |
| Trébol | Relanza mis dados flojos (huecos y 4 o menos) |
| Escudo | **Frena a Imo: no suelta su dado en esta jugada** |
| Calavera | **Rompe el dado más alto de Imo** (su total baja; si era de un combo, el combo se deshace) |
| Dado espejo | Vale lo que el dado más alto que Imo tiene en la mesa |
| Dado ladrón | **Roba su dado más bajo**: se le resta a ella y se me suma a mí |
| Dado fuego | **Quema su mejor combo** (pierde esos puntos) |
| Dado dulce | Me devuelve 1 giro |
| Crítico, picante, doble | Como antes (rayo 20; nunca menos de 6; números dobles) |

### Los objetos (`OBJETOS` y `OBJETOS_RIVAL` en `web/js/reglas.js`)

Son **los dibujos en pixel de la tienda del local** (`assets/objetos/obj-N.png`, copiados a `web/arte/objetos/`
ampliados ×4 sin suavizar), con su mismo nombre y un efecto nuevo para este juego. Los míos se compran en la tienda,
**caben 5**, se ven **sobre el botón de lanzar (donde iba la cinta)** y se pueden vender por la mitad. Los de Edgar son
los tres primeros; los demás los propuse yo.

| Objeto (dibujo) | Lo que hace | Precio |
| --- | --- | --- |
| Calculabot (37) | Mi primer dado vale ×3 (el orden en que toco los dados importa: lleva un «×3») | 8 |
| Dado d20 (71) | +1 moneda por cada dado de tréboles que lance. Es el «dado de la suerte» de Edgar | 5 |
| Señorita mochi (64) | Una vez por ronda: se toca, elijo 1 dado mío y 2 de Imo, y se cambian | 6 |
| Despertador (59) | Mi primera jugada de la ronda vale ×2 | 6 |
| El rey de los juegos (53) | J, Q y K valen 15 | 4 |
| El sol (56) / La luna (57) | Corazones y diamantes valen +3 / picas y tréboles valen +3 | 4 |
| Dado de pan (70) | Mis huecos valen 6 | 3 |
| Par (45) / Trío (46) | Par y doble par valen ×3 / trío, full y póker valen ×3 | 3 |
| Reloj de arena (60) | +1 jugada en cada ronda | 5 |
| Extintor (77) | Apaga el primer dado que suelta Imo en la ronda | 3 |
| Tarro de galletas (65) | Empiezo cada ronda con 15 puntos | 3 |
| Jarra de propinas (67) | +2 monedas al ganar la ronda | 4 |
| Membresía (73) | Todo en la tienda cuesta 1 menos | 4 |

*«Dado de la suerte» no existe en el catálogo de la tienda: su efecto (1 moneda por dado de tréboles) lo había puesto
en el «Trébol de packs»; Edgar eligió en la encuesta 13 el dibujo del «Dado d20», y con ese quedó.*

**Los de Imo** (se ven junto a su nombre; se tocan para saber lo que hacen). Desde la ronda 3 trae siempre su Mando y,
además, otros al azar: 1 en las rondas 4 a 6, 2 en la 7 y la 8, y 3 en la 9 y la 10.

| Objeto (dibujo) | Lo que hace |
| --- | --- |
| Mando de Imo (40) | Lag: un dado de mi mano vale 1 menos en cada jugada (lo de siempre) |
| Control de consola (23) | Suelta 2 dados después de cada jugada, no 1 |
| Pase de arcade (18) | Sus combos valen el doble |
| Omamori de la suerte (19) | Su dado más alto no se puede romper, robar ni cambiar (lleva el amuleto encima) |
| Paraguas (14) | Para mi primer ataque de la ronda (calavera, ladrón, fuego o Señorita mochi) |
| Segunda oportunidad (15) | La primera vez que la alcanzo, suelta 3 dados de golpe |

### Lo que pone Imo en cada ronda (`NIVELES` en `web/js/rival.js`)

| Ronda | Pone (su total al empezar) | El dado que suelta vale | Dados especiales | Objetos |
| --- | --- | --- | --- | --- |
| 1 | 80 a 120 | de 2 a 6 | – | – |
| 2 | 95 a 130 | de 2 a 8 | – | – |
| 3 | 115 a 150 | 2 o más | – | Mando |
| 4 | 130 a 165 | 4 o más | picante | Mando + 1 |
| 5 | 145 a 185 | 5 o más | picante | Mando + 1 |
| 6 | 165 a 205 | 6 o más | picante, doble | Mando + 1 |
| 7 | 185 a 230 | 7 o más | picante, doble | Mando + 2 |
| 8 | 205 a 255 | 8 o más | picante, doble, crítico | Mando + 2 |
| 9 | 230 a 280 | 9 o más | picante, doble, crítico | Mando + 3 |
| 10 | 255 a 310 | 10 o más | picante ×2, doble, crítico | Mando + 3 |

Sus dados se sortean hasta que el total cae en ese margen (el Pase de arcade va encima: con él pone algo más). Sus
dados nunca muestran un hueco. En su mesa caben 9 grupos en dos filas; la de delante deja un hueco en medio para los
totales.

### La tienda, ahora

Las 5 caras (escudo 2, trébol 1, estrella 3, calavera 2, comodín 2), los 7 dados (3 cada uno; el dulce, 4), el
duplicador (2), la tijera (1), +1 giro (3), +1 descarte (3), **Mano de 6** (6: un dado más en la mano) y los 15
objetos. De las 4 ofertas, la primera es siempre una cara (si queda un hueco) y **la segunda, un objeto** (si cabe
otro). Ya no se venden corazones ni escudos de entrada.

### Qué tan difícil queda (`node herramientas/laboratorio-del-reto.mjs corrida partidas=800`, ±4 puntos)

De cada 100 partidas, las que ganan las 10 rondas, y hasta qué ronda llegan de media:

| | Gana | Llega a la ronda | De cada 100 que juegan cada ronda, la ganan |
| --- | --- | --- | --- |
| **Con cabeza y comprando con sentido** | **26** | 7,9 | 97 99 97 94 96 91 87 83 66 73 |
| Con cabeza, comprando al azar | 19 | 7,3 | 97 98 95 91 92 91 79 79 65 66 |
| Con cabeza, sin comprar objetos | 0 | 5,7 | 97 98 92 84 82 64 42 32 7 0 |
| Con cabeza, sin comprar nada | 0 | 4,0 | 97 95 73 48 29 9 0 |
| En automático (lanza su mano sin girar ni descartar), comprando con sentido | 1 | 4,2 | 90 88 73 63 73 65 49 57 45 29 |

- «Con cabeza»: gira y descarta sus dados flojos, ordena sus dados para el Calculabot, guarda una estrella para una
  mano mejor y usa la Señorita mochi. Es la misma dificultad que tenía el juego anterior (26 de cada 100).
- **Sin objetos no se llega al final**: son los que hacen la partida, como pidió Edgar.
- La ronda 1 la gana 97 de cada 100 veces quien gira sus huecos, y 90 quien no toca nada. Para eso el dado que suelta
  Imo en las rondas 1 y 2 es bajo (hasta 6 y hasta 8); con dados normales la ronda 1 se perdía 1 de cada 5 veces.
- **Lo que más ayuda** (`… articulos nivel=4`, puntos de más por ronda): Calculabot +99 (por eso cuesta 8),
  Despertador +43, Sol o Luna +31, Mano de 6 +28, Rey +27, dado dulce +24, Dado de pan +22, Reloj de arena +20.

### Lo que decidí yo (Edgar puede cambiarlo)

- Igualar ya es ganar («igualar y superar»), y se gana en el acto, sin esperar a gastar las 5 jugadas.
- Sin vidas: si no la alcanzo, se acaba la partida.
- El Calculabot triplica el primer dado **que vale algo** (si el primero que toco es una estrella, pasa al siguiente).
- El «dado de trébol» del Dado d20 es un dado **del palo de tréboles** que muestra una carta (no la cara de
  habilidad «trébol»).
- La Señorita mochi: mi dado ocupa el sitio del primero de los suyos y cuenta para ella con lo que muestra (por eso
  conviene darle un hueco); sus dos dados vienen a mi mano, a la vista, para lanzarlos una vez (la mano pasa a tener 6).
- El escudo ya no para un golpe: frena el dado de Imo. Los escudos comprados «para la ronda» y los corazones se fueron.
- Los 12 objetos que no dictó Edgar, sus precios y los 6 de Imo.
- Los combos nuevos (doble par, full y póker) y lo que suma cada uno.
- Dos efectos de sonido que ya no tenían uso (empate y cinta) se quitaron: quedan 46.

### Lo que respondió Edgar (encuesta 13, 24/12/2026)

- **Las pantallas nuevas:** «La pruebo y te digo». Todavía no están aprobadas.
- **Si se acaban las jugadas sin alcanzarla:** se acaba la partida (como estaba).
- **El dibujo del «dado de la suerte»:** el **Dado d20** (ya está puesto).
- **El Calculabot:** se queda en ×3 y caro (8 monedas).

### Lo comprobado (24/12/2026) y lo que no

- `node herramientas/comprobar-reglas.mjs`: **1.235.952 cuentas** revisadas con otra calculadora
  (`calculadora-aparte.mjs`, que busca el mejor combo mirando todos los subgrupos de dados): la baraja, todas las
  combinaciones de 1 a 3 cartas y 300.000 manos de 4 y 5, 120.000 jugadas con objetos al azar, la mesa de Imo (lo que
  le hacen la calavera, el ladrón, el fuego y la Señorita mochi; su Pase, su Omamori y su Paraguas), la tienda y los
  10 niveles. **0 no cuadran.**
- `node herramientas/jugar-solo.mjs` (el robot, tocando la pantalla): en 12 tandas, **39 partidas**
  (166 rondas, 677 jugadas, 457 respuestas de Imo, 66 ataques míos, 47 veces frenada, 23 segundas oportunidades, 10
  cambios de la Señorita mochi, 319 giros, 228 descartes, 134 tiendas con 234 compras y 37 ventas; 5 partidas ganadas
  enteras): **0 fallos del juego** y 0 errores de la página. Las 5 últimas partidas (21 rondas, 80 jugadas) son con el
  código tal como quedó; las demás, con el juego igual salvo dos retoques (que Imo suelte dados bajos en las rondas 1
  y 2, y que su total baje paso a paso con cada ataque). El único fallo que salió era del propio robot (no contaba el
  rayo al revisar un comodín de Imo) y se corrigió. Incluye salir al menú desde la pausa y «Continuar»; «Continuar»
  desde la tienda se probó aparte (vuelve a la misma tienda, con las mismas ofertas). Después de cambiar el dibujo
  del «dado de la suerte» al Dado d20 jugó una partida más con ese objeto (7 rondas, 22 jugadas): sin fallos.
- **El laboratorio y el juego dicen lo mismo:** el robot jugando «con cabeza» (como el jugador del laboratorio,
  comprando al azar) llegó de media a la ronda 7,8 en 6 partidas y ganó 2; el laboratorio dice ronda 7,3 y 19 de
  cada 100.
- **El revisor detecta errores:** se le metieron tres a propósito a las reglas (un full mal definido, el sol sumando
  a otros palos y la calavera rompiendo un dado protegido) y saltaron los tres (74.302, 26.313 y 945 cuentas).
- `node herramientas/comprobar-tiros.js`: 22.500 tiros, todos cayeron en lo decidido; 0 cuadros hundidos de 2.016.416.
- **Sonido:** de los 46 efectos, el robot pidió 43; los otros tres (cerrar, hoja y soltar) son de botones que no toca.
- **Cuánto dura:** a velocidad normal y con 1,2 s de pausa por toque, 5 rondas duraron 5 minutos: cerca de 1 minuto
  por ronda (más lo que una persona tarde en pensar y en comprar).
- Capturas de cada pantalla a 844 × 390 y 667 × 375 (`capturas-del-juego.js`): sin errores de la página.
- **No lo pude comprobar:** cómo se siente jugarlo (es lo que tiene que decir Edgar), los cuadros por segundo en un
  iPhone de verdad, el sonido en un teléfono y si los dados de Imo se leen bien en una pantalla pequeña cuando son
  muchos (en las rondas altas van en dos filas, a la mitad del tamaño de los míos).
- **No está hecho:** «mejorar dados» (subir una carta, cambiar el palo) y el resto de «más dados en juego» que Edgar
  eligió en la encuesta 12 (solo entró la Mano de 6); las rivales Miso, Dango y Shibu; decidir los tiros en el
  servidor del local.

## El juego completo: 10 rondas con tienda, menú, sonido y la Imo nueva (24/12/2026) · *sus reglas (choque a la vez, vidas y cinta) cambiaron esa misma noche: ver arriba; el menú, la pausa, el sonido y la Imo nueva siguen igual*

Es lo que hay hoy en `web/`. Las reglas de cada choque son las de la sección siguiente; esto es lo que las envuelve.

### La partida

- **Se empieza desde cero.** La baraja de 12 dados (3 de cada palo, con las 52 cartas) trae **20 huecos** donde antes iban
  las caras de habilidad: 1 en el dado 1 de cada palo y 2 en los dados 2 y 3. Un hueco no vale nada, y el trébol lo relanza.
- **10 rondas.** Cada ronda es un duelo a **3 de vida** contra Imo en el nivel de esa ronda. La vida vuelve a 3 en cada
  ronda; los giros y los descartes (2 y 2) también. **Si se pierde una ronda, se acaba la partida.**
- **Monedas.** Al ganar una ronda: **4 monedas y 1 más por cada corazón que quede**. Después se abre la tienda.
- **La tienda** enseña 4 ofertas (si queda algún hueco, la primera es siempre una cara) y cambiarlas cuesta 1 moneda.
  Lo comprado se queda toda la partida, salvo el escudo de entrada, que es para la ronda siguiente.

| En la tienda | Qué hace | Monedas |
| --- | --- | --- |
| Cara de trébol · calavera · escudo, estrella o comodín | Llena el primer hueco libre del dado que se toque | 1 · 2 · 3 |
| Dado espejo, crítico o fuego · picante, doble, ladrón o dulce | Un dado especial más en el saco | 3 · 4 |
| Duplicador | Copia un dado propio, con lo que lleve | 3 |
| Tijera | Saca un dado del saco (nunca menos de 8) | 1 |
| +1 giro · +1 descarte | En cada ronda (hasta 4) | 3 |
| +1 corazón | En cada ronda (hasta 5) | 9 |
| Escudo de entrada | Se empieza la ronda siguiente con un escudo (1 como mucho) | 5 |

- **La dificultad** está en `web/js/rival.js` (`NIVELES`): cuántos huecos trae llenos la rival, qué dados especiales, con
  cuántos escudos y giros empieza, si usa su «−1» y cuántas veces juega sin pensar.

| Ronda | Huecos llenos | Dados especiales | Escudos · giros | «−1» | Descuidos |
| --- | --- | --- | --- | --- | --- |
| 1 · 2 | 0 · 1 | ninguno | 0 · 0 | no | 50 % · 45 % |
| 3 · 4 | 2 · 3 | ninguno | 0 · 0 | sí | 40 % · 35 % |
| 5 · 6 | 4 · 6 | picante | 0 · 1 | sí | 30 % · 25 % |
| 7 · 8 | 7 · 8 | picante y doble | 0 · 1 y 2 | sí | 20 % · 15 % |
| 9 · 10 | 10 · 12 | picante, doble y crítico (y espejo en la 10) | 1 · 2 | sí | 10 % · 5 % |

- **Lo medido** (`herramientas/laboratorio-de-decisiones.mjs corrida`, 300 partidas por fila, ±5 puntos; política de
  compra «primero aguantar»): en automático se terminan las 10 rondas 4 de cada 100 veces (se llega de media a la ronda
  5,3); con tres consejos, 13 (ronda 6,5); pensando cada choque, 26 (ronda 7,0). Sin comprar nada, 1 de cada 100. Una ronda
  son 3 o 4 choques. El robot, que no se para a pensar, tarda entre 30 y 45 s por ronda a velocidad normal.

### El menú, la pausa y lo que se guarda

- **Portada**: «Jugar», «Cómo se juega» y tres botones redondos (música, sonidos y pantalla completa). Detrás se ve la
  mesa vacía y a Imo, que espera. Con una partida a medias aparece «Continuar · Ronda N de 10» (y «Jugar» pasa a ser
  «Partida nueva»). Arriba a la derecha, el récord.
- **Pausa** (el botón redondo de arriba a la derecha): música, sonidos, pantalla completa, «Seguir», «Reglas» y «Salir al
  menú». Al pie quedaron, pequeños, los botones de la prueba técnica (cuadros por segundo y calidad, «Rival» con el
  maniquí de medidas y «Aspecto»).
- **Se guarda en el teléfono** (`localStorage`; si el navegador no deja, el juego sigue igual): la partida al empezar cada
  ronda y en la tienda (`dados-partida`), el récord (`dados-record`: la ronda más lejana, o el mejor tiempo si se ganó) y
  si la música y los sonidos están encendidos (`dados-sonido`). «Continuar» vuelve al principio de la ronda (o a la
  tienda, con las mismas ofertas). Al terminar la partida, la guardada se borra.
- **Pantalla completa**: usa la función del navegador (Android y computadora; en Android además pide la pantalla en
  horizontal). **Un iPhone no deja que una página ocupe toda la pantalla**: ahí solo se consigue guardando el juego en
  la pantalla de inicio (trae `manifest.webmanifest`, icono y las etiquetas de Apple), y eso pide que el juego tenga su
  propia dirección. Dentro de la página de vista previa de Claude no se puede.
- Con cosas pedidas por la dirección (`?ronda=`, `?tienda=1`, `?mano=`… o `?jugar=1`) se entra directo a jugar, sin
  portada: lo usan las pruebas y las capturas.

### El sonido (`web/js/sonido.js`)

- **La música** es un archivo, `web/audio/musica.mp3`, que se repite. Sale de `Avila_night_2.mp3` (de Edgar): se le quitó
  el silencio del final (7 s) para que se repita seguido, se bajó 4,5 dB para dejar sitio a los efectos y se guardó a
  96 kbps: 2,3 MB en vez de 7,9. Empieza con el primer toque (los teléfonos no dejan sonar nada antes) y se calla al
  salir de la página. **No está en el repositorio, que es público, hasta que Edgar diga si puede estar**: sin el archivo el
  juego funciona igual, sin música.
- **Los efectos** son 48 y los fabrica el propio juego con osciladores y ruido: no hay archivos. Cada cosa que pasa tiene
  el suyo: tocar un botón, elegir y soltar un dado, los dados que llegan, girar, descartar, lanzar, cada bote de cada
  dado en la mesa, la rival que empuja y destapa, cada dado que se suma (una nota que sube), la jugada (un arpegio más
  largo cuanto más vale), la estrella, el comodín, la calavera, el trébol, el espejo, el rayo, el fuego, el «−1», ganar,
  perder o empatar el choque, el golpe, el corazón roto, la cura, el escudo, el bloqueo, el robo, el premio, la cinta,
  las monedas, comprar, la cara que encaja, la tijera, cambiar ofertas, empezar ronda, ganar ronda, perder y ganar la
  partida. Lo que dice Imo suena como unos pitidos cortos (su «voz»), tantos como palabras.
- Música y efectos se apagan por separado.

### La Imo nueva

- Los dibujos entregados se preparan con `python3 herramientas/preparar-arte.py <carpeta> imo`: recorta cada uno a lo que
  ocupa (lo que queda bien por debajo del borde de la mesa no se ve nunca), lo guarda en WebP en `web/arte/imo/` y escribe
  `web/js/arte-imo.js` con el sitio de cada recorte en el lienzo. Los 10 dibujos quietos pesan 0,4 MB. La espera animada
  se deja a 12 cuadros por segundo: 2,7 MB en vez de 11,5; llega después de lo demás y, mientras, se ve la postura quieta.
- Cada momento del juego tiene su dibujo (`IMO.caras` en `web/js/rival.js`): espera · feliz (saluda, va confiada, gana un
  escudo, roba) · ojos cerrados (ya eligió) · pensando (gira, empate) · apenada (va floja, pierde un choque, le roban,
  le queda poca vida) · lanzando, con la mano por encima de la mesa · victoria (gana un choque o la partida) ·
  derrotada, sobre la mesa (pierde la ronda).
- Cada dibujo es una imagen ya puesta en su sitio; al cambiar de cara se espera a que la nueva esté lista para pintarse,
  y así no parpadea. El globo de lo que dice se aparta según la postura (`globo`), para no taparle un brazo.

### Lo que decidí yo (Edgar puede cambiarlo)

- «Dados normales» = los 12 dados de póker con sus huecos vacíos. La pantalla de «elige 3 dados» desapareció.
- La vida vuelve a 3 en cada ronda; perder una ronda acaba la partida; las monedas (4 + corazones), los precios, los
  topes y los niveles de la rival. Están afinados con el laboratorio y son fáciles de mover.
- El nombre «Duelo de Dados» (サイコロ バトル) es provisional.
- «Continuar» repite la ronda desde su principio (no guarda el choque a medias).
- Las ideas de tienda que Edgar pidió y todavía no están hechas: amuletos que cambian una regla toda la partida, subir
  una carta, cambiar el palo de un dado, mano de 6, lanzar 4 dados, un seguro contra perder una ronda, una lupa para ver
  un dado de la rival, saltar un premio de la cinta, un dado de oro que da monedas y vender lo comprado.

### Lo comprobado (24/12/2026) y lo que no

- `node herramientas/comprobar-reglas.mjs`: 353.316 cuentas revisadas con otra calculadora (baraja con huecos, jugadas,
  tienda, precios, topes, ofertas y niveles): ninguna falla.
- `node herramientas/comprobar-tiros.js`: 22.500 tiros, todos caen en lo decidido; ningún cuadro hundido en la mesa.
- `node herramientas/jugar-solo.js` (el robot, tocando la pantalla como una persona): con el código tal como quedó, 11 partidas
  enteras (8 desde la portada y 3 empezando en la ronda 8 con el saco ya armado): 53 rondas, 167 choques y 42 tiendas,
  **sin ningún fallo**; dos de esas partidas se ganaron enteras, 10 de 10. Incluye salir al menú desde la pausa y
  continuar. Antes, mientras se armaba, otras 22 partidas en cinco tandas (una a velocidad normal), también sin fallos
  del juego. En una de esas tandas el robot dio 34 avisos por una cuenta mal llevada por el propio robot (el escudo
  de entrada, al empezar directo en una ronda); corregido el robot, la misma tanda pasó limpia. En las tandas del robot
  el juego pidió 45 de sus 48 efectos de sonido; los otros tres (cerrar y pasar la página de las reglas, y el fuego que
  quema un escudo) se provocaron a mano y también se pidieron.
- **No comprobado:** cómo suenan la música y los efectos en un teléfono de verdad (el robot solo ve que cada cosa pide
  su efecto y que la música arranca), los cuadros por segundo en un iPhone, la pantalla completa en un teléfono y cómo
  se siente con una persona.

## Las reglas que se están probando: «Choque a la vez» con la cinta de premios y el mazo de 12 dados de póker (23/12/2026)

Están en `web/js/reglas.js`, sin dibujos, para que el servidor del local pueda usar el mismo archivo.

> **Ojo (24/12):** desde la partida de 10 rondas, las 20 caras de habilidad **ya no vienen puestas** en la baraja: son
> huecos que se llenan en la tienda (la rival los trae llenos según su nivel). La vida es **3 por ronda**, no 5; los 2
> giros y los 2 descartes son **por ronda**; y los dados especiales **se compran** (ya no se eligen 3 antes de jugar).
> Lo demás de esta sección (el choque, la cinta, lo que vale cada carta, las jugadas, girar y descartar) sigue igual.

- **Los dados son cartas** (idea de Edgar). La baraja son **12 dados de 6 caras, 3 de cada palo** (el «mazo B», un dado
  por palo, que Edgar eligió): entre todos tienen las **52 cartas** (A, 2 al 10, J, Q y K de picas, corazones, diamantes
  y tréboles) y **20 caras de habilidad** (72 caras).
  - **Lo que valen:** los números, lo que marcan; **J, Q y K valen 10; la A vale 11**.
  - **Cuántos dados hacen falta:** las 52 cartas caben justas en 9 dados de 6 caras (54 caras: sobran 2). Con 1 o 2
    caras de habilidad en cada dado, como pidió Edgar, hacen falta 12.
  - **Los tres dados de cada palo:**

    | Dado | Sus cartas | Caras de habilidad |
    | --- | --- | --- |
    | 1 | A, 2, 5, 8 y J | 1 |
    | 2 | 3, 6, 9 y Q | 2 |
    | 3 | 4, 7, 10 y K | 2 |

    Las cartas van saltando de tres en tres para que tres cartas seguidas del mismo palo caigan en tres dados distintos
    y se pueda armar la escalera de color (todas, del 2-3-4 al Q-K-A; la única que no se puede es la A-2-3 del mismo
    palo, porque la A y el 2 comparten dado).
  - **Las caras de habilidad** son 20: **4 de cada una**, una de cada una en cada palo.

    | Cara | Qué hace | En qué dados va |
    | --- | --- | --- |
    | Escudo | Te salva del próximo golpe. | picas 1, corazones 3, diamantes 3 y tréboles 2 |
    | Trébol | Tus dados que valen 4 o menos se lanzan otra vez. | picas 2, corazones 1, diamantes 3 y tréboles 3 |
    | Estrella | Tu suma vale el doble. | picas 2, corazones 2, diamantes 1 y tréboles 3 |
    | Calavera | Si ganas, tu golpe quita 1 más. | picas 3, corazones 2, diamantes 2 y tréboles 1 |
    | Comodín | Copia tu dado más alto de ese choque, con su carta y su palo. Solo, vale 10. | picas 3, corazones 3, diamantes 2 y tréboles 2 |

  - Los palos van en cuatro colores, para verlos de un vistazo: picas (azul noche), corazones (rosa), diamantes (azul)
    y tréboles (verde). Los dados de la baraja son de color crema; los de la rival, amarillo claro. Cada cara de
    habilidad va en su propio color.
- **Antes de la partida eliges 3 dados especiales** entre 5 que se te ofrecen (de los 7). Van a tu saco junto a los
  12 dados de tu baraja: 15 dados.
- Cada jugador tiene **5 de vida**, una **mano de 5 dados** y el resto en su **saco**.
- **Los dados de la mano ya muestran lo que valen.** Lo que muestra cada dado sale al azar cuando llega a la mano,
  y se lanza con ese mismo resultado. Los de la rival se ven **tapados** (un cubo con «?»).
- **Dos cambios, con un botón cada uno** (junto a la vida; «Descartar» arriba y «Girar» debajo). Se eligen de 1 a 5
  dados de la mano y se pulsa el botón; cada uso gasta 1, sean 1 o 5 dados.
  - **Girar** (2 por partida): los dados elegidos **se lanzan otra vez en la mano**: se voltean y cambia lo que
    muestran. Siguen siendo los mismos dados.
  - **Descartar** (2 por partida): los dados elegidos **salen de la mano hacia el saco y llegan otros tantos del saco**.
    Los descartados no pueden volver en ese mismo turno.
- **El saco se llena en cada turno:** al empezar cada turno, todo lo usado en la mesa y todo lo descartado vuelve al
  saco, que se baraja, y después llegan 2 dados a la mano (sin pasar de 5). Un dado que acabas de lanzar puede volver a
  salir enseguida. **La partida solo termina por vida.**
- **La cinta.** Cada choque se juega por un **premio que está a la vista**, y se ven **los dos que vienen**. Quien gana
  el choque se lo lleva. Hay tres: **golpe** (quita 1 de vida), **golpe doble** (quita 2) y **ladrón** (quita 1 y roba
  un dado de la otra mano). De cada 9 premios salen 3 golpes, 4 golpes dobles y 2 ladrones. Si hay empate, el premio
  pasa de largo. Los dados buenos son el dinero: cada uno decide en qué premio los gasta.
- **El choque:**
  1. La rival elige primero, a escondidas (antes puede girar sus dados), y **empuja sus dados tapados**: se ve cuántos
     son y **cuáles son** (la tapa toma el color del dado y lleva su marca: su palo si es de la baraja, o la marca de su
     dado especial), pero no lo que marcan. Ya no los cambia. La cara que pone es una pista: confiada si va fuerte
     **para la cantidad de dados que empujó**, preocupada si va floja. Imo dice la verdad 4 de cada 5 veces.
  2. El jugador elige **de 1 a 3 dados** (antes puede girar o descartar). El botón de lanzar le dice cuánto suman y qué
     jugada arman («Escalera de color +20 · suman 50»).
  3. **Los dos lanzan a la vez.**
- **Primero las sumas:** lo que valen los dados + la jugada y, si hay estrella, todo por 2.

  | Jugada | Con qué | Suma |
  | --- | --- | --- |
  | Par | 2 iguales | +2 |
  | Color | 3 del mismo palo | +6 |
  | Escalera | 3 seguidos | +8 |
  | Trío | 3 iguales | +10 |
  | Escalera de color | 3 seguidos del mismo palo | +20 |

  **Para las jugadas cuenta la carta, no lo que vale:** una J y una Q valen 10 las dos, pero no son par. En la escalera
  la A va antes del 2 (A-2-3) o después de la K (Q-K-A). El color y la escalera piden justo 3 dados que sumen. Los
  dados especiales no tienen palo: sus números hacen par, trío y escalera con las cartas (un 10 es un 10, no una K),
  pero nunca color. Al lanzar 3 dados de la baraja al azar sale par 21 de cada 100 veces, color 2,2, escalera 1,5, trío
  1,2 y escalera de color 0,1; en 62 de cada 100 tiros sale alguna cara de habilidad (`comprobar-reglas.mjs`).
- **Luego el golpe:** quien saca menos pierde **la vida que diga el premio** (1, o 2 con el golpe doble), y 1 más si
  quien gana tiene una calavera en la mesa. Un escudo guardado para el golpe entero.
- **Cada rival tiene una habilidad.** La de Imo se llama «Lag»: en cada choque, un dado de la mano del jugador queda
  marcado con «−1» y vale 1 menos si se lanza en ese choque. Solo baja la suma: la carta sigue siendo la misma para las
  jugadas. Si giras ese dado, la marca sigue en él; si lo descartas, se va con él.
- **Imo, en esta prueba «más difícil»** (`web/js/rival.js`): lleva 19 dados (su baraja de 12 y los 7 dados especiales),
  **empieza con 1 escudo**, **tiene 2 giros** (si tiene 2 o más dados flojos, de 4 o menos, los lanza otra vez; se ve
  que lo hace, no lo que le sale) y **mira la cinta**: con un golpe doble en juego va más veces con todo; si el golpe
  doble es el que viene, suelta poco y guarda. Nunca juega sin pensar. No descarta. En su placa dice «Nivel 3».

**Los 7 dados especiales.** Sus números van del 2 al 16, a la par de las cartas.

| Dado | Caras | Efecto |
| --- | --- | --- |
| Espejo | 6 espejos | Vale lo mismo que el dado más alto que lanzó tu rival en ese choque (el rayo cuenta 20, la A 11 y las figuras 10). Copia el número, no la carta ni el palo. Si no lanzó nada que valga, no vale nada. |
| Ladrón | 2, 4, 6, 8, 10 y 12 | Suma su número. Si ganas el choque con él en la mesa, robas un dado al azar de la mano de tu rival: pasa a tu mano, lo lanzas una vez y vuelve al saco de su dueño. |
| Dulce | 2, 4, 6, 8, 10 y 12 | Suma su número. Si ganas el choque con él en la mesa, recuperas 1 de vida (sin pasar de 5). |
| Fuego | 2, 4, 6, 8, 10 y 12 | Suma su número. Si ganas el choque con él en la mesa, quemas el escudo de tu rival: el golpe pega igual. |
| Crítico | 20 caras: tres veces cada par del 2 al 12, y 2 rayos | El rayo vale 20. |
| Picante | 6, 8, 8, 10, 10 y 12 | Nunca saca menos de 6. |
| Doble | 4 caras: 4, 8, 12 y 16 | Sus números ya vienen dobles. |

- **Detalles.** La marca «−1» de Imo solo resta a las cartas y a los números (no al comodín, al espejo ni al rayo), y
  un dado marcado no baja de 0. El espejo copia la cara que se ve en el dado del rival, aunque ese dado lleve el «−1».
  El comodín copia lo que vale mi dado más alto, ya con su marca; si dos valen lo mismo, copia la carta más alta (una K
  antes que un 10). Un espejo que copia un 8 hace par con otro 8; uno que copia el 10 de una K es un 10, no una K. El
  trébol relanza los dados que valen 4 o menos (los 2, 3 y 4): la A vale 11 y no se relanza. El fuego quema un escudo y
  el golpe entra entero. El dulce y el ladrón no actúan si el choque ya terminó la partida. Un dado robado conserva su
  color: se ve de quién es. Si Imo te roba un dado, queda a la vista en su mano.
- **Los sacos.** El jugador: 15 dados (los 12 de su baraja y los 3 especiales que elige; en la primera partida sus 3
  elegidos salen en la primera mano). Imo: 19 dados (su baraja de 12 y picante, doble, espejo, crítico, ladrón, fuego y
  dulce).
- **Qué tan difícil queda** (`node herramientas/laboratorio-de-decisiones.mjs juego 400 14 3 elige`, 400 partidas,
  eligiendo al azar 3 de los 5 dados ofrecidos; margen de ±5): jugando **en automático se gana 29 de cada 100** (28 en
  2.000 partidas); siguiendo los tres consejos, 43; **pensando cada choque, 69**. De las partidas que pierde quien
  juega por costumbre, 61 de cada 100 se podían ganar con la misma suerte. Lanzar siempre 2 dados gana 19; siempre 3,
  31. Dura unos 7 choques. Es la misma zona de dificultad que Edgar aprobó (27, 42 y 74 con la baraja de 9 dados): no
  hizo falta tocar a Imo.
- **Cuánto pesa cada pieza** (2.000 partidas cada una, automático y consejos): sin giros ni descartes, 19 y 32 (los dos
  cambios valen unos 9 puntos); con 4 giros y ningún descarte, 28 y 42; con 4 descartes y ningún giro, 29 y 40 (girar y
  descartar ayudan lo mismo); usándolos desde el primer dado flojo en vez de esperar a tener dos, 32 y 46. Imo sin giros,
  39 y 48; sin su escudo, 36 y 54; con su baraja sola, 49 y 54. Con tantas caras de escudo en la baraja, 28 de cada 100
  golpes los para un escudo.
- **Falta medir de nuevo qué dados conviene elegir**, y que el laboratorio sepa girar y descartar para buscar una
  jugada (hoy solo cambia sus dados flojos), que es justo lo que hace una persona.

**Poco texto** (lo pidió Edgar): en la pantalla de juego ya no hay párrafos.

- **Lo que se quitó:** las notas que explicaban cada efecto la primera vez, las frases de la guía del primer minuto
  (queda una: «Toca tus dados y lanza.», y las flechas), los nombres de los premios en la cinta, las palabras «Saco»,
  «Luego», «Después» y «Este choque», la prueba de que el tiro estaba decidido («Lanzaste… cayó igual») y la frase del
  final.
- **Lo que cuentan los dados:** al sumar, cada dado salta hacia el total y le manda lo que vale; al girar, se levantan,
  se voltean y caen mostrando otra cara; al descartar, vuelan al saco y de él salen los nuevos; al terminar el choque,
  los dados de la mesa vuelven volando al saco de su dueño, y su número late. El comodín recibe la carta que copia; el
  escudo vuela a la placa; el premio vuela de la cinta a quien perdió.
- **Los premios de la cinta se dibujan con corazones:** «−♥» (golpe), «−♥♥» (golpe doble) y antifaz con «−♥» (ladrón).
- **Los botones de la prueba** (calidad, rival y aspecto de la mesa) van plegados detrás de un botón de tres puntos,
  arriba a la derecha.
- **La hoja de reglas** (botón «Reglas») es de dibujos: cartas pequeñas, símbolos y tres o cuatro palabras por regla.
- **Lo que queda escrito:** lo que dice Imo (es su personaje), los nombres de los dos botones, el botón de lanzar con
  la jugada y la suma, los nombres de las jugadas al armarlas, quién gana el choque y una línea corta al tocar una cara
  de habilidad o un dado especial (se va sola en 3 segundos).

Decisiones mías al armar el mazo de 12 dados, que Edgar puede cambiar:

- **Cómo van las 13 cartas de un palo en sus tres dados** (de tres en tres, para que haya escaleras de color).
- **Los cuatro dados de símbolo de antes** (calavera, moneda, verde y escudo) ya no se ofrecen: sus caras van ahora en
  los dados de la baraja. Quedan 7 dados especiales para elegir 3.
- **Para las jugadas cuenta la carta, no lo que vale**, y la A va alta o baja en la escalera.
- **El «−1» de Imo baja lo que vale el dado y no cambia la carta.** Antes cambiaba el número y podía romper o armar una
  jugada; con las figuras (J, Q, K) eso ya no tenía sentido.
- **Un comodín solo vale 10** (antes, 13, lo que valía un rey).
- **El trébol relanza los dados que valen 4 o menos** (igual que antes: ahora son los 2, 3 y 4).
- **Imo solo gira** (2 giros); no descarta. Su saco: la baraja nueva de 12 dados y los mismos 7 especiales de antes.
- **El número del saco cuenta todos los dados que no están en la mano**, también los descartados (ya volvieron al saco,
  aunque no se puedan robar hasta el próximo turno). Así el número sube cuando un dado entra y baja cuando sale.
- **El saco está detrás de su letrero:** el del jugador, abajo a la izquierda; el de Imo, arriba a la izquierda. Ahí
  vuelan los dados.
- **Los puntos de las jugadas no cambiaron** (par +2, color +6, escalera +8, trío +10, escalera de color +20).

Decisiones mías al armar la cinta (siguen igual): la cinta va sobre el botón de lanzar (abajo, el premio de este
choque; arriba, pequeños, los dos que vienen, con flechas que dicen hacia dónde avanza) y al empezar cada choque el
premio aparece grande en medio de la mesa y vuela a su sitio; en pantallas menos anchas la cinta va en pequeño, para no
tapar los dados de Imo; los dados que Imo empuja salen de su bandeja y se ponen en fila, más grandes, con «?» arriba y
su marca en la cara que mira al jugador; en la primera partida, con la guía, los tres primeros premios son golpe, golpe
doble y ladrón; si alguien gana el premio ladrón llevando además el dado ladrón, roba un solo dado; Imo gira al
empezar el choque, antes de elegir, y nunca gira menos de 2 dados.

Otras decisiones mías que Edgar puede cambiar: la calavera, la estrella, el trébol y el escudo valen 0 en la suma; el
escudo se guarda hasta que llega un golpe; la marca «−1» cae en un dado que muestre una carta y cambia de dado en cada
choque; el espejo de Imo lo estima en 8 al elegir (no sabe lo que vas a lanzar).
**Aceptadas por Edgar el 23/12:** la calavera se suma al golpe (con el golpe doble puede quitar hasta 3); se ve cuántos
dados empuja la rival antes de elegir; para girar o descartar se pueden elegir hasta los 5 dados, pero al choque van 3.

**Cómo juega Imo (nivel 3):** casi siempre lanza sus dos mejores dados y un tercero si suma 6 o más; 1 de cada 5
veces va con todo; pocas veces suelta su peor dado (o un escudo) y guarda los buenos. Con un golpe doble en juego va
con todo casi la mitad de las veces; si el golpe doble es el premio que viene, suelta y guarda 1 de cada 3. Cuenta sus
jugadas: si tiene un color o una escalera, los ve. Su cara depende de cuántos dados empujó: confiada si cree que suman
10, 20 o 33 o más (con 1, 2 o 3 dados); preocupada si suman 3, 12 o 23 o menos. Los números están en `web/js/rival.js`
(`juega` y `pista`), para que cada rival tenga los suyos.

**Lo medido con estas reglas** (23/12/2026, de madrugada): el robot jugó 60 partidas y 323 choques con el mazo de 12 dados, sin
fallos (las 11 últimas, 61 choques, con la versión final, después del último ajuste de los vuelos al saco). Juega al
azar y casi nunca gana: de las 49 partidas de las que guardé el resultado, ganó 1 y perdió 48. Contra esta Imo, sin
pensar casi no se gana. En 40 de ellas, a toda velocidad, giró 59 veces (159 dados) y descartó 56 (166 dados); Imo giró 23 veces. Vio 60 pares, 13
escaleras, 5 tríos, 1 color y 1 escalera de color; 114 figuras, 36 ases y 32 comodines; y las caras de habilidad
salieron entre 27 y 37 veces cada una. El fuego quemó 7 escudos, el dulce curó 6 veces y hubo 54 robos. A velocidad normal,
«pensando» 3 segundos por jugada, tres partidas duraron 34 s (3 choques), 1 min 32 s (8) y 1 min 51 s (9). Revisa, con su propia calculadora y su propia copia de la baraja
escrita cara por cara: la oferta de 5 dados especiales, que el saco sean los 12 de la baraja y los 3 elegidos, que
girar cambie solo los dados elegidos y a caras que esos dados tienen, que al descartar salgan los elegidos y lleguen
otros tantos distintos, que al empezar cada turno no quede nada fuera del saco y que el número del saco diga lo que
hay, la carta y el palo de cada dado lanzado, lo que vale (las figuras 10 y la A 11), el comodín, la jugada y el
total, el premio de la cinta, el golpe, el robo, el escudo y los giros de Imo, y que de sus dados empujados se vea el
tipo correcto. Las reglas: 350.338 cuentas cuadran (`comprobar-reglas.mjs`: la baraja completa, sus 20 caras de
habilidad, todas las combinaciones de 1, 2 y 3 cartas, los números de los especiales mezclados con las cartas, el
comodín, el espejo, el trébol y la marca «−1»). Los tiros: 23.700 tiros de todos los dados, incluidos los 12 de la
baraja, cayeron en lo decidido, sin ningún cuadro hundido en la mesa (`comprobar-tiros.js`). La hoja de reglas cabe
entera, sin deslizar, en 844 × 390, 667 × 375 y 932 × 430. **No medido:** los cuadros por segundo en un teléfono de
verdad, y la dificultad con una persona jugando (lo de arriba son robots).

**Los números de antes** (la baraja de 9 dados con los dos repartos A y B: 322.648 cuentas, 72 partidas del robot; y
los dados del 1 al 6: 39.367 cuentas) están en la historia de este archivo y en la página de propuestas.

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

Lo que muestra cada dado **se decide cuando llega a la mano** (y otra vez al girarlo, o al relanzar por el
trébol). En el juego real lo decidirá y lo guardará el servidor del local; aquí lo hace
`web/js/servidor-de-prueba.js`. Al lanzar, el teléfono solo anima: el vuelo se calcula hacia atrás, parte de cómo
debe quedar el dado y arma un vuelo, dos rebotes y unas vueltas que terminan exactamente ahí (`planearTiro` en
`web/js/dados.js`, `_planear` en `godot/main.gd`). La pantalla comprueba que el dado cayó en lo decidido (ya no lo
enseña con un letrero, para no llenar la pantalla de texto; lo revisan el robot y `comprobar-tiros.js`).

## Solo horizontal

- Navegador en horizontal: ocupa toda la pantalla.
- Teléfono en vertical, o con el giro de pantalla bloqueado: el juego se dibuja girado y basta con voltear
  el teléfono (iPhone no deja bloquear el giro desde una página, por eso no se depende de eso).
- Computadora con una ventana alta: una franja horizontal centrada.

## La rival

Imo va dibujada en el **lienzo de pantalla completa** (1920 × 1080 px, con el borde de la mesa en y = 623), con la
primera entrega del arte de los jefes (24/12/2026): una espera animada y una postura por momento, dos de ellas con
la capa «encima» de la mesa (la mano al lanzar y los brazos cuando se rinde). Ver «La Imo nueva», más arriba. Se ve de
la cintura para arriba, en una capa propia **detrás** de la mesa 3D: en ese mismo lugar puede ir después un modelo
Live2D sin tocar la mesa. Cambia de dibujo, hace un gesto con el cuerpo, saca una etiqueta y dice una frase. (Antes
usaba su sticker de la bandeja, de `assets/imo/`; ya no está en `web/arte/`.)

Cualquier rival nueva se entrega igual: en el lienzo y con sus dos capas, «detrás» y «encima» de la mesa. El juego ya
las coloca (`web/js/rival.js`) y `herramientas/preparar-arte.py` las recorta y las aligera. La plantilla, las medidas
y un maniquí de prueba están en `guia-personaje/` (once posturas); el maniquí se ve en el juego con el botón de prueba
«Rival» (en la pausa, al pie), con `?pose=<postura>` o `?plantilla=1`, o, en la página publicada, con
`#maniqui-<postura>` o `#plantilla`.

## Probar en la computadora

```bash
node herramientas/servidor.js web 8082          # y abrir http://localhost:8082
```

Los dados normales se llaman por su palo: `picas20`, `corazones20`, `diamantes20` y `treboles20` (todos son de 20
caras). Se empieza con 20, cinco de cada palo. Los especiales: `dorado`, `neon`, `electro`, `dulce`, `espejo`, `ladron`,
`picante` y `doble`.

Direcciones útiles: el juego abre en la portada, con la mesa de la rival (Imo: sala de juegos); `#ramen`, `#cafe`,
`#arcade` o `#prueba` al final eligen otra mesa; `?calidad=0`, `1` o `2` fija la calidad (2 es el modo liviano).
`?jugar=1` entra directo a jugar, sin portada. Para empezar más adelante: `?ronda=6`, `?monedas=12` y
`?compras=cara-escudo:0,dado-picante,objeto-calculabot,ficha-roja,vuelta` (lo ya comprado; tras «:», a qué dado propio
se aplica; `vuelta` = una vuelta más por ronda). `?premio=1` y `?tienda=1` abren el premio de los tres o la tienda nada más empezar; `?trato=angel:cara-estrella,johnny:fichas-roja-verde,diablo:objeto-par`
(también `angel:oro`, `johnny:dado-neon-roja` y `diablo:oro`) y `?oferta=objeto-calculabot,ficha-roja` fijan lo que
ofrecen la primera vez. Para sacar capturas de una jugada concreta
están `?dados=picas20,doble,…` (los dados con los que se empieza), `?mano=` (`#6` = mi dado número 6), `?caras=10.j.q.v.9`
(lo que muestra mi primera mano: un número; a, j, q, k; v = una cara vacía; c = calavera, e = estrella, t = trébol,
s = escudo, w = comodín, m = espejo, r = rayo), `?re=` (lo que sale al relanzar por el trébol), `?giro=k.9` (lo que sale
la primera vez que doy la vuelta), `?vida=40` (la vida de Imo en la primera ronda) y `?cuadro=4,2/s,5/o2//nc,K` (su
cuadro, casilla por casilla: una carta del 2 al 10, J, Q, K o A = un dado normal; `s` = escudo, `o2` = dado dorado de 2,
`nc`, `nb`, `nf` = dado negativo con candado, flecha o equis), explicados al principio de `web/js/main.js`. `?limpio=1`
esconde el botón de pausa y `?vel=6` lo acelera todo. Cualquiera de estos entra directo a jugar.

Comprobaciones:

```bash
node herramientas/comprobar-reglas.mjs                 # las reglas contra otra calculadora (calculadora-aparte.mjs): dados, combos, objetos, el trébol, las habilidades, el cuadro de cada ronda, golpes enteros, dados negativos, las vueltas, el premio de los tres y la tienda
node herramientas/comprobar-tiros.js <url>             # miles de tiros de todos los dados: caen en lo decidido y no se hunden
node herramientas/jugar-solo.mjs "<url>?jugar=1&vel=6" 8 0.85 0.7 0.15   # un robot juega 8 partidas enteras tocando la pantalla y revisa cada cosa. Los números: partidas; cuántas veces lanza su mejor jugada; en cuántas partidas cuida sus dados (así llega lejos); y cuántas veces cierra el juego y pulsa «Continuar»
node herramientas/jugar-solo.mjs "<url>?jugar=1&vel=6&ronda=8&monedas=15&dados=picas20,…&compras=objeto-calculabot,cara-estrella:0,…" 5   # lo mismo, empezando en una ronda alta con lo que se quiera probar
PARAR=1 node herramientas/jugar-solo.mjs "<url>?jugar=1&vel=6" 3          # se detiene en el primer fallo
node herramientas/capturas-del-juego.js <url> <carpeta> [todo|fijas|ronda|especial|jefa|finales|estrecha] [escala=2]   # las capturas del juego
node herramientas/laboratorio-del-duelo.mjs partidas n=400   # robots sin pantalla: cuántas partidas gana y hasta qué ronda llega cada manera de jugar y de comprar
node herramientas/laboratorio-del-duelo.mjs rondas n=500     # ronda por ronda: cuántas veces se gana, con cuántas jugadas, cuántas vueltas usa y cuánta vida le sobra
node herramientas/laboratorio-del-duelo.mjs primera n=500    # la primera ronda: con cuántas jugadas se gana
node herramientas/laboratorio-del-duelo.mjs objetos n=250    # lo que aporta cada objeto si se tiene desde el principio
node herramientas/laboratorio-del-duelo.mjs dados n=250      # lo que aportan los dados especiales, las habilidades, las fichas y las vueltas
node herramientas/laboratorio-del-duelo.mjs calibrar objetivo=100,94,83,…   # busca la vida de Imo en cada ronda para que quien piensa gane lo que se le pide
python3 herramientas/preparar-arte.py <carpeta entregada> imo   # recorta y aligera los dibujos de una rival y escribe web/js/arte-imo.js
python3 herramientas/hacer-icono.py <imo-feliz.png> web          # el icono del juego
node herramientas/hacer-plantillas.js <url> guia-personaje   # rehace la plantilla, el maniquí y las medidas
node herramientas/mesas-limpias.js <url> guia-personaje      # la mesa limpia de cada jefe (es de antes de la portada: no se ha vuelto a pasar)
node herramientas/capturas-informe.js <url> <carpeta> …      # las capturas de versiones anteriores (es de las reglas de antes: no sirve tal cual)
node herramientas/hacer-encargo.js                           # pasa la hoja de encargo de los jefes a PDF
```

Los laboratorios de las reglas de antes (`laboratorio-de-reglas.mjs` y `laboratorio-de-decisiones.mjs`: el choque a la
vez, la cinta y las vidas; `laboratorio-del-reto.mjs`: el reto) y los robots de antes se quitaron al cambiar las reglas:
están en el historial de git (hasta los commits `1db7eed` y `797a992`). Lo que midieron sigue contado más abajo, como
historia.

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
- **Que Edgar pruebe el duelo con dados de 20 caras** y diga: si prefiere esta versión o la de dados de 6 (commit
  `5ce8515`), si las habilidades ocupan 3 caras vacías o 1, si los dados se leen bien en su teléfono y la dificultad.
- **Que Edgar pruebe el mazo de 12 dados** y diga: si las pantallas con poco texto se entienden solas, si girar y
  descartar se sienten bien con 2 y 2, si la mano se amplía (propuso hasta 7 dados), si los puntos de las jugadas le
  gustan, y la dificultad.
- Que el laboratorio sepa girar y descartar para buscar un color o una escalera, y volver a medir qué dados conviene elegir.
- La plantilla de `guia-personaje/` marca las zonas que ocupan los letreros como estaban antes de este cambio: la placa
  del jugador ahora es un poco más alta (dos botones, uno sobre otro) y los botones de la prueba van plegados. No cambia
  nada del sitio de la rival; rehacerla (`hacer-plantillas.js`) cuando la pantalla quede firme.
- «Dónde se te fue» (al terminar, los choques que más costaron): Edgar no la eligió por ahora. «La olla»: para otra rival.
- La plantilla del personaje (`guia-personaje/`) marca la zona de los dados de la rival como una bandeja pequeña; con el duelo, su cuadro de 5 casillas ocupa una franja ancha delante de ella (de lado a lado; con la jefa, dos filas) y los dados de la casilla de cada jugada bajan a la línea de juego: hay que revisar la plantilla antes de encargar a Miso, Dango y Shibu.
- La tienda (comprar dados con puntos, con un precio según lo que ayuda cada dado) y los premios. Elegir 3 dados entre
  5 antes de la partida es su primer paso.
- Dar a cada rival su saco y su forma de jugar (los números de Imo ya están aparte, en `rival.js`). Un nivel más fácil para quien empieza.
- Pasar las reglas nuevas a la versión de Godot, si se decide seguir con Godot.
- Que el servidor del local decida los tiros y guarde las partidas. Hoy, al «Continuar», la ronda vuelve a empezar con la misma suerte (la semilla de la ronda se guarda con la partida), pero quien ya la jugó sabe lo que viene: el servidor es el que puede impedir repetirla.
- La animación de los jefes: Edgar quiere que sus movimientos parezcan técnica de anime, con la referencia de «Drunken Goddess Reflux» solo para la manera de moverse (23/12/2026). El encargo para el diseñador ya está (`guia-personaje/encargo-jefes.pdf`); falta que llegue el arte y ponerlo en el juego. Con nombres y efectos propios, sin copiar personajes ni poses de nadie.
- Las mesas de Miso y Dango ya existen; faltan sus sacos, su habilidad y sus frases (hoy la única rival armada es Imo). Shibu también es jefe (novena encuesta) y está en el encargo: falta que Edgar diga en qué mesa juega.
