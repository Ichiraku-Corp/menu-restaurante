# Mesa de dados 3D · prueba técnica

Juego de dados para los clientes de Ichiraku: se juega en el teléfono, **solo en horizontal**, en una mesa
cara a cara contra una rival que hace caras y habla. Esta carpeta es la **prueba técnica**: no está
conectada a la carta, a la caja, a la base ni a los puntos reales.

## Qué hay aquí

| Carpeta | Qué es |
| --- | --- |
| `web/` | La prueba hecha directo para el navegador (three.js recortado). Trae las reglas actuales («Choque a la vez» con la cinta de premios y el mazo de 12 dados de póker, con girar y descartar), la pantalla para elegir 3 dados especiales y tres aspectos de mesa (barra de ramen, café dulce y sala de juegos). |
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

## Las reglas que se están probando: «Choque a la vez» con la cinta de premios y el mazo de 12 dados de póker (23/12/2026)

Están en `web/js/reglas.js`, sin dibujos, para que el servidor del local pueda usar el mismo archivo.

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

Los 12 dados de la baraja se llaman `picas1`, `picas2`, `picas3`, `corazones1`… `treboles3` (el 1 lleva A, 2, 5, 8 y J;
el 2, 3, 6, 9 y Q; el 3, 4, 7, 10 y K). Ya no hay dos repartos: quedó el B, el que eligió Edgar.

Direcciones útiles: el juego abre en la mesa de la rival (Imo: sala de juegos); `#ramen`, `#cafe`, `#arcade` o
`#prueba` al final eligen otra; `?calidad=0`, `1` o `2` fija
la calidad (2 es el modo liviano). Para sacar capturas de una jugada concreta están `?mano=`, `?rival=`,
`?caras=`, `?re=`, `?giro=`, `?llegan=`, `?lag=`, `?imo=`, `?vida=`, `?escudos=`, `?dados=` (mis 3 dados, sin pasar por la
pantalla de elegir), `?oferta=` y `?cinta=` (explicados al principio de `web/js/main.js`). `?limpio=1` esconde los
botones de la prueba.

Comprobaciones:

```bash
node herramientas/comprobar-reglas.mjs                 # todas las combinaciones de dados contra otra calculadora
node herramientas/comprobar-tiros.js <url>             # miles de tiros de todos los dados: caen en lo decidido y no se hunden
node herramientas/jugar-solo.js "<url>?vel=4" 10       # un robot juega 10 partidas y revisa cada jugada
node herramientas/jugar-solo.js "<url>" 3 3000         # a velocidad normal y «pensando» 3 s: lo que dura una partida
node herramientas/capturas-informe.js <url> <carpeta> poker,cambios   # las capturas del mazo de 12 dados y de girar y descartar (los otros grupos son de antes)
node herramientas/hacer-plantillas.js <url> guia-personaje   # rehace la plantilla, el maniquí y las medidas
node herramientas/mesas-limpias.js <url> guia-personaje      # la mesa limpia de cada jefe (Miso, Dango e Imo), a pantalla completa
node herramientas/hacer-encargo.js                           # pasa la hoja de encargo de los jefes a PDF
node herramientas/laboratorio-de-reglas.mjs 400 10 hoy,repartoBono,choque,farol   # robots que comparan juegos de reglas, sin dibujar nada
node herramientas/laboratorio-de-decisiones.mjs juego 400 14 3 elige                    # cuánto pesa decidir bien con lo que hay en el juego, eligiendo 3 dados al azar (añadir «tabla» para ver cómo juega el que piensa)
node herramientas/laboratorio-de-decisiones.mjs juego 1000 14 3 elige corto jugadas     # rápido: solo el automático y los consejos, cada cuánto sale cada jugada y lo que suele sumar Imo
node herramientas/laboratorio-de-decisiones.mjs juego 1000 14 3 elige corto sacoImo=picante+doble escudoImo=2   # probar otro saco y otras ventajas para Imo
node herramientas/laboratorio-de-decisiones.mjs juego 1000 14 3 elige corto giros=0 descartes=4 imoGira=0        # probar otros giros y descartes (giraCon=1 y descartaCon=1: usarlos desde el primer dado flojo)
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
- **Que Edgar pruebe el mazo de 12 dados** y diga: si las pantallas con poco texto se entienden solas, si girar y
  descartar se sienten bien con 2 y 2, si la mano se amplía (propuso hasta 7 dados), si los puntos de las jugadas le
  gustan, y la dificultad.
- Que el laboratorio sepa girar y descartar para buscar un color o una escalera, y volver a medir qué dados conviene elegir.
- La plantilla de `guia-personaje/` marca las zonas que ocupan los letreros como estaban antes de este cambio: la placa
  del jugador ahora es un poco más alta (dos botones, uno sobre otro) y los botones de la prueba van plegados. No cambia
  nada del sitio de la rival; rehacerla (`hacer-plantillas.js`) cuando la pantalla quede firme.
- «Dónde se te fue» (al terminar, los choques que más costaron): Edgar no la eligió por ahora. «La olla»: para otra rival.
- Rehacer entero el informe (`informe/`) con capturas de las reglas nuevas: hoy trae arriba el mazo de 12 dados, girar y descartar; las demás capturas son de antes (y los grupos viejos de `capturas-informe.js` todavía piden el dado normal y los letreros de antes).
- La tienda (comprar dados con puntos, con un precio según lo que ayuda cada dado) y los premios. Elegir 3 dados entre
  5 antes de la partida es su primer paso.
- Dar a cada rival su saco y su forma de jugar (los números de Imo ya están aparte, en `rival.js`). Un nivel más fácil para quien empieza.
- Pasar las reglas nuevas a la versión de Godot, si se decide seguir con Godot.
- Que el servidor del local decida los tiros y guarde las partidas.
- La animación de los jefes: Edgar quiere que sus movimientos parezcan técnica de anime, con la referencia de «Drunken Goddess Reflux» solo para la manera de moverse (23/12/2026). El encargo para el diseñador ya está (`guia-personaje/encargo-jefes.pdf`); falta que llegue el arte y ponerlo en el juego. Con nombres y efectos propios, sin copiar personajes ni poses de nadie.
- Las mesas de Miso y Dango ya existen; faltan sus sacos, su habilidad y sus frases (hoy la única rival armada es Imo). Shibu también es jefe (novena encuesta) y está en el encargo: falta que Edgar diga en qué mesa juega.
