import React, { useCallback, useEffect, useRef, useState } from 'react';
import styles from './PodiumModal.module.css';
import { CarState } from '../types/f1';
import { Trophy, RotateCcw, Home, Sparkles } from '../icons';
import { animate, stagger } from 'animejs';
import { FlagIcon } from './FlagIcon';
import { F1CarSilhouette } from './F1CarSilhouette';
import { ResultsTable } from './ResultsTable';
import { DriverProgressPanel } from './DriverProgressPanel';
import type { DriverProgressEntry } from './DriverProgressPanel';
import type { FocusId } from '../simulation/DriverDevelopment';
import type { RaceResult } from '../simulation/RaceResult';
import { supportsWebGL } from './CarShowcase';
import { browserSettingsStorage, readRaceView, type RaceView } from '../settings/graphics';
import type { Podium3DProps } from './Podium3D';
import { podiumGap } from '../simulation/Podium';

/** [AV4] El podio en 3D sale con la vista 3D elegida en Ajustes y WebGL; si no, el podio de hoy. */
export function podiumView(view: RaceView, webgl: boolean): RaceView {
  return view === '3d' && webgl ? '3d' : '2d';
}

interface PodiumModalProps {
  podiumCars: CarState[];
  /** [R21] Clasificación completa y confirmación del resultado. */
  result?: RaceResult;
  onConfirmResult?: () => void;
  /** [R45] Mejora de los pilotos del jugador y cambio de enfoque. */
  progress?: DriverProgressEntry[];
  onFocusChange?: (driverId: string, focus: FocusId) => void;
  onRestart: () => void;
  onGoHome: () => void;
  /** [R52] Texto del botón de salida (tras un sprint, lo que falta del fin de semana). */
  homeLabel?: string;
  /** [AV4] El Gran Premio, el circuito y el año (el cartel del fondo del podio 3D). */
  gpName?: string;
  circuitName?: string;
  year?: number;
  /** [AV4] Podio 3D o el de hoy; sin decirlo, lo decide la ventana (podiumView). */
  view?: RaceView;
}

export const PodiumModal: React.FC<PodiumModalProps> = ({ podiumCars, result, onConfirmResult, progress, onFocusChange, onRestart, onGoHome, homeLabel = 'VOLVER A LA PANTALLA PRINCIPAL', gpName, circuitName, year, view }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const confettiCanvasRef = useRef<HTMLCanvasElement>(null);
  // [AV4] La parte 3D va en su propio trozo: se baja al abrir la ventana; si falla (o la escena no abre), el podio de hoy.
  const [mode, setMode] = useState<RaceView>(() => view ?? podiumView(readRaceView(browserSettingsStorage()), supportsWebGL()));
  const [Scene3D, setScene3D] = useState<React.ComponentType<Podium3DProps> | null>(null);
  const fail = useCallback(() => setMode('2d'), []);
  useEffect(() => {
    if (mode !== '3d') return;
    let gone = false;
    import('./Podium3D').then(m => { if (!gone) setScene3D(() => m.default); }, () => { if (!gone) setMode('2d'); });
    return () => { gone = true; };
  }, [mode]);

  useEffect(() => {
    if (!podiumCars || podiumCars.length < 3) return;

    if (containerRef.current) {
      animate(containerRef.current, {
        scale: [0.85, 1],
        opacity: [0, 1],
        ease: 'outElastic(1, .7)',
        duration: 900
      });
    }

    if (mode === '3d') return;
    // [R38] Se animan los elementos ya montados del propio modal (sin avisos «No target found»).
    const steps = containerRef.current?.querySelectorAll(`.${styles.podiumStep}`);
    const trophies = containerRef.current?.querySelectorAll(`.${styles.trophyIcon}`);
    if (steps && steps.length) animate(steps, {
      translateY: [160, 0],
      opacity: [0, 1],
      delay: stagger(180, { start: 250 }),
      ease: 'outCubic',
      duration: 800
    });

    if (trophies && trophies.length) animate(trophies, {
      translateY: [-6, 6],
      rotate: [-3, 3],
      alternate: true,
      loop: true,
      ease: 'inOutQuad',
      duration: 1800,
      delay: stagger(200)
    });

    const canvas = confettiCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#ffd700', '#e10600', '#38bdf8', '#22c55e', '#ffffff', '#c084fc', '#f97316'];
    const particles = Array.from({ length: 90 }).map(() => ({
      x: Math.random() * canvas.width,
      y: -30 - Math.random() * 200,
      size: 6 + Math.random() * 8,
      color: colors[Math.floor(Math.random() * colors.length)],
      rotation: Math.random() * 360,
      speedY: 2 + Math.random() * 4,
      speedX: -1.5 + Math.random() * 3,
      rotSpeed: -5 + Math.random() * 10
    }));

    let animationFrameId: number;

    const renderConfetti = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      particles.forEach((p) => {
        p.y += p.speedY;
        p.x += p.speedX;
        p.rotation += p.rotSpeed;

        if (p.y > canvas.height + 20) {
          p.y = -20;
          p.x = Math.random() * canvas.width;
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rotation * Math.PI) / 180);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx.restore();
      });

      animationFrameId = requestAnimationFrame(renderConfetti);
    };

    renderConfetti();

    return () => cancelAnimationFrame(animationFrameId);
  }, [podiumCars, mode]);

  if (!podiumCars || podiumCars.length < 3) return null;

  const [p1, p2, p3] = podiumCars;

  return (
    <div className={styles.overlay}>
      {mode === '2d' && <canvas ref={confettiCanvasRef} className={styles.confettiCanvas} />}

      <div ref={containerRef} className={styles.podiumContainer}>
        <div className={styles.header}>
          <div className={styles.f1Logo}>F-UNO</div>
          <h1 className={styles.title}><Trophy size={26} aria-hidden="true" /> {gpName ? gpName.toUpperCase() : 'GRAN PREMIO DE F-UNO'} <Trophy size={26} aria-hidden="true" /></h1>
          <p className={styles.subtitle}>CEREMONIA OFICIAL DEL PODIO</p>
        </div>

        {mode === '3d' ? (Scene3D
          ? <Scene3D cars={podiumCars} result={result} gpName={gpName} circuitName={circuitName} year={year} onFail={fail} />
          : <div className={styles.scene3dWaiting} aria-label="Preparando el podio en 3D" />
        ) : <div className={styles.podiumStage}>
          {/* ── 2º LUGAR (PLATA) ── */}
          <div className={`${styles.podiumStep} ${styles.stepP2}`}>
            <div className={styles.driverCard} style={{ borderTopColor: p2.team.color }}>
              <div className={styles.trophyIcon}><Trophy size={32} color="#cbd5e1" /></div>
              <F1CarSilhouette teamColor={p2.team.color} width={96} label={`Monoplaza de ${p2.team.name}`} />
              
              <div 
                className={styles.teamBadge} 
                style={{ 
                  backgroundColor: `${p2.team.color}22`, 
                  borderColor: p2.team.color 
                }}
              >
                <span className={styles.teamColorDot} style={{ backgroundColor: p2.team.color }} />
                <span className={styles.teamBadgeText} style={{ color: '#ffffff' }}>
                  {p2.team.name}
                </span>
              </div>

              <div className={styles.driverFlag}>
                <FlagIcon country={p2.driver.country} emoji={p2.driver.countryFlag} size={24} />
              </div>
              <div className={styles.driverName}>{p2.driver.firstName} {p2.driver.lastName}</div>
              <div className={styles.gapText}>{podiumGap(p2, result)}</div>
            </div>
            <div className={styles.pedestal} style={{ height: '140px' }}>
              <span className={styles.pedestalNumber}>2</span>
            </div>
          </div>

          {/* ── 1º LUGAR (ORO - GANADOR) ── */}
          <div className={`${styles.podiumStep} ${styles.stepP1}`}>
            <div className={styles.winnerCrown}><Sparkles size={20} color="#ffd700" /> GANADOR DEL GP <Sparkles size={20} color="#ffd700" /></div>
            <div className={`${styles.driverCard} ${styles.winnerCard}`} style={{ borderTopColor: p1.team.color }}>
              <div className={styles.trophyIcon}><Trophy size={44} color="#ffd700" /></div>
              <F1CarSilhouette teamColor={p1.team.color} width={120} label={`Monoplaza de ${p1.team.name}`} />
              
              <div 
                className={styles.teamBadge} 
                style={{ 
                  backgroundColor: `${p1.team.color}26`, 
                  borderColor: p1.team.color 
                }}
              >
                <span className={styles.teamColorDot} style={{ backgroundColor: p1.team.color }} />
                <span className={styles.teamBadgeText} style={{ color: '#ffd700' }}>
                  {p1.team.name}
                </span>
              </div>

              <div className={styles.driverFlag}>
                <FlagIcon country={p1.driver.country} emoji={p1.driver.countryFlag} size={28} />
              </div>
              <div className={styles.winnerName}>{p1.driver.firstName} {p1.driver.lastName}</div>
              <div className={styles.winnerTag}>1º POSICIÓN</div>
            </div>
            <div className={styles.pedestal} style={{ height: '190px', background: 'linear-gradient(180deg, #ffd700 0%, #b8860b 100%)' }}>
              <span className={styles.pedestalNumber} style={{ color: '#000000' }}>1</span>
            </div>
          </div>

          {/* ── 3º LUGAR (BRONCE) ── */}
          <div className={`${styles.podiumStep} ${styles.stepP3}`}>
            <div className={styles.driverCard} style={{ borderTopColor: p3.team.color }}>
              <div className={styles.trophyIcon}><Trophy size={30} color="#cd7f32" /></div>
              <F1CarSilhouette teamColor={p3.team.color} width={96} label={`Monoplaza de ${p3.team.name}`} />
              
              <div 
                className={styles.teamBadge} 
                style={{ 
                  backgroundColor: `${p3.team.color}22`, 
                  borderColor: p3.team.color 
                }}
              >
                <span className={styles.teamColorDot} style={{ backgroundColor: p3.team.color }} />
                <span className={styles.teamBadgeText} style={{ color: '#ffffff' }}>
                  {p3.team.name}
                </span>
              </div>

              <div className={styles.driverFlag}>
                <FlagIcon country={p3.driver.country} emoji={p3.driver.countryFlag} size={24} />
              </div>
              <div className={styles.driverName}>{p3.driver.firstName} {p3.driver.lastName}</div>
              <div className={styles.gapText}>{podiumGap(p3, result)}</div>
            </div>
            <div className={styles.pedestal} style={{ height: '110px' }}>
              <span className={styles.pedestalNumber}>3</span>
            </div>
          </div>
        </div>}

        {progress && progress.length > 0 && <DriverProgressPanel entries={progress} onFocusChange={onFocusChange} />}

        {result && <ResultsTable result={result} onConfirm={onConfirmResult} />}

        <div style={{ display: 'flex', gap: '14px' }}>
          <button className={styles.restartBtn} onClick={onRestart}>
            <RotateCcw size={18} />
            <span>REPETIR CARRERA</span>
          </button>
          <button 
            className={styles.restartBtn} 
            style={{ background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)', border: '1px solid rgba(255,255,255,0.2)' }}
            onClick={onGoHome}
          >
            <Home size={18} />
            <span>{homeLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
