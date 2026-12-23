// Las posturas del maniquí de medidas, para el botón de prueba «Rival». Este archivo lo escribe herramientas/hacer-plantillas.js:
// no se edita a mano. «etiqueta» es dónde va la etiqueta de su gesto (parte del ancho y del alto del lienzo); «encima», si trae esa capa.
export const MANIQUI = {
  reposo: { titulo: "En reposo", etiqueta: [0.555,0.014], encima: false },
  apoyada: { titulo: "Apoyada y señalando", etiqueta: [0.587,0.151], encima: true },
  lanza: { titulo: "Lanza sus dados", etiqueta: [0.569,0.046], encima: true },
  golpea: { titulo: "Golpea la mesa", etiqueta: [0.559,0.146], encima: true },
  rendida: { titulo: "Se deja caer en la mesa", etiqueta: [0.547,0.37], encima: true },
  codos: { titulo: "Codos en la mesa", etiqueta: [0.552,0.34], encima: true },
  recoge: { titulo: "Recoge uno de sus dados", etiqueta: [0.57,0.078], encima: true },
  celebra: { titulo: "Celebra", etiqueta: [0.555,0.01], encima: false },
  cruzada: { titulo: "Brazos cruzados", etiqueta: [0.561,0.015], encima: false },
  guardia: { titulo: "En guardia", etiqueta: [0.545,0.01], encima: true },
  pensando: { titulo: "Pensando", etiqueta: [0.57,0.017], encima: false },
};
