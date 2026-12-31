// [TL5, 19/11/2026] Editor de tu librea: el coche en 3D girando y, al lado, la plantilla, los tres colores, el color del
// dorsal y el patrocinador de cada hueco (de los que ha firmado tu equipo). Se abre al crear la carrera profesional (con
// un paso que se puede saltar) y en la pretemporada. [MD18, 29/11/2026] Además, cada zona (morro, pontones, tapa motor y
// alerones) con su color, su dibujo y su acabado; el coche gira en un estudio hecho en Blender. La livery es pintura: no
// añade ni cambia piezas del coche (el usuario, 29/11/2026). Nada cambia el rendimiento.
// [PW3, 10/12/2026] Las plantillas, en una tira de miniaturas bajo el coche (calcadas en VectorCraft de la captura de
// Blender); cada dibujo, en una tarjeta con su muestra y el coche en gris con la zona pintada; cada acabado, con su bola.
// Las imágenes van en estetica/, que se baja al usarla: la instalación no crece.
// [PW4, 10/12/2026] «Qué pintas»: el selector react-colorful con el estilo de la app (en vez del del navegador), el campo
// #hex y las muestras del equipo y las últimas; una zona puede llevar su propio color; y lo que cambia se marca en el coche
// 1,5 s, con el resto oscurecido (maqueta pw4-color).
// [PW5, 10/12/2026] Los patrocinadores ya no se eligen aquí: se colocan solos por lo que pagan y se firman en Sede ›
// Patrocinio; el coche del editor ya los lleva en su sitio.
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ColorPicker } from './ColorPicker';
import { useScrollHint } from '../utils/scrollHint';
import row from './ScrollRow.module.css';
import Car3DViewer from './Car3DViewer';
import { Info, RotateCw } from '../icons';
import { LIVERY_TEMPLATES, colorDistance, liveryWarnings, playerSeasonLivery, upgradeLivery, zoneStyle, type PlayerLivery } from '../data/playerLivery';
import { MARK_MS, liveryHighlight, type HighlightTarget } from '../data/liveryHighlight';
import { loadRecent, parseHex, pushRecent, saveRecent, teamSwatches } from '../data/liveryPicker';
import { DEFAULT_ZONE, FINISHES, FINISH_HINT, FINISH_LABEL, LIVERY_ZONES, PATTERN_HINT, PATTERN_LABEL, ZONE_LABEL, isOwnColor, ZONE_PATTERNS, type LiveryZone, type ZoneColor, type ZoneStyle } from '../data/liveryZones';
import styles from './LiveryEditor.module.css';
import { useBackStep } from '../utils/useBackButton';

interface Props {
  teamId: string;
  year: number;
  number: number;
  /** Patrocinadores firmados por el equipo, el que más paga primero (el valor ya los lleva en su sitio: los coloca la app). */
  sponsors: readonly string[];
  value: PlayerLivery;
  onSave: (livery: PlayerLivery) => void;
  /** Sin tocar nada (al crear la carrera: «Saltar»; en la pretemporada: «Cancelar»). */
  onSkip: () => void;
  skipLabel?: string;
}

const COLOR_NAMES = ['Principal', 'Secundario', 'Acento'] as const;
/** [PW4] Lo que pinta el selector: uno de tus tres colores, el dorsal o la zona elegida con su propio color. */
type Paint = 0 | 1 | 2 | 'dorsal' | 'zona';
const PAINT_SLOTS: [Paint, string, string][] = [[0, 'principal', 'Principal'], [1, 'secundario', 'Secundario'], [2, 'acento', 'Acento'], ['dorsal', 'dorsal', 'Dorsal']];
const ZONE_NOTE: Record<LiveryZone, string> = {
  morro: 'El morro lleva su propio color', pontones: 'Los pontones llevan su propio color', tapa: 'La tapa motor lleva su propio color', alerones: 'Los alerones y sus placas llevan su propio color',
};
/** Texto oscuro sobre un color claro, y al revés. */
const inkOn = (c: string) => (colorDistance(c, '#ffffff') < 220 ? 'rgba(0, 0, 0, 0.7)' : 'rgba(255, 255, 255, 0.8)');

export default function LiveryEditor({ teamId, year, number, value, onSave, onSkip, skipLabel = 'Saltar' }: Props) {
  // [PW3] Una livery guardada con un dibujo que ya no está («Geométrico», «Fibra») entra ya al día.
  const [draft, setDraft] = useState<PlayerLivery>(() => upgradeLivery(value));
  // El coche 3D se repinta un momento después del último cambio (los selectores de color mandan muchos).
  const [shown, setShown] = useState<PlayerLivery>(draft);
  const base = import.meta.env.BASE_URL ?? '/';
  useEffect(() => { const t = setTimeout(() => setShown(draft), 220); return () => clearTimeout(t); }, [draft]);
  const livery = useMemo(() => playerSeasonLivery(shown, teamId, year), [shown, teamId, year]);
  const warnings = liveryWarnings(draft);
  const setColor = (i: number, c: string) => setDraft(d => ({ ...d, colors: d.colors.map((x, k) => (k === i ? c : x)) as PlayerLivery['colors'] }));
  // [MD18] Zona elegida y sus cambios (lo que vuelve a ser como en TL5 deja de anotarse).
  const [zone, setZone] = useState<LiveryZone>('pontones');
  // [PW2] Mientras carga el coche del estudio, un aviso: los controles ya funcionan.
  // Sale a los 0,5 s: si el coche ya estaba bajado, el aviso no parpadea ni mueve los controles.
  const [carReady, setCarReady] = useState(false);
  const [slowCar, setSlowCar] = useState(false);
  useBackStep(true, onSkip);
  const [turned, setTurned] = useState(false), templatesRow = useScrollHint();
  useEffect(() => {
    if (carReady) { setSlowCar(false); return; }
    const timer = setTimeout(() => setSlowCar(true), 500);
    return () => clearTimeout(timer);
  }, [carReady]);
  const style = zoneStyle(draft, zone);
  const setZoneStyle = (patch: Partial<ZoneStyle>) => setDraft(d => {
    const next = { ...zoneStyle(d, zone), ...patch };
    const zones = { ...(d.zones ?? {}) };
    if (next.color === DEFAULT_ZONE.color && next.pattern === DEFAULT_ZONE.pattern && next.finish === DEFAULT_ZONE.finish) delete zones[zone]; else zones[zone] = next;
    const { zones: _z, ...rest } = d; void _z;
    return Object.keys(zones).length ? { ...rest, zones } : rest;
  });
  const zoneColors: { value: ZoneColor; label: string; color?: string }[] = [
    { value: 'plantilla', label: 'Plantilla' }, ...COLOR_NAMES.map((label, i) => ({ value: i as ZoneColor, label, color: draft.colors[i] })),
  ];
  // [PW4] «Qué pintas» y su selector.
  const [paint, setPaint] = useState<Paint>(0);
  const zoneHex = (d: PlayerLivery, z: LiveryZone) => { const c = zoneStyle(d, z).color; return c === 'plantilla' ? d.colors[0] : isOwnColor(c) ? c : d.colors[c]; };
  const colorOf = (d: PlayerLivery, p: Paint, z: LiveryZone = zone) => (p === 'dorsal' ? d.numberColor : p === 'zona' ? zoneHex(d, z) : d.colors[p]);
  const current = colorOf(draft, paint);
  const [before, setBefore] = useState(current);
  const [hexText, setHexText] = useState(current.slice(1).toUpperCase());
  useEffect(() => { setHexText(current.slice(1).toUpperCase()); }, [current]);
  const team = useMemo(() => teamSwatches(teamId, year), [teamId, year]);
  // Los colores usados hace poco: el último, cuando deja de cambiar (al arrastrar no se guarda cada paso).
  const [recent, setRecent] = useState<string[]>(() => loadRecent());
  const [used, setUsed] = useState<string | null>(null);
  useEffect(() => {
    if (!used) return;
    const t = setTimeout(() => setRecent(r => { const next = pushRecent(r, used); saveRecent(next); return next; }), 700);
    return () => clearTimeout(t);
  }, [used]);
  // Lo que cambia, marcado en el coche durante MARK_MS (1,5 s); cada cambio vuelve a empezar la cuenta.
  const [mark, setMark] = useState<{ target: HighlightTarget; id: number } | null>(null);
  const markOf = (p: Paint, z: LiveryZone = zone): HighlightTarget => (p === 'dorsal' ? { number: true } : p === 'zona' ? { zone: z } : { color: p });
  const flash = (target: HighlightTarget) => setMark(m => ({ target, id: (m?.id ?? 0) + 1 }));
  useEffect(() => {
    if (!mark) return;
    const t = setTimeout(() => setMark(null), MARK_MS);
    return () => clearTimeout(t);
  }, [mark?.id]);
  const highlight = useMemo(() => (mark ? liveryHighlight(shown, mark.target, teamId, year) : null), [mark, shown, teamId, year]);
  const choosePaint = (p: Paint, z: LiveryZone = zone) => {
    setPaint(p);
    if (p === 'zona') setZone(z);
    setBefore(colorOf(draft, p, z));
    flash(markOf(p, z));
  };
  const setCurrent = (hex: string) => {
    if (paint === 'dorsal') setDraft(d => ({ ...d, numberColor: hex }));
    else if (paint === 'zona') setZoneStyle({ color: hex as ZoneColor });
    else setColor(paint, hex);
    setUsed(hex);
    flash(markOf(paint));
  };
  const swatch = (c: string) => (
    <button key={c} type="button" data-swatch={c} style={{ '--c': c } as CSSProperties} aria-pressed={c === current.toLowerCase()} aria-label={`Usar ${c.toUpperCase()}`} onClick={() => setCurrent(c)} />
  );

  return (
    <section className={styles.editor} aria-label="Editor de tu livery" style={{ '--carbono': `url("${base}estetica/carbono-sarga.webp")` } as CSSProperties}>
      <div className={styles.preview} onPointerMove={event => { if (event.buttons) setTurned(true); }} style={{ backgroundImage: `url("${base}estetica/estudio-fondo.webp")` }}>
        <Car3DViewer teamColor={livery.primary} accentColor={livery.secondary} number={number} compound="medium" teamId={teamId}
          livery={livery} year={year} label="Tu coche con la livery elegida" onReadyChange={setCarReady} highlight={highlight} studio />
        {/* [Móvil P2] El coche se gira arrastrando: se dice hasta que lo haces una vez. */}
        {carReady && !turned && !highlight && <span className={styles.turnHint} data-turn-hint><RotateCw size={16} aria-hidden="true" />Arrastra para girar</span>}
        {/* [PW4] Mientras se marca: qué cambias y dónde va, y la cuenta de 1,5 s. */}
        {highlight && mark && (
          <div className={styles.markCap} role="status">
            <span className={styles.markKicker}>{highlight.title}</span>
            <span className={styles.markPill}>{highlight.color && <i style={{ '--c': highlight.color } as CSSProperties} aria-hidden="true" />}{highlight.text}</span>
          </div>
        )}
        {highlight && mark && <span className={styles.markTimer} aria-hidden="true"><b key={mark.id} className={styles.markBar} />Lo que cambia, marcado 1,5 s; después, el coche entero</span>}
      </div>
      {/* [PW3] Las plantillas, bajo el coche y a lo ancho; en el móvil, una fila que se desliza (maqueta pw3-plantillas). */}
      <fieldset className={styles.strip}>
        <legend>Plantilla</legend>
        <div ref={templatesRow} className={`${styles.templates} ${row.row}`} role="radiogroup" aria-label="Plantilla">
          {LIVERY_TEMPLATES.map(t => (
            <button key={t.id} type="button" role="radio" aria-checked={draft.template === t.id} className={styles.template}
              title={t.inspiredBy} onClick={() => setDraft(d => ({ ...d, template: t.id }))}>
              <img src={`${base}estetica/plantillas/${t.id}.webp`} alt="" width={400} height={79} decoding="async" />
              <span>{t.name}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <div className={styles.controls}>
        {/* [PW4] «Qué pintas»: el selector de la app, el #hex y las muestras (maqueta pw4-color). */}
        <fieldset className={styles.group} data-paint-block>
          <legend>Qué pintas</legend>
          <div className={styles.paintSlots}>
            {PAINT_SLOTS.map(([p, id, name]) => {
              const c = colorOf(draft, p);
              return (
                <button key={id} type="button" className={styles.paintSlot} data-paint={id} aria-pressed={paint === p} onClick={() => choosePaint(p)}>
                  <i style={{ '--c': c } as CSSProperties} aria-hidden="true" />
                  <span><b>{name}</b><span>{c.toUpperCase()}</span></span>
                </button>
              );
            })}
          </div>
          <span className={styles.subLabel}>O una zona, con su color</span>
          <div className={styles.zoneSeg} role="group" aria-label="Zona con su propio color">
            {LIVERY_ZONES.map(z => (
              <button key={z} type="button" aria-pressed={paint === 'zona' && zone === z} data-zone-paint={z} onClick={() => choosePaint('zona', z)}>{ZONE_LABEL[z]}</button>
            ))}
          </div>
          {paint === 'zona' && <p className={styles.zoneNote}><Info size={18} aria-hidden="true" />{ZONE_NOTE[zone]}; el dibujo y el acabado se eligen abajo, en «Zonas».</p>}
          <div className={styles.picker}>
            <ColorPicker color={current} onChange={setCurrent} />
            <div className={styles.pickRow}>
              <span className={styles.beforeNow} aria-hidden="true">
                <i style={{ '--c': before, color: inkOn(before) } as CSSProperties}>antes</i><i style={{ '--c': current, color: inkOn(current) } as CSSProperties}>ahora</i>
              </span>
              <label className={styles.hex}>
                <span>#</span>
                <input value={hexText} maxLength={7} spellCheck={false} autoComplete="off" aria-label="Color en hexadecimal" aria-invalid={parseHex(hexText) ? undefined : true}
                  onChange={e => { setHexText(e.target.value); const c = parseHex(e.target.value); if (c) setCurrent(c); }}
                  onBlur={() => setHexText(current.slice(1).toUpperCase())} />
              </label>
            </div>
          </div>
          <div className={styles.swatches} data-swatches="equipo"><span className={styles.subLabel}>Del equipo</span><div>{team.map(swatch)}</div></div>
          <div className={styles.swatches} data-swatches="ultimos">
            <span className={styles.subLabel}>Últimos</span>
            <div>{recent.length ? recent.map(swatch) : <small className={styles.hint}>Los colores que uses saldrán aquí.</small>}</div>
          </div>
          {warnings.length > 0 && <p className={styles.warning} role="status">{warnings.join(' · ')}</p>}
        </fieldset>
        {/* [PW2] Mientras carga el coche: los controles ya funcionan y el coche sale con lo elegido (maqueta pw2-carga). */}
        {!carReady && slowCar && <p className={styles.loadingNote} role="status"><Info size={18} aria-hidden="true" />Los controles se pueden usar ya: cuando el coche aparece, lleva lo que hayas elegido mientras cargaba.</p>}
        <fieldset className={styles.group} data-zones>
          <legend>Zonas</legend>
          <div className={styles.tabs} role="tablist" aria-label="Zona del coche">
            {LIVERY_ZONES.map(z => (
              <button key={z} type="button" role="tab" aria-selected={zone === z} className={styles.tab} data-zone={z}
                onClick={() => { setZone(z); if (paint === 'zona') setBefore(zoneHex(draft, z)); flash({ zone: z }); }}>{ZONE_LABEL[z]}</button>
            ))}
          </div>
          <div className={styles.row} role="group" aria-label={`Color de ${ZONE_LABEL[zone].toLowerCase()}`}>
            <span className={styles.rowLabel}>Color</span>
            {zoneColors.map(c => (
              <button key={String(c.value)} type="button" aria-pressed={style.color === c.value} className={styles.chip} onClick={() => { setZoneStyle({ color: c.value }); flash({ zone }); }}>
                {c.color && <i className={styles.dot} style={{ background: c.color }} aria-hidden="true" />}{c.label}
              </button>
            ))}
            {/* [PW4] Su propio color, que se elige arriba, en «Qué pintas». */}
            <button type="button" aria-pressed={isOwnColor(style.color)} className={styles.chip} data-own-color onClick={() => choosePaint('zona')}>
              {isOwnColor(style.color) && <i className={styles.dot} style={{ background: style.color }} aria-hidden="true" />}Propio
            </button>
          </div>
          {/* [PW3] Cada dibujo con su muestra, lo que hace y el coche en gris con esta zona pintada así. */}
          <div className={styles.block} role="group" aria-label={`Dibujo de ${ZONE_LABEL[zone].toLowerCase()}`}>
            <span className={styles.rowLabel}>Dibujo</span>
            <div className={styles.patterns}>
              {ZONE_PATTERNS[zone].map(p => (
                <button key={p} type="button" aria-pressed={style.pattern === p} className={styles.pattern} data-pattern={p} onClick={() => setZoneStyle({ pattern: p })}>
                  <span className={styles.cardHead}>
                    <img src={`${base}estetica/dibujos/muestra-${p}.svg`} alt="" width={44} height={44} />
                    <span><b>{PATTERN_LABEL[p]}</b><small>{PATTERN_HINT[p]}</small></span>
                  </span>
                  <img className={styles.where} src={`${base}estetica/dibujos/${zone}-${p}.webp`} alt="" width={400} height={79} decoding="async" />
                </button>
              ))}
            </div>
            {zone === 'alerones' && <small className={styles.hint}>Los alerones son piezas aparte: solo color y acabado.</small>}
          </div>
          {/* [PW3] Cada acabado con su bola de muestra y cómo refleja la luz. */}
          <div className={styles.block} role="group" aria-label={`Acabado de ${ZONE_LABEL[zone].toLowerCase()}`}>
            <span className={styles.rowLabel}>Acabado</span>
            <div className={styles.finishes}>
              {FINISHES.map(f => (
                <button key={f} type="button" aria-pressed={style.finish === f} className={styles.finish} data-finish={f} onClick={() => setZoneStyle({ finish: f })}>
                  <i className={styles.ball} data-ball={f} aria-hidden="true" />
                  <b>{FINISH_LABEL[f]}</b><small>{FINISH_HINT[f]}</small>
                </button>
              ))}
            </div>
          </div>
        </fieldset>
        {/* [PW5] Los patrocinadores se colocan solos; se firman en la sede. */}
        <p className={styles.zoneNote} data-sponsor-note><Info size={18} aria-hidden="true" />Los patrocinadores se colocan solos: el que más paga va en el pontón y en las placas del alerón; los otros, en la tapa motor y en el morro. Se firman en Sede › Patrocinio.</p>
        <div className={styles.actions}>
          <button type="button" onClick={onSkip}>{skipLabel}</button>
          <button type="button" className={styles.primary} onClick={() => onSave(draft)}>Guardar livery</button>
        </div>
      </div>
    </section>
  );
}
