// Premios del Dolka Club.
//
// TODO: reemplazar con los premios reales cuando se definan con Fabricio.
// Mientras la lista esté vacía, el sitio muestra "Premios muy pronto" en vez
// de inventar algo que después haya que cumplir.
//
// Cada premio: qué es y cuántos puntos cuesta. Para canjear, en el mozo o la
// caja se descuentan esos puntos a mano desde la pestaña Club.

export type Premio = {
  nombre: string;
  descripcion?: string;
  puntos: number;
};

export const premios: Premio[] = [];
