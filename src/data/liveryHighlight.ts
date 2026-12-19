// [PW4, 10/12/2026] Lo que cambia, marcado en el coche del editor de livery (maqueta pw4-color, aprobada por el usuario):
// al elegir un color (principal, secundario, acento o dorsal) o una zona, y con cada cambio, el resto del coche se
// oscurece y lo que cambia se ve a plena luz con un contorno durante 1,5 s; encima del coche, qué cambias y dónde va.
// Aquí, sin three: la máscara (el mismo dibujo proyectado del coche, en blanco lo que cambia y en negro lo demás), las
// piezas aparte que se quedan a plena luz y el texto. La pinta renderer/carMark.ts.
import type { ArtShape, LiveryArt } from './liveryArt';
import { playerSeasonLivery, zoneStyle, type PlayerLivery } from './playerLivery';
import { ZONE_REGIONS, isOwnColor, type LiveryZone } from './liveryZones';

/** Cuánto dura la marca. */
export const MARK_MS = 1500;
/** Qué se marca: uno de tus tres colores, el dorsal o una zona. */
export type HighlightTarget = { color: 0 | 1 | 2 } | { number: true } | { zone: LiveryZone };

/**
 * Dónde va cada color en cada plantilla (principal, secundario y acento), sin los alerones, que salen de sus colores.
 * Lo que una plantilla pinta del mismo color que la base no se ve, y no se cuenta.
 */
export const TEMPLATE_USES: Record<string, [string[], string[], string[]]> = {
  flecha: [['carrocería'], ['franja baja', 'morro'], ['filete']],
  ola: [['carrocería'], [], ['filete']],
  toma: [['carrocería'], ['filetes'], ['toma de aire', 'punta del morro']],
  clasica: [['carrocería'], ['parte baja'], ['panel de la tapa motor']],
  mitades: [['carrocería'], ['franja baja'], []],
  panel: [['carrocería'], ['franja baja'], ['panel del pontón', 'morro']],
  bloques: [['morro'], ['tapa motor', 'pontón', 'franja baja'], ['filete']],
};

const WHITE = '#ffffff', BLACK = '#000000';
const COLOR_NAME = ['principal', 'secundario', 'acento'] as const;
const ZONE_TITLE: Record<LiveryZone, string> = { morro: 'la zona del morro', pontones: 'la zona de los pontones', tapa: 'la zona de la tapa motor', alerones: 'los alerones' };
const ZONE_ONLY: Record<LiveryZone, string> = { morro: 'solo el morro', pontones: 'solo los pontones', tapa: 'solo la tapa motor', alerones: 'solo los alerones y sus placas' };
const ZONE_WHERE: Record<Exclude<LiveryZone, 'alerones'>, string> = { morro: 'morro', pontones: 'pontones', tapa: 'tapa motor' };

export interface LiveryHighlight {
  /** El dibujo proyectado del coche en blanco (lo que cambia) y negro (lo demás), sin logotipos. */
  mask: LiveryArt;
  /** Piezas aparte que se quedan a plena luz: zona_alerones, zona_placas, zona_halo o «dorsal». */
  parts: string[];
  /** Dónde va el color (vacío si no se ve con esta plantilla). */
  where: string[];
  /** «Cambias el secundario», «Cambias la zona de los pontones»… */
  title: string;
  /** «#F2B707 · franja baja, morro y alerones», «#22305A · solo los pontones»… */
  text: string;
  /** El color que se cambia (null: la zona va con la plantilla). */
  color: string | null;
  /** Clave estable (para los lienzos de la marca). */
  key: string;
}

/** «a», «a y b», «a, b y c». */
export function whereText(where: readonly string[]): string {
  return where.length < 2 ? (where[0] ?? '') : `${where.slice(0, -1).join(', ')} y ${where[where.length - 1]}`;
}

const same = (a: string | undefined, b: string) => (a ?? '').toLowerCase() === b.toLowerCase();

/** El dibujo con lo de un color en blanco y lo demás en negro; los logotipos y los textos fuera. */
function maskShapes(shapes: ArtShape[], lit: (color: string) => boolean): ArtShape[] {
  const out: ArtShape[] = [];
  for (const s of shapes) {
    if ('clip' in s) out.push({ clip: s.clip, shapes: maskShapes(s.shapes, lit) });
    else if ('logo' in s || 'emblem' in s || 'text' in s) continue;
    else out.push({ ...s, color: lit(s.color) ? WHITE : BLACK });
  }
  return out;
}

/** La marca de un color o de una zona de tu livery. */
export function liveryHighlight(l: PlayerLivery, target: HighlightTarget, teamId: string, year: number): LiveryHighlight {
  const season = playerSeasonLivery(l, teamId, year);
  const art = season.art!;
  const key = `${season.artKey}|${JSON.stringify(target)}`;
  const dark: LiveryArt = { base: BLACK, side: [], top: [] };
  if ('zone' in target) {
    const zone = target.zone, st = zoneStyle(l, zone);
    const color = st.color === 'plantilla' ? null : isOwnColor(st.color) ? st.color : l.colors[st.color];
    const mask: LiveryArt = zone === 'alerones' ? dark : {
      base: BLACK,
      side: ZONE_REGIONS[zone].side.map(poly => ({ poly, color: WHITE })),
      top: ZONE_REGIONS[zone].top.map(poly => ({ poly, color: WHITE })),
    };
    return { mask, parts: zone === 'alerones' ? ['zona_alerones', 'zona_placas'] : [], where: [zone === 'alerones' ? 'alerones' : ZONE_WHERE[zone]],
      title: `Cambias ${ZONE_TITLE[zone]}`, text: `${color ? color.toUpperCase() : 'Plantilla'} · ${ZONE_ONLY[zone]}`, color, key };
  }
  if ('number' in target) {
    return { mask: dark, parts: ['dorsal'], where: ['dorsal'], title: 'Cambias el dorsal', text: `${l.numberColor.toUpperCase()} · el dorsal`, color: l.numberColor, key };
  }
  const i = target.color, c = l.colors[i];
  const lit = (color: string) => same(color, c);
  const mask: LiveryArt = { base: lit(art.base) ? WHITE : BLACK, topBase: lit(art.topBase ?? art.base) ? WHITE : BLACK, side: maskShapes(art.side, lit), top: maskShapes(art.top, lit) };
  const parts: string[] = ['zona_alerones', 'zona_placas'].filter(p => same(season.zones?.[p], c));
  if (lit(art.halo ?? art.base)) parts.push('zona_halo');
  // Dónde va: lo de la plantilla, los alerones si lo llevan y las zonas pintadas de este color.
  const where = [...(TEMPLATE_USES[l.template]?.[i] ?? [])];
  if (parts.some(p => p !== 'zona_halo')) where.push('alerones');
  for (const zone of ['morro', 'pontones', 'tapa'] as const) if (zoneStyle(l, zone).color === i && !where.includes(ZONE_WHERE[zone])) where.push(ZONE_WHERE[zone]);
  const text = `${c.toUpperCase()} · ${where.length ? whereText(where) : 'no se ve con esta plantilla'}`;
  return { mask, parts, where, title: `Cambias el ${COLOR_NAME[i]}`, text, color: c, key };
}
