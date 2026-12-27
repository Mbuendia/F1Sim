import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FastForward, Menu, RotateCcw, X } from '../icons';
import styles from './RaceMenu.module.css';
import { LiveAiStatusBadge } from './AiStatusBadge';
import { RestartRaceDialog, type RestartRaceInfo } from './RestartRaceDialog';
import { ConfirmDialog } from './ConfirmDialog';
import { SIMULATE_TO_END } from '../utils/confirmText';

// [IA4] Los ajustes de la radio (y con ellos el código del modelo) se cargan al abrir el menú, no al arrancar el juego.
const RadioSettings = lazy(() => import('./RadioSettings'));

interface RaceMenuProps {
  safetyCarDeployed: boolean;
  /** [UX3] Pruebas de desarrollo: solo con el modo desarrollador (sin ellas, el menú no enseña la sección). */
  onToggleSafetyCarTest?: () => void;
  onRedFlagTest?: () => void;
  /** Solo para pruebas y maquetas: abrir el menú de inicio. */
  defaultOpen?: boolean;
  /** [R26] Variante D20: activada o no, y su interruptor. */
  luckVariantEnabled?: boolean;
  onToggleLuckVariant?: () => void;
  /** [R48] Guardar la partida (con la carrera en curso) en la ranura del nombre indicado. */
  onSaveGame?: (name: string) => void;
  saveName?: string;
  /** [T4.16] Sonido: nivel elegido (índice), sus nombres, cómo cambiarlo y la atribución de cada sonido. */
  audio?: { level: number; labels: string[]; onLevel: (level: number) => void; /** [MJ8, 19/11/2026] Ya no se enseñan en carrera: están en Ajustes. */ credits?: { id: string; label: string; text: string }[] };
  /** [IA4] Mostrar los ajustes de la radio (radio básica o con IA y la descarga del modelo). */
  radioSettings?: boolean;
  /** [PW1, 10/12/2026] «Reiniciar carrera», lo último del menú y con confirmación. Solo lo recibe quien puede reiniciar:
   *  el anfitrión o una carrera sin sala. Sin él, el menú no lo enseña. */
  onRestartRace?: () => void;
  /** [Móvil P2] «Simular hasta el final»: el estratega lleva tus coches y se ve el resultado. Solo en una carrera sin invitados. */
  onSimulateToEnd?: () => void;
  /** [PW1] Lo que dice la ventana de confirmación: la vuelta y, si se saben, el circuito, el tiempo y tus pilotos. */
  raceLap?: RestartRaceInfo;
  /** El menú (o su ventana de reiniciar) se ha abierto o cerrado: la carrera se para mientras tanto. */
  onOpenChange?: (open: boolean) => void;
}

// R32: menú secundario de carrera. Las herramientas de prueba (Safety Car y bandera roja) viven aquí, cerradas por
// defecto; abrir el menú no ejecuta nada y cada acción está etiquetada como prueba.
export const RaceMenu: React.FC<RaceMenuProps> = ({
  safetyCarDeployed,
  onToggleSafetyCarTest,
  onRedFlagTest,
  defaultOpen = false,
  luckVariantEnabled = true,
  onToggleLuckVariant,
  onSaveGame,
  saveName,
  audio,
  radioSettings = false,
  onRestartRace,
  onSimulateToEnd,
  raceLap,
  onOpenChange,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  // [PW1] Ventana de «Reiniciar carrera»: al cerrarla sin reiniciar, el foco vuelve al botón del menú.
  const [confirming, setConfirming] = useState(false);
  const [askingEnd, setAskingEnd] = useState(false);
  const covering = open || confirming || askingEnd;
  useEffect(() => { onOpenChange?.(covering); }, [covering, onOpenChange]);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cancelRestart = useCallback(() => { setConfirming(false); triggerRef.current?.focus(); }, []);
  const [name, setName] = useState(saveName || 'Mi partida');
  useEffect(() => { if (saveName) setName(saveName); }, [saveName]);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const run = (action: () => void) => () => {
    action();
    setOpen(false);
  };

  return (
    <div ref={rootRef} className={styles.root}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-haspopup="menu"
        aria-label="Menú de carrera"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
      >
        <Menu size={16} aria-hidden="true" />
        <span className={styles.label} data-icon-name>Menú</span>
      </button>
      {/* [MJ8, 19/11/2026] En el móvil el menú es una hoja que sale desde abajo; tocar fuera (el velo) o la × la cierra. */}
      {open && <div className={styles.backdrop} aria-hidden="true" onClick={() => setOpen(false)} />}
      {open && (
        <div className={styles.menu} role="menu" aria-label="Menú de carrera" data-race-menu>
          <div className={styles.sheetHead}>
            <span className={styles.sheetTitle}>Menú de carrera</span>
            <button type="button" className={styles.close} aria-label="Cerrar el menú" onClick={() => setOpen(false)}><X size={18} aria-hidden="true" /></button>
          </div>
          {onSimulateToEnd && (
            <button type="button" role="menuitem" className={`${styles.item} ${styles.withIcon}`} data-simulate-end onClick={() => { setOpen(false); setAskingEnd(true); }}>
              <FastForward size={16} aria-hidden="true" />Simular hasta el final
            </button>
          )}
          {onSaveGame && (
            <>
              <div className={styles.section}>Partida</div>
              <form className={styles.saveForm} onSubmit={event => { event.preventDefault(); onSaveGame(name); setOpen(false); }}>
                <input className={styles.saveInput} value={name} maxLength={40} aria-label="Nombre de la partida" onChange={event => setName(event.target.value)} />
                <button type="submit" role="menuitem" className={styles.item}>Guardar partida</button>
              </form>
            </>
          )}
          {onToggleLuckVariant && (
            <>
              <div className={styles.section}>Variantes del juego</div>
              <button type="button" role="menuitemcheckbox" aria-checked={luckVariantEnabled} className={styles.item} onClick={run(onToggleLuckVariant)}>
                {luckVariantEnabled ? 'D20 de suerte: activado' : 'D20 de suerte: desactivado'}
              </button>
              <p className={styles.hint}>Con Safety Car o bandera roja se tira un dado: puede acortar tu próxima parada o dar información al muro. No cambia el coche.</p>
            </>
          )}
          {audio && (
            <>
              <div className={styles.section}>Sonido</div>
              <div className={styles.audioLevels} role="group" aria-label="Volumen del sonido">
                {audio.labels.map((label, level) => (
                  <button key={label} type="button" role="menuitemradio" aria-checked={audio.level === level} className={styles.item} onClick={() => audio.onLevel(level)}>{label}</button>
                ))}
              </div>
            </>
          )}
          {/* [UX2] En carrera, la radio solo enseña el estado y se enciende o apaga: las descargas van en Ajustes. */}
          {/* [UX8] Antes de los ajustes de la radio, su estado: con la IA o con la básica, modelo, voz y micro. */}
          {radioSettings && <LiveAiStatusBadge className={styles.aiStatus} />}
          {radioSettings && <Suspense fallback={null}><RadioSettings place="carrera" /></Suspense>}
          {onToggleSafetyCarTest && onRedFlagTest && (
            <>
              <div className={styles.section}>Herramientas de desarrollo</div>
              <button type="button" role="menuitem" className={`${styles.item} ${styles.itemSc}`} onClick={run(onToggleSafetyCarTest)}>
                {safetyCarDeployed ? 'Prueba: retirar Safety Car' : 'Prueba: desplegar Safety Car'}
              </button>
              <button type="button" role="menuitem" className={`${styles.item} ${styles.itemRed}`} onClick={run(onRedFlagTest)}>
                Prueba: forzar bandera roja
              </button>
            </>
          )}
          {/* [PW1, 10/12/2026] Lo último y en rojo, separado del resto; antes de reiniciar pide confirmarlo. */}
          {onRestartRace && (
            <button type="button" role="menuitem" data-danger className={`${styles.item} ${styles.danger}`}
              onClick={() => { setOpen(false); setConfirming(true); }}>
              <RotateCcw size={16} aria-hidden="true" />Reiniciar carrera
            </button>
          )}
        </div>
      )}
      {askingEnd && onSimulateToEnd && createPortal(
        <ConfirmDialog {...SIMULATE_TO_END} onCancel={() => { setAskingEnd(false); triggerRef.current?.focus(); }} onConfirm={() => { setAskingEnd(false); onSimulateToEnd(); }} />,
        document.body,
      )}
      {confirming && onRestartRace && createPortal(
        <RestartRaceDialog lap={raceLap?.lap ?? 0} totalLaps={raceLap?.total ?? 0} circuit={raceLap?.circuit} elapsed={raceLap?.elapsed}
          drivers={raceLap?.drivers} onCancel={cancelRestart} onConfirm={() => { setConfirming(false); onRestartRace(); }} />,
        document.body,
      )}
    </div>
  );
};
