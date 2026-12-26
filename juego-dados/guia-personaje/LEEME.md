# Plantilla para diseñar a cada jefe (rival) a la medida de la mesa

> **Aviso (26/12/2026): la mesa cambió y esta plantilla todavía no.** Con «El duelo», los dados de la rival ya no van
> en una fila corta delante de ella: su **cuadro de 5 casillas ocupa todo el ancho de la mesa** (con la jefa, en dos
> filas), entre ella y el tapete, cada casilla con su etiqueta detrás; y los dados de la casilla de cada jugada **bajan
> a la línea de juego**, a la derecha del centro. Además hay una jefa cada 3 rondas (por ahora es la misma rival, con
> el letrero «JEFA»). Antes de encargar más arte hay que volver a medir esa zona y rehacer la plantilla y la hoja de
> encargo (`hacer-plantillas.js` y `hacer-encargo.js`). El lienzo, las posturas y lo demás siguen valiendo.

**Para enviar a quien dibuje o anime:** `encargo-jefes.pdf` (4 páginas: qué se pide, los jefes y su mesa, el lienzo,
las once posturas, los momentos del juego, cómo se mueve, qué se entrega y la lista de revisión). Su fuente es
`encargo-jefes.html`; `node herramientas/hacer-encargo.js` lo pasa a PDF. El paquete que se le entrega es esta carpeta
más el dibujo original de cada jefe (`assets/maids/`).

**Los jefes son cuatro** (Edgar, 23/12/2026): Miso (barra de ramen, naranja #F38C32), Dango (café dulce, rosa #EC6EA0),
Imo (sala de juegos, amarillo #F5BE14) y Shibu, la mascota (su mesa está por definir; sus 19 dibujos originales están
en `assets/shibu/`). Shibu es más bajo y cabezón que las maids: conserva sus proporciones y usa la misma plantilla y
las mismas posturas, adaptadas a su cuerpo. **Referencia de movimiento** (Edgar, 23/12/2026): como en «Drunken Goddess Reflux», solo por la
manera de moverse: una rival viva al otro lado de la mesa, que actúa todo el tiempo, con técnica de anime. No se toma
su personaje, su diseño ni su tono.

Todo lo de esta carpeta lo dibuja `herramientas/hacer-plantillas.js` leyendo la cámara y las medidas del propio
juego, así que lo que se dibuje encima cae en su sitio. La guía escrita (cómo dibujarla, las caras, los prompts y
Live2D) está en el documento «Guía para diseñar a la rival de la mesa de dados».

## El lienzo

- **1920 × 1080 px (16:9): es toda la pantalla del juego.** Para Live2D, el doble: 3840 × 2160.
- El **borde de la mesa** cae en **y = 623**. Arriba está ella; abajo, la mesa.
- En teléfonos más largos que 16:9 el lienzo queda centrado y a los lados se ve un poco más de sala: nada del
  personaje debe tocar los bordes izquierdo y derecho.
- Dos capas, las dos del tamaño del lienzo y transparentes:
  - **detrás**: todo lo que está detrás del borde de la mesa. La mesa le tapa sola lo que quede por debajo del borde.
  - **encima**: todo lo que pasa por delante del borde (manos apoyadas, un brazo estirado, lo que deje sobre la
    mesa). Se dibuja sobre la mesa 3D y lleva su sombra.

## La escena, en medidas de verdad

| | |
| --- | --- |
| Cámara | a 110 cm sobre la mesa y a 116 cm de su borde lejano, inclinada 40° hacia abajo, lente de 35 mm |
| Ella | una chica de 1,55 m; de la tabla a la coronilla hay 61 cm; se la ve desde arriba, a unos 26° |
| Un dado | 12 cm (los de su bandeja, 7 cm) |
| La mesa | se ven 50 cm de fondo; en su borde, 10 cm = 98 px |

`medidas.json` trae todos los números: la escala a cada distancia, las alturas, las zonas ocupadas por dados y
letreros, dónde puede apoyar las manos y lo que mide cada parte del maniquí en cada postura.

## Los archivos

| Archivo | Qué es |
| --- | --- |
| `plantilla-pantalla-completa.jpg` (+ `@2x`) | La pantalla entera: mesa en perspectiva con cuadrícula cada 10 cm, alturas, zonas de letreros y dados, y dónde puede apoyar las manos. Va de fondo en el programa de dibujo. |
| `mesa-limpia.jpg` | La mesa real de Imo, sin rival ni letreros. Para dibujar encima o dársela a una IA como referencia. |
| `mesa-limpia-miso.jpg`, `-dango.jpg`, `-imo.jpg` | La mesa limpia de cada jefe, con los dados de póker (las saca `herramientas/mesas-limpias.js`). |
| `encargo-jefes.pdf` (+ `.html`) | La hoja de encargo para el diseñador. `asi-se-ve-el-juego.jpg` es la captura que lleva en su primera página. |
| `maniqui-<postura>.jpg` | Un maniquí de medidas en once posturas, con lo que mide cada parte en píxeles. |
| `capas/maniqui-<postura>-detras.png` y `-encima.png` | Las capas de cada postura, tal como las espera el juego. Las que no tocan la mesa no traen «encima». |
| `en-el-juego-<postura>.jpg`, `en-el-juego-plantilla.jpg` | El maniquí (en reposo y en las posturas que tocan la mesa) y la cuadrícula puestos en el juego: la comprobación de que todo coincide. |

Las posturas: `reposo`, `apoyada` (molesta, apoyada en la mesa y señalando al jugador), `lanza`, `golpea` (golpea la mesa),
`rendida` (se deja caer en la mesa), `codos` (codos en la mesa), `recoge` (recoge uno de sus dados), `celebra`,
`cruzada` (brazos cruzados), `guardia` y `pensando`. Se definen en `herramientas/hacer-plantillas.js` (`POSTURAS`), en
centímetros de la escena; añadir una es añadir sus puntos ahí y volver a correr la herramienta.

Sobre la mesa, las manos y los codos solo se apoyan a los lados de sus dados (las zonas verdes de la plantilla). Por eso
«codos en la mesa» los lleva bien abiertos y «se deja caer» apoya la barbilla en el borde en vez de echar la cabeza encima.

## Verlo en el juego

El botón de prueba «Rival» (arriba a la derecha) cambia a Imo por el maniquí, postura por postura. También sirven
`?pose=<postura>`, y `?plantilla=1` pone además la cuadrícula sobre la mesa (en la página publicada:
`#maniqui-<postura>` o `#plantilla`). La lista que usa el juego es `web/js/maniqui.js`, que escribe la misma herramienta.
Después de generar, `python3 herramientas/aligerar-capas.py guia-personaje/capas web/arte` deja las capas cuatro veces más livianas. Para probar un dibujo propio: guardar sus dos capas en `web/arte/` y, en
`web/js/rival.js`, poner en `arte` algo así: `{ src: 'arte/x-detras.png', lienzo: true, encima: 'arte/x-encima.png' }`.
