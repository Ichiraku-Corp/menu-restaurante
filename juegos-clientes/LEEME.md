# Juegos para los clientes · propuestas y pruebas

El 28/12/2026, después de probar el juego de dados (`juego-dados/`), Edgar escribió:

> «Mi idea de los dados no me gusta. Te cedo el control para que me presentes juegos que podamos hacer para los
> clientes.»

Se le presentaron cinco propuestas (`propuestas/`) y respondió: **«Debo probarlos para decidir.»** Por eso ahora hay
una **prueba jugable** corta de cada uno, todas en una misma página: la «sala de juegos» (`pruebas/`).

**Son pruebas para sentir cada idea, no juegos terminados.** Nada toca la carta, la caja, la base ni los puntos, y
nada se guarda.

## Lo que dijo Edgar al probarlas

El 28/12/2026, después de jugarlas: **«La mesa 7 y Marcha están divertidos. Gracias por eso. Luego retomamos.»**

- De las otras tres («¿Pica o no pica?», «El tazón perfecto» y «Palillos») no dijo nada: no se sabe si no le gustaron
  o si solo no las comentó.
- Todavía no decidió cuál se hace. Cuando retome, toca preguntárselo con una encuesta.
- Nota de Claude: las dos que le gustaron son las de Miso y Dango, y de cada una hay una sola ilustración. Un juego
  completo con ellas pediría más dibujos.

## Qué hay aquí

| Carpeta | Qué es |
| --- | --- |
| `pruebas/index.html` | **La sala de pruebas:** el menú y las cinco pruebas jugables, para teléfono en horizontal. |
| `pruebas/js/` | `sala.js` (lo común: la pantalla, los sonidos, la explicación y el cartel del final), `main.js` (el menú) y un archivo por prueba. Las reglas que se miden van aparte: `pica-reglas.js`, `tazon-reglas.js` y `marcha-reglas.js`. |
| `pruebas/arte/`, `pruebas/fuentes/` | Copias del arte del local que usan las pruebas (Imo, Miso, Dango, Shibu, las tres mesas y los dibujos en pixel) y la letra Poppins. |
| `propuestas/index.html` | La página de propuestas para Edgar: los cinco juegos, la tabla que los compara, la recomendación y las ideas en reserva. |
| `propuestas/img/` | Un dibujo de cómo se vería cada juego (no son capturas) y la portada con Miso, Dango, Imo y Shibu. |
| `propuestas/laminas.html` | El origen de esos dibujos: cinco pantallas de teléfono en horizontal (844 × 390) armadas con el arte que ya existe. |
| `propuestas/fondos/` | El fondo limpio de las tres mesas del juego de dados (barra de ramen, café dulce y sala de juegos). |
| `herramientas/` | Los laboratorios (`laboratorio-pica.mjs`, `laboratorio-tazon.mjs`, `laboratorio-marcha.mjs`), el robot (`probar-pruebas.js`), las capturas (`mirar.js`, `capturas-entrega.js`) y lo de los dibujos (`fondos-mesas.js`, `sacar-laminas.js`). |

## Las pruebas jugables

### Cómo abrirlas

```bash
node juego-dados/herramientas/servidor.js juegos-clientes/pruebas 8084     # y abrir http://localhost:8084/
```

- Todo se dibuja en una pantalla fija de 844 × 390 que se agranda o se achica entera. Con el teléfono en vertical se
  dibuja girada: basta voltearlo.
- Cada prueba empieza con una explicación de tres pasos y termina con un cartel («Otra vez» / «Probar otro juego»).
  El botón ✕ pide tocarlo dos veces para salir.
- Los sonidos están hechos por código (no hay archivos de sonido ni música).
- `?vel=3` hace que todo vaya 3 veces más rápido: lo usan los robots.

### Lo que hace cada prueba (y lo que cambió frente a la propuesta)

| # | Prueba | Cómo se juega | Lo que cambió al hacerla |
| --- | --- | --- | --- |
| 1 | **¿Pica o no pica?** (Imo) | 3 platos de 5 gyozas; en cada plato pican 2. Imo ofrece una y dice «pica» o «no pica». Comer una buena: +1. Pasarle una que pica: +2. Cualquier fallo: +2 para Imo. «¿Segura?» una vez por plato. Gana quien tenga más puntos. | **Ya no hay corazones.** Con corazones, el laboratorio mostró que pasarle todo a Imo ganaba siempre. Al ganar, Imo sube de nivel (3 niveles): miente más y se le nota menos. |
| 2 | **El tazón perfecto** (Miso) | 5 clientes. Cada uno tiene un antojo (carne, sabor a mar, vegetales o cremoso). Pasan 8 ingredientes **de uno en uno** y caben 5: «al tazón» o «pasa». Lo del antojo vale 3 y lo demás 1. Con los 4 ingredientes de un plato de la carta, el tazón vale el doble. De 1 a 3 estrellas por cliente, comparado con el mejor tazón que se podía. | **Los ingredientes pasan de uno en uno** (antes: los 8 a la vista y elegir 5). Con todo a la vista la respuesta era siempre la misma: armar la receta. No hay libro de recetas todavía: las 6 recetas están siempre a la vista. |
| 3 | **¡Marcha!** (Miso) | Un turno de 75 segundos. Cuelgan hasta 3 pedidos; se arman tocando sus ingredientes en orden. Propina: 2, +1 si sale rápido, +1 con 3 seguidos y +2 con 6. | Un error no quema el plato: le quita paciencia al cliente y corta la racha. Quien deja la barra vacía recibe el siguiente pedido enseguida (así ir rápido rinde más). |
| 4 | **Palillos** (Shibu) | Dos jugadores en un teléfono, o uno contra Shibu. Cae una gyoza: quien toca primero su lado gana el punto. Tocar antes de tiempo o caer en la trampa le da el punto al otro. Gana quien llegue a 5. | Cuatro clases de ronda: normal, «solo la dorada», «la verde no: es wasabi» y el amago («¡YA… casi!»). Contra Shibu, él se apura cuando va perdiendo y a veces cae en la trampa. |
| 5 | **La mesa 7** (Dango) | 6 pedidos, de 3 a 6 platos. Se ven, se tapan y, desde el tercero, dos se cambian de sitio. Se toca un plato de la bandeja y luego a quien lo pidió. 3 corazones. | Se toca en vez de arrastrar. |

### Lo que midieron los laboratorios

Los laboratorios juegan miles de veces sin pantalla, con «jugadores» que siguen una manera fija de jugar. Sirven para
ver que no gane siempre la jugada fácil. Leen las señales sin fallar: una persona lo hará peor.

**¿Pica o no pica?** (`node juegos-clientes/herramientas/laboratorio-pica.mjs 20000`, partidas ganadas):

| Manera de jugar | Nivel 1 | Nivel 2 | Nivel 3 |
| --- | --- | --- | --- |
| Al azar | 23 % | 24 % | 24 % |
| Se las come todas · se las pasa todas | 0 % · 0 % | 0 % · 0 % | 0 % · 0 % |
| Le cree siempre | 47 % | 32 % | 23 % |
| Le cree, pero lleva la cuenta de las que pican | 83 % | 73 % | 66 % |
| Le mira la cara | 100 % | 98 % | 93 % |

**El tazón perfecto** (`node juegos-clientes/herramientas/laboratorio-tazon.mjs 20000`; el mejor tazón posible vale
26 puntos en promedio):

| Manera de jugar | Puntos (del mejor posible) | Logra la receta | Clientes con 3 estrellas |
| --- | --- | --- | --- |
| Al azar | 48 % | 8 % | 5 % |
| Solo el antojo | 58 % | 5 % | 7 % |
| Solo la receta | 72 % | 74 % | 42 % |
| Las dos cosas | 75 % | 65 % | 49 % |

Con los 8 ingredientes a la vista, «solo la receta» sacaba el 99 % del mejor tazón (con la receta valiendo ×1,5, ×2 o
×3): por eso se cambió.

**¡Marcha!** (`node juegos-clientes/herramientas/laboratorio-marcha.mjs 3000`, propina de un turno):

| Jugador | Propina | Pedidos servidos |
| --- | --- | --- |
| Toca al azar | 4 | 2 de 21 |
| Primera vez (1,15 s por toque, falla 1 de cada 10) | 24 | 9 de 18 |
| Normal (0,75 s por toque) | 75 | 19 de 21 |
| Ya le agarró el ritmo (0,5 s) | 105 | 25 de 26 |
| Experto (0,33 s) | 164 | 36 de 36 |

Las notas del final: «Turno difícil» (menos de 50), «Buen turno» (50 o más) y «¡Turno de leyenda!» (100 o más).

**Palillos** y **La mesa 7** no tienen laboratorio: dependen de los reflejos y de la memoria de una persona.

### Lo que comprobó el robot

`node juegos-clientes/herramientas/probar-pruebas.js [ancho] [alto] [carpeta de capturas]` (con la carpeta servida en
el puerto 8084). Abre la página en un navegador sin ventana y toca los botones de verdad. En cada corrida:

- Juega **12 partidas enteras**: cada prueba jugada bien y jugada mal (comerse todas las gyozas, dejar pasar todos los
  ingredientes, no tocar nada en ¡Marcha!, no tocar o adelantarse siempre en Palillos, equivocarse siempre en la mesa 7),
  más Palillos de dos.
- Revisa que no haya errores ni archivos sin cargar, que las explicaciones y los carteles quepan, que cada partida
  llegue a su final y que **las cuentas cuadren** (marcadores, puntos, estrellas, propinas y corazones).
- Sale a media partida de las cinco pruebas con el ✕ y revisa que no quede nada andando; prueba «Volver», «Otra vez»
  y el botón de sonido.

El 28/12/2026 pasó **sin fallos** en tres pantallas: 844 × 390, 667 × 375 y 390 × 844 (vertical, girada).

### Lo que no se comprobó

- **Cómo se sienten en la mano**, en un teléfono de verdad o en un iPhone. Sobre todo los reflejos de Palillos (con
  dos dedos a la vez en la pantalla) y el ritmo de ¡Marcha!.
- **Los sonidos:** el robot ve que se piden, pero nadie los ha oído.
- **Si son divertidos y qué tan difíciles son para una persona.** Los tiempos de reacción de Shibu, lo que dura
  cada plato a la vista en la mesa 7 y la paciencia de los clientes de ¡Marcha! son estimaciones.
- Son pruebas cortas: no tienen música, ni progreso guardado, ni más dibujos de Miso y Dango que el que existe.

### Sacar las capturas

```bash
ESCALA=2 node juegos-clientes/herramientas/mirar.js <carpeta> juegos-clientes/herramientas/capturas-entrega.js 844 390 2
```

## Por qué creo que los dados no cuajaron

Es la opinión de Claude después de la semana de pruebas; Edgar la puede corregir.

- **Había que leer para entenderlo:** combos, habilidades, fichas y 24 objetos.
- **Una partida era larga** para quien espera su comida: nueve rondas con tienda.
- **No era de Ichiraku:** dados y póker, nada del ramen ni del local.

## Lo que se buscó en cada juego

Que se entienda sin leer · que dure de 1 a 3 minutos · que sea de Ichiraku (ramen, maids y Shibu) · que se gane por
jugar bien y no por suerte · que sirva solo y con la mesa.

## Los cinco juegos, como se propusieron

| # | Juego | Con quién | Clase de diversión | En una frase | Tamaño |
| --- | --- | --- | --- | --- | --- |
| 1 | **¿Pica o no pica?** | Imo · sala de juegos | Leer la cara | Imo sirve gyozas; algunas llevan wasabi; dice si pican… y a veces miente | Pequeño |
| 2 | **El tazón perfecto** | Miso · barra de ramen | Decidir y arriesgar | Llega un cliente con un antojo; pasan 8 ingredientes y caben 5 | Mediano |
| 3 | **¡Marcha!** | Miso · barra de ramen | Rapidez | Entran pedidos; se arma cada plato tocando sus ingredientes | Mediano |
| 4 | **Palillos** | Shibu de árbitro · para dos | Reflejos | El teléfono va en el centro de la mesa; quien toque primero se lleva la gyoza | Pequeño |
| 5 | **La mesa 7** | Dango · café dulce | Memoria | Dango toma el pedido; hay que llevar cada plato a quien lo pidió | Pequeño |

«Tamaño» es cuánto trabajo hay hasta tener un juego completo (pequeño: mucho menos que el juego de dados; mediano: más
o menos como su primera versión). No son plazos.

### 1 · ¿Pica o no pica?

- Cada plato trae 5 gyozas y **exactamente 2 pican**. Imo ofrece una y dice «pica» o «no pica».
- El jugador decide: **se la come** (buena: +1) o **se la pasa a Imo** (si pica, se quema ella y el jugador gana 2).
  Si falla, Imo gana 2. (En la propuesta se perdía un corazón; se cambió al medirlo.)
- La gracia: se puede llevar la cuenta de las que pican, y cada rival miente a su manera (se aprende a leerla).
  Una vez por plato se le puede preguntar «¿Segura?» para volver a verle la cara.
- Se aprovecha la Imo de pantalla completa con sus dibujos y su globo.
- El riesgo: que leerle la cara se sienta como adivinar. Medido con robots: quien lee las señales gana casi siempre y
  quien adivina gana 1 de cada 4 veces. Falta verlo con personas.

### 2 · El tazón perfecto

- Miso dice el antojo del cliente. Pasan 8 ingredientes de uno en uno y caben 5. (En la propuesta se elegían 5 con los 8
  a la vista; se cambió al medirlo.)
- Si se juntan los ingredientes de un plato de la carta, aparece la receta y el tazón vale el doble. La idea del libro
  de recetas descubiertas (el libro es la carta de Ichiraku) queda para el juego completo.
- Las recetas del juego salen de platos conocidos de la carta pública, **no** de las recetas reales de la gestión.
- El riesgo: que se complique como los dados. Regla fija: al principio, nada de tienda ni de objetos.

### 3 · ¡Marcha!

- Cuelgan pedidos con su plato, sus ingredientes y la paciencia del cliente. Se tocan los ingredientes en orden y el
  plato sale. Los pedidos seguidos dan propina. Un turno dura 75 segundos en la prueba.
- El riesgo: tiene prisa (puede cansar a quien quiere relajarse) y cómo se sienten los toques hay que probarlo en un
  teléfono de verdad.

### 4 · Palillos

- Dos jugadores, un teléfono en el centro de la mesa, un dedo de cada uno en su lado. Cae una gyoza: quien toque
  primero se la lleva. Shibu pone trampas («solo la dorada», «la verde no»). Quien toca antes de tiempo, la pierde.
  Gana quien llegue a 5. También se puede jugar solo, contra Shibu.
- El riesgo: solo se disfruta de verdad entre dos, y los reflejos hay que sentirlos en un teléfono de verdad.

### 5 · La mesa 7

- Cada cliente muestra su plato unos segundos; los platos se esconden; se lleva cada plato a quien lo pidió. En cada
  ronda hay más clientes, y a veces se cambian de puesto.
- El riesgo: es el menos novedoso de los cinco.

## La recomendación de Claude

Empezar por **«¿Pica o no pica?»**: es el más pequeño, usa lo mejor que ya hay (Imo y sus caras), se puede comprobar
con robots y permite ver pronto si a los clientes les gusta jugar con Imo. Después, **«Palillos»** (para las mesas de
dos) y **«El tazón perfecto»** (el juego grande, el que enseña la carta). Todos caben bajo un mismo techo: una «sala de
juegos de Ichiraku» con una sola entrada, donde cada maid tiene su juego. La decisión es de Edgar, después de probarlos.

## Ideas en reserva

- **La bandeja:** llevar una torre de tazones a la mesa sin que se caiga. Depende de cómo se siente en el dedo.
- **Reparto en moto:** Dango reparte ramen sin derramar el caldo. Necesita muchos dibujos nuevos de Dango.
- **Shibu pregunta:** preguntas para toda la mesa. Hay que escribir y revisar muchas preguntas.
- **El álbum de la carta:** no es un juego: cada plato que el cliente pide le da su figurita. Toca el sistema del
  local: iría después y con la aprobación de Edgar.
- **Un juego de cartas de estrategia:** fuera a propósito; es largo de aprender para quien espera su comida.

## El arte que hay para estos juegos

- **Imo:** el arte de pantalla completa del juego de dados (`juego-dados/web/arte/imo/`): 8 dibujos (base, ojos
  cerrados, feliz, apenada, pensando, victoria, lanzando y derrotada) y una espera animada.
- **Shibu:** 18 poses y su cara (`assets/shibu/`).
- **Miso y Dango:** una ilustración de cada una (`assets/maids/`). Para sus juegos harían falta más dibujos (la hoja de
  encargo está en `juego-dados/guia-personaje/`).
- **Ingredientes y platos en pixel** (`assets/drops/`): 41 ingredientes y 47 platos, del juego del personal. Si Edgar
  prefiere que el juego de los clientes no los comparta, se cambian.
- **Las tres mesas** del juego de dados: la barra de ramen, el café dulce y la sala de juegos.

## Lo que se aprovecha del juego de dados

Las tres mesas, la Imo de pantalla completa con su globo, el sonido y la música, la portada, la pausa y la pantalla
completa, guardar la partida, los logros y la colección, los robots de prueba y la hoja para encargar el arte de los
jefes. El juego de dados queda guardado como está (`juego-dados/` y sus páginas de vista previa).

## Límites que se respetan

- Sin dinero real, sin premios pagados y sin presionar a nadie para que vuelva.
- Solo el arte del local. Ningún personaje ajeno y ningún juego copiado.
- Nada se conecta a la caja, a la base ni a los puntos sin la aprobación de Edgar.
- Todos son en horizontal, como pidió Edgar al principio.

## Lo que no se sabe

- Cuál les va a gustar a los clientes: solo se sabe poniéndoles uno delante.
- Cómo se siente cada juego en la mano: Claude no puede probarlo. Los juegos de reglas (1 y 2) se comprueban bien
  con robots; los de pulso, reflejos y memoria (3, 4 y 5) dependen más de las pruebas de Edgar.

## Rehacer los dibujos de las propuestas

```bash
node juego-dados/herramientas/servidor.js juego-dados/web 8082      # el juego de dados, para sacar los fondos
node juegos-clientes/herramientas/fondos-mesas.js http://localhost:8082/ <carpeta>   # fondo-ramen.png, fondo-cafe.png y fondo-arcade.png
node juegos-clientes/herramientas/sacar-laminas.js "$PWD/juegos-clientes/propuestas/laminas.html" <carpeta>   # una imagen por lámina
```

La página usa los fondos y las láminas en WebP.
