// Dónde se pinta: muros, por dónde se camina, luz y ambiente de cada lugar. Medidas en metros.
const V = [0, 1, 0];
// por dentro del tren: puertas abiertas, vestíbulos, pasillo y zonas con asientos de lado (x0, z0, x1, z1, altura máxima)
const VAGON = [...[-8.26, 2.75, 22.19].map(z => [1.15, z - .46, 2.5, z + .46, 2.0]), ...[-8.26, -2.75, 2.75, 8.26, 16.65, 22.19, 27.7, 33.2].map(z => [-1.38, z - .72, 1.42, z + .72, 2.38]), [-.4, -11.2, .48, 11.05, 2.38], [-.4, 13.75, .48, 36.1, 2.38], [-.86, -1.9, .94, 1.95, 2.38], [-.86, 9.1, .94, 11.05, 2.38], [-.86, 13.8, .94, 15.95, 2.38], [-.86, 23.3, .94, 26.6, 2.38], [-1.38, -11.2, 1.42, -9.9, 2.38], [-1.38, 34.85, 1.42, 36.1, 2.38]];
// color de cada mapa en el menú y en la interfaz
export const INK = { metro: '#ffcf1a', valla: '#ff3f80', mural: '#ff6420', casa: '#45d3a0' };
export const SCENES = {
  metro: {
    name: 'Estación de metro', place: 'Andén 74 · bajo tierra', note: 'La estación modelada a mano: pinta el tren por fuera o entra por las puertas abiertas y píntalo por dentro, cristales incluidos.', sound: 'metro',
    spawn: { pos: [3.75, 1.75, 4.2], look: [1.9, 1.45, 4.2] }, walk: [[2.25, -17, 5.9, 30], ...VAGON], y: [.45, 2.6], plus: 'obra',
    surfaces: [
      { id: 'tren', name: 'Vagón', origin: [1.95, .12, 13.9], u: [0, 0, -1], v: V, w: 20.4, h: 2.95, depth: .5, on: ['LateralTren', 'PuertasLaterales', 'TechoTren'] },
      { id: 'anden', name: 'Azulejos', origin: [6.19, .12, -6.3], u: [0, 0, 1], v: V, w: 20.4, h: 2.55, depth: .3, on: ['ParedesModulares'] },
    ],
    also: ['CabezaTren', 'PuertaDelantera', 'Black', 'Megafono', 'CartelInformativoV1', 'CartelInformativoV2', 'CartelInformativoV3', 'WetFloorCartel', 'Banco', 'Papelera', 'Ads', 'CajaMetalica', 'CajaExtintor', 'Extintor', 'CajaT', 'Poste', 'Maleta'],
    lift: { LateralTren: 1.5, PuertasLaterales: 1.5, TechoTren: 1.3 },   // el costado del tren queda de espaldas a los fluorescentes
    bl: [.5, .8, 0], occ: .42, box: [[1.9, 0, -20], [6.2, 3.1, 46]], env: [4, 1.6, 4.2], exp: 1.5, tint: [1, 1.0, .95], bloom: .07, vig: .55, focus: 0.12, fog: ['#07090a', 14, 74], bg: '#020303', spec: 1.1,
  },
  valla: {
    name: 'Valla publicitaria', place: 'Azotea · hora azul', note: 'Trece por cinco metros de panel blanco con la ciudad encendida alrededor.', sound: 'valla',
    spawn: { pos: [2.9, 4.3, 3], look: [5.9, 4.5, .1] }, walk: [[-6.35, .4, 6.35, 3.15]], y: [2.95, 7.4],
    surfaces: [{ id: 'panel', name: 'Panel', origin: [-6.5, 2.75, 0], u: [1, 0, 0], v: V, w: 13, h: 5, depth: .15, on: ['panel'] }],
    bl: [0, -.35, .75], occ: .5, env: [0, 4.6, 2.2], exp: 1.25, tint: [1, .985, 1.02], bloom: .065, vig: .5, focus: 0.17, fog: ['#141b34', 60, 420], sky: { top: '#050a1c', mid: '#14244c', low: '#5b4a5e', glow: '#ff8a4a', stars: 1, clouds: .35, k: .55, moon: [-.62, .42, -.66] }, spec: 1,
  },
  mural: {
    name: 'Cancha La 74', place: 'Cancha de barrio · tarde', note: 'La medianera de dieciséis metros, el taller, el contenedor, la tapia, el camión de trasteos… Todo el barrio se deja pintar.', sound: 'mural',
    spawn: { pos: [2.6, 1.72, 11.5], look: [-5.2, 2.9, 0] }, walk: [[-11.65, .35, 17.95, 20.6], [-5.0, 20.5, -3.95, 24.2], [9.95, 20.5, 17.95, 24.2], [12.3, 24, 14.3, 25.4], [-13.0, 25.05, 18.35, 36.5]], grid: { floor: 0, cell: .06 }, y: [.45, 6.8],
    surfaces: [
      { id: 'muro', name: 'Medianera', origin: [-8, .13, 0], u: [1, 0, 0], v: V, w: 16, h: 6.85, depth: .15, on: ['muro'] },
      { id: 'persiana', name: 'Persiana 1', ppm: 520, origin: [8.95, .02, -.13], u: [1, 0, 0], v: V, w: 3.8, h: 3.0, depth: .12, on: ['persiana'] },
      { id: 'persiana2', name: 'Persiana 2', ppm: 520, origin: [13.75, .02, -.13], u: [1, 0, 0], v: V, w: 3.8, h: 3.0, depth: .12, on: ['persianaB'] },
      { id: 'tapia', name: 'Tapia de la cancha', ppm: 480, origin: [18.3, .05, .4], u: [0, 0, 1], v: V, w: 23.9, h: 2.5, depth: .12, on: ['bloque'] },
      { id: 'colibri', name: 'Bajo el colibrí', ppm: 480, origin: [-12, .1, 10.5], u: [0, 0, -1], v: V, w: 10.4, h: 2.5, depth: .12, on: ['pared_crema'] },
      { id: 'ladrillo', name: 'Pared de ladrillo', ppm: 480, origin: [-12, .05, 24.5], u: [0, 0, -1], v: V, w: 13.8, h: 3.2, depth: .12, on: ['ladrillo'] },
      { id: 'contenedor', name: 'Contenedor', ppm: 480, origin: [-5.32, .24, 21.33], u: [-1, 0, 0], v: V, w: 6.06, h: 2.33, depth: .1, on: ['contA'] },
      { id: 'gradas', name: 'Sobre las gradas', ppm: 480, origin: [9.7, 2.12, 24.55], u: [-1, 0, 0], v: V, w: 13.4, h: 2.46, depth: .1, on: ['pared_menta'] },
      { id: 'calle', name: 'Muro de la calle', ppm: 480, origin: [-12.2, .13, 24.74], u: [1, 0, 0], v: V, w: 24.1, h: 2.44, depth: .1, on: ['bloque'] },
      { id: 'camion', name: 'Camión de trasteos', ppm: 520, origin: [7.6, .89, 32.0], u: [-1, 0, 0], v: V, w: 6.2, h: 2.5, depth: .12, on: ['camion'] },
      { id: 'camion2', name: 'Camión · otro lado', ppm: 520, origin: [1.4, .89, 34.4], u: [1, 0, 0], v: V, w: 6.2, h: 2.5, depth: .12, on: ['camion'] },
      { id: 'camion3', name: 'Camión atravesado', ppm: 520, origin: [-13.4, .89, 32.2], u: [0, 0, -1], v: V, w: 6.2, h: 2.5, depth: .12, on: ['camionB'] },
      { id: 'furgon', name: 'Furgón', ppm: 520, origin: [3.35, .42, 27.77], u: [-1, 0, 0], v: V, w: 3.62, h: 1.8, depth: .12, on: ['furgon'] },
    ], also: ['madera', 'metal'], plus: 'cierre',
    bl: [.5, .45, .55], occ: 1.1, env: [3, 2.4, 11], fill: 1.3, exp: 1.2, tint: [1.02, 1, .965], bloom: .035, vig: .38, focus: 0.13, fog: ['#b7c6d8', 60, 330], sky: { top: '#2f64b4', mid: '#79a6dc', low: '#dfe3df', glow: '#ffe2b0', stars: 0, clouds: .75, k: 1.5 }, spec: .85,
    life: { birds: { at: [6, 26, 30], r: 38 }, cars: { z: 32.8, turn: 1 }, ball: [1.6, 0, 6.6] },
  },
  casa: {
    name: 'Casa abandonada', place: 'Casa y patio · última luz', note: 'Salón, cocina, pasillo, dormitorio, baño, taller y un patio entero de tapias. Entra por donde quieras.', sound: 'casa',
    spawn: { pos: [2.5, 1.62, 4.7], look: [-2.4, 1.35, .6] }, walk: [[-3.45, .35, 3.45, 5.45], [3.2, 4.3, 4.6, 4.75], [4.4, .95, 9.25, 5.45], [1.2, 5.2, 2.3, 6.6], [7.9, 5.2, 8.4, 6.6], [-3.45, 6.4, 12.25, 8.25], [-1.62, 8, -1.18, 9.4], [-3.45, 9.2, 1.5, 13.15], [1.4, 9.2, 2.55, 9.85], [1.4, 11.45, 2.55, 13.15], [4.25, 8, 4.65, 9.4], [3.5, 9.2, 5.55, 11.85], [7.7, 8, 9.3, 9.4], [6.5, 9.2, 13.25, 12.2], [6.5, 9.2, 7.3, 15.65], [11.9, 9.2, 13.25, 15.65], [6.5, 15.05, 13.25, 15.65], [-4.7, 7.05, -3.2, 7.65], [-14.6, -2.8, -4.4, 14.8]], grid: { floor: 0 }, y: [.45, 2.65],
    surfaces: [
      { id: 'fondo', name: 'Salón · fondo', origin: [-3.8, .15, 0], u: [1, 0, 0], v: V, w: 7.6, h: 2.93, depth: .12, on: ['pared'] },
      { id: 'derecha', name: 'Salón · derecha', origin: [3.8, .15, 0], u: [0, 0, 1], v: V, w: 5.8, h: 2.93, depth: .12, on: ['pared'] },
      { id: 'ventanas', name: 'Salón · ventanas', origin: [-3.8, .15, 5.8], u: [0, 0, -1], v: V, w: 5.8, h: 2.93, depth: .12, on: ['pared'] },
      { id: 'puerta', name: 'Salón · puerta', origin: [3.8, .02, 5.8], u: [-1, 0, 0], v: V, w: 7.6, h: 3.06, depth: .12, on: ['pared'] },
      { id: 'cocina', name: 'Cocina · azulejos', ppm: 520, origin: [9.6, .02, 5.8], u: [-1, 0, 0], v: V, w: 5.55, h: 3.06, depth: .1, on: ['pared_azulejo'] },
      { id: 'pasillo', name: 'Pasillo · norte', ppm: 480, origin: [-3.8, .02, 6.05], u: [1, 0, 0], v: V, w: 16.4, h: 3.06, depth: .1, on: ['pared_rosa'] },
      { id: 'pasillo2', name: 'Pasillo · sur', ppm: 480, origin: [12.6, .02, 8.6], u: [-1, 0, 0], v: V, w: 16.4, h: 3.06, depth: .1, on: ['pared_rosa'] },
      { id: 'cuarto', name: 'Dormitorio', ppm: 520, origin: [2.9, .02, 13.5], u: [-1, 0, 0], v: V, w: 6.7, h: 3.06, depth: .1, on: ['pared_tapiz'] },
      { id: 'cuarto2', name: 'Dormitorio · lado', ppm: 520, origin: [2.9, .02, 8.85], u: [0, 0, 1], v: V, w: 4.65, h: 3.06, depth: .1, on: ['pared_tapiz'] },
      { id: 'taller', name: 'Taller · bloque', ppm: 480, origin: [6.15, .02, 8.85], u: [1, 0, 0], v: V, w: 7.45, h: 4.34, depth: .1, on: ['pared_bloque'] },
      { id: 'taller2', name: 'Taller · persiana', ppm: 520, origin: [10.4, .02, 16.12], u: [-1, 0, 0], v: V, w: 3.4, h: 2.95, depth: .1, on: ['persiana'] },
      { id: 'tapia', name: 'Patio · tapia larga', ppm: 480, origin: [-15, .05, 15.2], u: [0, 0, -1], v: V, w: 18.4, h: 2.43, depth: .1, on: ['tapia'] },
      { id: 'tapia2', name: 'Patio · tapia norte', ppm: 480, origin: [-15, .05, -3.2], u: [1, 0, 0], v: V, w: 10.95, h: 2.43, depth: .1, on: ['tapia'] },
      { id: 'tapia3', name: 'Patio · tapia sur', ppm: 480, origin: [-4.05, .05, 15.2], u: [-1, 0, 0], v: V, w: 10.95, h: 2.43, depth: .1, on: ['tapia'] },
      { id: 'fachada', name: 'Patio · fachada', ppm: 480, origin: [-4.05, .05, -3.2], u: [0, 0, 1], v: V, w: 18.4, h: 3.4, depth: .1, on: ['fachada_casa'] },
    ],
    also: ['madera', 'metal', 'marco', 'vidrio', 'tela', 'colchon', 'yeso', 'ladrillo', 'hormigon'],
    bl: [-.45, .4, .25], occ: .6, env: [0, 1.5, 2.6], fill: 1.1, lift: { pared_tapiz: 1.7 }, exp: 1.34, tint: [1.03, 1, .95], bloom: .05, vig: .5, focus: 0.18, spec: .7, fog: ['#d8cdbb', 60, 260], sky: { top: '#3f6fb0', mid: '#9dbbdc', low: '#f0dcbb', glow: '#ffd08c', stars: 0, clouds: .6, k: 1.5 },
    dust: [[[-3.8, 0, 0], [3.8, 3.1, 5.8]], [[6.2, 0, 9], [13.5, 4.3, 15.9]], [[-3.7, 0, 6.1], [9, 3, 13.4]]], shafts: 1, life: { birds: { at: [-12, 20, 4], r: 26, n: 10 } },
  },
};
