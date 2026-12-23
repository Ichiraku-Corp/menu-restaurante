// Los símbolos de los dados, dibujados por código en una cuadrícula de 24 × 24.
// El mismo trazo sirve para pintar la cara del dado 3D y para los letreros de la pantalla.
const redondo = (x, y, r) => `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`;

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
  // girar: una flecha que da la vuelta
  giro: { d: 'M12 5V1L7 6L12 11V7A6 6 0 1 1 6 13H4A8 8 0 1 0 12 5Z' },
  // descartar: dos flechas que se cruzan (salen unos dados y entran otros)
  cambio: { d: 'M7 3.5L2 8.5L7 13.5V10.2H15.5V6.8H7ZM17 10.5L22 15.5L17 20.5V17.2H8.5V13.8H17Z' },
  // ají
  picante: { d: 'M9.2 6.1C13.8 5.4 18.4 8.2 19.2 13.2C19.8 17.2 17.6 20.8 14 22.2C16 19.6 15.6 16.6 13.4 14.4C11.4 12.4 8.6 11.8 7.2 9.8C6.2 8.3 7.2 6.4 9.2 6.1ZM9.6 6.2C9 4.4 9.6 2.8 11.2 1.7L12.5 3C11.6 3.8 11.2 4.8 11.5 6Z' },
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
