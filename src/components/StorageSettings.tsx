import { useEffect, useState } from 'react';
import { browserInstallHint, ensurePersistent, storageStatus, type PersistState } from '../offline/persist';
import s from './Screens.module.css';

export interface StorageStatusView { state: PersistState; usageBytes: number; quotaBytes: number }

const MB = 1024 * 1024;
const size = (bytes: number) => (bytes >= 1024 * MB
  ? `${(bytes / (1024 * MB)).toLocaleString('es-ES', { maximumFractionDigits: 1 })} GB`
  : `${Math.round(bytes / MB).toLocaleString('es-ES')} MB`);

/** Cuánto ocupan, sin enseñar nunca «0 MB»: hay navegadores que no lo dicen (dan 0) aunque el juego esté descargado. */
const usageText = (bytes: number, quota: number) => (bytes <= 0
  ? `Este navegador no dice cuánto ocupan el juego, los modelos de la radio y las partidas. Hay ${size(quota)} disponibles.`
  : `Ocupan ${bytes < 0.5 * MB ? 'menos de 1 MB' : size(bytes)} de ${size(quota)} disponibles (juego, modelos de la radio y partidas).`);

const STATE_TEXT: Record<PersistState, string> = {
  persistente: 'Protegidos: el navegador no los borra aunque le falte espacio.',
  normal: 'Sin proteger: el navegador puede borrarlos si le falta espacio.',
  'sin-soporte': 'Este navegador no deja protegerlos.',
};

/** [OF2] «Datos guardados» en Ajustes: si están protegidos, cuánto ocupan y el aviso de instalar en el iPhone. */
export function StorageSettings({ status, hint, onProtect, denied = false }: { status: StorageStatusView | null; hint: string | null; onProtect: () => void; /** El navegador ha dicho que no. */ denied?: boolean }) {
  return (
    <>
      <p data-storage-state={status?.state ?? 'comprobando'}>{status ? STATE_TEXT[status.state] : 'Comprobando…'}</p>
      {status && status.quotaBytes > 0 && <p className={s.dim}>{usageText(status.usageBytes, status.quotaBytes)}</p>}
      {status?.state === 'normal' && <button type="button" className={s.button} onClick={onProtect}>Proteger datos</button>}
      {denied && status?.state === 'normal' && <p className={s.dim} role="status" data-protect-denied>El navegador no ha dejado protegerlos. Suele aceptarlo si añades el juego a la pantalla de inicio o lo abres a menudo. Mientras tanto, exporta tu partida para tener una copia.</p>}
      {hint && <p className={s.dim} data-install-hint>{hint}</p>}
    </>
  );
}

/** La sección con los datos de este navegador. */
export function BrowserStorageSettings() {
  const [status, setStatus] = useState<StorageStatusView | null>(null);
  const [hint] = useState(() => browserInstallHint());
  const [denied, setDenied] = useState(false);
  // Se vuelve a mirar cada pocos segundos: lo que ocupan cambia mientras se descarga el juego o un modelo de la radio.
  useEffect(() => {
    const read = () => { void storageStatus().then(setStatus); };
    read();
    const timer = window.setInterval(read, 4000);
    return () => window.clearInterval(timer);
  }, []);
  const protect = () => { void ensurePersistent().then(state => { setDenied(state !== 'persistente'); return storageStatus(); }).then(setStatus); };
  return <StorageSettings status={status} hint={hint} onProtect={protect} denied={denied} />;
}
