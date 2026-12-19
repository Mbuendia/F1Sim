import { useState } from 'react';
import { buildRounds, FACILITIES, FACILITY_EFFECT, FACILITY_IDS, FACILITY_LABEL, facilityUpgrade, levelOf, maintenanceOf, upgradeCost } from '../simulation/Facilities';
import type { FacilitiesState, FacilityId, FacilityWork } from '../simulation/Facilities';
import { formatMoney } from '../simulation/Finance';
import { buildingBox, CRANE, craneFoot, DRAW_ORDER, groundCircle, hitArea, iso, labelAnchor, PLAN, svgPoints } from '../data/factoryPlan';
import type { Box } from '../data/factoryPlan';
import { Building2, ChevronRight, Hand, Hourglass, Info, Monitor, ShieldCheck, Wind, Wrench } from '../icons';
import { Pips } from './Pips';
import s from './FacilitiesPanel.module.css';

const ICON: Record<FacilityId, typeof Wind> = { tunel: Wind, simulador: Monitor, produccion: Wrench, banco: ShieldCheck };
const rounds = (n: number) => (n === 1 ? '1 ronda' : `${n} rondas`);
const left = (x: number) => `${(x / PLAN.width) * 100}%`;
const top = (y: number) => `${(y / PLAN.height) * 100}%`;
const pt = (x: number, y: number, z: number) => iso(x, y, z).map(n => n.toFixed(1)).join(',');

/** Andamios por delante de las dos caras que se ven del edificio en obra. */
function Scaffold({ box }: { box: Box }) {
  const { x, y, w, d, h } = box, lines: string[] = [];
  for (let xi = x; xi <= x + w + 0.1; xi += w / 6) lines.push(`M${pt(xi, y + d + 6, 0)}L${pt(xi, y + d + 6, h + 8)}`);
  for (let yi = y; yi <= y + d + 0.1; yi += d / 5) lines.push(`M${pt(x + w + 6, yi, 0)}L${pt(x + w + 6, yi, h + 8)}`);
  for (let z = 10; z <= h + 8; z += 12) lines.push(`M${pt(x, y + d + 6, z)}L${pt(x + w + 6, y + d + 6, z)}L${pt(x + w + 6, y, z)}`);
  return <path className={s.scaffold} d={lines.join('')} />;
}

/** Contorno discontinuo del tamaño que tendrá el edificio cuando acabe la obra. */
function Ghost({ box }: { box: Box }) {
  const { x, y, w, d, h } = box;
  const edges = [`M${pt(x, y + d, 0)}L${pt(x, y + d, h)}`, `M${pt(x + w, y + d, 0)}L${pt(x + w, y + d, h)}`, `M${pt(x + w, y, 0)}L${pt(x + w, y, h)}`,
    `M${pt(x, y + d, 0)}L${pt(x + w, y + d, 0)}L${pt(x + w, y, 0)}`, `M${pt(x, y, h)}L${pt(x + w, y, h)}L${pt(x + w, y + d, h)}L${pt(x, y + d, h)}Z`];
  return <path className={s.ghost} d={edges.join('')} />;
}

/** Qué cambia al ampliar: antes → después, en verde lo que mejora y en rojo lo que cuesta. */
function Changes({ facilities, teamId, id }: { facilities: FacilitiesState; teamId: string; id: FacilityId }) {
  const upgrade = facilityUpgrade(facilities, teamId, id);
  if (!upgrade) return null;
  return (
    <div className={s.rows}>
      {upgrade.changes.map(change => (
        <div key={change.label} className={s.row}>
          <span>{change.label}</span>
          <b className={change.tone === 'bien' ? s.good : s.bad}><span className={s.from}>{`${change.from} →`}</span> {change.to}</b>
        </div>
      ))}
      <div className={s.row}><span>El edificio</span><b>crece un tamaño</b></div>
    </div>
  );
}

/**
 * [PW6, 11/12/2026] La fábrica de la sede: el plano isométrico (dibujado en VectorCraft: un edificio por instalación, con
 * un tamaño por nivel) y la ficha de la instalación elegida, con lo que cambia al ampliarla, lo que cuesta y el botón. En
 * obra, grúa, andamios y el contorno del tamaño siguiente, y la ficha con su progreso. Una obra a la vez; `canAfford` dice
 * si el equipo puede pagar un gasto de ese importe (con el préstamo) y `balance` es su saldo. Antes, T4.4: una lista.
 */
export function FacilitiesPanel({ facilities, teamId, balance, canAfford, onUpgrade }: {
  facilities: FacilitiesState;
  teamId: string;
  balance: number;
  canAfford: (cost: number) => boolean;
  onUpgrade: (facility: FacilityId) => void;
}) {
  const work: FacilityWork | null = facilities.teams[teamId]?.work ?? null;
  const level = (id: FacilityId) => levelOf(facilities, teamId, id);
  const [chosen, setChosen] = useState<FacilityId>(() => work?.facility ?? [...FACILITY_IDS].sort((a, b) => level(a) - level(b))[0]);
  const base = import.meta.env.BASE_URL ?? '/';
  const art = (name: string) => `${base}estetica/sede/${name}.webp`;
  const box = buildingBox(chosen, level(chosen));
  const ring = groundCircle(box.x + box.w / 2, box.y + box.d / 2, Math.max(box.w, box.d) * 0.78);
  const [footX, footY] = work ? craneFoot(work.facility, level(work.facility)) : [0, 0];
  const label = FACILITY_LABEL[chosen], current = level(chosen), upgrade = facilityUpgrade(facilities, teamId, chosen);
  const inWork = work?.facility === chosen;
  const blockedBy = work && !inWork ? `Hay otra obra en marcha (${FACILITY_LABEL[work.facility]}): solo se puede hacer una a la vez.`
    : upgrade && !canAfford(upgrade.cost) ? 'El dinero no llega para esta obra, ni contando el préstamo.' : null;
  const Icon = ICON[chosen];

  const others = (
    <div className={s.others}>
      {FACILITY_IDS.filter(id => id !== chosen).map(id => {
        const Other = ICON[id];
        return (
          <button key={id} type="button" data-other={id} onClick={() => setChosen(id)}>
            <Other size={18} /><span>{FACILITY_LABEL[id]}</span><b>{work?.facility === id ? 'En obra' : `Nivel ${level(id)}`}</b><ChevronRight size={18} />
          </button>
        );
      })}
    </div>
  );

  return (
    <section className={s.fabrica} aria-label="Fábrica">
      <div className={s.plan}>
        <div className={s.stage}>
          <img className={s.layer} src={art('suelo')} alt="" decoding="async" />
          <svg className={s.layer} viewBox={`0 0 ${PLAN.width} ${PLAN.height}`} aria-hidden="true">
            <polygon className={`${s.ring} ${inWork ? s.ringWork : ''}`} points={svgPoints(ring)} />
          </svg>
          {DRAW_ORDER.map(id => (
            <img key={`${id}-${level(id)}`} data-building={id} className={`${s.layer} ${s.building} ${id === chosen ? (work?.facility === id ? s.chosenWork : s.chosen) : ''}`}
              src={art(`${id}-${level(id)}`)} alt="" decoding="async" />
          ))}
          <svg className={`${s.layer} ${s.over}`} viewBox={`0 0 ${PLAN.width} ${PLAN.height}`} aria-hidden="true">
            {work && <Ghost box={buildingBox(work.facility, work.toLevel)} />}
            {work && <Scaffold box={buildingBox(work.facility, level(work.facility))} />}
            {DRAW_ORDER.map(id => <polygon key={id} className={s.hit} points={svgPoints(hitArea(id, level(id)))} onClick={() => setChosen(id)} />)}
          </svg>
          {work && (
            <img className={s.crane} src={art('grua')} alt="" decoding="async"
              style={{ left: left(footX - CRANE.footX), top: top(footY - CRANE.footY), width: left(CRANE.width) }} />
          )}
          {DRAW_ORDER.map(id => {
            const [ax, ay] = labelAnchor(id, level(id)), building = work?.facility === id;
            const state = building && work
              ? `En obra · ${level(id)} → ${work.toLevel} · ${work.remaining === 1 ? 'queda 1 ronda' : `quedan ${work.remaining} rondas`}`
              : `Nivel ${level(id)}`;
            return (
              <button key={id} type="button" data-label={id} data-obra={building ? id : undefined} aria-pressed={id === chosen}
                className={`${s.tag} ${id === chosen ? s.tagOn : ''} ${building ? s.tagWork : ''}`} style={{ left: left(ax), top: top(ay) }} onClick={() => setChosen(id)}>
                <span className={s.tagName}>{FACILITY_LABEL[id]}</span>
                <span className={s.tagRow}><Pips level={level(id)} building={building} /><span>{state}</span></span>
                <span className={s.badge} aria-hidden="true">{building ? `${level(id)}→${level(id) + 1}` : level(id)}</span>
              </button>
            );
          })}
        </div>
        <p className={s.help}>
          <Hand size={18} /><span>Toca un edificio para ver su ficha</span>
          <span className={s.upkeep}>Mantenimiento de la fábrica: <b>{formatMoney(maintenanceOf(facilities, teamId))}</b> por ronda</span>
        </p>
      </div>

      <aside className={s.card} data-ficha={chosen} aria-label={`Ficha: ${label}`}>
        {inWork && work ? (
          <>
            <span className={`${s.kicker} ${s.kickerWork}`}><Hourglass size={16} />Obra en marcha</span>
            <span className={s.title}><Icon size={26} />{label}</span>
            <span className={s.level}><span aria-hidden="true">{`Nivel ${current} → ${work.toLevel}`}</span><Pips level={current} building /></span>
            <div className={s.progress} style={{ ['--p' as string]: `${Math.max(6, ((buildRounds(work.toLevel) - work.remaining) / buildRounds(work.toLevel)) * 100)}%` }}
              role="progressbar" aria-label="Avance de la obra" aria-valuemin={0} aria-valuemax={buildRounds(work.toLevel)} aria-valuenow={buildRounds(work.toLevel) - work.remaining} />
            <div className={s.rows}>
              <div className={s.row}><span>Acaba en</span><b>{work.remaining === 1 ? 'queda 1 ronda' : `quedan ${work.remaining} rondas`}</b></div>
              <div className={s.row}><span>Pagado</span><b className={s.bad}>{formatMoney(-upgradeCost(work.toLevel))}</b></div>
            </div>
            <h3>Cuando acabe</h3>
            <Changes facilities={facilities} teamId={teamId} id={chosen} />
            <p className={s.rule}><Hourglass size={16} />Solo una obra a la vez: las demás instalaciones esperan a que acabe esta.</p>
          </>
        ) : (
          <>
            <span className={s.kicker}>Instalación</span>
            <span className={s.title}><Icon size={26} />{label}</span>
            <span className={s.level}><span aria-hidden="true">{`Nivel ${current} de ${FACILITIES.MAX_LEVEL}`}</span><Pips level={current} /></span>
            <p className={s.effect}>{FACILITY_EFFECT[chosen]}.</p>
            {upgrade ? (
              <>
                <h3>{`Si lo amplías a nivel ${upgrade.toLevel}`}</h3>
                <Changes facilities={facilities} teamId={teamId} id={chosen} />
                <div className={s.costs}>
                  <div><small>Coste</small><b>{formatMoney(upgrade.cost)}</b></div>
                  <div><small>Obra</small><b>{rounds(upgrade.rounds)}</b></div>
                  <div><small>Saldo después</small><b className={balance - upgrade.cost < 0 ? s.bad : ''}>{formatMoney(balance - upgrade.cost)}</b></div>
                </div>
                <button type="button" data-upgrade className={s.primary} disabled={blockedBy !== null} onClick={() => onUpgrade(chosen)}>
                  <Building2 size={20} />{`Ampliar a nivel ${upgrade.toLevel}`}
                </button>
                {blockedBy && <p className={s.why} data-why>{blockedBy}</p>}
                <p className={s.rule}><Info size={16} />Solo una obra a la vez. Mientras dura, verás la grúa y los andamios en el plano.</p>
              </>
            ) : <p className={s.max}>Al nivel máximo: esta instalación ya no se puede ampliar.</p>}
          </>
        )}
        {others}
      </aside>
    </section>
  );
}

export default FacilitiesPanel;

