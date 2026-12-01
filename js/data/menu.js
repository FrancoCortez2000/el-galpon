/* =============================================================================
   CARTA
   -----------------------------------------------------------------------------
   Datos puros: categorías y productos.

   Si la base de datos está conectada (js/config.js → supabase), la carta
   sale de la base (se edita en admin.html) y este archivo cumple dos funciones:
     1. Respaldo: se muestra si la base no responde.
     2. Ilustraciones: el campo `art` de cada producto (y de sus variantes)
        se busca acá por `id`. Un producto nuevo cargado en el panel sin `art`
        usa un dibujo genérico de su categoría (ver js/modules/art.js).

   Sin base de datos: para agregar un producto, copiá uno existente y cambiá sus
   campos.

   Producto
     id           identificador único (sin espacios)
     category     id de la categoría
     name         nombre visible
     description  texto corto
     price        precio base en pesos (el de la primera variante)
     tag          (opcional) etiqueta destacada, ej. "La de la casa"
     available    (opcional) false para ocultarlo sin borrarlo
     soldOut      (opcional) true para mostrarlo como "Agotado por hoy"
     image        (opcional) ruta a una foto real; si existe, reemplaza la
                  ilustración. Ej: 'assets/img/la-galpon.jpg'
     variantLabel (opcional) qué se elige con las variantes: 'tamaño', 'sabor'
     extras       (opcional) lo que se le puede agregar: { id, name, price, soldOut }
     variants     (opcional) lista de opciones:
                    { id, name, delta (suma al precio), patties (solo
                      hamburguesas), art (overrides de la ilustración) }
     art          ilustración SVG (ver js/modules/art.js)
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  /* Tamaños compartidos por las hamburguesas */
  const BURGER_SIZES = [
    { id: 'simple', name: 'Simple', delta: 0, patties: 1 },
    { id: 'doble', name: 'Doble', delta: 2800, patties: 2 },
    { id: 'triple', name: 'Triple', delta: 5200, patties: 3 },
  ];

  /* Extras (iguales a los de la base; solo se usan si la base no responde) */
  const BURGER_EXTRAS = [
    { id: 'cheddar-extra', name: 'Cheddar extra', price: 900 },
    { id: 'panceta-extra', name: 'Panceta extra', price: 1500 },
    { id: 'huevo', name: 'Huevo a la plancha', price: 900 },
    { id: 'cebolla-caramelizada', name: 'Cebolla caramelizada', price: 800 },
    { id: 'papas-cheddar', name: 'Papas con cheddar y verdeo', price: 2500 },
  ];
  const DESSERT_EXTRAS = [{ id: 'bocha-helado', name: 'Bocha de helado', price: 1800 }];

  G.menu = {
    categories: [
      {
        id: 'hamburguesas',
        name: 'Hamburguesas',
        note: 'Todas salen con papas fritas. Medallones de 150 g hechos a la parrilla.',
        layout: 'full',
      },
      { id: 'bebidas', name: 'Bebidas', layout: 'compact' },
      { id: 'postres', name: 'Postres', layout: 'compact' },
    ],

    products: [
      /* ---------------------------------------------------------- Hamburguesas */
      {
        id: 'la-galpon',
        category: 'hamburguesas',
        name: 'La Galpón',
        tag: 'La de la casa',
        description: 'Cheddar, panceta crocante, cebolla caramelizada y nuestra salsa de la casa.',
        price: 12900,
        variantLabel: 'tamaño',
        variants: BURGER_SIZES,
        art: {
          type: 'burger',
          base: ['board', 'bun-bottom'],
          stack: ['patty', 'cheddar'],
          top: ['bacon', 'caramel', 'bun-top'],
        },
      },
      {
        id: 'clasica',
        category: 'hamburguesas',
        name: 'Clásica',
        description: 'Queso tybo, lechuga, tomate y mayonesa casera.',
        price: 10500,
        variantLabel: 'tamaño',
        variants: BURGER_SIZES,
        art: {
          type: 'burger',
          base: ['board', 'bun-bottom'],
          stack: ['patty', 'white-cheese'],
          top: ['tomato', 'lettuce', 'bun-top'],
        },
      },
      {
        id: 'cheese',
        category: 'hamburguesas',
        name: 'Cheese',
        description: 'Cheddar fundido, pepinos, cebolla picada, ketchup y mostaza.',
        price: 10900,
        variantLabel: 'tamaño',
        variants: BURGER_SIZES,
        art: {
          type: 'burger',
          base: ['board', 'bun-bottom'],
          stack: ['patty', 'cheddar'],
          top: ['pickles', 'onion', 'bun-top'],
        },
      },
      {
        id: 'provoleta',
        category: 'hamburguesas',
        name: 'Provoleta',
        tag: 'Nueva',
        description: 'Provoleta a la parrilla, chimichurri, rúcula y tomate.',
        price: 13400,
        variantLabel: 'tamaño',
        variants: BURGER_SIZES,
        art: {
          type: 'burger',
          base: ['board', 'bun-bottom'],
          stack: ['patty'],
          top: ['provoleta', 'chimichurri', 'tomato', 'rucula', 'bun-top'],
        },
      },
      {
        id: 'completa',
        category: 'hamburguesas',
        name: 'Completa',
        description: 'Jamón, queso tybo, huevo a la plancha, lechuga y tomate.',
        price: 13200,
        variantLabel: 'tamaño',
        variants: BURGER_SIZES,
        art: {
          type: 'burger',
          base: ['board', 'bun-bottom'],
          stack: ['patty', 'white-cheese'],
          top: ['ham', 'egg', 'tomato', 'lettuce', 'bun-top'],
        },
      },
      {
        id: 'ahumada',
        category: 'hamburguesas',
        name: 'Ahumada',
        description: 'Cheddar, panceta, aros de cebolla y salsa barbacoa ahumada.',
        price: 13600,
        variantLabel: 'tamaño',
        variants: BURGER_SIZES,
        art: {
          type: 'burger',
          base: ['board', 'bun-bottom'],
          stack: ['patty', 'cheddar'],
          top: ['bacon', 'rings', 'bun-top'],
        },
      },
      {
        id: 'veggie',
        category: 'hamburguesas',
        name: 'Veggie',
        description: 'Medallón de garbanzos y quinoa, queso tybo, rúcula, tomate y alioli de limón.',
        price: 11400,
        variantLabel: 'tamaño',
        variants: BURGER_SIZES.slice(0, 2),
        art: {
          type: 'burger',
          base: ['board', 'bun-bottom'],
          stack: ['veggie-patty', 'white-cheese'],
          top: ['tomato', 'rucula', 'bun-top'],
        },
      },

      /* --------------------------------------------------------------- Bebidas */
      {
        id: 'gaseosa',
        category: 'bebidas',
        name: 'Gaseosa 500 ml',
        description: 'Bien fría.',
        price: 2800,
        variantLabel: 'sabor',
        variants: [
          { id: 'cola', name: 'Cola', delta: 0, art: { liquid: '#3B1F14', label: '#C8352A' } },
          { id: 'cola-sin-azucar', name: 'Cola sin azúcar', delta: 0, art: { liquid: '#3B1F14', label: '#231F1C' } },
          { id: 'lima-limon', name: 'Lima-limón', delta: 0, art: { liquid: '#E4EFC4', label: '#4E8A3A' } },
          { id: 'naranja', name: 'Naranja', delta: 0, art: { liquid: '#F39A2B', label: '#2F5DA8' } },
        ],
        art: { type: 'bottle', liquid: '#3B1F14', label: '#C8352A', cap: '#C8352A' },
      },
      {
        id: 'agua',
        category: 'bebidas',
        name: 'Agua mineral 500 ml',
        description: 'Para acompañar sin vueltas.',
        price: 2200,
        variantLabel: 'tipo',
        variants: [
          { id: 'sin-gas', name: 'Sin gas', delta: 0 },
          { id: 'con-gas', name: 'Con gas', delta: 0, art: { cap: '#3E8E5A' } },
        ],
        art: { type: 'bottle', liquid: '#D6EAF0', label: '#3A7FB0', cap: '#3A7FB0' },
      },
      {
        id: 'limonada',
        category: 'bebidas',
        name: 'Limonada de la casa',
        description: 'Limón exprimido, menta y jengibre. 500 ml.',
        price: 3900,
        art: { type: 'glass' },
      },
      {
        id: 'cerveza',
        category: 'bebidas',
        name: 'Cerveza artesanal en lata',
        description: '473 ml de cervecería local. Solo para mayores de 18 años.',
        price: 4800,
        variantLabel: 'estilo',
        variants: [
          { id: 'golden', name: 'Golden', delta: 0, art: { body: '#E9B526', band: '#231F1C' } },
          { id: 'ipa', name: 'IPA', delta: 500, art: { body: '#4E7A3A', band: '#F1E3C2' } },
          { id: 'stout', name: 'Stout', delta: 500, art: { body: '#2E2420', band: '#C8352A' } },
        ],
        art: { type: 'can', body: '#E9B526', band: '#231F1C' },
      },

      /* --------------------------------------------------------------- Postres */
      {
        id: 'chocotorta',
        category: 'postres',
        name: 'Chocotorta',
        description: 'Galletitas de chocolate, dulce de leche y queso crema. Porción generosa.',
        price: 4900,
        art: { type: 'cake' },
      },
      {
        id: 'flan',
        category: 'postres',
        name: 'Flan casero',
        description: 'Flan de huevo con dulce de leche y crema.',
        price: 4200,
        art: { type: 'flan' },
      },
      {
        id: 'brownie',
        category: 'postres',
        name: 'Brownie con helado',
        description: 'Brownie tibio de chocolate amargo con una bocha de crema americana.',
        price: 5400,
        art: { type: 'brownie' },
      },
      {
        id: 'panqueque',
        category: 'postres',
        name: 'Panqueque con dulce de leche',
        description: 'Recién hecho, con azúcar quemada por arriba.',
        price: 4400,
        art: { type: 'crepe' },
      },
    ],
  };

  /* Fotos y extras de respaldo (en la base se cambian desde el panel) */
  G.menu.products.forEach((p) => {
    p.image = p.image || `assets/img/productos/${p.id}.jpg`;
    if (p.category === 'hamburguesas') p.extras = BURGER_EXTRAS;
    if (['chocotorta', 'flan', 'panqueque'].includes(p.id)) p.extras = DESSERT_EXTRAS;
  });
})(window.Galpon);
