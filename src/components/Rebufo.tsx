import { useState } from 'react';
import { BadgeCheck, Bell, Heart, MessageCircle, Repeat2, Smartphone, X } from 'lucide-react';
import { compact, feedTab } from '../simulation/Rebufo';
import type { RebufoFeed, RebufoTab } from '../simulation/Rebufo';
import m from './Management.module.css';
import s from './Rebufo.module.css';

const TABS: [RebufoTab, string][] = [['para-ti', 'Para ti'], ['menciones', 'Menciones'], ['prensa', 'Prensa']];
const initials = (name: string) => name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();

/** [MD7, 27/11/2026] Avisos de Rebufo en la sede: lo último, las no leídas y el botón del móvil. */
export function RebufoStrip({ feed, onOpen }: { feed: RebufoFeed; onOpen: () => void }) {
  const latest = feed.posts.slice(0, 2);
  return (
    <section className={`${m.card} ${s.strip}`} aria-label="Rebufo">
      <ul className={s.stripPosts}>
        {latest.length === 0 && <li>Tu móvil está tranquilo. Demasiado tranquilo.</li>}
        {latest.map(post => <li key={post.id}><b>@{post.handle}</b> {post.text}</li>)}
      </ul>
      <button type="button" className={s.open} onClick={onOpen} data-phone>
        <Smartphone size={16} aria-hidden="true" />Abrir el móvil
        {feed.unread > 0 && <span className={s.badge} aria-label={`${feed.unread} sin leer`}>{feed.unread}</span>}
      </button>
      <span className={s.stats}><span>Seguidores <b>{compact(feed.followers)}</b></span><span>Publicaciones <b>{feed.posts.length}</b></span></span>
    </section>
  );
}

/**
 * [MD7, 27/11/2026] El móvil del director con Rebufo (maqueta movil-director): sobre la sede desenfocada, con las pestañas
 * Para ti, Menciones y Prensa, las publicaciones con su perfil, me gusta, respuestas y encuestas. En un móvil de verdad
 * ocupa la pantalla entera.
 */
export function RebufoPhone({ feed, after, onLike, onClose }: { feed: RebufoFeed; after: string; onLike: (id: string) => void; onClose: () => void }) {
  const [tab, setTab] = useState<RebufoTab>('para-ti');
  const posts = feedTab(feed, tab);
  return (
    <div className={s.overlay} role="dialog" aria-modal="true" aria-label="Móvil del director">
      <div className={s.intro}>
        <p className={s.kicker}>{after}</p>
        <h2>Tu móvil no para</h2>
        <p>Lo que pasa en pista y lo que decides en la sede acaba aquí. La afición recuerda, los rivales también.</p>
        <div className={s.counters}><span>Seguidores<b>{compact(feed.followers)}</b></span><span>Publicaciones<b>{feed.posts.length}</b></span></div>
        <button type="button" className={s.close} onClick={onClose}><X size={16} aria-hidden="true" />Guardar el móvil</button>
      </div>
      <div className={s.phone}>
        <div className={s.statusBar}><span>9:14</span><span>81 %</span></div>
        <div className={s.appBar}>
          <p className={s.logo}>Rebu<span>fo</span></p>
          <span className={s.bell}><Bell size={20} aria-hidden="true" /></span>
          <button type="button" className={s.like} onClick={onClose} aria-label="Cerrar el móvil" data-close><X size={20} aria-hidden="true" /></button>
        </div>
        <div className={s.tabs} role="tablist" aria-label="Rebufo">
          {TABS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>)}
        </div>
        <ul className={s.feed}>
          {posts.length === 0 && <li className={s.empty}>Nada por aquí todavía.</li>}
          {posts.map(post => (
            <li key={post.id} className={s.post} data-post={post.id}>
              <span className={s.avatar} data-author={post.author} aria-hidden="true">{initials(post.name)}</span>
              <span className={s.who}><b>{post.name}</b> {post.verified && <i><BadgeCheck size={14} aria-label="verificada" /></i>} @{post.handle}</span>
              <p className={s.text}>{post.text}</p>
              {post.poll && (
                <ul className={s.poll} aria-label="Encuesta">
                  {post.poll.map(option => <li key={option.label} style={{ ['--p' as string]: `${option.pct}%` }}><span>{option.label}</span><b>{option.pct} %</b></li>)}
                </ul>
              )}
              <span className={s.actions}>
                <button type="button" className={s.like} aria-pressed={Boolean(post.liked)} onClick={() => onLike(post.id)} data-like>
                  <Heart size={14} fill={post.liked ? 'currentColor' : 'none'} aria-hidden="true" />{compact(post.likes)}
                </button>
                <span><Repeat2 size={14} aria-hidden="true" /> {compact(post.reposts)}</span>
                <span><MessageCircle size={14} aria-hidden="true" /> {compact(post.comments)}</span>
              </span>
              {post.replies.length > 0 && (
                <ul className={s.replies}>{post.replies.map((reply, i) => <li key={i}><b>@{reply.handle}</b> {reply.text}</li>)}</ul>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
