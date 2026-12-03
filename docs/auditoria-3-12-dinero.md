# Auditoría del 3/12 · Dinero

Revisión de errores de lógica en todo lo que toca dinero: cobro (`pos_pay` / `pos_pay_core`), vuelto, propinas, servicio, tasas,
pagos parciales y cuentas divididas, canjes, descuentos, anulaciones, salidas de caja, cierre y arqueo (también el ciego),
verificación de Binance/PayPal, cobros sin internet (`sinred.sql`), cuentas del personal y reparto del servicio (`servicio.sql`),
nómina, indicadores (`inicio.sql`), alertas, meta, Excel del contador y los correos de cierre y del lunes.

No se cambió nada del sistema: solo esta nota y la prueba `supabase/pruebas/98-hallazgos-dinero.sql`.

## Cómo comprobarlo

Cada hallazgo tiene su bloque en `supabase/pruebas/98-hallazgos-dinero.sql`. El bloque arma el caso dentro de una transacción que
se deshace (`begin … rollback`) y después afirma con `prueba.ok` **lo correcto**. Hoy esas afirmaciones fallan: esa falla es la
evidencia. Cuando se arregle un hallazgo, su línea pasa a «ok».

```
PGTZ=UTC psql -d <base con todo instalado> -f supabase/pruebas/98-hallazgos-dinero.sql 2>&1 | grep -E "ok:|FALLÓ|^D[0-9]"
```

El archivo no detiene `correr.sh` (usa `ON_ERROR_STOP 0`): imprime sus «FALLÓ: Dn …» y las demás pruebas siguen y pasan. Hoy
salen 11 hallazgos, todos reproducidos.

## Resumen

| ID | Gravedad | Qué pasa |
|----|----------|----------|
| D1 | alta | En una cuenta dividida, quien paga su parte con un billete grande cierra la mesa entera y el vuelto anotado no es el que vio la cajera |
| D2 | alta | Un cobro sin internet que la laptop sube después del cierre entra en la caja del turno siguiente |
| D3 | media | Sin internet, si la tablet tenía la cuenta desactualizada y dio vuelto, ese vuelto no se anota |
| D4 | media | Con la caja de un turno anterior abierta, las salidas de caja de hoy sí entran en ese turno (K4 a medias) |
| D5 | media | El correo del lunes llama «Ventas» a un total que incluye el 10 % de servicio |
| D6 | media | Lo cobrado después de medianoche va al día siguiente en Gestión, la meta y los indicadores; el cierre lo cuenta en su turno |
| D7 | media | «Cierres que no cuadran» de los indicadores no cuenta el cierre que no cuadra por método (K5 solo quedó en la alerta) |
| D8 | media | La verificación automática de Binance/PayPal le da el pago que llegó al cobro más viejo del mismo monto, no al que trae su referencia |
| D9 | media | Un adelanto de sueldo que sale de la gaveta resta dos veces en Ganancia, Resumen e indicadores |
| D10 | baja | Un descuento mayor que la cuenta sale con dos montos distintos según la pantalla o el reporte |
| D11 | baja | El Excel del contador cuenta como pedidos los premios de las misiones |

---

## D1 · alta · Cuenta dividida: la persona que paga con un billete grande cierra la mesa entera

**Qué pasa.** Mesa de Ref 11 dividida entre dos personas (Ref 5,50 cada una). La cajera elige «Persona 1» y toca el billete de $20.
La ventana de cobro le muestra «Vuelto $14,50». Al confirmar, la base cobra la mesa completa: anota un vuelto de $9, la cierra y la
persona 2 ya no tiene nada que pagar. El aviso que sale después dice «Entrega de vuelto: $9,00», distinto de lo que mostraba la
ventana.

**Por qué importa.** Si la cajera entrega los $14,50 que vio, faltan $5,50 en la gaveta y la persona 2 se va sin pagar (la mesa ya
está cerrada y no se puede cobrar). Si entrega $9, la persona 1 pagó por la otra y hay que arreglarlo a mano fuera del sistema. Pasa
con cualquier billete que cubra lo que falta de toda la mesa, algo común con los botones de $20, $50 y $100.

**Cómo se reproduce.** Bloque D1: mesa de 2 Gyozas dividida 1 y 1; `pos_pay` con la persona 1, $20 en efectivo y `p_partial = false`
(lo que manda `pos-cobro.js`, porque $20 cubren lo que falta de la mesa). Queda cobrada, con vuelto de $9 y la persona 2 sin deber.

**Arreglo propuesto.** En `pos_pay_core`, cuando los pagos son de una persona de una cuenta dividida, comparar con lo que le falta a
esa persona (`pos_split`), no con lo que le falta a la mesa: su sobrante es su vuelto y la mesa sigue abierta mientras otra persona
deba algo. En la tablet, calcular «parcial» con lo que falta de la persona y no de toda la mesa.

**Archivos.** `supabase/pos.sql:1562` (solo es abono si no alcanza para toda la mesa), `supabase/pos.sql:1588` (el vuelto se calcula
contra toda la mesa), `pos-cobro.js:334` (`partial` se decide con lo que falta de toda la mesa), `pos-cobro.js:108` (la ventana
muestra el vuelto contra lo de la persona).

---

## D2 · alta · El cobro sin internet que llega después del cierre entra en la caja del turno siguiente

**Qué pasa.** Se corta el internet; la laptop cobra un para llevar de Ref 10 en efectivo. La laptop no lo sube (estaba apagada o su
subida falló) y la cajera cierra el turno contando esos $10 («sobran $10»). Al día siguiente se abre la caja y recién entonces la
laptop sube el cobro de ayer: entra en la caja abierta (la de hoy), con la hora de ayer, y sus $10 se suman a lo esperado en una gaveta
que nunca los recibió. La cajera de hoy sale con $10 de faltante. No queda nota ni aviso, y el correo de hoy tampoco lo cuenta entre
lo «hecho sin internet» (busca por la hora del cobro, que es de ayer).

**Por qué importa.** Descuadra dos cierres seguidos (uno sobra, el otro falta) y señala a la cajera equivocada. El dueño no recibe
nada que lo explique.

**Cómo se reproduce.** Bloque D2: turno 1 cerrado con «sobran $10»; turno 2 abierto; `pos_offline_sync` + `pos_offline_pay` con
`at` de hace 3 horas. Lo esperado en efectivo $ del turno 2 pasa de 0 a 10 y la nota del cobro queda vacía.

**Arreglo propuesto.** En `pos_pay_core` (sin internet), si `p_at` es anterior a la apertura de la caja abierta, no sumarlo al
arqueo de esta caja: anotarlo en el turno al que pertenece (el que estaba abierto a esa hora) y dejar nota y alerta al dueño («cobro
sin internet del turno del …: explica la sobra de ese cierre»). Como mínimo, la nota y la alerta, y que el correo lo muestre aparte.

**Archivos.** `supabase/pos.sql:1453` (toma la caja abierta, sea cual sea la hora del cobro), `supabase/pos.sql:1458` (sin internet
se salta la regla K4), `supabase/sinred.sql:214` (espera a que abran una caja y sube ahí), `supabase/pos.sql:2003-2006` (el resumen de
lo hecho sin internet busca por la hora del cobro), `puente/puente.js:1148-1159` (reintenta hasta que haya caja abierta).

---

## D3 · media · Sin internet, el vuelto que dio la tablet no se anota si el sistema no calcula vuelto

**Qué pasa.** La tablet, sin internet, tenía la cuenta desactualizada: creía que eran Ref 8 y el sistema dice Ref 10 (por ejemplo,
otra tablet agregó algo justo antes del corte). El cliente pagó con $10 y la tablet le dio $2 de vuelto. Al subirlo, como $10 cubren
justo los Ref 10 del sistema, no se calcula vuelto y tampoco se anota el que dio la tablet: la caja espera $10 y en la gaveta hay $8.
La nota que le llega al dueño dice «no se anotó un vuelto automático», como si estuviera resuelto.

**Por qué importa.** La gaveta queda corta por el vuelto entregado y el registro del cobro dice que el cliente pagó $10 netos.
El caso contrario (el sistema sí calcula vuelto) ya está bien resuelto: ahí se reemplaza por el de la tablet.

**Cómo se reproduce.** Bloque D3: pedido de Ref 10; `pos_offline_pay` con `total: 8`, pago de $10 y `change` de $2. Lo esperado en
efectivo $ queda en 10.

**Arreglo propuesto.** En `pos_offline_pay`, cuando no cuadran los totales y la tablet dio vuelto, anotar siempre el vuelto que dio la
tablet (lo pagado de más sobre su total), haya calculado vuelto el sistema o no; si con eso falta plata, que el pedido quede con lo
pendiente y la nota lo diga.

**Archivos.** `supabase/sinred.sql:245-262` (solo se reemplaza el vuelto si el sistema calculó uno).

---

## D4 · media · Las salidas de caja se saltan la regla K4 (caja de un turno anterior)

**Qué pasa.** Si la caja de ayer quedó abierta, la base ya no deja cobrar lo de hoy ni recibir abonos del personal («ciérrala con el
conteo en Caja y abre la de hoy»). Pero una salida de caja de hoy (por ejemplo, el pago semanal del delivery) sí se acepta y entra en
el turno de ayer, bajándole lo esperado.

**Por qué importa.** Es justo lo que K4 quería evitar: mezclar la plata de dos turnos. El cierre de ayer sale con sobra o falta por
una salida que no fue de ese turno, y la de hoy no aparece en el turno de hoy.

**Cómo se reproduce.** Bloque D4: caja abierta hace 30 horas; `pos_tab_pay` se rechaza con el mensaje de K4 y `pos_cash_out` se
acepta y queda en ese turno.

**Arreglo propuesto.** En `pos_cash_out`, el mismo control que `pos_tab_pay`: con `pos_caja_vieja` se rechaza con el mismo mensaje.
Revisar igual `pos_cancel` cuando registra una devolución.

**Archivos.** `supabase/pos.sql:2263-2287` (`pos_cash_out` sin control K4; toma la caja abierta en la línea 2272),
`supabase/pos.sql:2381` (el control que sí tiene `pos_tab_pay`).

---

## D5 · media · El correo del lunes llama «Ventas» a un total con el 10 % de servicio

**Qué pasa.** En el resumen semanal, el recuadro grande «Ventas», el asunto del correo, las «Ventas por día», «Por tipo de pedido»
y el «ticket promedio» suman el servicio. En el mismo correo, la tabla de indicadores dice «Ventas (con IVA, sin
servicio)» con otro número. Con una sola mesa de Ref 10 + Ref 1 de servicio: el recuadro dice Ref 11 y ticket Ref 11; los indicadores
dicen Ref 10 y ticket Ref 10. El «▲ x % vs. semana anterior» también compara totales con servicio.

**Por qué importa.** El servicio es del personal, no venta del local. El dueño ve dos «Ventas» distintas en el mismo correo y la
grande está inflada en un 10 % de las mesas; tampoco cuadra con Gestión › Ventas ni con el cierre de cada día.

**Cómo se reproduce.** Bloque D5: mesa cobrada el 10/3/2027 (semana sin otros pedidos); `pos_week_report` da total y promedio 11;
`kpi_semana` da 10.

**Arreglo propuesto.** En `pos_week_report`, «total» (y días, tipos, promedio y semana anterior) con la misma regla que Ventas:
subtotal − descuento + delivery, sin servicio; el servicio sigue aparte en «Servicio acumulado».

**Archivos.** `supabase/pos.sql:3133-3143` (totales, días y tipos con `pos_totals.total`), `supabase/pos.sql:3135` (promedio),
`supabase/pos.sql:3136-3137` (semana anterior), `reporte-cierre.js:166` y `:178-179` (asunto y recuadros; generado igual en
`supabase/functions/correo/reporte.js:170` y `:182-183`).

---

## D6 · media · Lo cobrado después de medianoche cambia de día fuera del cierre

**Qué pasa.** La caja del miércoles abre a las 6 p. m., cobra Ref 10 a las 11 p. m. y Ref 25 a las 12:30 a. m., y cierra a la 1 a. m.
El cierre de ese turno dice Ref 35 y la propia regla del día del turno (K4: antes de las 6 a. m. cuenta para el día anterior) dice que
el cobro de las 12:30 es del miércoles. Pero Gestión › Ventas, Inicio, la meta del día, los indicadores, el Excel y la liquidación del
servicio usan el día del calendario: el miércoles queda en Ref 10 y el jueves en Ref 25.

**Por qué importa.** El número del día en Gestión no es el del cierre de ese día. La meta del miércoles no ve lo vendido después de
medianoche (y la del jueves lo cuenta, aunque ese día no se haya abierto); el promedio de la meta del jueves se mueve con ventas que
no son de un jueves. Los meses también se cortan distinto: el cierre del 30 incluye lo de pasada la medianoche y Gestión lo pasa al
mes siguiente.

**Cómo se reproduce.** Bloque D6: turno del 24/3/2027 con los dos cobros; después de `pos_cash_close`, `daily_sales` tiene Ref 10 el
24 y Ref 25 el 25, y `meta_dia('2027-03-24')` dice Ref 10; el cierre dice Ref 35 y `pos_dia_turno` del cobro de las 12:30 es el 24.

**Arreglo propuesto.** Usar una sola regla para «el día»: `pos_dia_turno(closed_at)` en `pos_sync_day` (y en el ciclo de días de
`pos_cash_close`), `meta_dia`, `gestion_inicio`, `kpi_calc`, `svc_totales` y el resumen semanal. Si el contador necesita la fecha
del calendario por lo fiscal, el Excel puede seguir con el calendario y decirlo.

**Archivos.** `supabase/pos.sql:1951` y `:1929-1962` (`pos_sync_day` por día del calendario), `supabase/pos.sql:2229` (los días que
rehace el cierre), `supabase/meta.sql:24`, `supabase/inicio.sql:16` (Inicio), `supabase/contador.sql:21-24`, `supabase/servicio.sql:135`
(`svc_totales`, por mes del calendario), `supabase/pos.sql:415-416` (la regla `pos_dia_turno`).

---

## D7 · media · Los indicadores no cuentan como «no cuadra» el cierre que falla por método (K5)

**Qué pasa.** Faltan $50 en la gaveta y sobran Bs 5.000 (Ref 50) en pago móvil. Desde K5 al dueño le llega «El cierre de caja no
cuadra en Efectivo $, Pago móvil». Pero Gestión › Inicio y la tabla de indicadores del correo del lunes («Cierres de caja que no
cuadran») cuentan ese cierre como uno que cuadra: suman las diferencias de todos los métodos y Ref −50 + Ref 50 da 0.

**Por qué importa.** Es el mismo caso que K5 arregló en la alerta (dinero de la gaveta tapado con un pago móvil anotado de más): el
indicador que el dueño mira cada semana dice «0 de 7» aunque haya recibido la alerta.

**Cómo se reproduce.** Bloque D7: caja con fondo $50 cerrada con efectivo 0 y pago móvil Bs 5.000. Sale la alerta `cierre-…` y
`kpi_calc` dice `cierres_fuera = 0` de 1.

**Arreglo propuesto.** En `kpi_calc`, contar un cierre como «no cuadra» con la misma regla de `alerta_cierre`: la suma pasa del límite
o algún método solo pasa del límite (en Ref). Conviene una sola función que usen los dos.

**Archivos.** `supabase/inicio.sql:170-172` (solo la suma), `supabase/inicio.sql:179-186` (`kpi_diferencia_caja`),
`supabase/alertas.sql:60` (la regla por método de K5).

---

## D8 · media · La verificación automática de Binance/PayPal empareja por antigüedad, no por la referencia

**Qué pasa.** Nami cobró Binance $10 sin referencia; media hora después Rin cobró otro Binance $10 con la referencia TXAUD3B. Llega
un solo pago a Binance, el TXAUD3B. El emparejamiento recorre los cobros del más viejo al más nuevo y cada uno toma el mejor pago para
sí: el de Nami (más viejo) se queda con TXAUD3B y el de Rin, que trae esa referencia exacta, queda «sin confirmar».

**Por qué importa.** La verificación existe para detectar cobros de Binance/PayPal que nunca llegaron (por ejemplo, efectivo anotado
como Binance). Con montos repetidos (Ref 10, 15, 20 son comunes) el cobro sin respaldo queda confirmado con el pago de otro cliente y la
alarma cae sobre el cobro bueno, que trae su referencia.

**Cómo se reproduce.** Bloque D8: dos cobros Binance de $10 (uno sin referencia, más viejo) y `pos_incoming_push` de un solo pago
TXAUD3B. Queda confirmado el de Nami y sin confirmar el de Rin.

**Arreglo propuesto.** En `pos_match_incoming`, primero emparejar los que coinciden por referencia (en cualquier orden) y solo después
los demás por monto y cercanía de hora; nunca darle a un cobro sin referencia un pago cuya referencia está escrita en otro cobro
pendiente.

**Archivos.** `supabase/pos.sql:2687-2710` (el ciclo por `created_at` y el orden por referencia solo dentro de cada cobro).

---

## D9 · media · Un adelanto de sueldo que sale de la gaveta resta dos veces

**Qué pasa.** Un adelanto se da de la gaveta (la base misma lo pone como ejemplo de salida de caja) y se anota en la cuenta del
empleado para descontarlo de su quincena (G14). Gestión › Ganancia, el Resumen y los indicadores restan la nómina con el sueldo
completo **y** además la salida de caja: el adelanto cuenta dos veces. En el Excel del contador cuenta una sola vez, porque ahí la
nómina va neta (lo que se pagó, ya sin el adelanto).

**Por qué importa.** «Utilidad neta» y «Lo que queda» bajan por cada adelanto como si fuera un gasto nuevo, y Ganancia no cuadra con
el Excel. Si el adelanto se da por transferencia (no sale de la gaveta) pasa al revés: el Excel lo deja fuera de la nómina.

**Cómo se reproduce.** Bloque D9: «Lo que queda» de `kpi_calc` del 7/4/2027 antes y después de una salida «Adelanto de sueldo a Mei»
de $20 + su adelanto en la cuenta: baja de −9,86 a −29,86.

**Arreglo propuesto.** Que el adelanto sea su propio movimiento: una «Salida de caja · adelanto» que elige a la persona, crea el
movimiento en su cuenta y no se resta como gasto en Ganancia, Resumen ni indicadores (ya está dentro de la nómina). En el Excel, la
nómina con lo que costó la quincena (antes de descontar adelantos), o los adelantos en su propia línea.

**Archivos.** `supabase/inicio.sql:112` (nómina completa), `:124` y `:131` (y además las salidas), `gestion.html:2871` y `:2874`
(Ganancia), `gestion.html:1931` (Resumen), `supabase/pos.sql:197` (adelantos como salida de caja), `supabase/contador.sql` (nómina
neta de `payroll_payments`).

---

## D10 · baja · Un descuento mayor que la cuenta sale con dos montos

**Qué pasa.** Para regalar una mesa de Ref 10 + Ref 1 de servicio, la cajera escribe Ref 11 de descuento. La base aplica Ref 10 (el
descuento no puede pasar del subtotal) y la cuenta queda en 0, pero guarda Ref 11. La pantalla de la caja, el cierre impreso, la
lista de descuentos del correo, los indicadores de Gestión y la alerta («Ref 11, 110 % de la cuenta») dicen Ref 11; el total de
descuentos del correo y el resumen semanal dicen Ref 10.

**Por qué importa.** El mismo descuento sale con dos montos y el total de descuentos del día no coincide con la suma de su lista.

**Cómo se reproduce.** Bloque D10: descuento de Ref 11 en una cuenta de Ref 10 + 1, cobrada en Ref 0. Aplicado 10; caja 11; lista
del correo 11; total del correo 10; indicadores 11; semana 10.

**Arreglo propuesto.** En `pos_discount`, guardar como mucho el subtotal (o rechazar más), o usar en todas partes el descuento
aplicado de `pos_totals`.

**Archivos.** `supabase/pos.sql:1112` (guarda lo escrito), `supabase/pos.sql:1819` (lista de la caja), `:2070` (lista del correo),
`:2207-2210` (cierre impreso), `supabase/inicio.sql:142` y `:166` (indicadores), `supabase/alertas.sql:111` (alerta).

---

## D11 · baja · El Excel del contador cuenta como pedidos los premios de las misiones

**Qué pasa.** Los premios de la tienda de misiones quedan como pedidos cobrados en Ref 0 marcados como premio. Gestión › Ventas,
Inicio, el cierre y el resumen semanal no los cuentan como pedidos; el Excel del contador sí (columna «Pedidos» y total del mes).

**Por qué importa.** El número de pedidos del Excel no coincide con Gestión, y el ticket promedio que saque el contador sale más bajo.

**Cómo se reproduce.** Bloque D11: el 14/4/2027, un pedido normal y un premio. Gestión dice 1 pedido; `gestion_contador` dice 2.

**Arreglo propuesto.** En `gestion_contador`, contar `count(*) filter (where not o.premio)`, como `pos_sync_day`.

**Archivos.** `supabase/contador.sql:21-26` (sin el filtro), `supabase/pos.sql:1949` (Gestión sí lo filtra).

---

## Revisado sin hallazgos nuevos

Vuelto en $, Bs, mixto y por pago móvil, y el vuelto que queda de propina; propinas en el cierre y en la liquidación; tasa del día y
K10 (tasa o cuenta que cambian al cobrar); K1 (a cuenta y Yummy sin vuelto) y tope de la cuenta del empleado; anulación con
devolución por el mismo medio; salidas anuladas (no cuentan en ninguna parte); conteo ciego y lo esperado guardado con el primer
conteo; cobro repetido con el mismo número de operación (K2) y cobros sin internet repetidos (por su número, en la base y en el puente);
canjes; reparto del servicio y de las propinas, descuentos de deudas al bono y a la quincena; quincena de 15 días comerciales
(igual en la base y en Gestión); Excel del contador (ventas, servicio, IGTF, salidas anuladas fuera).

Casos raros vistos y no incluidos: en una cuenta dividida de un delivery, si la última persona no tiene platos su parte del delivery
se cuenta dos veces en lo que debe cada persona (la mesa igual se cierra con el total correcto); al anular con devolución un pedido cuyo
vuelto se dio en otra moneda, la devolución espera que el cliente devuelva ese vuelto (por método cuadra, en la práctica no).
