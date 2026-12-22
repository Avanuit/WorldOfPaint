// Boquillas. w = [pegada, media, lejos, flare] en cm:
//   pegada: el punto más pequeño, con la lata a 1,5 cm · media: la línea típica, a 10 cm · lejos: lo más ancho, desde 40 cm
//   flare: el diámetro al que se abre al soltar, aunque la lata esté pegada al muro
// hard: borde (2 = niebla, 8 = filo) · grain: grano · spat: salpicadura · tau: carga
// ring: cuánto se vacía el abanico entre borde y centro · core: fuerza del punto central
const cap = (id, name, w, note, o) => {
  const wide = w[3] > 6; return { id, name, note, a: w[0] / 100, n: w[1] / 100, b: w[2] / 100, fl: w[3] / 100, hard: wide ? 4.2 : 5.4, grain: wide ? .44 : .3, spat: wide ? .4 : .25, tau: wide ? 4.5 : 5, flare: Math.min(1.5, .55 + .3 * Math.log2(w[2] / w[1] + w[3] / 10)), drip: 1, ring: wide ? .85 : .35, core: wide ? .9 : .5, ...o };
};
export const CAPS = [
  cap('stock', 'Original', [.7, 2.5, 5, 4.5], 'La que trae la lata. Media y pareja.', { ring: .55, core: .7, body: '#17171a', dot: '#dfe3e6', shape: 'fat' }),
  cap('skinny', 'Skinny Universal', [.5, 1.1, 2.4, 2.6], 'Fina y precisa. Contornos y tags.', { body: '#8f9496', dot: '#17171a', shape: 'soft' }),
  cap('super', 'Skinny Outline', [.3, .8, 2, 1.8], 'La más fina. Detalles, brillos y firmas.', { hard: 6.2, ring: .15, core: .4, body: '#f3f3f1', dot: '#f0cf8a', shape: 'fat' }),
  cap('carolina', 'Soft Carolina', [.5, 1.5, 3.4, 3.6], 'Suave, abre poco a poco. Handstyles.', { ring: .5, body: '#b4bdb3', dot: '#1779c9', shape: 'fat' }),
  cap('nyfat', 'New York Fat', [1.1, 8, 15, 14], 'Gorda y cargada. El tag clásico de calle.', { hard: 4.6, ring: .8, core: .9, drip: 1.15, body: '#f3f3f1', dot: '#17171a', shape: 'stem' }),
  cap('pink', 'Fat Pink', [.6, 3.2, 11, 11], 'Flare de gota: de línea fina a globo.', { body: '#f3f3f1', dot: '#e2606a', shape: 'fat' }),
  cap('astro', 'Astrofat', [.8, 5.5, 22, 22], 'La más abierta. Flares enormes.', { hard: 3.6, grain: .52, tau: 4.3, ring: .92, core: 1.05, body: '#e9eaec', dot: '#2a2b2e', shape: 'fat' }),
  cap('red', 'Calligraphy Red', [1.2, 8, 13, 11], 'Biselada y ancha: gruesos y finos.', { flat: .2, angle: 45, ring: .15, core: .2, hard: 5, body: '#c9151e', dot: '#1a1a1c', shape: 'flat' }),
  cap('yellow', 'Superfat Yellow', [.8, 4.5, 15, 16], 'Muy ancha, con mucha presión.', { hard: 3.9, tau: 4.8, drip: 1.2, body: '#f6b90a', dot: '#1a1a1c', shape: 'fat' }),
  cap('orange', 'Fat Orange', [.6, 2.6, 7, 7], 'Flare medio, fácil de controlar.', { ring: .75, body: '#f3f3f1', dot: '#ee5a1c', shape: 'fat' }),
  cap('banana', 'Skinny Banana', [.5, 1.6, 3.4, 3.2], 'Fina con cuerpo. Letras y sombras.', { ring: .4, body: '#f5b21a', dot: '#4a3a1c', shape: 'soft' }),
  cap('white', 'Skinny White', [.4, 2, 3.4, 3], 'Línea fina y pareja.', { body: '#f3f3f1', dot: '#17171a', shape: 'fat' }),
  cap('flux', 'Flux', [.35, 1.5, 2.6, 2.2], 'Fina y rápida, borde limpio.', { hard: 6, body: '#7f868a', dot: '#b9c41b', shape: 'fat' }),
  cap('softblack', 'Soft Black', [.7, 3.5, 6.5, 6], 'Media y de borde suave. Rellenos.', { hard: 3.4, ring: .6, core: .7, body: '#17171a', dot: '#1779c9', shape: 'soft' }),
  cap('loop', 'Skinny Loop', [.5, 2.5, 4.2, 3.6], 'Media, pareja y muy limpia.', { hard: 5.8, body: '#39444a', dot: '#1a1a1c', shape: 'soft' }),
  cap('lego', 'Lego', [.8, 4, 7.5, 7.5], 'Ancho medio, cargada.', { tau: 5.2, ring: .65, core: .8, body: '#f7bd12', dot: '#17171a', shape: 'stem' }),
  cap('chisel', 'Transversal Black', [.9, 5, 8.5, 7], 'Biselada: cambia con la dirección.', { flat: .17, angle: 45, ring: .15, core: .2, hard: 5.2, body: '#17171a', dot: '#2a2a2d', shape: 'flat' }),
  cap('booster', 'Super Booster', [3, 20, 34, 28], 'Un abanico plano de 20 cm. Fondos y bloques.', { flat: .3, angle: 45, ring: .2, core: .1, hard: 4.4, grain: .5, tau: 4.2, body: '#f3f3f1', dot: '#d8dadb', shape: 'booster' }),
  cap('needle', 'Needle', [.3, .8, 1.8, 1.4], 'Chorro directo: salpica y chorrea. Efectos.', { hard: 6, grain: .1, spat: 3.4, tau: 6.5, drip: 3.2, ring: 0, core: 0, rough: 1, body: '#cf1420', dot: '#eceff1', shape: 'needle' }),
];
export const SLOTS = ['stock', 'skinny', 'super', 'carolina', 'nyfat', 'pink', 'astro', 'red'];
// ancho de línea (m) a una distancia d (m)
const D0 = .015, D1 = .1, D2 = .4, T1 = Math.log(D1 / D0), T2 = Math.log(D2 / D1);
export const widthAt = (c, d) => d < D1 ? c.a * Math.pow(c.n / c.a, Math.max(0, Math.log(d / D0) / T1)) : c.n * Math.pow(c.b / c.n, Math.min(1, Math.log(d / D1) / T2));
// a qué distancia da ese ancho (inversa de la anterior)
export const distAt = (c, w) => w < c.n ? D0 * Math.exp(T1 * Math.max(0, Math.log(w / c.a) / Math.log(c.n / c.a))) : D1 * Math.exp(T2 * Math.min(1, Math.log(w / c.n) / Math.log(c.b / c.n)));

// Líneas de pintura: presión (caudal y ancho), brillo y aspecto de la lata.
export const LINES = [
  { id: 'black', name: 'Montana BLACK', maker: 'Montana Cans', note: 'Alta presión · mate satinado', press: 1.12, rough: .58, can: { body: '#101012', band: '#d5d8dc', text: '#e4e6e9', cap: '#141416', m: .1, r: .36 }, label: 'BLACK' },
  { id: 'gold',  name: 'Montana GOLD',  maker: 'Montana Cans', note: 'Baja presión · acrílico mate', press: .86,  rough: .72, can: { body: '#c39a5a', band: '#17130c', text: '#15110a', cap: '#c9a567', m: .78, r: .34 }, label: 'GOLD' },
  { id: 'mtn',   name: 'MTN 94',        maker: 'Montana Colors', note: 'Baja presión · mate, muy precisa', press: .9, rough: .8, can: { body: '#eceded', band: '#c4c7ca', text: '#33363a', cap: '#9da1a5', m: .06, r: .34 }, label: '94' },
  { id: 'hard',  name: 'MTN Hardcore',  maker: 'Montana Colors', note: 'Alta presión · brillante', press: 1.2, rough: .26, can: { body: '#0e0e10', band: '#d5d8dc', text: '#b9bdc2', cap: '#9da1a5', m: .12, r: .3 }, label: 'HARDCORE' },
  { id: 'metal', name: 'Montana METALLIC', maker: 'Montana Cans', note: 'Partícula metálica', press: 1, rough: .38, can: { body: '#4a4e56', band: '#e2e6ea', text: '#f2f4f6', cap: '#202226', m: .82, r: .3 }, label: 'METALLIC' },
];

// Acabados: [metal, rugosidad (null = la de la línea), neón, carga]
export const FINISH = {
  '':     { name: 'Sólido',       m: 0,   r: null, n: 0,   load: 1 },
  chrome: { name: 'Cromo',        m: .74, r: .40,  n: 0,   load: 1.15 },
  metal:  { name: 'Metalizado',   m: .6, r: .42,  n: 0,   load: 1 },
  neon:   { name: 'Neón',         m: 0,   r: .62,  n: 1,   load: .8 },
  trans:  { name: 'Transparente', m: 0,   r: .4,   n: 0,   load: .16 },
};
