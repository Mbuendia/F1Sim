/**
 * [MD7, 27/11/2026] «Rebufo», la red social de parodia del Desafío. Tras cada momento de la partida (un Gran Premio, una
 * decisión, un evento, el invierno o un despido) salen publicaciones del banco (`src/data/rebufo.ts`) con sus huecos
 * rellenos, sus cifras (que crecen con lo que ha pasado), una o dos respuestas y, a veces, una encuesta. La semilla lo
 * elige todo. El muro guarda las 80 últimas; las no leídas se cuentan hasta que se abre el móvil. Los seguidores suben y
 * bajan con los resultados (de momento, solo se enseñan).
 */
import { ACCOUNTS, REBUFO, REPLIES } from '../data/rebufo';
import type { RebufoAuthor, RebufoTrigger } from '../data/rebufo';
import { mulberry32 } from './Random';

export const REBUFO_RULES = { MAX_POSTS: 80, FOLLOWERS_START: 120000 };

export interface RebufoPost {
  id: string; key: string; trigger: RebufoTrigger; author: RebufoAuthor;
  name: string; handle: string; verified: boolean; text: string;
  likes: number; reposts: number; comments: number;
  replies: { name: string; handle: string; text: string }[];
  poll?: { label: string; pct: number }[];
  /** Nombra a tu equipo o a tus pilotos (pestaña Menciones). */
  mentions: boolean;
  liked?: boolean;
}

export interface RebufoFeed { posts: RebufoPost[]; unread: number; followers: number }

/** Lo que se pone en los huecos de las frases. */
export interface RebufoVars { EQUIPO: string; PILOTO?: string; COMPANERO?: string; GANADOR?: string; RIVAL?: string; PUESTO?: string | number; CIRCUITO?: string; DECISION?: string; CARTA?: string; ESTRELLA?: string; DESTINO?: string; ANIO?: string | number }

/** Cuántos seguidores trae cada momento, y cuánto «ruido» (me gusta) hace. */
const BUZZ: Record<RebufoTrigger, { followers: number; noise: number }> = {
  victoria: { followers: 12000, noise: 40000 }, podio: { followers: 5000, noise: 15000 }, puntos: { followers: 1200, noise: 4000 },
  cero: { followers: -400, noise: 2500 }, abandono: { followers: -1500, noise: 9000 }, rivalGana: { followers: 0, noise: 6000 },
  decision: { followers: 300, noise: 3000 }, evento: { followers: 600, noise: 5000 }, fichaje: { followers: 0, noise: 30000 },
  rumor: { followers: 0, noise: 8000 }, despido: { followers: -20000, noise: 50000 }, invierno: { followers: 0, noise: 5000 },
  votacion: { followers: 200, noise: 7000 },
  protesta: { followers: 800, noise: 20000 }, copia: { followers: 100, noise: 6000 },
  // [MD19] Los seguidores de la prensa y del pique los mueven sus respuestas (Press.ts), no la publicación.
  prensa: { followers: 0, noise: 15000 }, piqueGanado: { followers: 0, noise: 12000 }, piquePerdido: { followers: 0, noise: 9000 },
};

function seeded(seed: number): () => number {
  const rng = mulberry32(seed >>> 0);
  for (let i = 0; i < 4; i++) rng();
  return rng;
}

/** Rellena los huecos de una frase. */
export function fillRebufo(text: string, vars: RebufoVars): string {
  return text.replace(/\{([A-Z]+)\}/g, (all, key: string) => {
    const value = (vars as unknown as Record<string, string | number | undefined>)[key];
    return value === undefined || value === '' ? (key === 'PILOTO' || key === 'COMPANERO' || key === 'GANADOR' || key === 'ESTRELLA' ? 'el piloto' : key === 'CIRCUITO' ? 'la última carrera' : 'el equipo') : String(value);
  });
}

/** Cuentas de la partida: tu equipo, tu piloto y el equipo rival. */
export interface RebufoAccounts { team: { name: string; handle: string }; driver?: { name: string; handle: string }; rival?: { name: string; handle: string } }

const handleOf = (name: string) => name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]/g, '').slice(0, 18) || 'Cuenta';
export function accountOf(name: string): { name: string; handle: string } { return { name, handle: handleOf(name) }; }

/**
 * Publicaciones de un momento (`key` lo identifica: «gp-2023-5», «decision-2023-7»…): `count` frases distintas de esos
 * momentos, con la semilla de ese momento.
 */
export function makePosts(seed: number, key: string, triggers: RebufoTrigger[], count: number, vars: RebufoVars, accounts: RebufoAccounts, mine: string[]): RebufoPost[] {
  const rng = seeded(seed);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rng() * list.length) % list.length];
  const pool = REBUFO.filter(template => triggers.includes(template.trigger));
  const chosen = pool.map(template => ({ template, key: rng() })).sort((a, b) => a.key - b.key).slice(0, count).map(x => x.template);
  return chosen.map((template, i) => {
    const account = template.author === 'equipo' ? { ...accounts.team, verified: true }
      : template.author === 'piloto' ? { ...(accounts.driver ?? accounts.team), verified: true }
      : template.author === 'rival' ? { ...(accounts.rival ?? accounts.team), verified: true }
      : pick<{ name: string; handle: string; verified: boolean }>(ACCOUNTS[template.author]);
    const text = fillRebufo(template.text, vars);
    const noise = BUZZ[template.trigger].noise * (0.4 + rng() * 1.2);
    // Una o dos respuestas, cada una de una cuenta distinta y con otro texto.
    const fans = [...ACCOUNTS.aficion].map(fan => ({ fan, k: rng() })).sort((x, y) => x.k - y.k).map(x => x.fan);
    const lines = [...REPLIES].map(text => ({ text, k: rng() })).sort((x, y) => x.k - y.k).map(x => x.text);
    const replies = Array.from({ length: 1 + Math.floor(rng() * 2) }, (_, n) => ({ name: fans[n].name, handle: fans[n].handle, text: lines[n] }));
    let poll: RebufoPost['poll'];
    if (template.poll) {
      const raw = template.poll.map(() => 0.2 + rng());
      const total = raw.reduce((a, b) => a + b, 0);
      const pcts = raw.map(x => Math.round((x / total) * 100));
      pcts[0] += 100 - pcts.reduce((a, b) => a + b, 0);
      poll = template.poll.map((label, k) => ({ label: fillRebufo(label, vars), pct: pcts[k] }));
    }
    const lower = text.toLowerCase();
    return {
      id: `${key}-${i}`, key, trigger: template.trigger, author: template.author, name: account.name, handle: account.handle, verified: account.verified, text,
      likes: Math.round(noise), reposts: Math.round(noise * (0.15 + rng() * 0.2)), comments: Math.round(noise * (0.05 + rng() * 0.1)), replies,
      ...(poll ? { poll } : {}), mentions: mine.some(name => name && lower.includes(name.toLowerCase())),
    };
  });
}

/** Añade publicaciones al muro (las más nuevas arriba, 80 como mucho) y mueve los seguidores. */
export function addToFeed(feed: RebufoFeed | undefined, posts: RebufoPost[]): RebufoFeed {
  const base = feed ?? { posts: [], unread: 0, followers: REBUFO_RULES.FOLLOWERS_START };
  const fresh = posts.filter(post => !base.posts.some(old => old.id === post.id));
  if (!fresh.length) return base;
  const triggers = [...new Set(fresh.map(post => post.trigger))];
  const followers = Math.max(1000, base.followers + triggers.reduce((sum, t) => sum + BUZZ[t].followers, 0));
  return { posts: [...fresh, ...base.posts].slice(0, REBUFO_RULES.MAX_POSTS), unread: Math.min(REBUFO_RULES.MAX_POSTS, base.unread + fresh.length), followers };
}

/** Abrir el móvil deja todo leído. */
export function readFeed(feed: RebufoFeed): RebufoFeed { return feed.unread ? { ...feed, unread: 0 } : feed; }

/** Me gusta (o quitarlo) en una publicación. */
export function toggleLike(feed: RebufoFeed, id: string): RebufoFeed {
  return { ...feed, posts: feed.posts.map(post => (post.id === id ? { ...post, liked: !post.liked, likes: post.likes + (post.liked ? -1 : 1) } : post)) };
}

export type RebufoTab = 'para-ti' | 'menciones' | 'prensa';
export function feedTab(feed: RebufoFeed, tab: RebufoTab): RebufoPost[] {
  if (tab === 'menciones') return feed.posts.filter(post => post.mentions);
  if (tab === 'prensa') return feed.posts.filter(post => post.author === 'prensa' || post.author === 'federacion');
  return feed.posts;
}

/** Momento de un Gran Premio según tu mejor coche: victoria, podio, puntos, cero o abandono de los dos. */
export function raceTrigger(mine: { position: number | null; points: number; retired?: boolean }[]): RebufoTrigger {
  const best = Math.min(...mine.map(row => row.position ?? 99));
  if (best === 1) return 'victoria';
  if (best <= 3) return 'podio';
  if (mine.some(row => row.points > 0)) return 'puntos';
  if (mine.length && mine.every(row => row.retired || row.position === null)) return 'abandono';
  return 'cero';
}

/** Cifras como en la red: 41,2 mil. */
export function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} M`;
  if (n >= 1000) return `${(n / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} mil`;
  return String(n);
}
