// Los dibujos de Imo para la mesa, recortados del lienzo de pantalla completa (1920 × 1080 px, mesa en y = 623).
// Este archivo lo escribe herramientas/preparar-arte.py: no se edita a mano.
// «caja» es dónde va cada recorte dentro del lienzo: [x, y, ancho, alto]. «encima» es la capa que va por delante de la mesa.
export const ARTE_IMO = {
  apenada: {"src": "arte/imo/apenada.webp", "caja": [662, 4, 705, 736]},
  base: {"src": "arte/imo/base.webp", "caja": [662, 4, 705, 736]},
  derrotada: {"src": "arte/imo/derrotada-detras.webp", "caja": [344, 376, 1238, 364], "encima": "arte/imo/derrotada-encima.webp", "cajaEncima": [342, 554, 1244, 193]},
  espera: {"src": "arte/imo/espera.webp", "caja": [662, 0, 705, 740], "cuadros": 96, "dura": 8.0},
  feliz: {"src": "arte/imo/feliz.webp", "caja": [662, 4, 705, 736]},
  lanzando: {"src": "arte/imo/lanzando-detras.webp", "caja": [678, 36, 723, 704], "encima": "arte/imo/lanzando-encima.webp", "cajaEncima": [1214, 559, 145, 241]},
  "ojos-cerrados": {"src": "arte/imo/ojos-cerrados.webp", "caja": [662, 4, 705, 736]},
  pensando: {"src": "arte/imo/pensando.webp", "caja": [708, 7, 703, 733]},
  victoria: {"src": "arte/imo/victoria.webp", "caja": [568, 4, 796, 736]},
};
