// [PW7, 11/12/2026] El casco del piloto: de perfil, con forma real (calota, visera con su reflejo, mentonera, alerón
// trasero y borde de goma), su diseño recortado por la calota en sus colores, brillo y sombra para el volumen y su
// dorsal en la mentonera (con un contorno del color base, para que se lea sobre cualquier diseño); con adornos, la bandera de su país, tres estrellas y sus iniciales. El dibujo sale de
// VectorCraft (helmetArt.ts). Sin fotos ni parecidos.
import { useContext, useId } from 'react';
import { DRIVERS } from '../data/drivers';
import { DESIGN_ART, HELMET_PARTS, HELMET_VIEWBOX } from '../data/helmetArt';
import { defaultHelmet, flagIso, helmetFor, initialsOf, type HelmetConfig } from '../data/helmets';
import { HelmetsContext } from './HelmetsContext';

const INK = '#16181C';
const STAR_GOLD = '#FFD23F';
const star = (x: number, y: number, r: number) => 'M' + Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
  return `${(x + rr * Math.cos(a)).toFixed(1)} ${(y + rr * Math.sin(a)).toFixed(1)}`;
}).join(' L') + ' Z';
const STARS = [star(92, 52, 7), star(110, 44, 7), star(129, 39, 7)];
const DATA_FONT = { fontFamily: 'var(--font-datos), sans-serif' };

interface Person { firstName?: string; lastName?: string; countryFlag?: string }

interface Props {
  teamId: string;
  number: number;
  driverId?: string;
  /** Ancho en píxeles (el alto es 5/6). */
  size?: number;
  /** El casco que se pinta; sin él, el guardado de ese piloto o el de por defecto. */
  config?: HelmetConfig;
  /** Nombre y bandera para los adornos, si el piloto no está en drivers.ts (un joven de la cantera). */
  person?: Person;
  className?: string;
}

export function Helmet({ teamId, number, driverId, size = 52, config, person, className }: Props) {
  const saved = useContext(HelmetsContext);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const c = config ?? (driverId ? helmetFor(driverId, teamId, saved) : defaultHelmet(`n${number}`, teamId));
  const who: Person | undefined = person ?? (driverId ? DRIVERS[driverId] : undefined);
  const iso = c.flag ? flagIso(who?.countryFlag) : null;
  const initials = c.initials ? initialsOf(who?.firstName, who?.lastName) : '';
  const base = import.meta.env.BASE_URL || '/';
  const clip = `${uid}c`, grad = `${uid}g`, light = `${uid}l`;
  return (
    <svg viewBox={HELMET_VIEWBOX} width={size} height={Math.round(size * 5 / 6)} role="img" aria-label={`Casco con el dorsal ${number}`} className={className} data-helmet>
      <defs>
        <clipPath id={clip}><path d={HELMET_PARTS.calota} /></clipPath>
        <linearGradient id={grad} x1="0" y1="1" x2="0" y2="0"><stop offset="0.15" stopColor={c.base} /><stop offset="0.85" stopColor={c.second} /></linearGradient>
        <linearGradient id={light} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.2" stopColor="#FFFFFF" stopOpacity="0.16" /><stop offset="0.55" stopColor="#FFFFFF" stopOpacity="0" /><stop offset="1" stopColor="#000000" stopOpacity="0.3" />
        </linearGradient>
      </defs>
      <path d={HELMET_PARTS.calota} fill={c.base} />
      <g clipPath={`url(#${clip})`} data-design={c.design}>
        {DESIGN_ART[c.design].map((layer, i) => <path key={i} d={layer.d} fill={layer.fill === 'gradient' ? `url(#${grad})` : c[layer.fill]} />)}
        {iso && <image href={`${base}flags/${iso}.svg`} x="50" y="98" width="36" height="24" preserveAspectRatio="xMidYMid slice" />}
        {initials && <text x="68" y="142" textAnchor="middle" fontSize="22" fontWeight="800" fill={c.number} stroke={c.base} strokeWidth="5" strokeLinejoin="round" paintOrder="stroke" style={DATA_FONT}>{initials}</text>}
        <rect width="240" height="200" fill={`url(#${light})`} />
        <path d={HELMET_PARTS.sombra} fill="#000000" fillOpacity="0.2" />
        <path d={HELMET_PARTS.mentonera} fill="#000000" fillOpacity="0.14" />
        <path d={HELMET_PARTS.brillo} fill="#FFFFFF" fillOpacity="0.32" />
      </g>
      <path d={HELMET_PARTS.calota} fill="none" stroke="#000000" strokeOpacity="0.35" strokeWidth="1.5" />
      <path d={HELMET_PARTS.borde} fill={INK} />
      <path d={HELMET_PARTS.aleron} fill={INK} />
      <path d={HELMET_PARTS.visera} fill="#0B0E13" stroke={INK} strokeWidth="2" data-part="visera" />
      <path d={HELMET_PARTS.reflejo} fill="#FFFFFF" fillOpacity="0.45" />
      <path d={HELMET_PARTS.rejillas} fill={INK} />
      <path d={HELMET_PARTS.tornillo} fill={c.detail} stroke={INK} strokeWidth="1.5" />
      <path d={HELMET_PARTS.anclaje} fill={INK} />
      {c.stars && STARS.map(d => <path key={d} d={d} fill={STAR_GOLD} stroke={INK} strokeWidth="1" data-star />)}
      <text x="184" y="158" textAnchor="middle" fontSize="32" fontWeight="800" fill={c.number} stroke={c.base} strokeWidth="5" strokeLinejoin="round" paintOrder="stroke" style={DATA_FONT}>{number}</text>
    </svg>
  );
}

export default Helmet;
