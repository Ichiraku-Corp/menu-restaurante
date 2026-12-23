# Plantilla para diseñar a una rival a la medida de la mesa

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
| `maniqui-reposo.jpg`, `maniqui-apoyada.jpg`, `maniqui-lanza.jpg` | Un maniquí de medidas en tres posturas, con lo que mide cada parte en píxeles. |
| `capas/maniqui-<postura>-detras.png` y `-encima.png` | Las dos capas de cada postura, tal como las espera el juego. |
| `en-el-juego-<postura>.jpg`, `en-el-juego-plantilla.jpg` | El maniquí y la cuadrícula puestos en el juego: la comprobación de que todo coincide. |

## Verlo en el juego

El botón de prueba «Rival» (arriba a la derecha) cambia a Imo por el maniquí, postura por postura. También sirven
`?pose=reposo`, `?pose=apoyada` o `?pose=lanza`, y `?plantilla=1` pone además la cuadrícula sobre la mesa (en la página
publicada: `#maniqui-reposo`, `#maniqui-apoyada`, `#maniqui-lanza` o `#plantilla`). Para probar un dibujo propio: guardar sus dos capas en `web/arte/` y, en
`web/js/rival.js`, poner en `arte` algo así: `{ src: 'arte/x-detras.png', lienzo: true, encima: 'arte/x-encima.png' }`.
