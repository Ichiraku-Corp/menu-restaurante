# Mesa de dados 3D · prueba técnica

Juego de dados para los clientes de Ichiraku: se juega en el teléfono, **solo en horizontal**, en una mesa
cara a cara contra una rival que hace caras y habla. Esta carpeta es la **prueba técnica**: no está
conectada a la carta, a la caja, a la base ni a los puntos reales.

## Qué hay aquí

| Carpeta | Qué es |
| --- | --- |
| `web/` | La prueba hecha directo para el navegador (three.js recortado). Trae la mesa de prueba, tres aspectos (barra de ramen, café dulce y sala de juegos) y la guía del primer minuto. |
| `godot/` | La misma mesa de prueba hecha en Godot 4.6 (renderizador Compatibility, export web de un solo hilo), para comparar. |
| `herramientas/` | Servidor local, capturas automáticas, medición y los pasos para rehacer texturas y exportar. |

## Cómo funciona el tiro (para que nadie haga trampa)

El número de cada dado **se decide antes de lanzar**. En el juego real lo decidirá el servidor del local;
aquí lo hace `web/js/servidor-de-prueba.js`. La animación se calcula hacia atrás: parte de cómo debe quedar
el dado y arma un vuelo, dos rebotes y unas vueltas que terminan exactamente ahí (`planearTiro` en
`web/js/dados.js`, `_planear` en `godot/main.gd`). La pantalla comprueba que el dado cayó en lo decidido.

## Solo horizontal

- Navegador en horizontal: ocupa toda la pantalla.
- Teléfono en vertical, o con el giro de pantalla bloqueado: el juego se dibuja girado y basta con voltear
  el teléfono (iPhone no deja bloquear el giro desde una página, por eso no se depende de eso).
- Computadora con una ventana alta: una franja horizontal centrada.

## La rival

Imo usa su sticker animado original (`assets/whatsapp/imo-saludo.webp`). En la versión web va en una capa
propia **detrás** de la mesa 3D: en ese mismo lugar puede ir después un modelo Live2D sin tocar la mesa.
Cambia de cara con gestos del cuerpo, una etiqueta, los ojos cerrados (un cuadro del mismo sticker) y frases.

## Probar en la computadora

```bash
node herramientas/servidor.js web 8082          # y abrir http://localhost:8082
```

Direcciones útiles: `#ramen`, `#cafe` o `#arcade` al final eligen el aspecto; `?calidad=0`, `1` o `2` fija
la calidad (2 es el modo liviano).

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

Además, `node herramientas/comprobar-tiros.js <url>` revisa 3.000 tiros: todos cayeron en el número decidido,
en su sitio y sin hundirse en la mesa.

## Live2D

- La extensión de Live2D para Godot (GDCubism) funciona en Windows, macOS, Linux, iOS y Android, pero
  **no en la web**.
- En la web, Live2D se usa con su kit oficial para navegadores, que encaja en la capa de la rival de `web/`.
- El kit de Live2D pide una licencia de publicación según los ingresos del negocio: hay que revisarla en
  la página de Live2D antes de publicar un juego con sus modelos.

## Anotado para después

- Iniciar sesión con Google para el cliente que ya pidió, y un QR aparte para jugar sin haber pedido.
- Elegir de 1 a 3 dados de la bolsa, el remate, los dados con poder, la tienda y los premios.
- Que el servidor del local decida los tiros y guarde las partidas.
