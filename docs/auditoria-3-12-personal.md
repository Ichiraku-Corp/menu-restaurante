# Auditoría del 3/12 · Personal, juegos e inventario

Revisión de errores de lógica (no de estilo) en las misiones de Shibu, la expendedora, las cartas, los juegos, las estrellas,
la asistencia y el rendimiento, y el inventario. Rama `claude/auditoria-3dic-personal`, sobre `claude/ventas-mesa`.

Cada hallazgo está reproducido en `supabase/pruebas/98-hallazgos-personal.sql`: un bloque por hallazgo, cada uno en su
propia transacción que se deshace al final. Cada bloque afirma lo **correcto**, así que hoy dice `FALLÓ: Pn …`; cuando se
arregle, dirá `ok: Pn …`. Para correrlo solo:

```
PGTZ=UTC psql -d <base> -q -f supabase/pruebas/98-hallazgos-personal.sql 2>&1 | grep -E "^P[0-9]|FALLÓ|ok:"
```

(El archivo apaga `ON_ERROR_STOP` a propósito, para que un hallazgo no tape a los demás.)

| ID | Gravedad | Qué pasa |
|----|----------|----------|
| P1 | alta  | Si la caja se cierra dos veces el mismo día, «Sé quien más vende del día» se lo ganan dos maids (y las demás misiones «del cierre» se miden a media tarde) |
| P2 | alta  | «Cierre de caja con diferencia menor a Ref 1» se cumple sin contar el efectivo |
| P3 | alta  | Un «Salgo a descanso» repetido cuenta el descanso dos veces: sale «descanso pasado» y puede dejarla sin servicio |
| P4 | media | Salir después de medianoche tapa la falta (y la tardanza) del día siguiente y suma un día trabajado de más |
| P5 | media | Lo cobrado después de medianoche cuenta para las misiones del día siguiente, no para el turno en que se vendió |
| P6 | baja  | Un nivel de estrellas ya ganado se pierde si un cliente cambia su opinión |
| P7 | media | En lo de afuera, un tamaño sin receta descuenta la receta de otro tamaño |
| P8 | media | El día que el local no abre cuenta como falta para todas |
| P9 | baja  | Pedir un premio en su día libre le corta la racha |

---

## P1 · «Sé quien más vende del día» se da dos veces el mismo día · alta

**Qué pasa.** Las misiones que «solo se saben al cerrar la caja» (Sé quien más vende del día, Ninguna comanda por debajo
de $8, Postre en el 30 % de tus comandas, Cierre de caja cuadrado…) se miden en **cada** cierre de caja, como si el día ya
hubiera terminado. Si la caja se cierra a media tarde (cambio de turno o un cierre por error) y se vuelve a abrir, la del
primer cierre ya quedó ganada y el segundo cierre la vuelve a medir para las que no la tenían. En la prueba: Mei vende en la
mañana y gana «Sé quien más vende del día» en el primer cierre; Nami vende más en la tarde y la gana también en el segundo.
Lo mismo con el Duelo amistoso (el «Control de consola»): se resuelve en el primer cierre, con lo vendido hasta esa hora.

**Por qué importa.** Se regalan 3 puntos (y 1 ficha) de más, y la misión sube el Top maid del mes de quien no fue la que
más vendió. Las otras misiones del cierre se dan a media tarde aunque después la maid deje de cumplirlas (una comanda chica
en la noche ya no le quita «Ninguna comanda por debajo de $8»).

**Cómo se reproduce.** Bloque P1 de `98-hallazgos-personal.sql`: dos turnos de caja el mismo día, una venta en cada uno.
Resultado hoy: `P1 hoy ganaron «Sé quien más vende del día»: Mei y Nami`.

**Arreglo propuesto.** Medir las misiones del cierre una sola vez por día: con el último cierre del día de turno (por
ejemplo, solo cuando no queda otra caja abierta ese día y ya pasó la hora de cierre del local), o guardar en
`mis_pendientes` una marca de «ya medido» por día y, si la caja se reabre, volver a medir solo las que no dan ventaja
(nunca `top_ventas`). El Duelo, igual: resolver con el último cierre del día o al día siguiente (ya lo hace `mis_estado`
con `f - 1`).

**Archivos.** `supabase/misiones.sql:748` (fecha del cierre), `:751` (vuelve a poner pendientes en cada cierre), `:690`
(las del cierre se miden con `p_cierre`), `:455` (`top_ventas`), `:762` (Duelo en cada cierre).

## P2 · «Cierre de caja con diferencia menor a Ref 1» sin contar el efectivo · alta

**Qué pasa.** La misión de la cajera mira solo los métodos que se contaron. La tablet deja cerrar sin escribir lo contado
en métodos que tienen dinero esperado («No escribiste lo contado en N métodos… ¿Seguir así?»). Si la cajera cuenta solo un
método sin movimiento (Zelle en 0) y deja el efectivo sin contar, la diferencia «contada» es 0 y gana la misión.

**Por qué importa.** Se regalan 2 puntos y 1 ficha, y peor: la misión premia justo no contar el efectivo, que es lo que el
cierre ciego busca evitar.

**Cómo se reproduce.** Bloque P2: una venta de Ref 30 en efectivo; el cierre cuenta solo `{"zelle": 0}`. Resultado hoy:
`P2 la cajera cerró sin contar el efectivo (Ref 30.00 esperado) y ganó: Cierre de caja con diferencia menor a Ref 1 (+2 puntos)`.

**Arreglo propuesto.** En `cierre_cuadrado`, exigir que estén contados todos los métodos con dinero esperado
(`s.expected ->> k` distinto de 0); un método esperado y no contado cuenta como diferencia total (o la misión no se cumple).

**Archivos.** `supabase/misiones.sql:556-567` (solo suma las llaves contadas: `:561` y `:564`), `pos-caja.js:228`.

## P3 · Un «Salgo a descanso» repetido cuenta el descanso dos veces · alta

**Qué pasa.** `pos_mark` guarda cualquier marca, aunque no sea la que le toca (la tablet solo esconde los botones). Si la
respuesta de «Salgo a descanso» no llega (internet lento), el botón se vuelve a activar y la maid toca otra vez: quedan dos
salidas a descanso. Lo mismo si lo marca en dos tablets. Al calcular el rendimiento, cada salida se empareja con el primer
regreso que viene después: un descanso de 25 minutos cuenta como 50 y sale «descanso pasado».

**Por qué importa.** El rendimiento decide el servicio: con el máximo de descansos pasados del mes, la persona sale «No
cumple» y el botón «Poner 0 % a quienes no cumplen» le quita su parte. Se le descuenta por un error de la tablet.

**Cómo se reproduce.** Bloque P3: la base acepta una segunda «Salgo a descanso» cuando le toca «Volví del descanso»; luego,
el día D: llegó 12:00, descanso 15:00:00 y 15:00:08, volvió 15:25. Resultado hoy: `"break_over": 1`.

**Arreglo propuesto.** En `pos_mark`, rechazar la marca que no esté en `next` de `pos_mark_status` (o ignorar la repetida
dentro de unos minutos). En `perf_month`, emparejar cada regreso con la última salida antes de él, del mismo día, y no
contar dos veces el mismo tramo.

**Archivos.** `supabase/asistencia.sql:60-62` (`pos_mark` sin revisar el orden), `:119-121` (emparejado de descansos).

## P4 · Salir después de medianoche tapa la falta del día siguiente · media

**Qué pasa.** El rendimiento toma, para cada día del calendario, la primera marca de llegada o salida. Si el turno termina
pasada la medianoche (la caja ya lo prevé: `pos_dia_turno`), la salida de las 00:30 cae en el día siguiente. Ese día, aunque
la persona tenía horario y no vino, la salida de la madrugada cuenta como «llegada»: día trabajado, sin falta y sin
tardanza (00:30 es antes de las 12:00).

**Por qué importa.** Faltas y tardanzas que no se ven en el rendimiento del servicio, y un día trabajado de más (también en
«días» de la liquidación del servicio, que cuenta días con marcas).

**Cómo se reproduce.** Bloque P4: Kai llega el día D a las 11:55 y sale a las 00:30; el día D+1 tenía horario y no vino.
Resultado hoy: `"worked": 2, "absent": 0` (debería ser 1 y 1).

**Arreglo propuesto.** Contar las marcas por día de turno (`pos_dia_turno`, antes de las 6 a. m. es del día anterior) en
`perf_month` y en `svc_month` (`days`).

**Archivos.** `supabase/asistencia.sql:110-116` (día por calendario), `supabase/servicio.sql:190`, `supabase/pos.sql:415`.

## P5 · Lo cobrado después de medianoche cuenta para las misiones del día siguiente · media

**Qué pasa.** Las misiones, «Mis ventas», los Tops del día y los límites del día usan el día del calendario de Caracas.
Una mesa del turno de D que se cobra a las 00:20 cuenta para las misiones de D+1: no le suma a la maid en D (puede quedarse
a una venta de cumplir) y le cumple de una vez misiones de D+1 (puntos y ficha) antes de empezar ese día. A medianoche la
tablet también cambia a las misiones del día siguiente mientras el turno sigue abierto, y se reinician los «2 premios al
día» de la máquina y el tope de los juegos. La caja, en cambio, ya cuenta esa mesa en el turno de D (`pos_dia_turno`).

**Por qué importa.** Puntos y fichas de un día que no se trabajó, misiones del turno que se pierden, y dos premios más en la
misma noche.

**Cómo se reproduce.** Bloque P5: mesa abierta a las 23:30 de D y cobrada a las 00:20. Resultado hoy:
`la caja dice que la mesa es del turno del 2026-12-01 ; misiones: venta del día D = 0, del día D+1 = 30.0000 ; misión de D+1 cumplida: Cierra 1 comanda de $20 o más (+1 punto y 1 ficha)`.

**Arreglo propuesto.** Que el «día» de las misiones sea el día de turno: `mis_hoy()` y las fechas de `mis_items_rango`,
`mis_cobradas`, `mis_tras_cobro`, `tienda_limites` y `jgo_ganado_hoy` con `pos_dia_turno` (o restando 6 horas igual que
la caja).

**Archivos.** `supabase/misiones.sql:59` (`mis_hoy`), `:304` y `:327` (`mis_items_rango`), `:719` (`mis_tras_cobro`),
`:1053` (premios de hoy), `:294` (tope de juegos), frente a `supabase/pos.sql:415`.

## P6 · Un nivel de estrellas ganado se pierde si el cliente cambia su opinión · baja

**Qué pasa.** La regla dice «el total puede bajar, pero un nivel ganado no se pierde». Pero el nivel se recalcula cada vez
con las notas actuales de todas las opiniones. Como el cliente puede cambiar su opinión hasta 3 veces en 30 días, si cambia
un 5 por un 1, la historia se reescribe: el máximo al que llegó baja y la maid pierde el nivel (y lo que abre: la ventana
premium, cartas del sorteo, los regalos de nivel).

**Por qué importa.** Una maid pierde un nivel que ya había ganado y que la pantalla le celebró.

**Cómo se reproduce.** Bloque P6: tres opiniones de 5 en tres días (3 ⭐, nivel 1); el segundo cliente cambia a 1. Resultado
hoy: `nivel de Zoe antes: 1, después de que el cliente cambió su opinión: 0`.

**Arreglo propuesto.** Guardar el nivel más alto alcanzado (una tabla `mis_estrellas_max` por maid, que solo sube) y usar
`greatest(guardado, calculado)`; o calcular el máximo con la nota que tenía cada opinión cuando se respondió por primera vez.

**Archivos.** `supabase/misiones.sql:792-809` (`mis_estrellas_todas` recalcula todo), `:820` (nivel del máximo
recalculado), `supabase/opiniones.sql:38` (3 cambios).

## P7 · En lo de afuera, un tamaño sin receta descuenta la receta de otro tamaño · media

**Qué pasa.** La regla del 25/11 dice que un tamaño sin receta no descuenta nada (en Carta › Platos sale «sin receta»), y
así lo hace el consumo de cocina. Pero el inventario de afuera (barra, bebidas, postres, envases), que se descuenta al
enviar el pedido, todavía cae en la receta de cualquier otro tamaño. Vender 2 «Botella» descuenta 2 latas.

**Por qué importa.** El stock de afuera baja de más, el conteo al cerrar da diferencias que no existen y el plato se
marca agotado antes de tiempo (cuando las latas «se acaban» en el sistema y no en la nevera).

**Cómo se reproduce.** Bloque P7: un refresco con tamaños Lata y Botella, receta solo para la Lata. Resultado hoy:
`latas en inventario después de vender 2 Botellas (que no tienen receta): 8.000 (eran 10)`.

**Arreglo propuesto.** Quitar el tercer respaldo (`min(ri.variant)`) de `inv_consume_item`, igual que en
`inv_sales_consumption`.

**Archivos.** `supabase/pos.sql:2841`, frente a `supabase/gestion.sql:708`.

## P8 · El día que el local no abre cuenta como falta para todas · media

**Qué pasa.** No hay cómo decir «ese día cerramos» (feriado, 24 o 31 de diciembre, un día de mantenimiento) ni marcar un
permiso. Si nadie marcó y la caja no se abrió, a cada persona con horario ese día le sale una falta.

**Por qué importa.** Con la regla de 1 falta al mes, dos días cerrados (24 y 31 de diciembre) dejan a todo el equipo con
horario esos días en «No cumple», y el botón «Poner 0 %» les quita el servicio. Con uno solo, basta una falta real.

**Cómo se reproduce.** Bloque P8: Kai trabajó D y D+2; el día D+1 nadie marcó y no hubo caja. Resultado hoy:
`"absent": 1, "reasons": ["1 faltas"]`.

**Arreglo propuesto.** No contar falta los días en que no hubo caja abierta ni marcas de nadie (local cerrado) y, mejor
aún, una lista de días cerrados y permisos en Gestión › Asistencia.

**Archivos.** `supabase/asistencia.sql:113-116`.

## P9 · Pedir un premio en su día libre le corta la racha · baja

**Qué pasa.** La racha («3 días seguidos cumpliendo la misión fácil», «5 días seguidos con al menos una misión») cuenta
como día de trabajo cualquier día en que la maid anotó un plato o cerró un pedido, también el pedido del premio de la
máquina (Ref 0). Si en su día libre pasa a pedir su premio, ese día cuenta como trabajado sin misión y la racha se corta.
`mis_trabajo` y `mis_dias_trabajados` ya excluyen los premios («pedir un premio de la máquina no cuenta»); la racha no.

**Por qué importa.** Pierde una misión de 2 o 3 puntos por usar la tienda.

**Cómo se reproduce.** Bloque P9: trabajó hace 3 días, hace 2 y hoy con la fácil cumplida; ayer solo pidió un premio.
Resultado hoy: `{"meta": 3, "actual": 1}` (sin el pedido del premio da 3).

**Arreglo propuesto.** En la lista de días de la racha, contar solo platos con precio en pedidos no premio
(`unit_price > 0`, `not o.premio`, pedido no anulado), como `mis_dias_trabajados`.

**Archivos.** `supabase/misiones.sql:531-538` (días de la racha), frente a `:358` y `:831`.

---

## Revisado sin hallazgo

- Juegos: el doble toque está frenado en la tablet (`JGO.ocupado`) y en la base (candado `juegos` por persona, una sola mano
  de blackjack abierta, la jugada repetida de «Pedir» se ignora con `p_cartas`). Nada se cobra ni se paga dos veces, también
  sirve para el cambio a «1 punto por jugada».
- Expendedora: stock de la semana, premios del día, premio grande y tope del mes se revisan con el candado global `tienda`;
  no quedan unidades negativas. El cupón y la Campana se gastan una sola vez.
- Cartas: compras con candado por persona (y global para la Foto de equipo); Duelo, Regalo, Hora feliz y Foto de equipo no
  pagan dos veces.
- Top maid: el premio se reparte una sola vez por mes (marca en `pos_kv` + candado + `unique (mes, employee_id)`).
- Inventario de cocina: rehacer el consumo de un día deshace el anterior; el conteo al cerrar es solo de lo de afuera, que no
  entra en el consumo de cocina (no se descuenta dos veces).
