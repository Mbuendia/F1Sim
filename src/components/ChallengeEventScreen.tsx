import { useState, type CSSProperties } from 'react';
import { Check, Gem } from 'lucide-react';
import { RARITY_LABEL } from '../data/perks';
import { eventById, perkById } from '../simulation/Perks';
import type { PendingEvent } from '../simulation/Perks';
import { SCREEN_SCENES } from '../data/challengeScenes';
import type { SceneCar } from '../renderer/challengeScene3d';
import { ChallengeScene } from './ChallengeScene';
import s from './ChallengePerks.module.css';

const SLOT_LABEL = { inicio: 'Empieza la temporada', mitad: 'Mitad de temporada' } as const;

/**
 * [MD5, 27/11/2026] Evento de temporada del Desafío: su escena de Blender según el tipo (sala de juntas, pista, sala de
 * prensa o túnel), el texto y tres cartas con sus ventajas, maldiciones o dinero. Se elige una y se firma; lo elegido
 * dura el resto de la partida y pasa a la colección.
 */
export function ChallengeEventScreen({ event, owned, onChoose, onCollection, car }: { event: PendingEvent; owned: string[]; onChoose: (index: number) => void; onCollection: () => void; /** [MD20] Tu coche en el túnel y en el paddock. */ car?: SceneCar }) {
  const [picked, setPicked] = useState<number | null>(null);
  const info = eventById(event.id);
  const base = import.meta.env.BASE_URL ?? '/';
  return (
    <div className={s.screen} style={{ ['--escena' as string]: `url("${base}desafio/${info?.scene ?? 'juntas'}.webp")` } as CSSProperties}>
      {/* [MD20] Su escena según el tipo: 3D en tiempo real o, en móviles flojos, sus capas. */}
      <div className={s.stage} aria-hidden="true"><ChallengeScene scene={SCREEN_SCENES.evento[info?.scene ?? 'juntas']} car={car} /></div>
      <main className={s.ui}>
        <p className={s.bar}><span className={s.tag}>Evento</span>{SLOT_LABEL[event.slot]} · {event.year}<span className={s.spacer} />
          <button type="button" className={s.ghost} onClick={onCollection}><Gem size={16} aria-hidden="true" />Tu colección · {owned.length}</button></p>
        <header className={s.head}>
          <p className={s.kicker}>{info?.kicker}</p>
          <h1>{info?.title}</h1>
          <p>{info?.text}</p>
        </header>
        <div className={s.cards} role="group" aria-label="Elige una carta">
          {event.cards.map((card, index) => (
            <button key={card.label} type="button" className={s.card} aria-pressed={picked === index} data-card={index} onClick={() => setPicked(index)}>
              <h2>{card.label}</h2>
              <p>{card.text}</p>
              {card.perks.map(id => {
                const perk = perkById(id);
                return perk ? (
                  <span key={id} className={`${s.perk} ${s[`r-${perk.rarity}`]}`}>
                    <i className={s.medal} aria-hidden="true" />
                    <b>{perk.name}<small>{RARITY_LABEL[perk.rarity]}</small></b>
                    <span>{perk.lines.join(' · ')}</span>
                  </span>
                ) : null;
              })}
              {card.money ? <span className={s.money}>+{(card.money / 1000).toLocaleString('es-ES', { maximumFractionDigits: 2 })} M ahora</span> : null}
            </button>
          ))}
        </div>
        <div className={s.actions}>
          <button type="button" className={s.primary} disabled={picked === null} onClick={() => picked !== null && onChoose(picked)} data-sign>
            <Check size={16} aria-hidden="true" />{picked === null ? 'Elige una carta' : `Quedarte con «${event.cards[picked].label}»`}
          </button>
        </div>
      </main>
    </div>
  );
}
