// [TL5, 19/11/2026] Editor de tu librea: el coche en 3D girando y, al lado, la plantilla, los tres colores, el color del
// dorsal y el patrocinador de cada hueco (de los que ha firmado tu equipo). Se abre al crear la carrera profesional (con
// un paso que se puede saltar) y en la pretemporada. [MD18, 29/11/2026] Además, cada zona (morro, pontones, tapa motor y
// alerones) con su color, su dibujo y su acabado; el coche gira en un estudio hecho en Blender. La livery es pintura: no
// añade ni cambia piezas del coche (el usuario, 29/11/2026). Nada cambia el rendimiento.
import { useEffect, useMemo, useState } from 'react';
import Car3DViewer from './Car3DViewer';
import { LIVERY_SLOTS, LIVERY_TEMPLATES, SLOT_LABEL, liveryWarnings, playerSeasonLivery, zoneStyle, type LiverySlot, type PlayerLivery } from '../data/playerLivery';
import { DEFAULT_ZONE, FINISHES, FINISH_LABEL, LIVERY_ZONES, PATTERN_LABEL, ZONE_LABEL, ZONE_PATTERNS, type LiveryZone, type ZoneColor, type ZoneStyle } from '../data/liveryZones';
import styles from './LiveryEditor.module.css';

interface Props {
  teamId: string;
  year: number;
  number: number;
  /** Patrocinadores firmados por el equipo (los únicos que se pueden poner). */
  sponsors: readonly string[];
  value: PlayerLivery;
  onSave: (livery: PlayerLivery) => void;
  /** Sin tocar nada (al crear la carrera: «Saltar»; en la pretemporada: «Cancelar»). */
  onSkip: () => void;
  skipLabel?: string;
}

const COLOR_NAMES = ['Principal', 'Secundario', 'Acento'] as const;

export default function LiveryEditor({ teamId, year, number, sponsors, value, onSave, onSkip, skipLabel = 'Saltar' }: Props) {
  const [draft, setDraft] = useState<PlayerLivery>(value);
  // El coche 3D se repinta un momento después del último cambio (los selectores de color mandan muchos).
  const [shown, setShown] = useState<PlayerLivery>(value);
  useEffect(() => { const t = setTimeout(() => setShown(draft), 220); return () => clearTimeout(t); }, [draft]);
  const livery = useMemo(() => playerSeasonLivery(shown, teamId, year), [shown, teamId, year]);
  const warnings = liveryWarnings(draft);
  const signed = sponsors.filter(Boolean);
  const setColor = (i: number, c: string) => setDraft(d => ({ ...d, colors: d.colors.map((x, k) => (k === i ? c : x)) as PlayerLivery['colors'] }));
  // [MD18] Zona elegida y sus cambios (lo que vuelve a ser como en TL5 deja de anotarse).
  const [zone, setZone] = useState<LiveryZone>('pontones');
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
  const setSlot = (slot: LiverySlot, name: string) => setDraft(d => {
    const slots = { ...d.slots };
    if (name) slots[slot] = name; else delete slots[slot];
    return { ...d, slots };
  });

  return (
    <section className={styles.editor} aria-label="Editor de tu livery">
      <div className={styles.preview} style={{ backgroundImage: `url("${import.meta.env.BASE_URL ?? '/'}estetica/estudio-fondo.webp")` }}>
        <Car3DViewer teamColor={livery.primary} accentColor={livery.secondary} number={number} compound="medium" teamId={teamId}
          livery={livery} year={year} label="Tu coche con la livery elegida" studio />
      </div>
      <div className={styles.controls}>
        <fieldset className={styles.group}>
          <legend>Plantilla</legend>
          <div className={styles.templates} role="radiogroup" aria-label="Plantilla">
            {LIVERY_TEMPLATES.map(t => (
              <button key={t.id} type="button" role="radio" aria-checked={draft.template === t.id} className={styles.template}
                title={t.inspiredBy} onClick={() => setDraft(d => ({ ...d, template: t.id }))}>{t.name}</button>
            ))}
          </div>
        </fieldset>
        <fieldset className={styles.group}>
          <legend>Colores</legend>
          <div className={styles.colors}>
            {COLOR_NAMES.map((name, i) => (
              <label key={name} className={styles.color}>
                <input type="color" value={draft.colors[i]} onChange={e => setColor(i, e.target.value)} aria-label={`Color ${name.toLowerCase()}`} />
                {name}
              </label>
            ))}
            <label className={styles.color}>
              <input type="color" value={draft.numberColor} onChange={e => setDraft(d => ({ ...d, numberColor: e.target.value }))} aria-label="Color del dorsal" />
              Dorsal
            </label>
          </div>
          {warnings.length > 0 && <p className={styles.warning} role="status">{warnings.join(' · ')}</p>}
        </fieldset>
        <fieldset className={styles.group} data-zones>
          <legend>Zonas</legend>
          <div className={styles.tabs} role="tablist" aria-label="Zona del coche">
            {LIVERY_ZONES.map(z => (
              <button key={z} type="button" role="tab" aria-selected={zone === z} className={styles.tab} data-zone={z} onClick={() => setZone(z)}>{ZONE_LABEL[z]}</button>
            ))}
          </div>
          <div className={styles.row} role="group" aria-label={`Color de ${ZONE_LABEL[zone].toLowerCase()}`}>
            <span className={styles.rowLabel}>Color</span>
            {zoneColors.map(c => (
              <button key={String(c.value)} type="button" aria-pressed={style.color === c.value} className={styles.chip} onClick={() => setZoneStyle({ color: c.value })}>
                {c.color && <i className={styles.dot} style={{ background: c.color }} aria-hidden="true" />}{c.label}
              </button>
            ))}
          </div>
          <div className={styles.row} role="group" aria-label={`Dibujo de ${ZONE_LABEL[zone].toLowerCase()}`}>
            <span className={styles.rowLabel}>Dibujo</span>
            {ZONE_PATTERNS[zone].map(p => (
              <button key={p} type="button" aria-pressed={style.pattern === p} className={styles.chip} data-pattern={p} onClick={() => setZoneStyle({ pattern: p })}>{PATTERN_LABEL[p]}</button>
            ))}
            {zone === 'alerones' && <small className={styles.hint}>Los alerones son piezas aparte: solo color y acabado.</small>}
          </div>
          <div className={styles.row} role="group" aria-label={`Acabado de ${ZONE_LABEL[zone].toLowerCase()}`}>
            <span className={styles.rowLabel}>Acabado</span>
            {FINISHES.map(f => (
              <button key={f} type="button" aria-pressed={style.finish === f} className={styles.chip} data-finish={f} onClick={() => setZoneStyle({ finish: f })}>{FINISH_LABEL[f]}</button>
            ))}
          </div>
        </fieldset>
        <fieldset className={styles.group}>
          <legend>Patrocinadores</legend>
          {signed.length === 0 && <p className={styles.hint}>Tu equipo no tiene patrocinadores firmados: los huecos van vacíos.</p>}
          <div className={styles.slots}>
            {LIVERY_SLOTS.map(slot => (
              <label key={slot} className={styles.slot}>
                <span>{SLOT_LABEL[slot]}</span>
                <select value={draft.slots[slot] ?? ''} onChange={e => setSlot(slot, e.target.value)} disabled={signed.length === 0}>
                  <option value="">Vacío</option>
                  {signed.map(name => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
            ))}
          </div>
        </fieldset>
        <div className={styles.actions}>
          <button type="button" onClick={onSkip}>{skipLabel}</button>
          <button type="button" className={styles.primary} onClick={() => onSave(draft)}>Guardar livery</button>
        </div>
      </div>
    </section>
  );
}
