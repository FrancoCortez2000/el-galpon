/* =============================================================================
   ILUSTRACIONES SVG
   -----------------------------------------------------------------------------
   Dibuja los productos en estilo serigrafía: colores planos, contorno de tinta
   y una sombra corrida (filtro #print-offset, definido en index.html).

   Las hamburguesas se arman por capas, de abajo hacia arriba:
       art.base   → capas fijas de abajo (tabla, pan)
       art.stack  → se repite una vez por medallón (simple, doble, triple)
       art.top    → capas de arriba (ingredientes, pan)
   Para inventar una hamburguesa nueva alcanza con combinar capas existentes
   en js/data/menu.js. Para un ingrediente nuevo, agregalo a LAYERS.

   Si un producto tiene `image`, se usa la foto en lugar de la ilustración.
   ============================================================================= */
window.Galpon = window.Galpon || {};

(function (G) {
  'use strict';

  const INK = '#231F1C';
  const VIEW_W = 200;
  const VIEW_H = 240; // alto mínimo del lienzo
  const FLOOR = 228; // línea de apoyo (deja lugar para la sombra)

  /* Paleta de las ilustraciones */
  const C = {
    bun: '#D98B36', bunHi: '#F0B867', sesame: '#FFF4D6',
    patty: '#5B2F1D', pattyHi: '#82492F',
    veggie: '#8C6B37', veggieHi: '#B8975A', veggieDot: '#5E7F2E',
    cheddar: '#F2A51C', whiteCheese: '#F6EBC6',
    lettuce: '#7DAA3F', rucula: '#4F7F2C',
    tomato: '#D2412A', tomatoHi: '#F07D5F',
    bacon: '#A9402B', baconFat: '#F2BBA2',
    onion: '#F6ECF2', onionRing: '#8E4E8A', caramel: '#9C5A1C', ring: '#E2A447',
    egg: '#FFFBF0', yolk: '#F5B417', ham: '#E79C9A',
    provo: '#F2DDA0', grill: '#6E3C1C', chimi: '#3F6E2A', chimiRed: '#C8352A',
    pickle: '#6F8F2E', pickleHi: '#B5CB68',
    wood: '#9A6A3E', woodDark: '#6E4626',
    plate: '#FBF8F1',
  };

  /* Contorno limpio para grupos de formas: se dibuja con trazo grueso y
     encima el mismo grupo sin trazo, así solo queda el borde exterior. */
  const outlined = (shapes, fill, width = 6) =>
    `<g fill="${fill}" stroke="${INK}" stroke-width="${width}" stroke-linejoin="round">${shapes}</g>` +
    `<g fill="${fill}">${shapes}</g>`;

  /* Onda horizontal (para panceta, cebolla, jamón) */
  const wave = (x0, y, x1, amp = 7, step = 22) => {
    let d = `M${x0} ${y} q${step / 2} ${-amp} ${step} 0`;
    for (let x = x0 + step; x < x1; x += step) d += ` t${step} 0`;
    return d;
  };

  const thickWave = (d, color, width) =>
    `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${width + 5}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

  /* ---------------------------------------------------------------------------
     CAPAS DE HAMBURGUESA
     h    = alto que ocupa la capa en la pila
     draw = recibe `y` (borde superior de su lugar) y devuelve SVG
     --------------------------------------------------------------------------- */
  const LAYERS = {
    board: {
      h: 14,
      draw: (y) =>
        outlined(`<rect x="4" y="${y}" width="192" height="13" rx="6.5"/>`, C.wood) +
        `<path d="M22 ${y + 5} h40 M84 ${y + 8} h56 M150 ${y + 5} h28" stroke="${C.woodDark}" stroke-width="2" stroke-linecap="round"/>`,
    },

    'bun-bottom': {
      h: 22,
      draw: (y) =>
        outlined(`<path d="M24 ${y} H176 V${y + 8} Q176 ${y + 22} 160 ${y + 22} H40 Q24 ${y + 22} 24 ${y + 8} Z"/>`, C.bun),
    },

    patty: {
      h: 22,
      draw: (y) =>
        outlined(`<rect x="16" y="${y}" width="168" height="22" rx="11"/>`, C.patty) +
        [[38, 6], [62, 13], [90, 5], [118, 12], [144, 6], [164, 13]]
          .map(([x, dy]) => `<rect x="${x}" y="${y + dy}" width="9" height="3" rx="1.5" fill="${C.pattyHi}"/>`)
          .join(''),
    },

    'veggie-patty': {
      h: 22,
      draw: (y) =>
        outlined(`<rect x="18" y="${y}" width="164" height="22" rx="11"/>`, C.veggie) +
        [[36, 7], [58, 13], [84, 6], [110, 14], [134, 7], [160, 12]]
          .map(([x, dy], i) => `<circle cx="${x}" cy="${y + dy}" r="2.5" fill="${i % 2 ? C.veggieDot : C.veggieHi}"/>`)
          .join(''),
    },

    cheddar: { h: 7, draw: (y) => cheese(y, C.cheddar) },
    'white-cheese': { h: 7, draw: (y) => cheese(y, C.whiteCheese) },

    lettuce: {
      h: 11,
      draw: (y) => {
        let d = `M14 ${y + 7} L22 ${y} H178 L186 ${y + 7}`;
        for (let x = 186; x > 14; x -= 12) d += ` a6 6 0 0 1 -12 0`;
        return outlined(`<path d="${d} Z"/>`, C.lettuce);
      },
    },

    rucula: {
      h: 9,
      draw: (y) => {
        let d = `M16 ${y + 4} L26 ${y} H174 L184 ${y + 4}`;
        for (let x = 184; x > 16; x -= 12) d += ` l-6 8 l-6 -8`;
        return outlined(`<path d="${d} Z"/>`, C.rucula);
      },
    },

    tomato: {
      h: 10,
      draw: (y) =>
        outlined(`<rect x="28" y="${y}" width="68" height="11" rx="5.5"/><rect x="104" y="${y}" width="68" height="11" rx="5.5"/>`, C.tomato) +
        [44, 62, 80, 120, 138, 156].map((x) => `<ellipse cx="${x}" cy="${y + 5.5}" rx="4" ry="2" fill="${C.tomatoHi}"/>`).join(''),
    },

    bacon: {
      h: 9,
      draw: (y) => thickWave(wave(26, y + 5, 174), C.bacon, 7) + `<path d="${wave(26, y + 5, 174)}" fill="none" stroke="${C.baconFat}" stroke-width="2" stroke-linecap="round"/>`,
    },

    caramel: {
      h: 8,
      draw: (y) => thickWave(wave(30, y + 4, 170, 6, 14), C.caramel, 6),
    },

    ham: {
      h: 7,
      draw: (y) => thickWave(wave(22, y + 4, 178, 4, 26), C.ham, 6),
    },

    onion: {
      h: 6,
      draw: (y) =>
        [52, 100, 148]
          .map((cx) =>
            `<ellipse cx="${cx}" cy="${y + 3}" rx="21" ry="4.5" fill="${C.onion}" stroke="${INK}" stroke-width="3"/>` +
            `<ellipse cx="${cx}" cy="${y + 3}" rx="12" ry="1.8" fill="none" stroke="${C.onionRing}" stroke-width="2"/>`)
          .join(''),
    },

    rings: {
      h: 15,
      draw: (y) =>
        [54, 100, 146]
          .map((cx) =>
            `<ellipse cx="${cx}" cy="${y + 8}" rx="24" ry="6.5" fill="none" stroke="${INK}" stroke-width="13"/>` +
            `<ellipse cx="${cx}" cy="${y + 8}" rx="24" ry="6.5" fill="none" stroke="${C.ring}" stroke-width="8"/>`)
          .join(''),
    },

    pickles: {
      h: 5,
      draw: (y) =>
        [46, 80, 118, 154]
          .map((cx) =>
            `<ellipse cx="${cx}" cy="${y + 3}" rx="15" ry="4" fill="${C.pickle}" stroke="${INK}" stroke-width="3"/>` +
            `<ellipse cx="${cx}" cy="${y + 3}" rx="8" ry="1.5" fill="${C.pickleHi}"/>`)
          .join(''),
    },

    egg: {
      h: 11,
      draw: (y) =>
        outlined(`<path d="M24 ${y + 8} Q20 ${y + 1} 52 ${y + 1} Q100 ${y - 2} 150 ${y + 1} Q182 ${y + 2} 176 ${y + 9} Q100 ${y + 15} 24 ${y + 8} Z"/>`, C.egg) +
        `<ellipse cx="118" cy="${y + 3}" rx="16" ry="8" fill="${C.yolk}" stroke="${INK}" stroke-width="3"/>` +
        `<ellipse cx="112" cy="${y + 1}" rx="5" ry="2" fill="#FFE08A"/>`,
    },

    provoleta: {
      h: 17,
      draw: (y) =>
        outlined(`<rect x="24" y="${y}" width="152" height="18" rx="9"/>`, C.provo) +
        [48, 74, 100, 126, 152]
          .map((x) => `<path d="M${x - 6} ${y + 4} l12 10" stroke="${C.grill}" stroke-width="3" stroke-linecap="round"/>`)
          .join(''),
    },

    chimichurri: {
      h: 2,
      draw: (y) =>
        [34, 52, 66, 88, 104, 122, 140, 160]
          .map((x, i) => `<rect x="${x}" y="${y - 2 + (i % 2) * 2}" width="${i % 3 ? 7 : 5}" height="3" rx="1.5" fill="${i % 3 ? C.chimi : C.chimiRed}"/>`)
          .join(''),
    },

    'bun-top': {
      h: 56,
      draw: (y) =>
        outlined(`<path d="M18 ${y + 50} C18 ${y + 12} 56 ${y} 100 ${y} C144 ${y} 182 ${y + 12} 182 ${y + 50} Q182 ${y + 56} 174 ${y + 56} H26 Q18 ${y + 56} 18 ${y + 50} Z"/>`, C.bun) +
        `<path d="M36 ${y + 36} Q40 ${y + 14} 80 ${y + 8}" fill="none" stroke="${C.bunHi}" stroke-width="7" stroke-linecap="round"/>` +
        [[70, 18, -20], [98, 12, 10], [126, 17, 30], [84, 32, -10], [114, 30, 20], [146, 32, 40], [56, 36, -35], [100, 44, 0]]
          .map(([x, dy, r]) => `<ellipse cx="${x}" cy="${y + dy}" rx="4.5" ry="2.2" transform="rotate(${r} ${x} ${y + dy})" fill="${C.sesame}" stroke="${INK}" stroke-width="1.5"/>`)
          .join(''),
    },
  };

  /* Feta de queso con chorreaduras */
  function cheese(y, fill) {
    const drips = [[46, 12], [80, 7], [128, 14], [156, 8]]
      .map(([x, len]) => `<path d="M${x - 7} ${y + 4} h14 v${len} a7 7 0 0 1 -14 0 Z"/>`)
      .join('');
    const corners = `<path d="M28 ${y} L12 ${y + 15} L42 ${y + 7} Z"/><path d="M172 ${y} L188 ${y + 15} L158 ${y + 7} Z"/>`;
    return outlined(`<rect x="26" y="${y}" width="148" height="8"/>${drips}${corners}`, fill);
  }

  /* ---------------------------------------------------------------------------
     HAMBURGUESA COMPLETA
     --------------------------------------------------------------------------- */
  function burgerLayers(art, patties) {
    const list = [...art.base];
    for (let i = 0; i < patties; i++) list.push(...art.stack);
    list.push(...art.top);
    return list;
  }

  /**
   * @param {object} art         definición (base/stack/top)
   * @param {number} patties     cantidad de medallones
   * @param {object} opts
   *   dropFrom  índice de capa desde el que se anima la caída (Infinity = nada)
   *   maxPatties  para reservar alto y que el dibujo no "salte" al cambiar tamaño
   */
  function burger(art, patties, { dropFrom = Infinity, maxPatties = patties } = {}) {
    const names = burgerLayers(art, patties);
    const tallest = burgerLayers(art, maxPatties).reduce((h, n) => h + LAYERS[n].h, 0);
    const top = Math.min(0, FLOOR - tallest - 12); // agranda el lienzo si hace falta

    let y = FLOOR;
    const groups = names.map((name, i) => {
      const layer = LAYERS[name];
      y -= layer.h;
      const drop = i >= dropFrom;
      return `<g class="art-layer${drop ? ' is-drop' : ''}"${drop ? ` style="--i:${i - dropFrom}"` : ''}>${layer.draw(y)}</g>`;
    });

    return svg(groups.join(''), top);
  }

  /** Índice de la primera capa nueva al pasar de `from` a `to` medallones */
  function firstNewLayer(art, fromPatties) {
    return art.base.length + art.stack.length * fromPatties;
  }

  /* ---------------------------------------------------------------------------
     BEBIDAS
     --------------------------------------------------------------------------- */
  function bottle({ liquid, label, cap }) {
    return svg(
      outlined(`<path d="M86 40 H114 V62 Q114 72 122 82 Q134 94 134 114 V214 Q134 226 122 226 H78 Q66 226 66 214 V114 Q66 94 78 82 Q86 72 86 62 Z"/>`, liquid) +
      `<rect x="66" y="134" width="68" height="48" fill="${label}" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M78 150 h44 M78 162 h30" stroke="${C.plate}" stroke-width="4" stroke-linecap="round"/>` +
      `<rect x="84" y="26" width="32" height="16" rx="3" fill="${cap}" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M76 104 Q78 92 88 86" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="M74 196 V212" stroke="#fff" stroke-opacity=".45" stroke-width="5" stroke-linecap="round"/>`
    );
  }

  function can({ body, band }) {
    return svg(
      `<rect x="70" y="42" width="60" height="12" rx="4" fill="#C9CDD0" stroke="${INK}" stroke-width="3"/>` +
      outlined(`<path d="M62 64 Q62 52 74 52 H126 Q138 52 138 64 V212 Q138 226 124 226 H76 Q62 226 62 212 Z"/>`, body) +
      `<rect x="62" y="112" width="76" height="60" fill="${band}" stroke="${INK}" stroke-width="3"/>` +
      `<circle cx="100" cy="142" r="18" fill="none" stroke="${body}" stroke-width="4"/>` +
      `<path d="M100 130 V154 M88 142 H112" stroke="${body}" stroke-width="4" stroke-linecap="round"/>` +
      `<path d="M74 70 V100 M74 184 V210" stroke="#fff" stroke-opacity=".4" stroke-width="6" stroke-linecap="round"/>`
    );
  }

  function glass() {
    return svg(
      /* sorbete */
      `<path d="M120 30 L104 150" stroke="${INK}" stroke-width="11" stroke-linecap="round"/>` +
      `<path d="M120 30 L104 150" stroke="${C.chimiRed}" stroke-width="6" stroke-linecap="round" stroke-dasharray="8 8"/>` +
      `<path d="M120 30 L104 150" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-dasharray="8 8" stroke-dashoffset="8"/>` +
      /* vaso + limonada */
      outlined(`<path d="M56 66 H144 L132 216 Q131 226 120 226 H80 Q69 226 68 216 Z"/>`, '#E4F1EE') +
      `<path d="M60 98 H140 L133 214 Q132 221 122 221 H78 Q68 221 67 214 Z" fill="#F4E27A"/>` +
      `<path d="M60 98 H140" stroke="${INK}" stroke-width="3"/>` +
      /* hielo y menta */
      `<rect x="78" y="112" width="22" height="20" rx="4" fill="#fff" fill-opacity=".7" stroke="${INK}" stroke-width="2" transform="rotate(-12 89 122)"/>` +
      `<rect x="104" y="140" width="20" height="18" rx="4" fill="#fff" fill-opacity=".7" stroke="${INK}" stroke-width="2" transform="rotate(14 114 149)"/>` +
      `<path d="M72 96 q10 -22 26 -10 q-10 14 -26 10 Z" fill="${C.lettuce}" stroke="${INK}" stroke-width="2.5"/>` +
      `<path d="M96 94 q16 -18 28 -2 q-14 10 -28 2 Z" fill="${C.rucula}" stroke="${INK}" stroke-width="2.5"/>` +
      /* rodaja de limón */
      `<circle cx="146" cy="70" r="22" fill="#F7D93A" stroke="${INK}" stroke-width="3"/>` +
      `<circle cx="146" cy="70" r="15" fill="#FBEE9A"/>` +
      `<path d="M146 55 V85 M131 70 H161 M135 59 L157 81 M157 59 L135 81" stroke="#F7D93A" stroke-width="2.5"/>` +
      `<path d="M74 120 V200" stroke="#fff" stroke-opacity=".5" stroke-width="5" stroke-linecap="round"/>`
    );
  }

  /* ---------------------------------------------------------------------------
     POSTRES (todos sobre un plato)
     --------------------------------------------------------------------------- */
  const plate = () => outlined(`<ellipse cx="100" cy="214" rx="90" ry="14"/>`, C.plate) +
    `<ellipse cx="100" cy="212" rx="64" ry="7" fill="none" stroke="#E2DCCD" stroke-width="2"/>`;

  function cake() {
    const stripes = [0, 1, 2, 3, 4, 5]
      .map((i) => `<rect x="44" y="${140 + i * 11}" width="112" height="11" fill="${i % 2 ? '#EADBC0' : '#4A2A1B'}"/>`)
      .join('');
    return svg(
      plate() +
      outlined(`<path d="M44 140 L100 108 L156 140 V206 H44 Z"/>`, '#4A2A1B') +
      stripes +
      `<path d="M44 140 L100 108 L156 140 Z" fill="#6B3E27"/>` +
      `<path d="M44 140 H156 M44 140 L100 108 L156 140 V206 H44 Z" fill="none" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
      [[76, 128], [96, 120], [118, 130], [100, 134], [86, 134], [130, 136]]
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2" fill="#2E1A10"/>`).join('')
    );
  }

  function flan() {
    return svg(
      plate() +
      `<circle cx="44" cy="194" r="16" fill="#fff" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M36 192 q8 -8 16 0" fill="none" stroke="#E2DCCD" stroke-width="3" stroke-linecap="round"/>` +
      `<path d="M140 206 q-6 -22 16 -24 q22 2 16 24 Z" fill="#A8692B" stroke="${INK}" stroke-width="3"/>` +
      outlined(`<path d="M62 206 L74 138 Q100 128 126 138 L138 206 Q100 214 62 206 Z"/>`, '#F0C566') +
      `<path d="M74 138 Q100 128 126 138 L128 150 q-4 10 -8 0 q-6 8 -12 2 q-6 10 -12 0 q-6 6 -10 -2 q-6 10 -10 0 Z" fill="#8A4514" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
      `<path d="M78 170 V196" stroke="#fff" stroke-opacity=".5" stroke-width="5" stroke-linecap="round"/>`
    );
  }

  function brownie() {
    return svg(
      plate() +
      outlined(`<rect x="46" y="150" width="108" height="58" rx="5"/>`, '#4B2A1A') +
      `<path d="M56 162 l14 4 l10 -6 M96 160 l12 6 l16 -4 M130 166 l12 -4" fill="none" stroke="#6E4330" stroke-width="3" stroke-linecap="round"/>` +
      outlined(`<path d="M68 150 a32 30 0 0 1 64 0 q-4 10 -10 2 q-6 14 -14 2 q-8 12 -14 0 q-8 10 -12 0 q-8 6 -14 -4 Z"/>`, '#F6EBD5') +
      `<path d="M80 128 q8 -10 18 -10" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="M104 118 q10 -14 20 -4 q-8 10 -20 4 Z" fill="${C.lettuce}" stroke="${INK}" stroke-width="2.5"/>`
    );
  }

  function crepe() {
    return svg(
      plate() +
      outlined(`<rect x="34" y="162" width="136" height="44" rx="22"/>`, '#E9C27A') +
      `<path d="M80 168 q30 -6 80 0" fill="none" stroke="#C9893A" stroke-width="5" stroke-linecap="round"/>` +
      outlined(`<circle cx="56" cy="184" r="22"/>`, '#F1D394') +
      `<path d="M56 184 m0 -4 a4 4 0 1 1 -4 4 a9 9 0 1 1 9 9 a14 14 0 1 1 -14 -14" fill="none" stroke="#8A4B1B" stroke-width="4" stroke-linecap="round"/>` +
      [[96, 176], [116, 172], [136, 178], [150, 172], [106, 190], [128, 192]]
        .map(([x, y]) => `<rect x="${x}" y="${y}" width="4" height="4" fill="#fff" transform="rotate(30 ${x} ${y})"/>`).join('')
    );
  }

  /* ---------------------------------------------------------------------------
     ENVOLTORIO SVG
     --------------------------------------------------------------------------- */
  function svg(content, top = 0) {
    const h = VIEW_H - top;
    return `<svg class="art" viewBox="0 ${top} ${VIEW_W} ${h}" role="presentation" focusable="false" aria-hidden="true">` +
      `<g filter="url(#print-offset)">${content}</g></svg>`;
  }

  /* Genérico: plato con campana, para productos sin dibujo propio */
  function cloche() {
    return svg(
      plate() +
      outlined(`<path d="M30 204 Q30 128 100 124 Q170 128 170 204 Z"/>`, '#C9CDD0') +
      `<path d="M48 190 Q50 150 84 138" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="7" stroke-linecap="round"/>` +
      outlined(`<rect x="88" y="108" width="24" height="16" rx="8"/>`, '#C9CDD0') +
      `<path d="M26 204 H174" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`
    );
  }

  const DRAWERS = { bottle, can, glass, cake, flan, brownie, crepe, cloche };

  /* Dibujo por defecto según la categoría, para productos nuevos del
     panel que todavía no tienen `art` en js/data/menu.js */
  const DEFAULT_ART = {
    hamburguesas: { type: 'burger', base: ['board', 'bun-bottom'], stack: ['patty', 'cheddar'], top: ['tomato', 'lettuce', 'bun-top'] },
    bebidas: { type: 'bottle', liquid: '#D6EAF0', label: '#A32D1F', cap: '#A32D1F' },
  };

  const artOf = (product) => product.art || DEFAULT_ART[product.category] || { type: 'cloche' };

  /* ---------------------------------------------------------------------------
     API PÚBLICA
     --------------------------------------------------------------------------- */
  G.art = {
    /**
     * Ilustración (o foto) de un producto en una variante dada.
     * @param {object} product
     * @param {object|null} variant
     * @param {object} opts  { dropFrom } para animar capas de hamburguesa
     */
    render(product, variant, opts = {}) {
      if (product.image) {
        const alt = G.dom.esc(product.name);
        return `<img class="art art--photo" src="${G.dom.esc(product.image)}" alt="${alt}" loading="lazy" decoding="async">`;
      }
      const art = { ...artOf(product), ...(variant && variant.art) };

      if (art.type === 'burger') {
        const maxPatties = Math.max(1, ...(product.variants || []).map((v) => v.patties || 1));
        return burger(art, (variant && variant.patties) || 1, { maxPatties, ...opts });
      }
      const draw = DRAWERS[art.type];
      return draw ? draw(art) : '';
    },

    /** Para animar solo lo nuevo al pasar de simple a doble, etc. */
    firstNewLayer(product, fromPatties) {
      return firstNewLayer(artOf(product), fromPatties);
    },

    isBurger(product) {
      return !product.image && artOf(product).type === 'burger';
    },
  };
})(window.Galpon);
