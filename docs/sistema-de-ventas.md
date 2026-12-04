# Sistema de ventas de Ichiraku (sala y caja)

Sustituye al sistema anterior para **pedidos por mesa, comandas en cocina, precuentas, cobro y cierre
de caja**. La factura fiscal se hace a mano hasta que llegue la factura electrónica del SENIAT
(diciembre).

| Pieza | Dónde | Para qué |
|---|---|---|
| `pos.html` | Tablets de las meseras y la laptop de caja (navegador) | Mesas, pedidos, cobro y caja |
| `supabase/pos.sql` | Supabase → SQL Editor | Base de datos y reglas |
| `puente/` | Laptop de caja (Windows), siempre encendida | Imprime en cocina y caja; trae la tasa del euro BCV |
| Gestión → Nómina | Dueño | PIN de 4 dígitos de cada persona |

## Cómo funciona

- **Áreas:** Feria (mesas 1–20), Tokio (1–8) y Edo (1–5), más **Para llevar** y **Delivery** (nombre,
  teléfono, dirección y costo del delivery; sin 10 %).
- **Por cobrar:** todas las mesas abiertas con lo que falta, cuáles **pidieron la cuenta** (precuenta
  impresa) y cuáles abonaron.
- **Dividir la cuenta:** en el cobro, «Dividir cuenta» entre N personas; cada una paga con su método
  («Cobrar solo esta parte») y la mesa sigue abierta hasta completar. Si una persona paga su parte con un billete
  grande, recibe su vuelto y la mesa sigue abierta con lo de las demás. Una cuenta con abonos no se puede anular.
- **Toda la mesa es de quien la abrió** (ventas, misiones, «Mis ventas» y Tops), aunque otra anote platos. «Pasar», junto
  a «Abrió…» (solo en mesas), la pasa a otra mesera; lo puede hacer quien la tiene o quien cobra, y queda en el registro.
- **Agotados:** Caja → «Platos agotados»; desaparecen de la carta y nadie puede pedirlos.
- **Conteo de inventario:** Caja → «Conteo de inventario» (lo contado reemplaza el stock del sistema).
- Cada persona entra con **su PIN**; todas pueden tomar pedidos y cobrar. Todo queda registrado con su nombre.
- **Enviar a cocina** imprime la comanda en cocina. Lo que ya está en cocina solo se puede **anular
  con motivo**; el motivo sale en el **cierre de caja**. Igual con los **descuentos**.
- **Precuenta** y **recibo** salen en la impresora de caja (no son factura fiscal).
- **Cobro:** efectivo $, efectivo Bs, pago móvil, punto (débito/crédito), Zelle, Binance y PayPal,
  mezclados como haga falta. Las divisas cuentan 1 a 1 con el precio Ref; los bolívares a la **tasa
  del euro BCV** del día. El vuelto se da en $ o en Bs.
- **Servicio 10 %** solo en mesa (no en para llevar).
- **Caja:** se abre con el fondo en efectivo y se cierra escribiendo lo contado por método. No se cierra sin
  contar **efectivo $, efectivo Bs, punto débito y pago móvil** (0 vale, vacío no). El cierre se imprime con
  diferencias, anulaciones y descuentos, y las ventas pasan solas a **Gestión → Ventas** y al **inventario**.
  Lo cobrado antes de las 6 a. m. es del **día del turno**.
- **Salida · adelanto de sueldo** (Caja → Herramientas): se elige a la persona; sale de la gaveta y queda en su
  cuenta para descontárselo. No cuenta como gasto.
- **Logros de las maids** (desde el 3/12): en «Mi perfil» → «Logros». Cada uno se gana una vez y da puntos de la
  máquina (Común 1, Poco común 2, Raro 3, Legendario 5); al ganarlo sale el aviso «LOGRO DESBLOQUEADO» en su tablet.
- **Cierre por correo:** al cerrar caja, el puente envía un reporte detallado (métodos y arqueo, áreas,
  meseras, horas, platos, anulaciones, descuentos y cada pedido) a los correos de Gestión → Ventas →
  Ajustes. Necesita en `config.json` una cuenta de Gmail con **contraseña de aplicación** (`correo`).
- La tablet se **bloquea** sola a los 3 minutos sin uso.

## Cómo se ve (pensado primero para la Fire HD 8 acostada, 962×601)

- **Mapa de mesas:** los avisos van en pastillas cortas de una línea («Caja cerrada» solo lo ve quien cobra), el resumen
  de caja en una franja y las mesas en 7 columnas: se ven las 20 de Feria sin bajar. Colores: comiendo en blanco,
  pidió la cuenta en Oro con los minutos grandes, platos listos con franja verde arriba y platos sin enviar con borde
  naranja. En el teléfono, 3 columnas.
- **«Listo en cocina»:** una barra fina a lo ancho, pegada abajo (en el teléfono, encima de la barra de abajo); mientras
  se ve, la pantalla le deja su lugar y no tapa «Precuenta» ni ninguna mesa.
- **Pedido:** totales en 2 renglones, «Enviar a cocina» a lo ancho con «Precuenta» y «⋯» debajo, y la carta en 3 columnas.
- **Cobro:** una ventana ancha en dos columnas: a la izquierda métodos, pagos y billetes; a la derecha, fijos, el total,
  lo pagado, el vuelto y «Confirmar cobro» grande. En pantallas angostas sigue en una columna, como antes.
- **Caja:** pantalla completa, igual que Mi perfil; en «Cerrar caja», los pasos a la izquierda y el conteo entero a la derecha.
- **Cerrar:** todas las ventanas se cierran con el mismo botón «× Cerrar», arriba a la derecha y de 44 px.
- Necesita internet. Si se cae, se anota en papel y se carga al volver.

## Instalación (una sola vez)

1. **Supabase → SQL Editor:** ejecutar `supabase/gestion.sql` y luego `supabase/pos.sql`.
2. **Cuentas** (Authentication → Users → Add user, con «Auto Confirm User»):
   - cuenta de **sala** → `insert into public.staff (email, role) values ('correo-sala', 'sala');`
   - cuenta de **impresora** → `insert into public.staff (email, role) values ('correo-impresora', 'impresora');`
3. **PIN** de cada persona: Gestión → Nómina → editar → «PIN del sistema de ventas».
4. **Laptop de caja:**
   1. Instalar **Node.js LTS** desde nodejs.org (instalador de Windows, todo «Siguiente»).
   2. Copiar la carpeta `puente` a `C:\Ichiraku\puente` y poner `config.json` (correo y contraseña de
      la cuenta impresora e IP de cada impresora).
   3. Doble clic en **`probar-impresoras.bat`**: debe salir un papel en cocina y otro en caja.
   4. Doble clic en **`iniciar.bat`** y dejar la ventana abierta (se puede minimizar).
   5. Para que arranque solo: `Win + R` → `shell:startup` → pegar ahí un acceso directo a `iniciar.bat`.
   6. En la configuración de energía: que la laptop **no se suspenda** con la tapa cerrada ni por inactividad.
5. **Tablets y caja:** abrir `https://ichiraku-corp.github.io/menu-restaurante/pos.html` en Chrome →
   menú ⋮ → **Añadir a pantalla de inicio**. La primera vez se activa con la cuenta de sala.

## Si algo falla

- **«La impresión está atrasada»:** la laptop de caja está apagada, sin internet o con el puente
  cerrado. Revisar la ventana del puente y `puente.log`.
- **Una impresora no imprime:** comprobar que está encendida, con papel y con el cable de red puesto;
  la laptop debe estar en la misma red (cocina 192.168.1.100, caja 192.168.0.20).
- **Sin tasa del día:** Caja → «Escribir tasa» (la del euro BCV).
- **Alguien olvidó su PIN:** el dueño le pone uno nuevo en Gestión → Nómina.
- **«Demasiados PIN equivocados seguidos: espera 15 minutos»:** tras 10 PIN equivocados seguidos de una misma persona
  (en la tablet o probando contra la base), esa persona queda bloqueada 15 minutos y después solo puede probar uno cada
  15 minutos hasta que acierte. Si es ella de verdad, el dueño le pone un PIN nuevo en Gestión → Nómina (su cuenta vuelve a cero).

## Aviso instantáneo de PayPal (función `paypal-ipn`)

PayPal avisa cada pago recibido a `https://<proyecto>.supabase.co/functions/v1/paypal-ipn` (se despliega sin verificación
de JWT: PayPal no manda sesión). La función confirma con PayPal que el aviso es auténtico y solo lo guarda si el pago es
**para la cuenta del restaurante y en USD**: un aviso auténtico de un pago entre otras cuentas no comprueba ningún cobro.

- **Secreto** (Supabase → Edge Functions → Secrets): `PAYPAL_RECEIVER` = el correo principal de la cuenta PayPal del
  restaurante y/o su id de comerciante (*Merchant ID*, en los datos del negocio de la cuenta PayPal), separados por coma.
  **Sin él la función no guarda ningún aviso** (los pagos se siguen viendo por la revisión del puente cada 5 minutos).
- Supabase ya define `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`.

## Actualizaciones automáticas del puente

Desde la versión 1 el puente se actualiza solo: cada 10 minutos pregunta a Supabase
(`pos_bridge_check`) si hay una versión nueva en `pos_bridge_releases`.

- Solo acepta `puente.js`, `logo.pbm`, `imprimir-usb.ps1` y archivos de `app/` (la app de las tablets).
  **Nunca** toca `config.json` (claves de impresora, Binance, PayPal y correo).
- Comprueba el sha256 de cada archivo y la sintaxis de `puente.js` antes de instalar.
- Guarda lo anterior en `respaldo\` y, si cambió `puente.js`, se reinicia. Si la versión nueva no arranca
  3 veces seguidas, vuelve sola a la anterior y no reintenta esa versión.
- La versión instalada está en `version.txt`; el puente la reporta en `pos_kv` → `bridge_status`.
- Para publicar: `python3 scripts/publicar-puente.py "nota" puente.js app/pos.js ...`
- Para desactivarlo: `"actualizar": false` en `config.json`.
