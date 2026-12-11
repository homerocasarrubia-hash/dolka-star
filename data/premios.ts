// Premios del Dolka Club.
//
// Definidos el 11/12/2026 (visitas calculadas con un ticket
// promedio de $20.000). Los puntos se canjean solo para comer en el local.
//
// Cada premio: qué es y cuántos puntos cuesta. Para canjear, en el mozo o la
// caja se descuentan esos puntos a mano desde la pestaña Club.

export type Premio = {
  nombre: string;
  descripcion?: string;
  puntos: number;
  imagen?: string;
};

export const premios: Premio[] = [
  { nombre: "Pepsi (lata)", puntos: 6500, imagen: "/assets/bebidas/pepsi-lata.png" },
  { nombre: "Papas comunes", puntos: 6500, imagen: "/assets/papas-nuggets/papas-comunes.png" },
  { nombre: "Pollo frito", puntos: 11000, imagen: "/assets/papas-nuggets/pollo-frito.png" },
  { nombre: "Hamburguesa simple", puntos: 11000, imagen: "/assets/burgers/dolka-simple.png" },
  { nombre: "Lomo simple", puntos: 16000, imagen: "/assets/lomos/lomo-clasico.png" },
  { nombre: "Milanesa simple", puntos: 16000, imagen: "/assets/sanguches-milanesa/tucumano.png" },
];
