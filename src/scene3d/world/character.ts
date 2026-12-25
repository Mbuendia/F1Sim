/**
 * [MC1] La ficha de cada circuito: lo que hace que su mundo no se parezca a otro. De aquí salen el edificio de boxes, las
 * fachadas, el suelo, las plantas, la luz, el asfalto y la ropa del público. La propuesta, con los sitios de cada uno, en
 * docs/design/mundo-mc.md.
 */
export type FacadeStyle = 'belle' | 'condamine' | 'moderno' | 'hotelm' | 'piedra' | 'villa' | 'servicio' | 'cristal' | 'lamas' | 'celosia' | 'oficina' | 'hotel' | 'colonial' | 'shop' | 'comercio' | 'nave' | 'iglesia';
export type PlantKind = 'palma' | 'frondoso' | 'pino' | 'cipres' | 'seto' | 'datil' | 'abanico' | 'platano' | 'cana' | 'roble' | 'chopo' | 'abeto';

export interface PitLook {
  /** Cubierta: plana con vuelo, lonas tensadas, alas, onda, dientes de sierra, celosía, pantallas o a dos aguas. */
  roof: 'vuelo' | 'lona' | 'ala' | 'onda' | 'sierra' | 'celosia' | 'pantalla' | 'dos-aguas' | 'terraza' | 'cinta';
  front: 'cristal' | 'lamas' | 'hormigon' | 'madera' | 'caliza' | 'chapa' | 'toldos';
  heightM: number; wall: string; trim: string; dark: string;
  /** Rótulo de los extremos: nombre del circuito, dos colores de fondo y su letra. */
  sign: { text: string; bands: [string, string]; ink: [string, string] };
  /** Los garajes dan la espalda a la recta y miran al puerto (solo Mónaco). */
  harbour?: true;
  tower?: 'cristal' | 'hormigon' | 'mirador';
}
export interface FacadeLook { walls: string[]; modern: string[]; accents: string[]; old: FacadeStyle[]; low: FacadeStyle[]; high: FacadeStyle[]; roofs: string[]; tiled: number; stone: string; street: string }
export interface GroundLook { base: 'losa' | 'hierba' | 'arena' | 'roca' | 'marisma'; tones: [string, string]; dry: number; paving: string; /** Metros de césped artificial entre el borde de la pista y la arena. */ turf?: number }
export interface PlantLook { mix: Partial<Record<PlantKind, number>>; streets: number; verge: number; tint: string; /** Parte de los árboles de la escena que se quedan (en el desierto, pocos). */ kept?: number; /** Tonos de las copas, si no son todas iguales (otoño). */ hues?: [number, number, number][] }
export interface LightLook { sun: string; low: string; sunGain: number; skyGain: number; sky: string; bounce: string; haze: [number, number]; exposure: number; night: string; clouds: number; /** Calima: cuánto se va el azul del cielo hacia el blanco de `sky` (0–1). */ veil?: number }
export interface AsphaltLook { tone: string; patches: number; rubber: number; seams: number }
export interface CrowdLook { shirts: string[]; plain: number }
/** El borde de la pista en los circuitos de calle: tono del muro, banda pintada, tira de luz y los dos colores de los neumáticos. */
export interface EdgeLook { wall: string; band?: string; light?: string; tyres: [string, string] }
export interface CircuitCharacter { edge?: EdgeLook; pit: PitLook; facades: FacadeLook; ground: GroundLook; plants: PlantLook; light: LightLook; asphalt: AsphaltLook; crowd: CrowdLook }

const pit = (roof: PitLook['roof'], front: PitLook['front'], heightM: number, wall: string, trim: string, text: string, bands: [string, string], more: Partial<PitLook> = {}): PitLook => ({ roof, front, heightM, wall, trim, dark: '#23272c', sign: { text, bands, ink: ['#ffffff', bands[0]] }, ...more });
const facades = (walls: string[], modern: string[], accents: string[], old: FacadeStyle[], low: FacadeStyle[], high: FacadeStyle[], roofs: string[], tiled: number, stone: string, street: string): FacadeLook => ({ walls, modern, accents, old, low, high, roofs, tiled, stone, street });
const ground = (base: GroundLook['base'], a: string, b: string, dry: number, paving: string): GroundLook => ({ base, tones: [a, b], dry, paving });
const plants = (mix: PlantLook['mix'], streets: number, verge: number, tint: string, hues?: [number, number, number][]): PlantLook => ({ mix, streets, verge, tint, hues });
const light = (sun: string, low: string, sunGain: number, skyGain: number, sky: string, bounce: string, haze: [number, number], exposure: number, night = '#98a2ba', clouds = 1): LightLook => ({ sun, low, sunGain, skyGain, sky, bounce, haze, exposure, night, clouds });
const asphalt = (tone: string, patches: number, rubber: number, seams: number): AsphaltLook => ({ tone, patches, rubber, seams });
const crowd = (plain: number, ...shirts: string[]): CrowdLook => ({ shirts, plain });

const CARDS: Record<string, CircuitCharacter> = {
  monaco: {
    pit: pit('terraza', 'cristal', 11, '#e6e7e8', '#c4c7ca', 'MONTE-CARLO', ['#c8102e', '#f4f3ef'], { harbour: true }),
    facades: facades(['#e9cfa6', '#f0dcb8', '#f3e6cc', '#e8c19a', '#f4eddf', '#dcc096', '#eccbb8', '#f1d9c9', '#e3dfce', '#efd0a0', '#e6b996', '#f6efe2'], ['#f1eee6', '#e6e0d4', '#dacfbd', '#efe6d6', '#cfc6b8', '#f4f2ec', '#d9c4ab', '#e8ddd0'], ['#3f6b55', '#5d7f6b', '#71909c', '#8a9a8f', '#7a4b35', '#dedad0', '#4c6a84', '#2f5648', '#93a69b'], ['belle', 'condamine'], ['villa', 'condamine'], ['moderno'], ['#c0663f', '#b45a38', '#c97a52', '#a9583c'], 0.6, '#efe2c8', '#ffcf9e'),
    ground: ground('losa', '#c9bd9f', '#a39a80', 0.35, '#d8ccb4'),
    plants: plants({ palma: 0.35, pino: 0.35, frondoso: 0.3 }, 0.10, 0, '#ffffff'),
    light: light('#fff4e0', '#ffb870', 1.5, 1.6, '#d6e2f4', '#7d766c', [90, 4300], 1.34),
    asphalt: asphalt('#3c3e42', 0.7, 1, 0.9),
    crowd: crowd(0.5, '#d9772f', '#a82a30', '#b03038', '#dcdad2', '#dcdad2', '#c9ccd0', '#23395c', '#2a2c31', '#3d7f7b', '#3f68a6', '#c9b84c', '#8b8f96', '#5d4468', '#cf9ca6', '#4b6b52'),
  },
  'marina-bay': {
    pit: pit('vuelo', 'cristal', 10, '#e6e7e8', '#c4c7ca', 'MARINA BAY', ['#1b2a4a', '#f4f3ef']),
    facades: facades(['#e8c7a0', '#c9dcd8', '#e9b7a4', '#f0e2b6', '#b9cfe0', '#e6cbd6', '#cfe0bf', '#f2ece0'], ['#f0ece2', '#e4e0d8', '#dcd4c6', '#e9e6e0', '#cfd2d2', '#f3efe8', '#d8cbb8'], ['#3f6b55', '#5d7f6b', '#71909c', '#8a9a8f', '#7a4b35', '#dedad0', '#4c6a84', '#2f5648', '#93a69b'], ['colonial', 'shop'], ['shop', 'comercio'], ['cristal', 'lamas', 'cristal', 'celosia'], ['#b0603f'], 1, '#e4e1da', '#ffcf9e'),
    ground: ground('losa', '#4d5a3a', '#39452c', 0.1, '#8f8b82'),
    plants: plants({ palma: 0.35, pino: 0.2, frondoso: 0.35, cipres: 0.05, seto: 0.25 }, 0.55, 0.5, '#f4fff0'),
    light: light('#fff4e0', '#ffb870', 1.5, 1.6, '#d6e2f4', '#5a6248', [90, 5200], 1.2, '#98a2ba', 0.2),
    asphalt: asphalt('#33353a', 0.35, 0.8, 0.4),
    crowd: crowd(0.45, '#d9772f', '#a82a30', '#dcdad2', '#e4e2dc', '#c9ccd0', '#23395c', '#3d7f7b', '#3f68a6', '#c9b84c', '#7fb7c9', '#cf9ca6'),
  },
  baku: {
    edge: { wall: '#e9dfc8', band: '#0092bc', tyres: ['#0092bc', '#e8e6df'] },
    pit: pit('dos-aguas', 'lamas', 9.5, '#eef0f1', '#2f8fb0', 'BAKU', ['#0092bc', '#f4f3ef']),
    facades: facades(['#d9c08f', '#cfb27c', '#e2cfa4', '#c9a873', '#dcc596'], ['#d6cbb4', '#c8bfae', '#e4dccb', '#b9b3a8'], ['#5a4630', '#6f5a3e', '#3d4a52', '#2f6f7a'], ['piedra', 'belle'], ['condamine', 'comercio'], ['cristal', 'lamas'], ['#8f5b3b', '#a56a45'], 0.2, '#dcc596', '#ffd2a0'),
    ground: ground('losa', '#c6b184', '#a08d66', 0.7, '#c4b9a2'),
    plants: plants({ platano: 0.4, frondoso: 0.2, cipres: 0.2, pino: 0.15, palma: 0.05 }, 0.3, 0.1, '#eef0cc'),
    light: light('#ffedd0', '#ffa860', 1.45, 1.5, '#cfdcec', '#8a7a5c', [120, 4600], 1.3),
    asphalt: asphalt('#46474a', 0.5, 0.7, 0.7),
    crowd: crowd(0.55, '#2f8fb0', '#b03038', '#4b8f57', '#dcdad2', '#2a2c31', '#23395c', '#8b8f96'),
  },
  jeddah: {
    edge: { wall: '#eef0ee', band: '#0c7a5c', tyres: ['#0c7a5c', '#f2f2ee'] },
    pit: pit('vuelo', 'lamas', 12, '#f4f4f1', '#1f7f8c', 'JEDDAH', ['#0c6b58', '#f4f3ef'], { tower: 'mirador' }),
    facades: facades(['#f2eee4', '#e9e2d3', '#f6f3ec', '#ddd2bd'], ['#eef0f0', '#dfe3e4', '#cfd6d9'], ['#7a5a3a', '#94704a', '#2f7f86'], ['celosia', 'piedra'], ['celosia', 'comercio'], ['cristal', 'celosia'], ['#d8c8a8'], 0, '#ece4d2', '#ffe0b4'),
    ground: ground('losa', '#d3c4a2', '#b9a884', 1, '#d9cfba'),
    plants: plants({ datil: 0.85, seto: 0.15 }, 0.35, 0.18, '#f6f8e2'),
    light: light('#fff0d6', '#ffab66', 1.55, 1.6, '#cfe0f0', '#9a8a68', [140, 5200], 1.22, '#8fa3c4', 0.1),
    asphalt: asphalt('#2f3136', 0.1, 0.9, 0.15),
    crowd: crowd(0.35, '#f4f3ee', '#f4f3ee', '#e9e7e0', '#2a2c31', '#0c6b58', '#b03038', '#c9ccd0'),
  },
  'las-vegas': {
    edge: { wall: '#c9cad0', band: '#c8102e', tyres: ['#c8102e', '#17181c'] },
    pit: pit('pantalla', 'cristal', 13, '#1b1d22', '#c8102e', 'LAS VEGAS', ['#c8102e', '#111317'], { dark: '#0c0d10' }),
    facades: facades(['#d9c3a0', '#c9b08a', '#e4d6bd', '#b79a78'], ['#c8b28e', '#b98a4a', '#8f7a5e', '#d9cfc0', '#5e4c40'], ['#b9832f', '#7a2740', '#1f4b66', '#c9a24a'], ['hotel', 'comercio'], ['comercio', 'nave'], ['cristal', 'hotel', 'hotel'], ['#a5583a'], 0.05, '#d8c4a2', '#ffb0c8'),
    ground: ground('losa', '#b9a27c', '#8f7c5e', 1, '#9a948a'),
    plants: plants({ abanico: 0.8, cipres: 0.1, seto: 0.1 }, 0.5, 0.1, '#eef2d8'),
    light: light('#ffeed2', '#ff9d62', 1.5, 1.4, '#cbd6ea', '#6e5f58', [160, 5200], 1.26, '#a58fc4', 0.15),
    asphalt: asphalt('#2b2c31', 0.2, 0.6, 0.35),
    crowd: crowd(0.4, '#111317', '#c8102e', '#e8b23a', '#7b3fa0', '#dcdad2', '#2f8fd0', '#e05a9a'),
  },
  melbourne: {
    edge: { wall: '#e4e6e4', tyres: ['#0a3d7c', '#f2c230'] },
    pit: pit('dos-aguas', 'chapa', 9, '#e9ebea', '#2f6b4a', 'ALBERT PARK', ['#0a3d7c', '#f2c230']),
    facades: facades(['#b5553b', '#c9705a', '#d9c7a6', '#e8dfcd', '#a84f3a'], ['#d6d8d8', '#c2c8cb', '#e6e4de', '#9aa4a8'], ['#2f4a3a', '#5a2f28', '#33485a'], ['colonial', 'villa'], ['villa', 'shop'], ['cristal', 'oficina'], ['#8c4a38', '#6d6f72', '#a65b45'], 0.8, '#d8cdb8', '#ffd9a8'),
    ground: ground('hierba', '#5f7a3a', '#737a42', 0.3, '#a7a196'),
    plants: plants({ platano: 0.62, datil: 0.13, frondoso: 0.17, pino: 0.08 }, 0.6, 0.6, '#f4f0c4', [[0.95, 0.95, 0.7], [1.75, 1.05, 0.45], [2.5, 1.15, 0.35], [1.1, 0.98, 0.6], [2.7, 0.85, 0.3], [0.85, 0.9, 0.65], [1.4, 1.05, 0.5]]),
    light: light('#ffefd2', '#ffb878', 1.45, 1.6, '#cfe0f6', '#6a7048', [110, 4600], 1.32),
    asphalt: asphalt('#3a3c40', 0.45, 0.7, 0.5),
    crowd: crowd(0.4, '#f2c230', '#0a6b3f', '#ff8000', '#dcdad2', '#0a3d7c', '#b03038', '#8b8f96'),
  },
  zandvoort: {
    edge: { wall: '#e6e2d8', tyres: ['#ff6a13', '#f2f0ea'] },
    pit: pit('sierra', 'madera', 8, '#dcd8cc', '#ff6a13', 'ZANDVOORT', ['#ff6a13', '#1d3f8a']),
    facades: facades(['#a5563c', '#8f4a36', '#c77b5a', '#e9e4d8', '#b8664a'], ['#e9ebea', '#d2d6d8', '#b9b0a2'], ['#f4f4f0', '#1f4b3c', '#22395c'], ['shop', 'villa'], ['villa', 'shop'], ['moderno', 'hotel'], ['#7a3f30', '#5a5e63', '#9a5038'], 0.9, '#dcd2ba', '#ffdcae'),
    ground: ground('arena', '#a9a36c', '#727d48', 0.55, '#b9ab8c'),
    plants: plants({ cana: 0.66, seto: 0.31, frondoso: 0.03 }, 0.1, 0.9, '#d8dcae', [[0.95, 0.92, 0.72], [1.05, 0.95, 0.66], [0.85, 0.88, 0.70]]),
    light: light('#fff2e2', '#ffc490', 1.25, 1.85, '#dfe6ec', '#8c8562', [60, 2900], 1.3),
    asphalt: asphalt('#3f4144', 0.3, 0.7, 0.45),
    crowd: crowd(0.15, '#ff6a13', '#ff6a13', '#ff7a1a', '#f25c05', '#ff8c33', '#1d3f8a', '#dcdad2'),
  },
  'mexico-city': {
    pit: pit('onda', 'lamas', 12, '#e8e6e2', '#0a7a4a', 'HERMANOS RODRÍGUEZ', ['#0a7a4a', '#c8102e']),
    facades: facades(['#d98a4a', '#c94f5e', '#3f86a8', '#e8c15a', '#e9e2d2', '#7fa86a', '#d9a0a8'], ['#d6cfc2', '#bdb6aa', '#e4ded2'], ['#7a2740', '#1f5a6b', '#e9e2d2'], ['shop', 'condamine'], ['villa', 'comercio'], ['oficina', 'moderno'], ['#a8552f'], 0.1, '#d9cbb4', '#ffd0a0'),
    ground: ground('hierba', '#6f8a44', '#838c50', 0.25, '#a59c8c'),
    plants: plants({ frondoso: 0.75, cipres: 0.15, palma: 0.1 }, 0.5, 0.5, '#e6f0cf'),
    light: light('#fff0d8', '#ffb070', 1.6, 1.45, '#d8dce6', '#746d60', [70, 3000], 1.3),
    asphalt: asphalt('#3b3c40', 0.35, 0.8, 0.4),
    crowd: crowd(0.3, '#1f2a5a', '#0a7a4a', '#c8102e', '#dcdad2', '#e8c15a', '#e05a9a', '#2a2c31'),
  },
  austin: {
    pit: pit('vuelo', 'chapa', 12, '#d9d6cf', '#b3202b', 'AUSTIN', ['#1f2f5c', '#b3202b'], { tower: 'mirador' }),
    facades: facades(['#d8c6a0', '#cbb58a', '#e6dcc4', '#b08a66'], ['#d6d2c8', '#b9b4a8'], ['#5a2f28', '#33485a'], ['villa', 'piedra'], ['villa', 'nave'], ['oficina', 'cristal'], ['#6d6f72', '#8c5a42'], 0.5, '#dccba8', '#ffd8a6'),
    ground: ground('hierba', '#929457', '#7f8749', 0.42, '#c2b28e'),
    plants: plants({ frondoso: 0.8, seto: 0.2 }, 0.2, 0.5, '#e4e6b4'),
    light: light('#fff2d8', '#ffae68', 1.6, 1.55, '#c9dcf6', '#7f7a64', [160, 5600], 1.32),
    asphalt: asphalt('#404246', 0.55, 0.7, 0.6),
    crowd: crowd(0.3, '#b3202b', '#1f2f5c', '#dcdad2', '#c06a2a', '#2a2c31', '#3f68a6', '#e8e6e0'),
  },
  montreal: {
    pit: pit('ala', 'cristal', 12, '#dfe5e8', '#b3202b', 'CIRCUIT GILLES-VILLENEUVE', ['#b3202b', '#f4f3ef']),
    facades: facades(['#a7583f', '#8a8d8e', '#c4b8a4', '#7f4a38'], ['#cfd4d6', '#aeb6ba', '#e2e2de'], ['#2f4a3a', '#33485a', '#7a2740'], ['piedra', 'belle'], ['comercio', 'shop'], ['cristal', 'oficina'], ['#5e6a5e', '#6d6f72'], 0.3, '#c8c2b4', '#ffd6a2'),
    ground: ground('hierba', '#5f8a3a', '#79934a', 0.2, '#9c9a92'),
    plants: plants({ frondoso: 0.92, cipres: 0.08 }, 0.6, 0.75, '#e6ffd2'),
    light: light('#fff4e2', '#ffbe80', 1.4, 1.65, '#cfe2f8', '#56704a', [110, 4600], 1.32),
    asphalt: asphalt('#414347', 0.6, 0.6, 0.75),
    crowd: crowd(0.35, '#b3202b', '#dcdad2', '#1f3f8a', '#ff8000', '#2a2c31', '#c9ccd0', '#4b6b52'),
  },
  barcelona: {
    pit: pit('vuelo', 'hormigon', 11, '#d9d2c4', '#c23b22', 'CATALUNYA', ['#c23b22', '#f2c230'], { tower: 'hormigon' }),
    facades: facades(['#e6c9a0', '#d9a878', '#f0e2c8', '#c98a5e'], ['#dcdad2', '#c8c4ba', '#b9bdbf'], ['#7a4b35', '#33485a', '#5d7f6b'], ['villa', 'condamine'], ['nave', 'villa'], ['moderno', 'oficina'], ['#b45a38', '#c0663f'], 0.6, '#e0cba6', '#ffd4a4'),
    ground: ground('hierba', '#788b46', '#8a874f', 0.3, '#b7a688'),
    plants: plants({ pino: 0.75, cipres: 0.1, seto: 0.15 }, 0.3, 0.55, '#f0f4d8'),
    light: light('#fff0d2', '#ffb068', 1.6, 1.5, '#c8dcf6', '#7e7462', [130, 4700], 1.34),
    asphalt: asphalt('#3d3f43', 0.4, 0.95, 0.5),
    crowd: crowd(0.35, '#0f7a5a', '#c23b22', '#f2c230', '#dcdad2', '#23395c', '#ff8000', '#8b8f96'),
  },
  'yas-marina': {
    pit: pit('onda', 'toldos', 12, '#ece6da', '#8f7a5e', 'YAS MARINA', ['#0f4c6b', '#c9a24a'], { tower: 'cristal' }),
    facades: facades(['#efe6d4', '#e4d6bc', '#f5f0e4'], ['#dfe4e6', '#c9d2d6', '#efeae0'], ['#94704a', '#2f7f86', '#c9a24a'], ['celosia', 'piedra'], ['comercio', 'villa'], ['cristal', 'lamas'], ['#c9ac7e'], 0.1, '#eadfc8', '#ffdcb0'),
    ground: ground('arena', '#d9c79e', '#bda97e', 0.95, '#d3c6ac'),
    plants: plants({ palma: 0.8, seto: 0.2 }, 0.6, 0.3, '#f4f6da'),
    light: light('#ffe2bc', '#ff8f55', 1.4, 1.5, '#d2d4ea', '#a08c66', [120, 4600], 1.3, '#8f94c0', 0.3),
    asphalt: asphalt('#36383d', 0.1, 0.85, 0.2),
    crowd: crowd(0.35, '#f4f3ee', '#e9e7e0', '#0f4c6b', '#b03038', '#c9a24a', '#2a2c31', '#8b8f96'),
  },
  monza: {
    pit: pit('terraza', 'hormigon', 10, '#e2d8c4', '#0a6b3f', 'MONZA', ['#0a6b3f', '#c8102e'], { tower: 'cristal' }),
    facades: facades(['#e3b98a', '#d9a06a', '#eed6ac', '#c9875a', '#f0e4cc'], ['#d9d4c8', '#c2bcb0'], ['#3f6b55', '#7a4b35', '#5d7f6b'], ['villa', 'belle'], ['villa', 'condamine'], ['moderno'], ['#b05a3a', '#c2704a'], 0.9, '#e6d0a8', '#ffd2a0'),
    ground: ground('hierba', '#5f7f38', '#76873e', 0.35, '#a89a80'),
    plants: plants({ frondoso: 0.92, seto: 0.08 }, 0.5, 0.95, '#e2f2c4'),
    light: light('#ffeccb', '#ffac64', 1.4, 1.5, '#cddcf0', '#55663c', [70, 3200], 1.32),
    asphalt: asphalt('#3a3b3f', 0.55, 0.85, 0.6),
    crowd: crowd(0.12, '#d0101c', '#d0101c', '#c4121f', '#b30f1a', '#e01b27', '#f2c230', '#dcdad2'),
  },
  suzuka: {
    pit: pit('vuelo', 'chapa', 11, '#f6f6f4', '#c8102e', 'SUZUKA', ['#f4f4f2', '#c8102e'], { tower: 'mirador' }),
    facades: facades(['#e6dfd0', '#d6cbb8', '#c2b29a', '#efeae0'], ['#dfe1e0', '#c9ccca', '#b7b1a6'], ['#4a3a2f', '#33485a', '#5e6a5e'], ['villa', 'shop'], ['villa', 'villa'], ['moderno', 'oficina'], ['#4a5058', '#5c666e', '#3d4a52'], 0.95, '#d8cfbe', '#ffe2b6'),
    ground: ground('hierba', '#557342', '#6f844b', 0.2, '#a19c90'),
    plants: plants({ roble: 0.4, frondoso: 0.35, seto: 0.25 }, 0.3, 0.6, '#d4e6b8', [[1, 1.05, 0.72], [0.86, 1, 0.66], [1.1, 1.1, 0.78], [0.9, 1.02, 0.7], [1, 1, 0.74], [0.95, 1.06, 0.7], [1.05, 1.06, 0.72], [0.88, 0.98, 0.68], [1, 1.08, 0.76], [0.93, 1, 0.7], [1.02, 1.04, 0.74], [4.2, 2.05, 7.5]]),
    light: light('#fff2e0', '#ffbc82', 1.35, 1.7, '#d6e2f2', '#5c6c48', [85, 3600], 1.32),
    asphalt: asphalt('#393b3f', 0.5, 0.95, 0.55),
    crowd: crowd(0.35, '#f4f4f2', '#c8102e', '#1e41ff', '#23395c', '#e8a5b8', '#2a2c31', '#ff8000'),
  },
  miami: {
    pit: pit('celosia', 'chapa', 12, '#f1f4f4', '#00a7b5', 'MIAMI', ['#00a7b5', '#ff5fa2']),
    facades: facades(['#f6d7c4', '#c9e8e4', '#f7ebc8', '#f3c6d2', '#f6f3ea'], ['#f2f4f4', '#dbe3e6', '#efe9dc'], ['#00a7b5', '#ff7f6a', '#4c6a84'], ['villa', 'hotel'], ['comercio', 'villa'], ['cristal', 'moderno'], ['#d9a27a', '#c98a5e'], 0.4, '#efe6d4', '#ffc8b0'),
    ground: ground('hierba', '#6f9a4a', '#8aa05a', 0.3, '#c9c2b2'),
    plants: plants({ palma: 0.85, seto: 0.15 }, 0.7, 0.5, '#f0ffd8'),
    light: light('#fff2da', '#ffa878', 1.55, 1.7, '#cbe2f4', '#8b8a7c', [120, 4200], 1.32),
    asphalt: asphalt('#303237', 0.15, 0.75, 0.2),
    crowd: crowd(0.35, '#00a7b5', '#ff5fa2', '#f4f3ee', '#ff8f5a', '#f2d24a', '#2a2c31', '#7fd0c8'),
  },
  interlagos: {
    pit: pit('terraza', 'hormigon', 9, '#e4e2da', '#0a8a3f', 'INTERLAGOS', ['#0a8a3f', '#f2c230']),
    facades: facades(['#c0603c', '#b5563a', '#cf7a50', '#d9a88a', '#e4dccb'], ['#d9d6cc', '#bfbbb0', '#e9e4d8'], ['#33485a', '#7a4b35', '#dedad0'], ['condamine', 'shop'], ['condamine', 'villa'], ['moderno', 'oficina'], ['#a34f30', '#8f8c86'], 0.35, '#cbb79a', '#ffc896'),
    ground: ground('hierba', '#506e3c', '#6d7a45', 0.2, '#9c8f80'),
    plants: plants({ frondoso: 0.7, palma: 0.2, seto: 0.1 }, 0.4, 0.55, '#dcffc4'),
    light: light('#fff0da', '#ffb070', 1.45, 1.75, '#cad8ea', '#69764f', [80, 3600], 1.33),
    asphalt: asphalt('#37393d', 0.8, 0.8, 0.8),
    crowd: crowd(0.25, '#f2c230', '#0a8a3f', '#1f3f8a', '#f2c230', '#dcdad2', '#2a2c31', '#c8102e'),
  },
  spa: {
    pit: pit('dos-aguas', 'cristal', 12, '#d6d9da', '#c23b22', 'SPA-FRANCORCHAMPS', ['#c23b22', '#1c2024'], { tower: 'cristal' }),
    facades: facades(['#e6e0d2', '#cfc6b4', '#a89a86', '#f0ece0'], ['#cfd2d0', '#b4b8b6'], ['#5a3a2a', '#3a4a40', '#7a2f28'], ['villa'], ['villa'], ['moderno', 'hotel'], ['#3f444a', '#4e545a', '#5a4a42'], 1, '#a39a8a', '#ffd8a4'),
    ground: ground('hierba', '#4b6c3a', '#5c7a45', 0.12, '#8f8c84'),
    plants: plants({ abeto: 0.45, roble: 0.35, seto: 0.2 }, 0.4, 0.55, '#c4dcb4'),
    light: light('#fff2e4', '#ffc490', 1.2, 1.9, '#cdd9e6', '#48603e', [45, 2400], 1.34),
    asphalt: asphalt('#303236', 0.45, 0.8, 0.5),
    crowd: crowd(0.3, '#1c2024', '#f2c230', '#c8102e', '#ff6a13', '#dcdad2', '#3a5a8a', '#4b6b52'),
  },
  hungaroring: {
    pit: pit('ala', 'lamas', 13, '#eceeee', '#477050', 'HUNGARORING', ['#c8102e', '#477050'], { tower: 'cristal' }),
    facades: facades(['#ecd9ae', '#f0e6cf', '#d9b98a', '#e2c8b0'], ['#dcdad4', '#c6c4bc'], ['#477050', '#7a4b35'], ['villa', 'belle'], ['villa', 'villa'], ['moderno', 'comercio'], ['#a8553a', '#8f4a36'], 1, '#dccaa8', '#ffd6a0'),
    ground: ground('hierba', '#8c8f56', '#737c45', 0.45, '#b3a68c'),
    plants: plants({ frondoso: 0.8, seto: 0.2 }, 0.3, 0.6, '#eef0b8'),
    light: light('#ffeed0', '#ffa860', 1.65, 1.45, '#d2def0', '#8c7f4c', [75, 3300], 1.32),
    asphalt: asphalt('#424448', 0.55, 0.85, 0.65),
    crowd: crowd(0.35, '#c8102e', '#dcdad2', '#477050', '#ff6a13', '#23395c', '#8b8f96', '#e8c15a'),
  },
  bahrain: {
    pit: pit('lona', 'caliza', 11, '#efe4cc', '#b3202b', 'SAKHIR', ['#b3202b', '#f4f3ef'], { tower: 'mirador' }),
    facades: facades(['#ecdcb8', '#e2cda0', '#f4ead2', '#d6bd8c'], ['#e9e4d8', '#d2ccc0'], ['#7a5a3a', '#47696c'], ['piedra', 'celosia'], ['villa', 'nave'], ['cristal', 'celosia'], ['#d9c293'], 0, '#e6d5ae', '#ffdeb0'),
    ground: ground('roca', '#c6ae84', '#a38a63', 1, '#d2c09a'),
    plants: { ...plants({ palma: 0.9, seto: 0.1 }, 0.14, 0.025, '#eef0cc'), kept: 0.32 },
    light: light('#ffeccc', '#ff9f5a', 1.6, 1.4, '#dcdfe6', '#a89266', [100, 3800], 1.24, '#9aa0b8', 0.1),
    asphalt: asphalt('#363639', 0.25, 0.75, 0.3),
    crowd: crowd(0.4, '#f4f3ee', '#f4f3ee', '#b3202b', '#2a2c31', '#e2cda0', '#23395c', '#8b8f96'),
  },
  shanghai: {
    pit: pit('ala', 'chapa', 14, '#dfe3e6', '#b3202b', 'SHANGHAI', ['#c8102e', '#f2c230'], { tower: 'hormigon' }),
    facades: facades(['#e4ddd0', '#cfc6b8', '#dcd6cc', '#c9b9a8'], ['#d6dbde', '#bfc6ca', '#e6e6e2'], ['#7a2f28', '#33485a', '#5e6a5e'], ['oficina', 'comercio'], ['nave', 'oficina'], ['cristal', 'lamas', 'oficina'], ['#4f5a62', '#4a5058'], 0.4, '#d3cbbd', '#ffe0b8'),
    ground: ground('marisma', '#647347', '#7f8258', 0.25, '#a8a498'),
    plants: plants({ frondoso: 0.8, seto: 0.2 }, 0.55, 0.6, '#d4e0c2'),
    light: { ...light('#fff0e0', '#ffc29a', 1.0, 2, '#e2e6e8', '#6a7050', [60, 3400], 1.3), veil: 0.85 },
    asphalt: asphalt('#3e4044', 0.4, 0.7, 0.35),
    crowd: crowd(0.35, '#c8102e', '#0a7a3f', '#f2c230', '#dcdad2', '#2a2c31', '#c9ccd0', '#3f68a6'),
  },
  silverstone: {
    pit: pit('cinta', 'cristal', 15, '#e4e8ea', '#1f2f5c', 'SILVERSTONE', ['#1f2f5c', '#c8102e']),
    facades: facades(['#a8604a', '#b87458', '#d6c6a8', '#8f5240'], ['#cfd2d4', '#b2b8bc', '#e4e4e0'], ['#f4f4f0', '#1f3a5a', '#2f4a3a'], ['villa', 'piedra'], ['nave', 'villa'], ['oficina', 'moderno'], ['#6a4438', '#5a5e63', '#7a4a3a'], 0.85, '#cdbf9f', '#ffdcaa'),
    ground: ground('hierba', '#5a7543', '#73844d', 0.24, '#9f9c94'),
    plants: plants({ frondoso: 0.6, seto: 0.4 }, 0.3, 0.3, '#e0f4c8'),
    light: light('#fff4e6', '#ffc890', 1.3, 1.75, '#c6daf2', '#587042', [130, 5200], 1.34),
    asphalt: asphalt('#3c3e42', 0.6, 0.75, 0.7),
    crowd: crowd(0.35, '#1f2f5c', '#c8102e', '#f4f4f0', '#ff8000', '#00a19b', '#2a2c31', '#4b6b52'),
  },
  lusail: {
    pit: pit('celosia', 'lamas', 14, '#f0ece2', '#7a1f3d', 'LUSAIL', ['#7a1f3d', '#f4f3ef'], { tower: 'mirador' }),
    facades: facades(['#f0e8d8', '#e6d9c0', '#f7f3ea'], ['#dde4e8', '#c4d0d6', '#eceae2'], ['#7a1f3d', '#94704a', '#3d6f7a'], ['celosia', 'piedra'], ['nave', 'comercio'], ['cristal', 'cristal', 'lamas'], ['#d6c29a'], 0, '#ebe0c8', '#ffe4bc'),
    ground: { ...ground('arena', '#d6c49c', '#bfae82', 0.95, '#d6cab0'), turf: 9 },
    plants: { ...plants({ palma: 0.7, seto: 0.3 }, 0.14, 0.03, '#eaf2cc'), kept: 0.32 },
    light: light('#fff0d4', '#ffa566', 1.55, 1.45, '#d8e0ea', '#a4966e', [150, 5200], 1.22, '#8c98b8', 0.1),
    asphalt: asphalt('#282a2e', 0.05, 0.7, 0.15),
    crowd: crowd(0.35, '#f4f3ee', '#7a1f3d', '#f4f3ee', '#2a2c31', '#c9ccd0', '#3f68a6', '#c9a24a'),
  },
  spielberg: {
    pit: pit('dos-aguas', 'madera', 12, '#d8d4ca', '#1b2a4a', 'SPIELBERG', ['#1b2a4a', '#c8102e'], { tower: 'cristal' }),
    facades: facades(['#f4f0e4', '#ecdcb8', '#f0e4d0', '#e2c89a'], ['#dcd8cc', '#c2b49a'], ['#4a6b3f', '#7a4b2f', '#3a2f28'], ['villa', 'iglesia'], ['villa', 'villa'], ['hotel', 'moderno'], ['#7a3f30', '#5a3a2f', '#8c4a38'], 1, '#d9cfba', '#ffd8a2'),
    ground: ground('hierba', '#4d683e', '#617a4b', 0.10, '#a8a498'),
    plants: plants({ abeto: 0.7, frondoso: 0.3 }, 0.2, 0.45, '#cfe0bc'),
    light: light('#fff4e0', '#ffbe80', 1.5, 1.6, '#bcd6f6', '#547a3c', [180, 6200], 1.35),
    asphalt: asphalt('#38393e', 0.3, 0.75, 0.3),
    crowd: crowd(0.25, '#ff6a13', '#ff6a13', '#1b2a4a', '#c8102e', '#dcdad2', '#f2c230', '#4a6b3f'),
  },
};

/** La ficha de un circuito. Los del juego la tienen todos; uno desconocido usa la de Barcelona. */
export const circuitCharacter = (id: string): CircuitCharacter => CARDS[id] ?? CARDS.barcelona;
