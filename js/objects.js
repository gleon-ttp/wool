// I tre oggetti tra cui scegliere: pezzi, posizioni e testi.
// Per ogni pezzo: materiale, numero di punti della nuvola, passo della mesh (bozza e fine) e spostamento nell'esploso.
const WHEEL_PINS = [22, 62, 118, 158, 202, 246, 294, 338];

export const OBJECTS = {
  sportivo: {
    name: 'Volante sportivo',
    parts: {
      rim: { mat: 'rim', points: 17000, draft: 0.032, fine: 0.02, wire: 0.075, move: [0, 0, 0] },
      plate: { mat: 'plate', points: 8300, draft: 0.026, fine: 0.0145, wire: 0.07, move: [0, 0, -1.1] },
      pad: { mat: 'pad', points: 2000, draft: 0.022, fine: 0.012, wire: 0.08, move: [0, 0, 1.25] },
    },
    tags: [['Cover', 'pad', 0, -0.62, 0.05], ['Corona', 'rim', 0.15, 1.75, 0], ['Piastra', 'plate', 0.35, -0.62, -0.1]],
    ghost: true, fit: 1, lift: 0, tilt: [0, 0, 0],
    mould: { pins: [...WHEEL_PINS.map((a) => [a, 1.7, -0.2]), [173, 0.86, -0.16], [7, 0.86, -0.16], [270, 1.05, -0.2]] },
    text: {
      canvas: 'Modello 3D di un volante a tre razze, ruotabile',
      hint: 'Trascina il volante per ruotarlo',
      title: 'Ruota, seziona e controlla il volante',
      help: 'Zebra per la continuità delle superfici, sformo per capire se il pezzo esce dallo stampo. Un gesto circolare fa sterzare il volante, un doppio tocco lo raddrizza.',
      mould: 'Il volume del pezzo si sottrae ai due semistampi: quello che resta è la cavità. Linea di divisione, sformi, colonne di guida e raffreddamento si decidono qui.',
    },
  },
  razze: {
    name: 'Volante a razze doppie',
    parts: {
      ring: { mat: 'rim', points: 14000, draft: 0.032, fine: 0.02, wire: 0.085, move: [0, 0, 0] },
      arms: { mat: 'metal', points: 7500, draft: 0.026, fine: 0.014, wire: 0.06, move: [0, 0, 1.15] },
      hub: { mat: 'pad', points: 6000, draft: 0.028, fine: 0.016, wire: 0.07, move: [0, 0, -1.2] },
    },
    tags: [['Razze', 'arms', 0.32, -1.3, 0.1], ['Corona', 'ring', 0, 1.72, 0.1], ['Mozzo', 'hub', 0.4, 0.45, -0.2]],
    ghost: true, fit: 1, lift: 0, tilt: [0, 0, -0.16],
    mould: { pins: [...[0, 60, 90, 120, 180, 240, 300].map((a) => [a, 1.72, -0.185]), [90, 0.35, -0.5], [210, 0.35, -0.5], [330, 0.35, -0.5]] },
    text: {
      canvas: 'Modello 3D di un volante con tre coppie di razze metalliche, ruotabile',
      hint: 'Trascina il volante per ruotarlo',
      title: 'Ruota, seziona e controlla il volante',
      help: 'Zebra per la continuità delle superfici, sformo per capire se il pezzo esce dallo stampo. Un gesto circolare fa sterzare il volante, un doppio tocco lo raddrizza.',
      mould: 'Il volume del pezzo si sottrae ai due semistampi: quello che resta è la cavità. Linea di divisione, sformi, colonne di guida e raffreddamento si decidono qui.',
    },
  },
  sedile: {
    name: 'Schiumato di un sedile da corsa',
    parts: {
      backrest: { mat: 'foam', points: 14000, draft: 0.036, fine: 0.019, wire: 0.08, move: [0, 0.1, -0.7] },
      headrest: { mat: 'foamDark', points: 3500, draft: 0.026, fine: 0.013, wire: 0.06, move: [0, 0.35, 0.75] },
      cushion: { mat: 'foam', points: 11000, draft: 0.036, fine: 0.019, wire: 0.08, move: [0, -0.35, 0.75], axis: 'y' },
    },
    tags: [['Poggiatesta', 'headrest', 0, 1.98, 0.2], ['Schienale', 'backrest', -0.8, 0.5, 0.4], ['Seduta', 'cushion', 0, -1.45, 1.7]],
    ghost: false, fit: 0.79, half: 1.2, rise: 0.12, lift: -0.8, tilt: [0.36, 0, 0.03],
    mould: { foam: true, only: 'backrest', pins: [] },
    text: {
      canvas: 'Modello 3D della schiuma di un sedile da corsa, senza rivestimento, ruotabile',
      hint: 'Trascina lo schiumato per ruotarlo',
      title: 'Ruota, seziona e controlla lo schiumato',
      help: 'Sezione per vedere gli spessori della schiuma, sformo per capire se il pezzo esce dallo stampo. Un doppio tocco lo raddrizza.',
      mould: 'Lo schienale nasce a faccia in giù: la schiuma riempie la cavità e ne copia il fondo, con fianchetti, aperture e canali per la fodera. Linea di divisione, sformi e sfiati si decidono qui.',
    },
  },
};
