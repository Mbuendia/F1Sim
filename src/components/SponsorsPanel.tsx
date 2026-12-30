import { useState, type CSSProperties, type ReactNode } from 'react';
import { Plus, Sparkles } from '../icons';
import { formatMoney } from '../simulation/Finance';
import { SEASON_RACES } from '../simulation/Season';
import { goalText, offerPlace, rankDeals, SPONSOR_PLACES, SPONSOR_SLOTS } from '../simulation/Sponsors';
import type { SponsorDeal, SponsorOffer, SponsorPlace, TeamSponsors } from '../simulation/Sponsors';
import { sponsorConfirm } from '../utils/confirmText';
import { ConfirmDialog } from './ConfirmDialog';
import s from './SponsorsPanel.module.css';

/**
 * Cada marca con su color, el que le toca por su nombre (las marcas son inventadas y no traen el suyo). Dos marcas en
 * pantalla no lo repiten: la que va después (las firmadas por orden de firma, luego las ofertas) toma el siguiente libre.
 */
const BRAND = ['#ffd23f', '#5ad1ff', '#57d9a3', '#b678ff', '#ff8a5b', '#ff6fae', '#9fe870', '#7f9cff'];
const hash = (name: string) => [...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
function brandColors(names: readonly string[]): Map<string, string> {
  const used = new Set<string>(), colors = new Map<string, string>();
  for (const name of names) {
    if (colors.has(name)) continue;
    let i = hash(name) % BRAND.length;
    for (let k = 0; k < BRAND.length && used.has(BRAND[i]); k++) i = (i + 1) % BRAND.length;
    used.add(BRAND[i]); colors.set(name, BRAND[i]);
  }
  return colors;
}

/** Lo que paga un contrato: el fijo por Gran Premio, hasta cuándo y, si lo tiene, su objetivo con su prima. */
function Terms({ deal, until }: { deal: SponsorDeal; until: string }) {
  return (
    <>
      <span className={s.kv}><span>Por Gran Premio</span><b>{formatMoney(deal.perRound)}</b></span>
      <span className={s.kv}><span>{until}</span><b>temporada {deal.untilSeason}</b></span>
      <span className={s.kv}><span>Objetivo</span><b>{deal.goal ? <>{goalText(deal.goal)} · prima de <span className={s.pos}>{formatMoney(deal.bonus, true)}</span></> : 'ninguno: pago seguro'}</b></span>
    </>
  );
}

/**
 * [T4.9] Patrocinio del equipo: los contratos firmados (tres huecos, los rótulos del coche) y las ofertas para el hueco
 * libre, cada una con su pago fijo por ronda y, si lo tiene, su objetivo y su prima.
 * [PW5, 10/12/2026] Como la maqueta pw5-patrocinios: se colocan solos (el que más paga, en el pontón y las placas; los
 * otros, en la tapa motor y el morro), la vitrina con tu coche y la leyenda de los sitios, una tarjeta por contrato con su
 * sitio, el hueco libre y, en cada oferta, dónde iría y quién se movería. Se carga aparte del paquete principal.
 */
export function SponsorsPanel({ sponsors, onSign, ownLivery = true, car, totalRounds = SEASON_RACES }: {
  sponsors: TeamSponsors; onSign: (offerId: string) => void;
  /** Con tu livery (la del editor) los sitios son pontón y placas, tapa motor y morro; con la del equipo, el alerón trasero en vez del morro. */
  ownLivery?: boolean;
  /** Tu coche, para la vitrina. */
  car?: ReactNode;
  /** Rondas de la temporada en curso (22 en 2023). */
  totalRounds?: number;
}) {
  // [Móvil P2] Firmar no se puede deshacer: antes se pregunta.
  const [asking, setAsking] = useState<SponsorOffer | null>(null);
  const places = SPONSOR_PLACES[ownLivery ? 'propia' : 'equipo'];
  const deals = rankDeals(sponsors.deals);
  const free = deals.length < SPONSOR_SLOTS;
  /** El rótulo «El que más paga» es de quien paga más que los otros: si empatan, no lo lleva nadie. */
  const topAlone = deals.length < 2 || deals[0].perRound > deals[1].perRound;
  const perSeason = deals.reduce((sum, deal) => sum + deal.perRound, 0) * totalRounds;
  const colors = brandColors([...sponsors.deals, ...sponsors.offers].map(deal => deal.name));
  const brand = (name: string) => colors.get(name);
  const base = import.meta.env.BASE_URL ?? '/';
  const mini = (place: SponsorPlace) => <img className={s.mini} src={`${base}estetica/patrocinio/${place.id}.webp`} alt="" width={160} height={32} loading="lazy" decoding="async" />;
  const where = (offer: SponsorDeal) => {
    const { place, moves } = offerPlace(sponsors.deals, offer);
    const moved = moves.map((m, i) => (i === 0 ? `${m.name} pasa ${places[m.place].to}` : `${m.name}, ${places[m.place].to}`)).join(' y ');
    return (
      <div className={s.iria}>{mini(places[place])}
        <span>{deals.length > 0 && offer.perRound > deals[0].perRound ? 'Paga más que todos: ' : 'Si firmas, '}<b>va {places[place].to}</b>{moved ? `; ${moved}` : ''}.</span>
      </div>
    );
  };
  return (
    <section className={s.panel} aria-label="Patrocinio">
      <div className={s.top}>
        <span className={s.label}>Patrocinio · {sponsors.deals.length} de {SPONSOR_SLOTS} sitios</span>
        <span className={s.income} data-income><small>Fijo por temporada</small><b>{formatMoney(perSeason)}</b></span>
      </div>
      <div className={s.main}>
        <div className={s.left}>
          <div className={s.vitrina} data-vitrina>
            {car && <div className={s.car}>{car}</div>}
            <ol className={s.legend} data-legend>
              {places.map((place, i) => (
                <li key={place.id} data-place={i + 1} className={deals[i] ? undefined : s.libre}>
                  <i>{i + 1}</i><span>{place.label} · <b>{deals[i]?.name ?? 'libre'}</b></span>
                </li>
              ))}
            </ol>
          </div>
          <p className={s.auto}><Sparkles size={18} aria-hidden="true" />
            <span>Se colocan solos: <b>el que más paga</b> va {ownLivery ? 'en el pontón y en las placas del alerón; los otros, en la tapa motor y en el morro' : 'en el pontón; los otros, en la tapa motor y en el alerón trasero'}.</span>
          </p>
          <div className={s.firmados}>
            {deals.map((deal, i) => (
              <article key={deal.name} className={s.sp} data-deal={deal.name} style={{ '--c': brand(deal.name), '--i': i } as CSSProperties}>
                {i === 0 && topAlone && <span className={s.badge}>El que más paga</span>}
                <span className={s.logo}>{deal.name}</span>
                <Terms deal={deal} until="Hasta la" />
                <span className={s.sitio}><i>{i + 1}</i>{places[i].label}</span>
                {mini(places[i])}
              </article>
            ))}
            {places.slice(deals.length).map((place, k) => (
              <article key={place.id} className={`${s.sp} ${s.vacio}`} data-free style={{ '--i': deals.length + k } as CSSProperties}>
                <Plus size={24} aria-hidden="true" />{place.free}: firma una oferta y se coloca sola.
              </article>
            ))}
          </div>
        </div>
        <aside className={s.right}>
          <h3>Ofertas</h3>
          {free && sponsors.offers.map(offer => (
            <article key={offer.id} className={s.oferta} data-offer={offer.id}>
              <span className={s.logo} style={{ '--c': brand(offer.name) } as CSSProperties}>{offer.name}</span>
              <Terms deal={offer} until="Hasta la" />
              {where(offer)}
              <button type="button" className={s.firmar} onClick={() => setAsking(offer)}>Firmar</button>
            </article>
          ))}
          {free && sponsors.offers.length === 0 && <p className={s.dim}>Sin ofertas hasta la temporada siguiente.</p>}
          {!free && <p className={s.dim}>Los tres sitios están ocupados: las ofertas llegan cuando vence un contrato.</p>}
        </aside>
      </div>
      {asking && <ConfirmDialog {...sponsorConfirm(asking)} onCancel={() => setAsking(null)} onConfirm={() => { setAsking(null); onSign(asking.id); }} />}
    </section>
  );
}

export default SponsorsPanel;
