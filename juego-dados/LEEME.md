# Mesa de dados 3D · prueba técnica

Juego de dados para los clientes de Ichiraku: se juega en el teléfono, **solo en horizontal**, en una mesa
cara a cara contra una rival que hace caras y habla. Esta carpeta es la **prueba técnica**: no está
conectada a la carta, a la caja, a la base ni a los puntos reales.

## Qué hay aquí

| Carpeta | Qué es |
| --- | --- |
| `web/` | La prueba hecha directo para el navegador (three.js recortado). Trae las reglas actuales, tres aspectos de mesa (barra de ramen, café dulce y sala de juegos) y la guía del primer minuto. |
| `godot/` | La primera mesa de prueba hecha en Godot 4.6 (renderizador Compatibility, export web de un solo hilo), para comparar peso y fluidez. **No tiene las reglas nuevas.** |
| `herramientas/` | Servidor local, el robot que juega solo, las comprobaciones y los pasos para rehacer texturas y exportar. |

## Las reglas que se están probando (Edgar, 23/12/2026)

Están en `web/js/reglas.js`, sin dibujos, para que el servidor del local pueda usar el mismo archivo.

- Cada jugador tiene **5 de vida**, una **mano de 5 dados** y el resto en su **saco**. Cada dado se usa una vez.
- En tu turno eliges: **atacar** (tocas de 1 a 5 dados de tu mano y los lanzas; el otro ve tu total y responde
  con los suyos) o **sacar del saco** (rellenas tu mano, ese turno no atacas y el rival ve esos dados con «?»).
- **Primero las sumas:** los números + la jugada de póker (par +1, doble par +2, trío +3, escalera +4, full +5,
  póker +6, repóker +7) y, si salió estrella, todo por 2.
- **Luego los ataques:** quien saca menos baja **1 de vida**, sin importar por cuánto pierda. Con una calavera
  a la vista, quien gana quita 2. El escudo para un golpe entero.
- Si gana quien atacaba, puede lanzar **1 dado más** por su efecto (calavera o escudo) y termina su turno.
- Si a los dos se les acaban los dados, gana quien tenga más vida.

| Dado | Caras | Efecto |
| --- | --- | --- |
| Normal | 1 al 6 | Suma lo que saque. |
| Calavera | 1, 2, 3 y calavera (1 de cada 4) | Si ganas el choque con calavera, quitas 2 de vida. |
| Moneda | 3 estrellas y 3 vacías | Con estrella, la suma de tus otros dados vale el doble. |
| Verde | 3, 4, 5, 6 y 2 tréboles | Con trébol, tus dados que sacaron 1 o 2 se lanzan otra vez. |
| Escudo | 3 escudos y 3 vacías | Con escudo, te salvas del próximo golpe. |

Decisiones mías que Edgar puede cambiar: la calavera, la estrella, el trébol y el escudo valen 0 en la suma;
el dado verde lleva 3, 4, 5 y 6 en sus otras caras; el escudo se guarda hasta que llega un golpe; los sacos
de prueba tienen 12 dados (jugador) y 10 (Imo).

## Cómo funciona el tiro (para que nadie haga trampa)

Lo que saca cada dado **se decide antes de lanzar** (también lo que sale al relanzar por el trébol). En el
juego real lo decidirá el servidor del local; aquí lo hace `web/js/servidor-de-prueba.js`. La animación se calcula hacia atrás: parte de cómo debe quedar
el dado y arma un vuelo, dos rebotes y unas vueltas que terminan exactamente ahí (`planearTiro` en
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

## Probar en la computadora

```bash
node herramientas/servidor.js web 8082          # y abrir http://localhost:8082
```

Direcciones útiles: `#ramen`, `#cafe` o `#arcade` al final eligen el aspecto; `?calidad=0`, `1` o `2` fija
la calidad (2 es el modo liviano). Para sacar capturas de una jugada concreta están `?mano=`, `?rival=`,
`?tiro=`, `?re=`, `?remate=` e `?ia=saca` (explicados al principio de `web/js/main.js`).

Comprobaciones:

```bash
node herramientas/comprobar-reglas.mjs                 # todas las combinaciones de dados contra otra calculadora
node herramientas/comprobar-tiros.js <url>             # miles de tiros de todos los dados: caen en lo decidido y no se hunden
node herramientas/jugar-solo.js "<url>?vel=6" 10       # un robot juega 10 partidas y revisa cada jugada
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
