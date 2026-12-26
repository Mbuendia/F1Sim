/**
 * [AV7] El sitio de las cortinillas: vive por encima de las pantallas del juego, así que una cortinilla puede tapar una y
 * destapar la siguiente. El turno y los tiempos los lleva state/curtainStage.ts; la pantalla se carga aparte.
 */
import React, { Component, Suspense, lazy, useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import styles from './CurtainHost.module.css';
import { createKeyGuard, curtainStage, loadCurtainScreen } from '../state/curtainStage';

const CurtainScreen = lazy(loadCurtainScreen);
/** Tras saltar con el ratón o el dedo, lo que se tapa la pantalla siguiente (ms): un doble toque salta solo una. */
const DOUBLE_TAP_MS = 350;

/** Si una cortinilla falla al pintarse, se quita sola y la partida sigue. */
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { console.error(error); curtainStage.skip(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export function CurtainHost() {
  const view = useSyncExternalStore(curtainStage.subscribe, curtainStage.current, curtainStage.current);
  const [shield, setShield] = useState(false);
  useEffect(() => {
    const keys = createKeyGuard(curtainStage);
    window.addEventListener('keydown', keys.down, true);
    window.addEventListener('keyup', keys.up, true);
    return () => { window.removeEventListener('keydown', keys.down, true); window.removeEventListener('keyup', keys.up, true); };
  }, []);
  useEffect(() => {
    if (!shield) return;
    const timer = setTimeout(() => setShield(false), DOUBLE_TAP_MS);
    return () => clearTimeout(timer);
  }, [shield]);
  const skip = useCallback(() => { setShield(true); curtainStage.skip(); }, []);
  if (!view) return shield ? <div className={styles.host} aria-hidden="true" /> : null;
  return (
    <div className={styles.host}>
      <Guard key={view.id}><Suspense fallback={null}><CurtainScreen card={view.card} still={view.still} leaving={view.leaving} onSkip={skip} /></Suspense></Guard>
    </div>
  );
}
