import type { Rumor } from '../simulation/Challenge';
import type { WinterReport } from '../simulation/Winter';
import m from './Management.module.css';
import s from './ChallengeSillySeason.module.css';
import { ChallengeScene } from './ChallengeScene';
import type { SceneCar } from '../renderer/challengeScene3d';

/**
 * [MD6, 27/11/2026] Rumores del paddock en el centro de gestión del Desafío (desde la mitad de la temporada).
 */
export function ChallengeRumorsPanel({ rumors }: { rumors: Rumor[] }) {
  if (!rumors.length) return null;
  return (
    <section className={`${m.card} ${m.stack}`} aria-label="Rumores del paddock">
      <span className={m.label}>Rumores del paddock</span>
      <ul className={s.rumors}>
        {rumors.map(rumor => <li key={rumor.driverId} data-rumor={rumor.driverId}><q>{rumor.text}</q></li>)}
      </ul>
      <span className={m.dim}>En el invierno se verá cuáles eran verdad.</span>
    </section>
  );
}

/**
 * [MD6, 27/11/2026] Paso «Silly season» del invierno del Desafío: el fichaje sonado, las retiradas, los novatos de la
 * cantera y en qué quedó cada rumor del año.
 */
export function ChallengeSillySeason({ report, rumors, bombazo, teamName, car }: {
  report: WinterReport; rumors: Rumor[]; bombazo?: { name: string; from: string; to: string }; teamName: (teamId: string) => string;
  /** [MD20] Tu coche para la escena del paddock. */
  car?: SceneCar;
}) {
  const { market } = report;
  return (
    <div className={s.silly}>
      {/* [MD20] El paddock en 3D, con tu coche. */}
      <div className={s.banner} aria-hidden="true">
        <ChallengeScene scene="pista" car={car} />
        <p className={s.bannerTitle}><small>Paddock · invierno {report.year ?? ''}</small>Silly season</p>
      </div>
      {bombazo ? (
        <section className={s.headline} aria-label="Fichaje sonado">
          <span className={s.kicker}>Bombazo en el mercado</span>
          <h3>{bombazo.name} se va a {teamName(bombazo.to)}</h3>
          <p>{teamName(bombazo.to)} paga la cláusula y se lleva a la estrella de {teamName(bombazo.from)}. En {teamName(bombazo.from)} todavía buscan el comunicado.</p>
        </section>
      ) : (
        <section className={s.headline} aria-label="Fichaje sonado">
          <span className={s.kicker}>Mercado</span>
          <h3>Invierno sin bombazos</h3>
          <p>Las estrellas se quedan donde estaban. Los agentes, de vacaciones.</p>
        </section>
      )}
      <div className={s.columns}>
        <section className={`${m.card} ${m.stack}`}>
          <span className={m.label}>Rumores del año</span>
          {rumors.length === 0 && <p className={m.muted}>Este año nadie habló de más.</p>}
          {rumors.map(rumor => (
            <p key={rumor.driverId} className={s.rumor} data-result={rumor.result}>
              <q>{rumor.text}</q>
              <b>{rumor.result === 'cumplido' ? 'Se cumplió' : 'Humo'}</b>
            </p>
          ))}
        </section>
        <section className={`${m.card} ${m.stack}`}>
          <span className={m.label}>Retiradas y novatos</span>
          {market.retired.length === 0 && market.promoted.length === 0 && <p className={m.muted}>Ni retiradas ni novatos este invierno.</p>}
          {market.retired.map(line => <p key={line.name}><b>{line.name}</b> <span className={m.muted}>({line.age} años)</span> cuelga el casco tras su etapa en {line.teamName}.</p>)}
          {market.promoted.map(line => <p key={line.name}><b>{line.name}</b> sube de la cantera a <b>{line.to}</b>. Nadie sabe pronunciar su apellido todavía.</p>)}
        </section>
      </div>
    </div>
  );
}
