import { useState, type CSSProperties } from 'react';
import { ArrowLeft } from 'lucide-react';
import { PERKS, RARITY_LABEL } from '../data/perks';
import { eventById } from '../simulation/Perks';
import type { PerkRecord } from '../simulation/Perks';
import { ChallengeScene } from './ChallengeScene';
import s from './ChallengePerks.module.css';

type Filter = 'todas' | 'ventajas' | 'maldiciones';
const FILTERS: [Filter, string][] = [['todas', 'Todas'], ['ventajas', 'Ventajas'], ['maldiciones', 'Maldiciones']];

/**
 * [MD5, 27/11/2026] Colección de ventajas y maldiciones del Desafío sobre la vitrina de Blender (maqueta ventajas): todas
 * las del juego, las tuyas encendidas y el resto apagadas, con filtros, y la ficha de la elegida (lo que hace y de qué
 * evento y año salió). Las bloqueadas por logros llegan con MD9.
 */
export function ChallengeCollectionScreen({ perks, racesRun, onBack }: { perks: PerkRecord[]; racesRun: number; onBack: () => void }) {
  const owned = new Map(perks.map(perk => [perk.id, perk]));
  const [filter, setFilter] = useState<Filter>('todas');
  const [selected, setSelected] = useState(perks[perks.length - 1]?.id ?? PERKS[0].id);
  const list = PERKS.filter(perk => filter === 'todas' || (filter === 'maldiciones') === (perk.rarity === 'maldicion'))
    .sort((a, b) => Number(owned.has(b.id)) - Number(owned.has(a.id)));
  const perk = PERKS.find(p => p.id === selected) ?? PERKS[0], record = owned.get(perk.id);
  const base = import.meta.env.BASE_URL ?? '/';
  return (
    <div className={s.screen} style={{ ['--escena' as string]: `url("${base}desafio/vitrina.webp")` } as CSSProperties}>
      {/* [MD20] La vitrina con sus capas. */}
      <div className={`${s.stage} ${s.collectionStage}`} aria-hidden="true"><ChallengeScene scene="vitrina" /></div>
      <main className={`${s.ui} ${s.collectionUi}`}>
        <div className={s.bar}>
          <button type="button" className={s.ghost} onClick={onBack}><ArrowLeft size={16} aria-hidden="true" />Volver a la sede</button>
          <span className={s.tag}>Colección</span>Ventajas y maldiciones · {perks.length} de {PERKS.length}
          <span className={s.spacer} />
          <span className={s.filters} role="group" aria-label="Filtrar">
            {FILTERS.map(([id, label]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}
          </span>
        </div>
        <article className={`${s.detail} ${s[`r-${perk.rarity}`]}`} aria-live="polite">
          <p className={s.rarity}>{RARITY_LABEL[perk.rarity]}{record ? '' : ' · aún no la tienes'}</p>
          <h1>{perk.name}</h1>
          <p>{perk.text}</p>
          <ul className={s.effects}>{perk.lines.map(line => <li key={line}>{line}</li>)}</ul>
          {record && <p className={s.origin}>{record.event === 'desbloqueo' ? `Elegida al empezar la partida (desbloqueo) · activa desde hace ${Math.max(0, racesRun - record.since)} carreras` : <>Conseguida en {record.year} · evento «{eventById(record.event)?.title ?? record.event}» · activa desde hace {Math.max(0, racesRun - record.since)} carreras</>}</p>}
        </article>
        <ul className={s.list} aria-label="Tu colección">
          {list.map(item => (
            <li key={item.id}>
              <button type="button" className={`${s.chip} ${s[`r-${item.rarity}`]}`} data-owned={owned.has(item.id)} aria-pressed={item.id === selected} onClick={() => setSelected(item.id)}>
                <i className={s.medal} aria-hidden="true" />
                <span><b>{item.name}</b><small>{RARITY_LABEL[item.rarity]}{owned.has(item.id) ? '' : ' · apagada'}</small></span>
              </button>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
