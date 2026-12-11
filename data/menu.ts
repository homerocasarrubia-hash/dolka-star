// Carta real de Dolka Star

import type { Carta } from "./locales";

export type Precios = {
  simple: number;
  doble?: number;
  triple?: number;
};

export type MenuItem = {
  nombre: string;
  descripcion?: string;
  precio?: number;    // precio único
  precios?: Precios;  // cuando tiene variantes Simple/Doble/Triple
  nota?: string;
  grupo?: string;     // subcategoría interna (usado en Bebidas)
  /**
   * Cómo se llaman las variantes cuando no son Simple/Doble/Triple: un trago
   * se vende por vaso chico o grande, no por "simple" o "doble".
   */
  variantes?: { simple: string; doble?: string; triple?: string };
  /** Solo para consumir en el salón: no sale para retiro ni delivery. */
  soloEnLocal?: boolean;
  /**
   * Elecciones que hay que hacer antes de agregarlo: el relleno de la Mata
   * Bajón, por ejemplo. Todas valen lo mismo, lo que cambia es qué lleva
   * adentro. Lo elegido viaja hasta la comanda.
   */
  opciones?: string[];
  /** Cómo se llama lo que se elige en `opciones` (default "Relleno"). Sale en la comanda. */
  tituloOpciones?: string;
  /** La pregunta que ve el cliente al elegir (default "¿Con qué relleno?"). */
  preguntaOpciones?: string;
  etiqueta?: string;  // etiqueta destacada arriba del nombre (ej: "EDICIÓN LIMITADA")
  /** Ruta a la foto del producto (relativa a /public). PNG con fondo transparente. */
  imagen?: string;
};

export type MenuCategoria = {
  id: string;
  label: string;
  nota?: string;      // nota de categoría (ej: "por docena", salsas incluidas)
  items: MenuItem[];
};

/** Las milanesas al plato y los saludables se piden con papas o con ensalada. */
const guarnicion = {
  opciones: ["Papas", "Ensalada"],
  tituloOpciones: "Guarnición",
  preguntaOpciones: "¿Con papas o con ensalada?",
};

export const menu: MenuCategoria[] = [
  {
    id: "hamburguesas",
    label: "Hamburguesas",
    items: [
      { nombre: "Mata Monstruos", descripcion: "Carne smash, doble cheddar, barbacoa, bacon, tubitos Flamin' Hot, pan negro", precios: { simple: 12000, doble: 16000, triple: 19000 }, etiqueta: "EDICIÓN LIMITADA", imagen: "/assets/burgers/mata-monstruos.png" },
      { nombre: "Dolkaneta", descripcion: "Carne, muzzarella, bacon, huevo frito, cebolla caramelizada, alioli casero, pan", precios: { simple: 12000, doble: 16000, triple: 19000 }, imagen: "/assets/burgers/dolkaneta.png" },
      { nombre: "Mega Dolka", descripcion: "Carne, cheddar, bacon, barbacoa, cebolla, pepinillos", precios: { simple: 12000, doble: 16000, triple: 19000 }, imagen: "/assets/burgers/mega-dolka.png" },
      { nombre: "Smoke", descripcion: "Carne, cheddar, lechuga, tomate, bacon, huevo, cebolla morada", precios: { simple: 12000, doble: 16000, triple: 19000 }, imagen: "/assets/burgers/smoke.png" },
      { nombre: "Hamburguesa Clásica", descripcion: "Carne, queso, jamón, lechuga, tomate, huevo", precios: { simple: 12000, doble: 16000, triple: 19000 }, imagen: "/assets/burgers/hamburguesa-clasica.png" },
      { nombre: "Dolka Simple", descripcion: "Carne, cheddar, lechuga, tomate", precios: { simple: 12000, doble: 16000, triple: 19000 }, imagen: "/assets/burgers/dolka-simple.png" },
      { nombre: "DS Tasty", descripcion: "Carne, cheddar, lluvia de bacon, salsa tasty, lechuga, tomate", precios: { simple: 12000, doble: 16000, triple: 19000 }, imagen: "/assets/burgers/ds-tasty.png" },
      { nombre: "Cheese Burger", descripcion: "Carne, cheddar, bacon", precios: { simple: 12000, doble: 16000, triple: 19000 }, imagen: "/assets/burgers/cheese-burger.png" },
      { nombre: "Mero Mero", descripcion: "Carne, queso, criollita, paleta, bacon, huevo frito", precios: { simple: 12000, doble: 16000, triple: 19000 }, imagen: "/assets/burgers/mero-mero.png" },
      { nombre: "DS Star", descripcion: "Carne, cheddar, bacon, pepinillos", precios: { simple: 12000, doble: 16000, triple: 19000 }, imagen: "/assets/burgers/ds-star.png" },
      { nombre: "Rockstar", descripcion: "Carne, lechuga, tomate, huevo, queso roquefort, bacon", precios: { simple: 12000, doble: 16000, triple: 19000 }, imagen: "/assets/burgers/rockstar.png" },
      { nombre: "Chicken", descripcion: "Pollo frito, cheddar, bacon, pepinillos, lechuga, tomate", precios: { simple: 12000, doble: 16000, triple: 19000 }, imagen: "/assets/burgers/chicken.png" },
      { nombre: "Veggie", descripcion: "Medallón de verdura, queso tybo o cheddar, lechuga, tomate, huevo", precios: { simple: 12000, doble: 16000, triple: 19000 }, imagen: "/assets/burgers/veggie.png" },
      { nombre: "Crispy Crispy", descripcion: "Carne, cheddar, bacon, barbacoa, cebolla crispy", precios: { simple: 12000, doble: 16000, triple: 19000 }, imagen: "/assets/burgers/crispy-crispy.png" },
      { nombre: "Chily Hot", descripcion: "Carne, guacamole, nachos picante", precios: { simple: 12000, doble: 16000, triple: 19000 }, imagen: "/assets/burgers/chily-hot.png" },
      {
        nombre: "Mata Bajón",
        descripcion: "Masa de pizza, queso fundido y relleno de burger a elección",
        precio: 13500,
        nota: "Solo viernes, sábado y domingo · Solo Andalgalá",
        etiqueta: "SOLO FINDE",
        imagen: "/assets/burgers/mata-bajon.png",
        opciones: [
          "Mega Dolka", "Smoke", "Hamburguesa Clásica", "Dolka Simple",
          "DS Tasty", "Cheese Burger", "Mero Mero", "DS Star", "Rockstar",
          "Chicken", "Veggie", "Crispy Crispy", "Chily Hot", "Dolkaneta",
        ],
      },
    ],
  },
  {
    id: "pizzas",
    label: "Pizzas al horno de barro",
    nota: "Solo disponibles viernes, sábado y domingo",
    items: [
      { nombre: "Margarita", descripcion: "Salsa de tomate, mozzarella, pesto de albahaca, tomates cherry, aceite de oliva, olivas negras, parmesano", precio: 13000, imagen: "/assets/pizzas/margarita.png" },
      { nombre: "Roquefort", descripcion: "Salsa de tomate, mozzarella, roquefort, aceite de oliva, olivas negras", precio: 13000, imagen: "/assets/pizzas/roquefort.png" },
      { nombre: "Napoleta", descripcion: "Mozzarella, salsa de tomate, tomates frescos, pesto de albahaca, aceite de oliva, olivas negras, parmesano", precio: 13000, imagen: "/assets/pizzas/napoleta.png" },
      { nombre: "Fugazzeta", descripcion: "Mozzarella, salsa de tomate, albahaca, cebolla morada", precio: 13000, imagen: "/assets/pizzas/fugazzeta.png" },
      { nombre: "Peperoni", descripcion: "Salsa de tomate, mozzarella, pepperoni", precio: 13000, imagen: "/assets/pizzas/peperoni.png" },
      { nombre: "Pecetín", descripcion: "Peceto, salsa de tomate, mozzarella, ajo en aceite de oliva, perejil, tomate cherry", precio: 18000, imagen: "/assets/pizzas/pecetin.png" },
      { nombre: "La Más Mortal", descripcion: "Mozzarella, rollitos de mortadela, pistachos, bolitas de queso crema, pesto de albahaca", precio: 15000, imagen: "/assets/pizzas/la-mas-mortal.png" },
      { nombre: "Ibérica", descripcion: "Mozzarella, jamón crudo, rúcula, tomates cherry, aceite de oliva, bolitas de queso crema", precio: 15000, imagen: "/assets/pizzas/iberica.png" },
      { nombre: "Jamón y Morrones", descripcion: "Mozzarella, olivas negras, tomates cherry, jamón, albahaca", precio: 13000, imagen: "/assets/pizzas/jamon-y-morrones.png" },
    ],
  },
  {
    id: "lomos",
    label: "Lomos",
    items: [
      { nombre: "Lomo Clásico", descripcion: "Lomo, jamón, queso, huevo, lechuga, tomate", precios: { simple: 15000, doble: 20000, triple: 23500 }, imagen: "/assets/lomos/lomo-clasico.png" },
      { nombre: "Mexicano", descripcion: "Lomo, queso, criolla, guacamole, lechuga, huevo", precios: { simple: 15000, doble: 20000, triple: 23500 }, imagen: "/assets/lomos/mexicano.png" },
      { nombre: "Onion", descripcion: "Lomo, queso, cebolla caramelizada, lechuga, tomate, huevo", precios: { simple: 15000, doble: 20000, triple: 23500 }, imagen: "/assets/lomos/onion.png" },
      { nombre: "Cheddar y Bacon", descripcion: "Lomo, queso, cheddar, bacon, cebolla, barbacoa, lechuga, tomate, huevo", precios: { simple: 15000, doble: 20000, triple: 23500 }, imagen: "/assets/lomos/cheddar-y-bacon.png" },
      { nombre: "Roquestar", descripcion: "Lomo, roquefort, queso, jamón, huevo, lechuga, tomate", precios: { simple: 15000, doble: 20000, triple: 23500 }, imagen: "/assets/lomos/roquestar.png" },
      { nombre: "Ibérico", descripcion: "Lomo, jamón crudo, rúcula, queso, huevo duro, tomate cherry", precios: { simple: 15000, doble: 20000, triple: 23500 }, imagen: "/assets/lomos/iberico.png" },
      { nombre: "Chicken Lomo", descripcion: "Bife de pollo, jamón, queso, huevo, lechuga, tomate", precios: { simple: 15000, doble: 20000, triple: 23500 }, imagen: "/assets/lomos/chicken-lomo.png" },
    ],
  },
  {
    id: "milanesas",
    label: "Sanguches de Milanesa",
    items: [
      { nombre: "Tucumano", descripcion: "Milanesa, jamón, queso, huevo, lechuga, tomate, mostaza", precios: { simple: 15000, doble: 20000, triple: 23500 }, imagen: "/assets/sanguches-milanesa/tucumano.png" },
      { nombre: "Mila Mexicana", descripcion: "Milanesa, jamón, queso, huevo, criolla, guacamole, picante, lechuga", precios: { simple: 15000, doble: 20000, triple: 23500 }, imagen: "/assets/sanguches-milanesa/mila-mexicana.png" },
      { nombre: "American Mila", descripcion: "Milanesa, cheddar, bacon, cebolla, lechuga, tomate, huevo", precios: { simple: 15000, doble: 20000, triple: 23500 }, imagen: "/assets/sanguches-milanesa/american-mila.png" },
      { nombre: "Roquefort", descripcion: "Milanesa, queso roquefort, jamón, huevo, lechuga, tomate", precios: { simple: 15000, doble: 20000, triple: 23500 }, imagen: "/assets/sanguches-milanesa/roquefort.png" },
    ],
  },
  {
    id: "milanesas-al-plato",
    label: "Milanesa al Plato",
    nota: "Todas a $14.000",
    items: [
      { nombre: "Mila Napolitana", precio: 14000, imagen: "/assets/milanesas/mila-napolitana.png", ...guarnicion },
      { nombre: "Mila Cheddar y Bacon", precio: 14000, imagen: "/assets/milanesas/mila-cheddar-y-bacon.png", ...guarnicion },
      { nombre: "Mila Mexicana", precio: 14000, imagen: "/assets/milanesas/mila-mexicana.png", ...guarnicion },
      { nombre: "Mila Roquefort", precio: 14000, imagen: "/assets/milanesas/mila-roquefort.png", ...guarnicion },
      { nombre: "Mila a Caballo", precio: 14000, imagen: "/assets/milanesas/mila-a-caballo.png", ...guarnicion },
      { nombre: "Mila Doble Muzzarella", precio: 14000, imagen: "/assets/milanesas/mila-doble-muzzarella.png", ...guarnicion },
    ],
  },
  {
    id: "empanadas",
    label: "Empanadas",
    nota: "Precio por docena",
    items: [
      { nombre: "Jamón y Queso", precio: 10000 },
      { nombre: "Queso y Cebolla", precio: 10000 },
      { nombre: "Capresse", precio: 10000 },
      { nombre: "Choclo", precio: 10000 },
      { nombre: "Pollo", precio: 10000 },
      { nombre: "Carne Mechada al Malbec", precio: 15000 },
    ],
  },
  {
    id: "papas-nuggets",
    label: "Papas y Nuggets",
    items: [
      { nombre: "Papas Comunes", precio: 6000, imagen: "/assets/papas-nuggets/papas-comunes.png" },
      { nombre: "Papas Cheddar y Bacon", precio: 10000, imagen: "/assets/papas-nuggets/papas-cheddar-y-bacon.png" },
      { nombre: "Papas Peruanas", descripcion: "Con jamón, queso, huevo, cebolla de verdeo", precio: 10000, imagen: "/assets/papas-nuggets/papas-peruanas.png" },
      { nombre: "Pollo Frito", precio: 12500, imagen: "/assets/papas-nuggets/pollo-frito.png" },
      { nombre: "Flamin Chicken", descripcion: "Pollo rebozado en Flamin's Hot o Doritos picantes", precio: 15000, imagen: "/assets/papas-nuggets/flamin-chicken.png" },
    ],
  },
  {
    id: "picadas",
    label: "Picadas",
    nota: "Para 3 personas — caliente y fría",
    items: [
      {
        nombre: "Picada Dolka",
        descripcion: "Variedad de fiambres, 4 quesos, aceitunas, pollo frito, milanesas, lactonesa, barbacoa, tomates cherry",
        precio: 22000,
        imagen: "/assets/picadas/picada-dolka.png",
      },
    ],
  },
  {
    id: "pastas",
    label: "Pastas",
    nota: "Salsas a elección sin cargo extra: Fileto · Vegetales Asados · Hongos y Verdeo · Carne Mechada al Malbec",
    items: [
      { nombre: "Sorrentinos — Ricota y Nuez", precio: 12000 },
      { nombre: "Sorrentinos — Jamón y Queso", precio: 12000 },
      { nombre: "Sorrentinos — Acelga y Ricota", precio: 12000 },
      { nombre: "Ravioles — Jamón y Queso", precio: 12000 },
      { nombre: "Ravioles — Acelga y Ricota", precio: 12000 },
      { nombre: "Spaghettis", precio: 12000 },
    ],
  },
  {
    id: "saludables",
    label: "Saludables",
    items: [
      { nombre: "Bife de Pollo a la Plancha", precio: 13500, ...guarnicion, imagen: "/assets/saludables/bife-de-pollo.png" },
      { nombre: "Bife de Carne a la Plancha", precio: 13500, ...guarnicion, imagen: "/assets/saludables/bife-de-carne.png" },
    ],
  },
  {
    id: "bebidas",
    label: "Bebidas",
    items: [
      { nombre: "Coca-Cola / Fanta / Sprite 350ml", precio: 3500, grupo: "Gaseosas", imagen: "/assets/bebidas/coca-350.png" },
      { nombre: "Coca-Cola / Fanta / Sprite 1Lt", precio: 7000, grupo: "Gaseosas", imagen: "/assets/bebidas/coca-1l.png" },
      { nombre: "Coca-Cola / Fanta / Sprite 1.5Lt", precio: 8000, grupo: "Gaseosas", imagen: "/assets/bebidas/coca-1-5l.png" },
      { nombre: "Pepsi / Fanta / Sprite / Coca-Cola (lata)", precio: 3500, grupo: "Gaseosas", imagen: "/assets/bebidas/pepsi-lata.png" },
      { nombre: "Agua Mineral 1/2L", precio: 2000, grupo: "Aguas", imagen: "/assets/bebidas/agua-medio.png" },
      { nombre: "Agua Mineral 1L", precio: 3500, grupo: "Aguas", imagen: "/assets/bebidas/agua-1l.png" },
      { nombre: "Aquarius 1/2L", precio: 3500, grupo: "Aguas", imagen: "/assets/bebidas/aquarius-medio.png" },
      { nombre: "Aquarius 1.5L", precio: 5000, grupo: "Aguas", imagen: "/assets/bebidas/aquarius-1-5l.png" },
      { nombre: "Limonada", precio: 6000, grupo: "Limonadas" },
      { nombre: "Brahma / Budweiser / Quilmes (lata)", precio: 4500, grupo: "Cervezas", imagen: "/assets/bebidas/brahma-lata.png" },
      { nombre: "Brahma / Budweiser / Quilmes 1L", precio: 7500, grupo: "Cervezas" },
      { nombre: "Corona Chica", precio: 5000, grupo: "Cervezas", imagen: "/assets/bebidas/corona-chica.png" },
      { nombre: "Corona Grande / Stella Artois / Patagonia", precio: 8500, grupo: "Cervezas Premium", imagen: "/assets/bebidas/corona-710.png" },
      {
        nombre: "Trago",
        descripcion: "Especificar cuál al hacer el pedido",
        precios: { simple: 7000, doble: 8000 },
        variantes: { simple: "Vaso chico", doble: "Vaso grande" },
        nota: "Solo consumo en el local",
        grupo: "Tragos",
        soloEnLocal: true,
      },
    ],
  },
];

/**
 * La carta que le toca a un local.
 *
 * Andalgalá lleva todo; Belén, solo las categorías que hace, y de Papas y
 * Nuggets solo el pollo frito. El recorte se define en data/locales.ts: acá
 * solo se aplica, para que agregar o sacar un plato siga siendo tocar un solo
 * archivo.
 */
export function cartaDe(filtro: Carta): MenuCategoria[] {
  if (!filtro) return menu;

  // Dos formas de elegir: la lista de las que van (y en qué orden), o la lista
  // de las que no van. La segunda es para el local que tiene casi todo.
  const elegidas = filtro.categorias
    ? filtro.categorias.map((id) => menu.find((c) => c.id === id))
    : menu.filter((c) => !filtro.excluir?.includes(c.id));

  return elegidas
    .map((categoria) => {
      if (!categoria) return null;

      const permitidos = filtro.soloItems?.[categoria.id];
      const excluidos = filtro.excluirItems?.[categoria.id];
      if (!permitidos && !excluidos) return categoria;

      return {
        ...categoria,
        items: categoria.items.filter(
          (item) =>
            (!permitidos || permitidos.includes(item.nombre)) &&
            !excluidos?.includes(item.nombre),
        ),
      };
    })
    .filter((c): c is MenuCategoria => c !== null && c.items.length > 0);
}
