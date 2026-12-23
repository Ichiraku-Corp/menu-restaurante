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
