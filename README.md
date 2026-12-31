# Menú digital — Ichiraku Ramen

Menú para el móvil que se abre al escanear un QR, con un panel de administración
para cambiar precios, platos, fotos y disponibilidad.

- **`index.html`**: el menú público. Una sola página sin librerías, con el CSS y el JS en línea.
  Guarda la última versión en el móvil, así que en visitas repetidas se ve al instante y se
  actualiza en segundo plano. Las fotos (≈7 KB cada una) se cargan solo cuando aparecen en pantalla.
- **`gestion.html` › Carta › Platos** (antes `admin.html`, que ahora lleva allí): login, categorías, platos, nombre en japonés, tamaños (Peq/Gr)
  con precio propio, sabores, precios editables directamente en la lista, un interruptor «Disponible / Agotado» en cada plato,
  subida de fotos (se comprimen en el navegador antes de subirlas) y generador del QR en PNG/SVG.
- **Supabase** como backend gratuito: base de datos, almacenamiento de fotos y login.

## Para el cliente

- **Ficha del plato**: al tocar un plato se ve la foto en grande, la descripción y se elige
  tamaño, sabor, cantidad y una nota («sin cebolla»).
- **Mi pedido**: botón «+» en cada plato y barra abajo con el número de productos y el total.
  El pedido se guarda en el móvil del cliente y se recalcula con los precios actuales.
- **Mostrar al mesonero**: pantalla grande con el número de mesa, los productos y el total.
- **Número de mesa**: el cliente lo escribe, o viene en el QR si la URL lleva `?mesa=7`.
- **Buscador** por nombre, descripción, sabor o etiqueta.
- **Etiquetas** con icono: ⭐ Recomendado, 🌶️ Picante, 🆕 Nuevo, 🌱 Vegetariano (botones rápidos
  en el panel). Cualquier otra etiqueta se muestra tal cual.
- **WhatsApp** (opcional): rellena `WHATSAPP_NUMBER` en `config.js` y aparece el botón
  «Enviar por WhatsApp» con el pedido ya escrito.

## Gestión de costos (solo administración)

`gestion.html` (enlace «Gestión de costos» en el panel) calcula los costos del restaurante,
divididos por áreas: Administrativo, Cocina, Salón y barra, Seguridad y cámaras (editables).

- **Inicio**: las cifras de hoy y, justo debajo, «Para revisar» (cada aviso es una fila que lleva a donde se arregla) y
  «Estado del local» (caja, laptop de caja, impresión y último cierre); los semáforos del panel van de dos en dos en el teléfono.
- **Nómina quincenal**: empleados con su área, pago por quincena y bonos del mes. Al pagarle a alguien se toca «Pagar»
  y queda «✓ Pagado» (con el monto, la tasa y la fecha).
- **Gastos**: fijos (se repiten cada mes) y variables (con fecha).
- **Insumos**: precio de compra, unidad y merma; calcula el costo real por kg, litro o unidad.
- **Preparaciones** (salsas, masas, naruto…): lo que se hace en la cocina con varios insumos y cuánto
  rinde. Su costo sale de sus ingredientes y se recalcula solo cuando cambia un precio.
- **Recetas**: ingredientes (insumos o preparaciones) y cantidades por plato y tamaño (Peq/Gr); da el
  costo, la ganancia y el % de costo sobre el precio de venta. Avisa si a un insumo le falta el precio.
- **Rentabilidad del menú** (ingeniería de menú): cruza lo vendido con la ganancia de cada plato y lo
  compara con los de su categoría (estrella, popular que deja poco, deja bien pero vende poco…).
  Se puede ver con lo de la caja o con los últimos 2 años (incluye el sistema anterior).
- **Resumen**: costo del mes por área, márgenes y punto de equilibrio estimado.
- **Proveedores y precios automáticos**: los precios nuevos que cambian hasta un 5 % se
  aplican solos; si cambian más, esperan tu aprobación. Historial de cada cambio.
  Preparado para n8n: ver [`docs/n8n-precios.md`](docs/n8n-precios.md).
- **Asistencia**: marcaciones del equipo de reconocimiento facial (vía n8n), con horario fijo por
  empleado, tolerancia de 5 min, faltas y retrasos descontados de forma proporcional y horas extra
  a 1,5 ×. Calcula lo que corresponde pagar en cada quincena.
- **Ventas**: ventas diarias por método de pago y por plato (vía n8n o a mano), comisiones del
  banco, reparto del 10 % de servicio (85 % local / 15 % personal) y resultado del mes.
  Ver [`docs/n8n-asistencia-ventas.md`](docs/n8n-asistencia-ventas.md).
- **Inventario**: stock y mínimo de cada insumo, compras, mermas (con quién las reporta), conteos
  físicos (detectan faltantes no registrados), lista de compras y valor del inventario. **Las ventas
  descuentan solas** del stock los insumos de las recetas de lo vendido (con su merma; de una
  preparación, sus ingredientes). Un insumo de cocina empieza a descontarse con su primera compra o conteo.
- **Estado de resultados**: ventas − costo de lo vendido = **utilidad bruta**; − nómina, gastos,
  comisiones, mermas y faltantes + servicio del local = **utilidad neta**. Por mes y por día.

**Activarla:** en Supabase → SQL Editor ejecuta `supabase/gestion.sql` (y de nuevo cada vez que se actualice; no borra datos). Crea las
tablas y añade como autorizadas las cuentas que ya existen en Authentication → Users.
Nada de esto es público: solo lo ven las cuentas de la tabla `staff` con rol dueño o admin.

## Nex, asistente de cocina por voz

`cocina.html` es la página de la tablet de cocina: el personal habla con **Nex** para registrar mermas
y conteos, consultar stock y recetas y ver qué falta comprar. Usa Claude a través de la función de
Supabase `supabase/functions/nex/` (la clave nunca llega a la tablet). Instalación y detalles en
[`docs/nex-asistente.md`](docs/nex-asistente.md).

## Seguridad de las páginas

- **Librerías propias:** `supabase-js` y `qrcode-generator` se sirven desde `vendor/` (copias exactas
  de npm), sin CDN externo.
- **Política CSP** en cada página: solo se ejecuta código del propio sitio y los scripts en línea con
  huella conocida, y solo se conecta a Supabase. **Si cambias un `<script>` de una página, ejecuta**
  `node scripts/csp.js` (y `node scripts/csp.js --check` para comprobar).
- Las páginas privadas (panel, gestión, tablet) llevan `noindex`. GitHub Pages solo lee `robots.txt`
  en la raíz del dominio, por eso no hay uno aquí.
- **Vista previa** al compartir la carta (`assets/og.jpg`) y página `404.html`.
- **Verificación en dos pasos obligatoria** en el panel y la gestión (`mfa.js`): la base de datos solo
  entrega datos sensibles y permite editar la carta a sesiones verificadas con código. Ver
  [`docs/verificacion-en-dos-pasos.md`](docs/verificacion-en-dos-pasos.md).

## Contenido actual

`data/menu.json` tiene la carta completa: 6 categorías y 34 productos, con las fotos recortadas
de la carta impresa en `assets/dishes/`. Los productos que no tienen foto se pueden completar
desde el panel.

Si editas `data/menu.json`, regenera el SQL de carga con:

```bash
node scripts/seed-sql.js
```

## La carta con el servidor caído

Si alguien abre la carta por primera vez cuando el servidor no contesta (o tarda más de 8 s), ve la **copia de respaldo**
`data/carta-respaldo.json`, que se publica con la página: los platos y precios como referencia, con el aviso «Sin conexión
con el sistema: estos son los platos y precios de referencia; tu maid te confirma el pedido.» y sin poder enviar pedidos desde
el QR (ni a la mesera ni por WhatsApp). La carta sigue preguntando sola y pasa a la de verdad, sin recargar, en cuanto el
servidor contesta. Quien ya la había abierto ve su propia copia guardada en el teléfono, como siempre.

La copia solo lleva lo público de la carta (categorías, platos, descripciones, tamaños y precios), todo como disponible.
`data/menu.json` es la carta de ejemplo de las pruebas y del modo demo: no sirve de respaldo porque sus precios no son los
de hoy. Cuando cambien platos o precios, pon la copia al día:

```bash
node scripts/carta-respaldo.js --sql              # la consulta (solo lectura) para Supabase → SQL Editor
node scripts/carta-respaldo.js resultado.json     # el resultado de esa consulta → data/carta-respaldo.json
```

GitHub revisa en cada cambio que esté bien formada (`node scripts/carta-respaldo.js --check`).

## Puesta en marcha

1. **Crea un proyecto** en [supabase.com](https://supabase.com) (el plan gratuito basta).
2. En **SQL Editor** ejecuta `supabase/schema.sql` (tablas, permisos y bucket de fotos) y
   después `supabase/seed.sql` (carga la carta completa).
3. En **Authentication → Users → Add user** crea tu usuario de administrador (email + contraseña).
   En **Authentication → Providers → Email** desactiva *Allow new users to sign up*
   para que nadie más pueda registrarse.
4. En **Project Settings → API** copia la *Project URL* y la *anon public key* en `config.js`.
   Ahí también se configuran el nombre, el eslogan y el formato de precio (`Ref 2.5`).
5. **Publica** la carpeta en cualquier hosting estático: GitHub Pages (Settings → Pages →
   Deploy from branch), Netlify o Vercel. No hay paso de compilación.
6. Abre `https://tu-dominio/gestion.html`, entra, y descarga el QR en *Carta › Platos › Código QR de la carta*.

Sin Supabase configurado en `config.js`, el menú funciona igual mostrando `data/menu.json`
(pero los cambios solo se pueden hacer editando ese archivo).

## Probar en local

```bash
npx serve .
```

y abre http://localhost:3000 (menú) y http://localhost:3000/gestion.html (gestión y carta).
