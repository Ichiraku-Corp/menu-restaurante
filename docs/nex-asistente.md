# Nex: asistente de cocina por voz

Nex vive en una tablet de la cocina (`cocina.html`). El personal le habla y ella:

- registra **mermas** («se quemaron dos kilos de pollo») y **conteos** de inventario,
- responde **cuánto queda** de un insumo y **qué falta comprar**,
- dice las **cantidades de una receta** («¿cuánto pollo lleva el Kyojuro grande?»),
- **anula** el último registro de esa persona si se equivocó.

Todo queda en Gestión → Inventario, con quién lo reportó y el origen «nex».

## Cómo funciona

```
Tablet (cocina.html)  ──voz→texto (Chrome)──▶  función «nex» (Supabase)  ──▶  Claude Opus 5.5
        ▲                                             │  acciones: register_movement, stock, recetas
        └──────────── respuesta hablada ◀─────────────┘
```

- La **clave de Claude** está solo en la función de Supabase, nunca en la tablet.
- La tablet entra con una **cuenta de rol «cocina»**: puede usar a Nex, pero no ve sueldos, ventas ni
  costos.
- El reconocimiento de voz y la voz de Nex son los del navegador (gratis). Usar **Chrome** en la tablet.
- Mientras no haya reconocimiento facial, cada persona **toca su nombre** antes de hablar.
- La conversación se reinicia tras 3 minutos sin uso o al cambiar de persona.

## Puesta en marcha

1. **Base de datos:** ejecuta de nuevo `supabase/gestion.sql` en Supabase → SQL Editor.
2. **Clave de Claude:** en [console.anthropic.com](https://console.anthropic.com) crea una API key
   (y, si quieres, un límite de gasto mensual).
3. **Secreto en Supabase:** Edge Functions → **Secrets** → añade `ANTHROPIC_API_KEY` con esa clave.
4. **Publicar la función:** Edge Functions → **Deploy a new function** → nombre `nex` → pega el
   contenido de `supabase/functions/nex/index.ts` → Deploy.
   (Con la CLI: `supabase functions deploy nex`.)
5. **Cuenta de la tablet:** Authentication → Users → Add user (por ejemplo `cocina@…` con contraseña)
   y luego, en SQL Editor:
   ```sql
   insert into public.staff (email, role) values ('cocina@tu-dominio.com', 'cocina');
   ```
6. **Tablet:** abre `https://ichiraku-corp.github.io/menu-restaurante/cocina.html` en Chrome, entra con
   esa cuenta, permite el micrófono y añádela a la pantalla de inicio.

Para que Nex sea útil, los insumos deben tener **stock y mínimo** cargados (Gestión → Insumos e
Inventario) y los platos sus **recetas**.

## Modelo y costo

- Modelo: **Claude Opus 5.5**, con esfuerzo bajo para respuestas rápidas y las instrucciones fijas en
  caché (más barato).
- Si un filtro de seguridad rechazara una petición, la API la reintenta sola con el modelo de respaldo
  recomendado (`fallbacks: "default"`).
- Estimación: unos 45–110 $ al mes con ~100 mensajes al día. Se paga por uso.

## Personalidad

`SYSTEM_PROMPT` en `supabase/functions/nex/index.ts` contiene la **identidad oficial de Nex** (ficha del
dueño): historia, personalidad, aspecto, frases, sueños, lo que conoce de *Ichiraku: Infinitas
Historias* y su relación con Edgar, adaptada a la tablet de cocina (respuestas cortas para voz, reglas
de trabajo por encima de todo y, si no tiene un dato del lore, lo dice en lugar de inventarlo). Por
estar el repositorio público, el texto usa solo el nombre «Edgar», sin apellidos.

Para cambiar algo de su personalidad: edita ese texto y vuelve a publicar la función `nex`.

En la tablet, los emojis de Nex se ven en pantalla pero no se leen en voz alta. El avatar de
`cocina.html` es un dibujo provisional según su ficha (coletas castaño miel con horquillas de estrella,
ojos avellana, pecas, uniforme de maid con prendedor «NEX») hasta tener su modelo animado.

## Si Nex o el servidor no responden

Desde el 31/12 la espera tiene tope, para que la tablet nunca quede «Pensando…» sin fin:

- La **tablet** corta a los **45 s** y dice «Nex no responde ahora. Intenta de nuevo en un momento.». Lo que no se pudo
  mandar vuelve a la caja de texto (se reenvía con un toque en «Enviar»). Mientras Nex piensa no se puede mandar otra cosa,
  pero se puede ir escribiendo.
- La **función** contesta antes, a los **40 s** como mucho, con `{"error": "nex_no_responde", "mensaje": "…"}`. Cada intento
  a Claude tiene **25 s** y hay **un solo reintento**; cada consulta a la base, **8 s** (sin reintentos). Se mantienen los
  6 pasos de herramientas por respuesta.
- Si Nex ya había anotado algo (una merma, un conteo o una anulación) antes de quedarse sin tiempo, el aviso lo dice
  («…pero alcanzó a anotar: merma de 2 kg de …»), para que no se repita.
- Si la base no contesta, el aviso es el mismo (no «Sin acceso a Nex»).

Los tiempos están en `TIEMPOS`, al principio de `supabase/functions/nex/index.ts`, y el de la tablet en `NEX_TOPE_MS` de
`cocina.html` (una prueba revisa que la función conteste antes que la tablet corte).

## Pruebas

`supabase/functions/tests/nex_test.ts` prueba la función sin red (Claude y Supabase simulados, también colgados o caídos), y
`pruebas-navegador/nex-caida.js` la tablet con una función falsa que cuelga, falla o contesta:

```bash
deno test -A supabase/functions/tests/nex_test.ts
node pruebas-navegador/nex-caida.js
```

## Cierre del día por WhatsApp

Al cerrar la caja, Nex le manda a Edgar por WhatsApp un resumen corto del turno (Edgar, 02/01: «Cierre del día», la
primera idea de la encuesta nex-primero). Lo arma la base con los mismos números del correo del cierre: **sin IA, no cuesta
nada**. Está en `supabase/nex-cierre.sql`.

- **Qué dice:** lo cobrado en Ref y en Bs, los pedidos y el ticket promedio, la comparación con el mismo día de la semana
  pasada, las áreas, cómo pagaron, lo más vendido y lo que no se vendió de la carta, la mejor vendedora y lo que hay que
  revisar (platos y cuentas anuladas, descuentos, cuentas repetidas, diferencias de la caja, pagos sin confirmar) con la
  nota de quien cerró.
- **Cuándo sale:** una vuelta de pg_cron cada 5 minutos (`nex_cierres_revisar`) arma el resumen de las cajas recién
  cerradas, fuera del cierre: nunca lo frena ni lo hace más lento.
- **Las 24 h de WhatsApp:** si Edgar no escribió en las últimas 24 h, WhatsApp no deja mandarle nada sin plantilla. El
  resumen espera y sale en la vuelta siguiente a su próximo mensaje (hasta 3 días; después queda solo en el correo).
- **Apagarlo:** `pos_kv` «nex_cierre» → `{"activo": false}`. Solo cuenta las cajas cerradas desde que se instaló.
- **Ver una caja sin mandar nada:** `select public.nex_cierre_texto(<caja>)` (con la clave de servicio).
- **Pruebas:** `supabase/pruebas/99-nex-cierre.sql`, con datos inventados.
