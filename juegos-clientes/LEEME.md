# Juegos para los clientes · propuestas

El 28/12/2026, después de probar el juego de dados (`juego-dados/`), Edgar escribió:

> «Mi idea de los dados no me gusta. Te cedo el control para que me presentes juegos que podamos hacer para los
> clientes.»

Esta carpeta guarda lo que se le presentó. **Son propuestas: ningún juego de aquí está hecho todavía.** Nada toca la
carta, la caja, la base ni los puntos.

## Qué hay aquí

| Carpeta | Qué es |
| --- | --- |
| `propuestas/index.html` | La página de propuestas para Edgar: los cinco juegos, la tabla que los compara, la recomendación y las ideas en reserva. |
| `propuestas/img/` | Un dibujo de cómo se vería cada juego (no son capturas) y la portada con Miso, Dango, Imo y Shibu. |
| `propuestas/laminas.html` | El origen de esos dibujos: cinco pantallas de teléfono en horizontal (844 × 390) armadas con el arte que ya existe. |
| `propuestas/fondos/` | El fondo limpio de las tres mesas del juego de dados (barra de ramen, café dulce y sala de juegos). |
| `herramientas/` | `fondos-mesas.js` saca esos fondos del juego de dados; `sacar-laminas.js` pasa las láminas a imagen. |

## Por qué creo que los dados no cuajaron

Es la opinión de Claude después de la semana de pruebas; Edgar la puede corregir.

- **Había que leer para entenderlo:** combos, habilidades, fichas y 24 objetos.
- **Una partida era larga** para quien espera su comida: nueve rondas con tienda.
- **No era de Ichiraku:** dados y póker, nada del ramen ni del local.

## Lo que se buscó en cada juego

Que se entienda sin leer · que dure de 1 a 3 minutos · que sea de Ichiraku (ramen, maids y Shibu) · que se gane por
jugar bien y no por suerte · que sirva solo y con la mesa.

## Los cinco juegos

| # | Juego | Con quién | Clase de diversión | En una frase | Tamaño |
| --- | --- | --- | --- | --- | --- |
| 1 | **¿Pica o no pica?** | Imo · sala de juegos | Leer la cara | Imo sirve gyozas; algunas llevan wasabi; dice si pican… y a veces miente | Pequeño |
| 2 | **El tazón perfecto** | Miso · barra de ramen | Pensar y combinar | Llega un cliente con un antojo; de 8 ingredientes se eligen 5 | Mediano |
| 3 | **¡Marcha!** | Miso · barra de ramen | Rapidez | Entran pedidos; se arma cada plato tocando sus ingredientes | Mediano |
| 4 | **Palillos** | Shibu de árbitro · para dos | Reflejos | El teléfono va en el centro de la mesa; quien toque primero se lleva la gyoza | Pequeño |
| 5 | **La mesa 7** | Dango · café dulce | Memoria | Dango toma el pedido; hay que llevar cada plato a quien lo pidió | Pequeño |

«Tamaño» es cuánto trabajo hay hasta tener algo que se pueda jugar (pequeño: mucho menos que el juego de dados;
mediano: más o menos como su primera versión). No son plazos.

### 1 · ¿Pica o no pica?

- Cada plato trae 5 gyozas y **exactamente 2 pican**. Imo ofrece una y dice «pica» o «no pica».
- El jugador decide: **se la come** (buena: +1; si pica, pierde un corazón) o **se la pasa a Imo** (si pica, se quema
  ella y el jugador gana 2; si era buena, el punto es de ella).
- La gracia: se puede llevar la cuenta de las que pican, y cada rival miente a su manera (se aprende a leerla).
  Una vez por plato se le puede preguntar «¿Segura?» para volver a verle la cara.
- Se aprovecha la Imo de pantalla completa con sus 8 dibujos y su globo. Falta dibujar las gyozas y el plato (por
  código), las reglas y la manera de mentir de Imo.
- El riesgo: que leerle la cara se sienta como adivinar. Se mide con robots: quien lee las señales tiene que ganar
  mucho más que quien adivina.

### 2 · El tazón perfecto

- Miso dice el antojo del cliente (picante, mucha carne, algo suave…). Llegan 8 ingredientes y se eligen 5; cada uno
  suma a un antojo.
- Si se juntan los ingredientes de un plato de la carta, aparece la receta y multiplica. Las recetas descubiertas
  quedan en un libro: el libro es la carta de Ichiraku.
- Las recetas del juego salen de la carta pública (`data/menu.json`), **no** de las recetas reales de la gestión.
- El riesgo: que se complique como los dados. Regla fija: al principio, nada de tienda ni de objetos.

### 3 · ¡Marcha!

- Cuelgan pedidos con su plato, sus ingredientes y la paciencia del cliente. Se tocan los ingredientes en orden y el
  plato sale. Los pedidos seguidos dan propina; un error quema el plato. Un turno dura unos 90 segundos.
- El riesgo: tiene prisa (puede cansar a quien quiere relajarse) y cómo se sienten los toques hay que probarlo en un
  teléfono de verdad.

### 4 · Palillos

- Dos jugadores, un teléfono en el centro de la mesa, un dedo de cada uno en su lado. Cae una gyoza: quien toque
  primero se la lleva. Shibu pone trampas («solo la dorada», «la de wasabi no»). Quien toca antes de tiempo, la
  pierde. Gana quien llegue a 5.
- Faltan unas 10 rondas distintas y el modo de un jugador (contra Shibu).
- El riesgo: solo se disfruta de verdad entre dos, y los reflejos hay que sentirlos en un teléfono de verdad.

### 5 · La mesa 7

- Cada cliente muestra su plato unos segundos; los platos se esconden; se arrastra cada plato a quien lo pidió. En cada
  ronda hay más clientes, y a veces se cambian de puesto.
- El riesgo: es el menos novedoso de los cinco.

## La recomendación de Claude

Empezar por **«¿Pica o no pica?»**: es el más pequeño, usa lo mejor que ya hay (Imo y sus caras), se puede comprobar
con robots y permite ver pronto si a los clientes les gusta jugar con Imo. Después, **«Palillos»** (para las mesas de
dos) y **«El tazón perfecto»** (el juego grande, el que enseña la carta). Todos caben bajo un mismo techo: una «sala de
juegos de Ichiraku» con una sola entrada, donde cada maid tiene su juego.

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
- Cómo se siente cada juego en la mano: Claude no puede probarlo. Los juegos de reglas (1, 2 y 5) se comprueban bien
  con robots; los de pulso y reflejos (3 y 4) dependen más de las pruebas de Edgar.

## Rehacer los dibujos

```bash
node juego-dados/herramientas/servidor.js juego-dados/web 8082      # el juego de dados, para sacar los fondos
node juegos-clientes/herramientas/fondos-mesas.js http://localhost:8082/ <carpeta>   # fondo-ramen.png, fondo-cafe.png y fondo-arcade.png
node juegos-clientes/herramientas/sacar-laminas.js "$PWD/juegos-clientes/propuestas/laminas.html" <carpeta>   # una imagen por lámina
```

La página usa los fondos y las láminas en WebP.
