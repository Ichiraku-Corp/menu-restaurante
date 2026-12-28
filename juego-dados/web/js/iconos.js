// Los símbolos de los dados, dibujados por código en una cuadrícula de 24 × 24.
// El mismo trazo sirve para pintar la cara del dado 3D y para los letreros de la pantalla.
const redondo = (x, y, r) => `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`;
// Un aro hecho de «n» trazos (entre el radio de fuera y el de dentro), con un hueco entre trazo y trazo.
function aroDeTrazos(x, y, fuera, dentro, n, lleno = 0.6) {
  const en = (r, a) => `${(x + r * Math.cos(a)).toFixed(2)} ${(y + r * Math.sin(a)).toFixed(2)}`;
  let d = '';
  for (let k = 0; k < n; k++) {
    const a = ((k + (1 - lleno) / 2) / n) * 2 * Math.PI - Math.PI / 2, b = a + lleno * 2 * Math.PI / n;
    d += `M${en(fuera, a)}A${fuera} ${fuera} 0 0 1 ${en(fuera, b)}L${en(dentro, b)}A${dentro} ${dentro} 0 0 0 ${en(dentro, a)}Z`;
  }
  return d;
}

export const ICONOS = {
  // cráneo con los huecos de los ojos, la nariz y los dientes (se rellena «par-impar» para que queden vacíos)
  calavera: {
    huecos: true,
    d: 'M12 2C6.6 2 3 5.7 3 10.5C3 13.5 4.4 15.9 6.6 17.3V20.2C6.6 21.2 7.4 22 8.4 22H15.6C16.6 22 17.4 21.2 17.4 20.2V17.3C19.6 15.9 21 13.5 21 10.5C21 5.7 17.4 2 12 2Z'
      + redondo(8.6, 10.8, 2.4) + redondo(15.4, 10.8, 2.4) + 'M12 13.3L13.3 15.9H10.7Z' + 'M9.6 18.7H10.5V22H9.6Z' + 'M13.5 18.7H14.4V22H13.5Z',
  },
  estrella: { d: 'M12 2.5L14.76 9.1L21.89 9.69L16.47 14.35L18.11 21.31L12 17.6L5.89 21.31L7.53 14.35L2.11 9.69L9.24 9.1Z' },
  trebol: { d: redondo(12, 7, 4.5) + redondo(6.9, 13.2, 4.5) + redondo(17.1, 13.2, 4.5) + redondo(12, 11.4, 2.6) + 'M12 13C12 17.5 11 20.2 8.6 22.2H15.4C13 20.2 12 17.5 12 13Z' },
  escudo: { d: 'M12 2L20.5 5V11C20.5 16.6 16.9 20.6 12 22.2C7.1 20.6 3.5 16.6 3.5 11V5Z' },
  corazon: { d: 'M12 21.2C5 15.6 2 12.2 2 8.2C2 5.2 4.3 3 7.1 3C9.2 3 10.9 4.1 12 5.9C13.1 4.1 14.8 3 16.9 3C19.7 3 22 5.2 22 8.2C22 12.2 19 15.6 12 21.2Z' },
  // --- los símbolos de los dados con poder ---
  // llama con la llama de dentro vacía
  fuego: { huecos: true, d: 'M12.4 1.6C12.9 5.3 18.6 8.3 18.6 14.3C18.6 18.7 15.6 22.2 12 22.2C8.4 22.2 5.4 18.7 5.4 14.3C5.4 11.6 6.7 9.5 8.3 8C8.4 10.1 9.2 11.4 10.4 12.1C9.7 8.3 10.7 4.4 12.4 1.6ZM12 20.2C13.8 20.2 15.1 18.8 15.1 17C15.1 15.2 13.7 14.1 12.5 12.6C11.7 14.2 8.9 15.3 8.9 17.1C8.9 18.9 10.2 20.2 12 20.2Z' },
  // caramelo envuelto
  dulce: { d: 'M12 6.6A5.4 5.4 0 1 0 12 17.4A5.4 5.4 0 1 0 12 6.6ZM7.2 12L2.2 7.6V16.4ZM16.8 12L21.8 7.6V16.4Z' },
  // espejo de mano con su brillo
  espejo: { huecos: true, d: 'M12 1.8C16.1 1.8 19.2 5.3 19.2 9.6C19.2 13.9 16.1 17.4 12 17.4C7.9 17.4 4.8 13.9 4.8 9.6C4.8 5.3 7.9 1.8 12 1.8ZM12 4.2C9.2 4.2 7.2 6.7 7.2 9.6C7.2 12.5 9.2 15 12 15C14.8 15 16.8 12.5 16.8 9.6C16.8 6.7 14.8 4.2 12 4.2ZM9.3 9L12.3 6.3L13.2 7.3L10.2 10ZM10.5 17H13.5V22.2H10.5Z' },
  // antifaz con los huecos de los ojos
  ladron: { huecos: true, d: 'M1.8 8.4C1.8 6.9 3.3 6 5.6 6C8.3 6 10 7.3 12 7.3C14 7.3 15.7 6 18.4 6C20.7 6 22.2 6.9 22.2 8.4C22.2 13.3 20.2 17.4 16.9 17.4C14.6 17.4 13.7 15.2 12 15.2C10.3 15.2 9.4 17.4 7.1 17.4C3.8 17.4 1.8 13.3 1.8 8.4ZM5.6 11C6.3 9.6 7.6 9.1 9.3 9.6C10 9.8 10.3 10.4 10.2 11C9.5 12.3 8.2 12.8 6.5 12.4C5.8 12.2 5.5 11.6 5.6 11ZM18.4 11C17.7 9.6 16.4 9.1 14.7 9.6C14 9.8 13.7 10.4 13.8 11C14.5 12.3 15.8 12.8 17.5 12.4C18.2 12.2 18.5 11.6 18.4 11Z' },
  rayo: { d: 'M13.8 1.6L4.4 13.6H10.4L8.8 22.4L19.6 9.6H13.2Z' },
  // --- los palos de la baraja (el de corazones es «corazon») y lo que lleva el dado de los reyes ---
  pica: { d: 'M12 1.8C8.4 6.3 3 9.3 3 14C3 16.8 5.1 18.7 7.6 18.7C9 18.7 10.3 18.1 11.2 17.1C11 19 10.2 20.7 8.6 22.2H15.4C13.8 20.7 13 19 12.8 17.1C13.7 18.1 15 18.7 16.4 18.7C18.9 18.7 21 16.8 21 14C21 9.3 15.6 6.3 12 1.8Z' },
  diamante: { d: 'M12 1.6L20.2 12L12 22.4L3.8 12Z' },
  trebolPalo: { d: redondo(12, 6.8, 4.6) + redondo(6.6, 13.4, 4.6) + redondo(17.4, 13.4, 4.6) + redondo(12, 11.6, 2.6) + 'M12 13C12 17.5 11 20.2 8.6 22.2H15.4C13 20.2 12 17.5 12 13Z' },
  // el comodín: un destello de cuatro puntas (distinto de la estrella de cinco, que es la de la moneda)
  comodin: { d: 'M12 1.2C12.9 7.7 16.3 11.1 22.8 12C16.3 12.9 12.9 16.3 12 22.8C11.1 16.3 7.7 12.9 1.2 12C7.7 11.1 11.1 7.7 12 1.2Z' },
  corona: { d: 'M2.6 7.4L7.6 11.8L12 4.4L16.4 11.8L21.4 7.4L19.4 19.6H4.6Z' },
  // un naipe: la marca de los dados de cartas cuando van tapados (no dice de qué palo: cada dado mezcla los cuatro)
  naipe: { huecos: true, d: 'M7.4 1.6H16.6A2.6 2.6 0 0 1 19.2 4.2V19.8A2.6 2.6 0 0 1 16.6 22.4H7.4A2.6 2.6 0 0 1 4.8 19.8V4.2A2.6 2.6 0 0 1 7.4 1.6ZM7.9 4H16.1A0.7 0.7 0 0 1 16.8 4.7V19.3A0.7 0.7 0 0 1 16.1 20H7.9A0.7 0.7 0 0 1 7.2 19.3V4.7A0.7 0.7 0 0 1 7.9 4ZM12 7.4L15.3 12L12 16.6L8.7 12Z' },
  // --- los símbolos de los botones y de los letreros (para decir las cosas sin palabras) ---
  // el saco de dados: una bolsa atada
  saco: { d: 'M8.2 2.2C9.6 3.2 10.8 3.2 12 2.4C13.2 3.2 14.4 3.2 15.8 2.2L14.4 6.2H9.6ZM9.2 7.6H14.8C18.6 10.2 20.8 13.9 20.8 17.3C20.8 20.4 18.6 22.2 15.6 22.2H8.4C5.4 22.2 3.2 20.4 3.2 17.3C3.2 13.9 5.4 10.2 9.2 7.6Z' },
  // dar la vuelta: una flecha que gira
  giro: { d: 'M12 5V1L7 6L12 11V7A6 6 0 1 1 6 13H4A8 8 0 1 0 12 5Z' },
  // --- la partida y la tienda ---
  // una cara vacía de un dado de 20: un aro de trazos (no vale nada; ahí cabe una habilidad)
  vacio: { d: aroDeTrazos(12, 12, 9.8, 6.9, 6) },
  // un hueco: el sitio que le queda a un dado para otra habilidad (cuatro esquinas y un «+»)
  hueco: { d: 'M3 3H9V5.4H5.4V9H3ZM15 3H21V9H18.6V5.4H15ZM3 15H5.4V18.6H9V21H3ZM18.6 15H21V21H15V18.6H18.6ZM10.8 8H13.2V10.8H16V13.2H13.2V16H10.8V13.2H8V10.8H10.8Z' },
  // una moneda
  moneda: { huecos: true, d: redondo(12, 12, 10.2) + redondo(12, 12, 7.4) + redondo(12, 12, 4.2) },
  // el duplicador: dos dados, uno encima del otro
  duplicador: { d: 'M8 2H20A2 2 0 0 1 22 4V16H19.6V4.4H8ZM4 6.5H15.5A2 2 0 0 1 17.5 8.5V20A2 2 0 0 1 15.5 22H4A2 2 0 0 1 2 20V8.5A2 2 0 0 1 4 6.5Z' },
  // la tijera: saca un dado del saco
  tijera: { d: redondo(6.2, 18.4, 3.4) + redondo(17.8, 18.4, 3.4) + 'M8.2 16.6L16.6 2.6L19 4L10.4 18ZM15.8 16.6L7.4 2.6L5 4L13.6 18Z' },
  // --- los del menú: música, sonidos, pantalla completa, pausa, salir y el trofeo del récord ---
  musica: { d: 'M9 4.2L20 2.4V15.5A3.2 3.2 0 1 1 17.8 12.46V6.6L11.2 7.7V17.5A3.2 3.2 0 1 1 9 14.46Z' },
  sonido: { d: 'M2.5 9H6.6L12 4.3V19.7L6.6 15H2.5ZM14.6 8.1C16.1 9 17 10.4 17 12C17 13.6 16.1 15 14.6 15.9L13.6 14.3C14.6 13.7 15.1 12.9 15.1 12C15.1 11.1 14.6 10.3 13.6 9.7ZM17 4.9C19.6 6.4 21.2 9 21.2 12C21.2 15 19.6 17.6 17 19.1L16 17.5C18 16.3 19.3 14.3 19.3 12C19.3 9.7 18 7.7 16 6.5Z' },
  completa: { d: 'M3 3H9.4V5.6H5.6V9.4H3ZM14.6 3H21V9.4H18.4V5.6H14.6ZM3 14.6H5.6V18.4H9.4V21H3ZM18.4 14.6H21V21H14.6V18.4H18.4Z' },
  pausa: { d: 'M6 4H10.2V20H6ZM13.8 4H18V20H13.8Z' },
  casa: { d: 'M12 2.8L21.8 11.4H19V20.6H13.9V14.6H10.1V20.6H5V11.4H2.2Z' },
  trofeo: { huecos: true, d: 'M7 3H17V5H20.6V8C20.6 10.4 18.9 12.3 16.6 12.6C15.9 14 14.7 15 13.2 15.4V18H16.2V21H7.8V18H10.8V15.4C9.3 15 8.1 14 7.4 12.6C5.1 12.3 3.4 10.4 3.4 8V5H7ZM5.4 7V8C5.4 9.1 6.1 10 7 10.4V7ZM17 7V10.4C17.9 10 18.6 9.1 18.6 8V7Z' },
  // ají
  picante: { d: 'M9.2 6.1C13.8 5.4 18.4 8.2 19.2 13.2C19.8 17.2 17.6 20.8 14 22.2C16 19.6 15.6 16.6 13.4 14.4C11.4 12.4 8.6 11.8 7.2 9.8C6.2 8.3 7.2 6.4 9.2 6.1ZM9.6 6.2C9 4.4 9.6 2.8 11.2 1.7L12.5 3C11.6 3.8 11.2 4.8 11.5 6Z' },
  // una jugada: un dado con tres puntos · la mano: tres dados en fila y un «+»
  jugada: { huecos: true, d: 'M5.4 3H18.6A2.4 2.4 0 0 1 21 5.4V18.6A2.4 2.4 0 0 1 18.6 21H5.4A2.4 2.4 0 0 1 3 18.6V5.4A2.4 2.4 0 0 1 5.4 3Z' + redondo(8, 8, 1.8) + redondo(12, 12, 1.8) + redondo(16, 16, 1.8) },
  mano: { d: 'M2 12H7.6V17.6H2ZM9.2 12H14.8V17.6H9.2ZM16.4 12H22V17.6H16.4ZM11 3.4H13V5.8H15.4V7.8H13V10.2H11V7.8H8.6V5.8H11Z' },
  // --- los dados negativos de la rival: un candado (bloquea un dado), una flecha hacia abajo (lo baja a su número
  //     más bajo) y una equis (lo saca de la mano) ---
  candado: { huecos: true, d: 'M7.6 10V7.6A4.4 4.4 0 0 1 16.4 7.6V10H14V7.6A2 2 0 0 0 10 7.6V10ZM5.6 10.6H18.4A1.6 1.6 0 0 1 20 12.2V20.4A1.6 1.6 0 0 1 18.4 22H5.6A1.6 1.6 0 0 1 4 20.4V12.2A1.6 1.6 0 0 1 5.6 10.6Z' + redondo(12, 15.2, 1.8) + 'M11.1 16H12.9V19.2H11.1Z' },
  bajar: { d: 'M9.4 2.2H14.6V10.8H19.4L12 18.8L4.6 10.8H9.4ZM4.4 19.8H19.6V22.4H4.4Z' },
  fuera: { d: 'M5.4 3L12 9.6L18.6 3L21 5.4L14.4 12L21 18.6L18.6 21L12 14.4L5.4 21L3 18.6L9.6 12L3 5.4Z' },
  // la mira: la casilla de la rival contra la que va mi jugada
  mira: { huecos: true, d: redondo(12, 12, 7.8) + redondo(12, 12, 5.4) + redondo(12, 12, 1.7) + 'M11 0.6H13V3.8H11ZM11 20.2H13V23.4H11ZM0.6 11H3.8V13H0.6ZM20.2 11H23.4V13H20.2Z' },
  // --- el duelo: el dado neón (un aro que brilla), las animaciones rápidas (dos flechas) y la colección (una vitrina) ---
  neon: { huecos: true, d: redondo(12, 12, 6.2) + redondo(12, 12, 3.4) + 'M11 0.8H13V4H11ZM11 20H13V23.2H11ZM0.8 11H4V13H0.8ZM20 11H23.2V13H20ZM4.1 5.5L5.5 4.1L7.6 6.2L6.2 7.6ZM16.4 17.8L17.8 16.4L19.9 18.5L18.5 19.9ZM18.5 4.1L19.9 5.5L17.8 7.6L16.4 6.2ZM4.1 18.5L6.2 16.4L7.6 17.8L5.5 19.9Z' },
  rapido: { d: 'M2.5 4.5L11.5 12L2.5 19.5ZM12.5 4.5L21.5 12L12.5 19.5Z' },
};

// En un lienzo: el símbolo centrado en (x, y), de «tam» de ancho, con el color de relleno que ya tenga el lienzo.
const trazos = {};
export function pintarIcono(g, nombre, x, y, tam) {
  const ic = ICONOS[nombre];
  if (!ic) return;
  if (!trazos[nombre]) trazos[nombre] = new Path2D(ic.d);
  g.save();
  g.translate(x - tam / 2, y - tam / 2); g.scale(tam / 24, tam / 24);
  g.fill(trazos[nombre], ic.huecos ? 'evenodd' : 'nonzero');
  g.restore();
}

// En la página: el mismo símbolo como dibujo vectorial, que toma el color del texto.
export function svgIcono(nombre, clase = 'icono') {
  const ic = ICONOS[nombre];
  return ic ? `<svg class="${clase}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor"${ic.huecos ? ' fill-rule="evenodd"' : ''} d="${ic.d}"/></svg>` : '';
}
