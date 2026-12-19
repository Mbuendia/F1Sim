import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import s from './Practice.module.css';

export type PracticeChart = 'degradacion' | 'ritmo';

/** [GP3, 11/12/2026] Lo que explica la «i» de cada gráfica: qué enseña, cómo se lee y un ejemplo (lo pidió el usuario). */
const EXPLAIN: Record<PracticeChart, [string, string][]> = {
  degradacion: [
    ['Qué enseña', 'cuántos segundos pierdes en una vuelta por lo gastado que está el neumático, comparado con una vuelta con el neumático nuevo.'],
    ['Abajo', 'las vueltas que lleva puesto el juego.'],
    ['A la izquierda', 'los segundos que pierdes en esa vuelta.'],
    ['Línea continua', 'medido por tus pilotos en una tanda larga.'],
    ['Discontinua', 'estimación, con margen: se afina con cada tanda larga.'],
    ['Zona verde', 'la ventana buena para parar con el neumático de salida del plan; después, el neumático cae de golpe.'],
    ['Ejemplo', 'si la línea del medio marca 0,7 s en la vuelta 20, esa vuelta es 0,7 s más lenta que con el juego nuevo.'],
  ],
  ritmo: [
    ['Qué enseña', 'a cuánto quedaría cada equipo de la pole en una vuelta rápida, con el setup que lleva cada coche.'],
    ['La raya', 'lo más probable.'],
    ['La barra', 'el margen: cuanto más ancha, menos seguro es. Se estrecha con cada sesión.'],
    ['Colores', 'tu equipo, en rojo; los espiados, en azul (los conoces mejor: su margen es estrecho); los demás, en gris.'],
    ['Tanda larga', 'debajo, el ritmo de los equipos espiados con depósito lleno y neumático medio.'],
    ['Ejemplo', 'una raya en +0,3 s con la barra de +0,1 a +0,5 s: ese equipo quedaría a unas tres décimas de la pole, quizá a una o a cinco.'],
  ],
};

/** [GP3] Título de una gráfica de los libres con su «i»: al pulsarla, explica qué enseña y cómo se lee. */
export function ChartInfo({ chart, title, icon, defaultOpen = false }: { chart: PracticeChart; title?: string; icon?: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div className={s.chartHead} data-info={chart}>
      <div className={s.chartTitle}>
        {icon}
        {title && <h3>{title}</h3>}
        <button type="button" className={s.infoBtn} aria-expanded={open} aria-controls={id} aria-label={`Qué enseña la gráfica${title ? ` «${title}»` : ''}`} onClick={() => setOpen(value => !value)}>i</button>
      </div>
      <div id={id} className={s.explain} hidden={!open}>
        {EXPLAIN[chart].map(([head, body]) => <p key={head}><b>{head}:</b> {body}</p>)}
      </div>
    </div>
  );
}

export default ChartInfo;
