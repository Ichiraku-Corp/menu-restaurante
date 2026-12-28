# Resumen para Edgar

`index.html` es la página de resumen para Edgar (actualizada el 28/12/2026 con «El duelo» de dados de 20 caras: las 13
cartas y las 7 caras vacías de cada dado, «Dar la vuelta» en lugar de descartar y la escala nueva). Sus imágenes van en
`img/` y **no se guardan en el repositorio** (algunas enseñan la ilustración del tío Johnny, que es de Edgar): van solo
en la página de vista previa. Las de arriba (`d20-*.webp`) se vuelven a sacar con
`node ../herramientas/capturas-del-juego.js <url de la versión web> <carpeta>` (salen en PNG; la página las usa en WebP,
con estos nombres: mano, vacias, vuelta, tras-la-vuelta, elegidos, cuenta, resumen, premio, pago, tienda,
tienda-habilidad, especial, escudo, negativo, jefa, jefa-final, ultima, final, reglas, reglas-2, coleccion y estrecha).
Las de las secciones de historia son de versiones anteriores del juego y ya no se pueden volver a sacar; de «El duelo»
con dados de 6 caras (26/12) quedan cuatro: `duelo-elegidos`, `duelo-cuenta`, `duelo-tienda-cara` y `duelo-jefa-final`.
