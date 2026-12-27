/** [PF10, Móvil P0] Progreso al abrir el juego: los archivos de App (precargas de Vite) que ya han llegado. */
import { useEffect, useState } from 'react';
import { SLOW_LOADING_MS, type LoadItem } from './loadingProgress';

type BootFile = { url: string; cached: boolean };

/** Una parte por archivo; el texto, en la última. */
export function bootItems(want: string[], got: BootFile[]): LoadItem[] {
  const n = want.filter(url => got.some(f => f.url === url)).length;
  return want.map((id, i) => ({ id, label: i < want.length - 1 ? '' : `${n} de ${want.length} partes`, done: i < n }));
}

export const bootPhase = (got: BootFile[]) => (got.every(f => f.cached) ? 'Abriendo el juego' : 'Bajando el juego');

const links = () => (typeof document === 'undefined' ? [] : [...document.querySelectorAll<HTMLLinkElement>('link[href*="/assets/"]')].map(l => l.href));
const cover = links();

export function useBootProgress(active = true) {
  const [got, setGot] = useState<BootFile[]>([]);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setSlow(true), SLOW_LOADING_MS);
    if (typeof PerformanceObserver === 'undefined') return () => clearTimeout(timer);
    const observer = new PerformanceObserver(list => {
      const files = (list.getEntries() as PerformanceResourceTiming[]).map(e => ({ url: e.name, cached: !e.transferSize }));
      setGot(prev => [...prev, ...files]);
    });
    observer.observe({ type: 'resource', buffered: true });
    return () => { clearTimeout(timer); observer.disconnect(); };
  }, [active]);
  const want = links().filter(url => !cover.includes(url));
  return { items: bootItems(want, got), phase: bootPhase(got.filter(f => want.includes(f.url))), slow };
}
