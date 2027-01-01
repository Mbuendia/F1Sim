import { useMemo, useRef, useState, type ComponentProps, type ComponentType, type CSSProperties, type KeyboardEvent } from 'react';
import { AlertTriangle, ArrowLeft, Battery, Code2, ExternalLink, Flag, Gamepad2, HardDrive, Layers, Monitor, Radio, Sparkles, Volume2 } from '../icons';
import { createDevTapCounter, DEV_TOOLS, isDevMode, setDevMode } from '../dev/devMode';
import { AUDIO_LEVEL_LABEL, AUDIO_STORAGE_KEY, parseAudioLevel } from '../audio/AudioEngine';
import { ambienceCredits } from '../audio/ambienceClips';
import { MUSIC_LEVEL_LABEL, MUSIC_STORAGE_KEY, parseMusicLevel } from '../audio/music';
import { musicCredits } from '../audio/musicTracks';
import { browserSettingsStorage, readRaceView, writeRaceView, type RaceView } from '../settings/graphics';
import { QUALITY_LABELS, browserDevice, readQuality, recommendedQuality, writeQuality, type QualitySetting } from '../settings/quality';
import { readPresentationOn, writePresentationOn } from '../settings/presentation';
import { readPreRaceOn, writePreRaceOn } from '../settings/preRace';
import { readAccidentLevel, writeAccidentLevel } from '../settings/accidents';
import { readCrashShotsOn, writeCrashShotsOn } from '../settings/crashShots';
import { readCurtainsOn, writeCurtainsOn } from '../settings/curtains';
import { defaultClouds, effectiveClouds, readClouds, writeClouds, type CloudLevel, type CloudSetting } from '../settings/clouds';
import { AccidentSelector } from './AccidentSelector';
import RadioSettings, { type RadioSettingsProps } from './RadioSettings';
import { LiveAiStatusBadge } from './AiStatusBadge';
import { BrowserStorageSettings } from './StorageSettings';
import { Segmented } from './ui/Segmented';
import s from './Screens.module.css';

interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem?(key: string): void }

/** Sonido de la aplicación: el nivel elegido, sus nombres, cómo cambiarlo y los créditos (lo pasa App). */
export interface SettingsAudio {
  level: number; labels: string[]; onLevel: (level: number) => void; credits: { id: string; label: string; text: string }[];
  /** [AV3] Nivel de la música (índice de MUSIC_LEVELS) y cómo cambiarlo. */
  musicLevel?: number; onMusicLevel?: (level: number) => void;
}

const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__ ? __APP_VERSION__ : 'desarrollo';
const toolHref = (query: string) => `${import.meta.env.BASE_URL ?? '/'}${query}`;

const SHORTCUTS: [string, string][] = [
  ['Espacio', 'Pausa y reanuda'],
  ['1 a 4', 'Velocidad: ×1, ×2, ×4 y ×8'],
  ['C', 'Cambia de cámara'],
  ['Esc', 'Deja de seguir al coche elegido'],
  ['R', 'Abre la radio con el piloto que se ve'],
  ['T (mantener)', 'Habla por el micro'],
];

/** [Móvil P2] Un selector con su título a la vista (el mismo que oye el lector de pantalla). */
function Setting<T extends string>(props: ComponentProps<typeof Segmented<T>>) {
  return <div className={s.setting}><span className={s.cloudLabel} aria-hidden="true" data-group-title>{props.label}</span><Segmented {...props} /></div>;
}

/** [NB1] Opciones del ajuste «Nubes»: su color (en Screens.module.css), su icono y su texto. */
const CLOUD_OPTIONS: { value: CloudLevel; label: string; Icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean | 'true' }>; text: string }[] = [
  { value: 'altas', label: 'Altas', Icon: Sparkles, text: 'Nubes en 3D con todo el detalle y su sombra en el suelo. Para ordenador.' },
  { value: 'bajas', label: 'Bajas', Icon: Layers, text: 'Nubes en 3D más ligeras, sin sombras en el suelo. Para móvil.' },
  { value: 'sencillas', label: 'Sencillas', Icon: Battery, text: 'El cielo de antes, sin nubes en 3D: lo que menos gasta.' },
];

/** [NB1] Selector «Nubes»: tres opciones a la vista, la píldora se desliza a la elegida; se maneja con las flechas. */
function CloudSelector({ value, onChange }: { value: CloudLevel; onChange: (level: CloudLevel) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.max(0, CLOUD_OPTIONS.findIndex(o => o.value === value));
  const key = (e: KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + CLOUD_OPTIONS.length) % CLOUD_OPTIONS.length;
    onChange(CLOUD_OPTIONS[n].value);
    refs.current[n]?.focus();
  };
  return (
    <div className={s.cloudBox}>
      <span className={s.cloudLabel}>Nubes</span>
      <div className={s.cloudPick} role="radiogroup" aria-label="Nubes" data-v={value} style={{ '--i': index } as CSSProperties}>
        <span className={s.cloudPill} aria-hidden="true" />
        {CLOUD_OPTIONS.map((o, i) => (
          <button key={o.value} data-cloud-option={o.value} ref={el => { refs.current[i] = el; }} type="button" role="radio" aria-checked={value === o.value}
            tabIndex={value === o.value ? 0 : -1} className={s.cloudOption} onClick={() => onChange(o.value)} onKeyDown={e => key(e, i)}>
            <o.Icon size={16} aria-hidden="true" />{o.label}
          </button>
        ))}
      </div>
      <p className={s.cloudText} aria-live="polite" data-cloud-text>{CLOUD_OPTIONS[index].text}</p>
    </div>
  );
}

/**
 * [UX2] Ajustes desde la pantalla de juego, fuera de la carrera. [Móvil P2, 27/12/2026] Primero lo que más se toca: sonido,
 * gráficos, lo que sale antes y después de correr, controles y datos; al final, la radio con IA (con las descargas de los
 * modelos: aquí se hacen, antes de correr). Se carga con import().
 */
export default function SettingsScreen({ onBack, audio, radioProps, storage = browserSettingsStorage() }: {
  onBack: () => void;
  audio?: SettingsAudio;
  /** Para tests y revisión: tiendas y dispositivo simulados de la radio. */
  radioProps?: RadioSettingsProps;
  storage?: StorageLike | null;
}) {
  const [view, setView] = useState<RaceView>(() => readRaceView(storage));
  // Sin App (tests, revisión) el volumen se guarda aquí mismo.
  const [ownLevel, setOwnLevel] = useState(() => { try { return parseAudioLevel(storage?.getItem(AUDIO_STORAGE_KEY) ?? null); } catch { return 0; } });
  const level = audio?.level ?? ownLevel;
  const labels = audio?.labels ?? AUDIO_LEVEL_LABEL;
  const chooseLevel = (next: number) => {
    if (audio) audio.onLevel(next);
    else { setOwnLevel(next); try { storage?.setItem(AUDIO_STORAGE_KEY, String(next)); } catch { /* sin almacenamiento */ } }
  };
  // [AV3] La música tiene su propio volumen (Baja por defecto); suena solo con el sonido encendido.
  const [ownMusic, setOwnMusic] = useState(() => { try { return parseMusicLevel(storage?.getItem(MUSIC_STORAGE_KEY) ?? null); } catch { return 1; } });
  const musicLevel = audio?.musicLevel ?? ownMusic;
  const chooseMusic = (next: number) => {
    if (audio?.onMusicLevel) audio.onMusicLevel(next);
    else { setOwnMusic(next); try { storage?.setItem(MUSIC_STORAGE_KEY, String(next)); } catch { /* sin almacenamiento */ } }
  };
  const chooseView = (next: RaceView) => { setView(next); writeRaceView(storage, next); };
  // [PF4] Calidad gráfica: automática (la del dispositivo, y baja sola si caen los fotogramas) o elegida a mano.
  const [quality, setQuality] = useState<QualitySetting>(() => readQuality(storage));
  const chooseQuality = (next: QualitySetting) => { setQuality(next); writeQuality(storage, next); };
  // [NB1] Nubes: sin elegir, las del dispositivo (que bajan solas si la carrera va a tirones); elegidas, se respetan.
  const [clouds, setClouds] = useState<CloudSetting>(() => readClouds(storage));
  const chooseClouds = (next: CloudLevel) => { setClouds(next); writeClouds(storage, next); };
  const deviceClouds = useMemo(() => defaultClouds(browserDevice()), []);
  // [GP2] Presentación del circuito al entrar en cada Gran Premio.
  const [presentationOn, setPresentationOn] = useState(() => readPresentationOn(storage));
  const choosePresentation = (on: boolean) => { setPresentationOn(on); writePresentationOn(storage, on); };
  // [GP5] La previa en la parrilla antes de cada salida.
  const [preRaceOn, setPreRaceOn] = useState(() => readPreRaceOn(storage));
  const choosePreRace = (on: boolean) => { setPreRaceOn(on); writePreRaceOn(storage, on); };
  // [AV7] Las cortinillas: la entrada al Gran Premio, el ganador y el campeón.
  const [curtainsOn, setCurtainsOn] = useState(() => readCurtainsOn(storage));
  const chooseCurtains = (on: boolean) => { setCurtainsOn(on); writeCurtainsOn(storage, on); };
  const [accidents, setAccidents] = useState(() => readAccidentLevel(storage));
  const chooseAccidents = (level: typeof accidents) => { setAccidents(level); writeAccidentLevel(storage, level); };
  const [crashShotsOn, setCrashShotsOn] = useState(() => readCrashShotsOn(storage));
  const chooseCrashShots = (on: boolean) => { setCrashShotsOn(on); writeCrashShotsOn(storage, on); };
  const recommended = useMemo(() => QUALITY_LABELS[recommendedQuality(browserDevice())].toLowerCase(), []);
  // [UX3] Modo desarrollador: siete toques seguidos en la versión lo encienden; se apaga desde su sección.
  const [devOn, setDevOn] = useState(() => isDevMode(storage));
  const [tapNote, setTapNote] = useState<string | null>(null);
  const taps = useMemo(() => createDevTapCounter({ storage }), [storage]);
  const tapVersion = () => {
    if (devOn) { setTapNote('El modo desarrollador ya está encendido.'); return; }
    if (taps.tap()) { setDevOn(true); setTapNote('Modo desarrollador encendido.'); return; }
    const left = taps.remaining();
    setTapNote(left <= 3 ? `A ${left} ${left === 1 ? 'toque' : 'toques'} del modo desarrollador.` : `Tienes la versión ${APP_VERSION} del juego.`);
  };
  const turnOff = () => { setDevMode(storage, false); setDevOn(false); setTapNote('Modo desarrollador apagado.'); };

  return (
    <div className={s.screen}>
      <header className={s.head}>
        <button type="button" className={s.button} onClick={onBack} aria-label="Volver"><ArrowLeft size={18} aria-hidden="true" />Volver</button>
        <h1>Ajustes</h1>
      </header>
      <main className={s.body}>
        <div className={s.settings}>
          <section className={s.settingsSection} aria-labelledby="ajustes-sonido">
            <h2 id="ajustes-sonido"><Volume2 size={20} aria-hidden="true" />Sonido</h2>
            <Setting wrap label="Volumen del sonido" name="ajustes-volumen" value={String(level)} onChange={value => chooseLevel(Number(value))}
              options={labels.map((label, i) => ({ value: String(i), label }))} />
            <Setting wrap label="Volumen de la música" name="ajustes-musica" disabled={level === 0} value={String(musicLevel)} onChange={value => chooseMusic(Number(value))}
              options={MUSIC_LEVEL_LABEL.map((label, i) => ({ value: String(i), label }))} />
            <p className={s.dim}>{level === 0 ? 'Enciende el sonido para oír la música: con el sonido apagado no suena nada.' : 'La música suena en los menús, la previa, el podio y el final de temporada; en carrera, solo el sonido.'}</p>
            {audio && audio.credits.length > 0 && (
              <details className={s.settingsCredits}>
                <summary>Créditos de los sonidos</summary>
                <ul>{audio.credits.map(credit => <li key={credit.id}><b>{credit.label}:</b> {credit.text}</li>)}
                  {/* [AV2] Las grabaciones del público, la lluvia y las pistolas, con su autor, licencia y origen. */}
                  {ambienceCredits().map(credit => <li key={`ambiente-${credit.id}`}><b>{credit.label}:</b> {credit.text}</li>)}
                  {/* [AV3] La música, hecha con ACE-Step 1.5 (MIT), con su indicación y su semilla. */}
                  {musicCredits().map(credit => <li key={`musica-${credit.id}`}><b>{credit.label}:</b> {credit.text}</li>)}</ul>
              </details>
            )}
          </section>

          <section className={s.settingsSection} aria-labelledby="ajustes-graficos">
            <h2 id="ajustes-graficos"><Monitor size={20} aria-hidden="true" />Gráficos</h2>
            <Setting label="Vista de la carrera" name="ajustes-vista" value={view} onChange={chooseView}
              options={[{ value: '3d', label: 'Vista 3D' }, { value: '2d', label: 'Vista 2D (más ligera)' }]} />
            <p className={s.dim}>La vista 2D desde arriba gasta menos batería; se aplica en la próxima carrera.</p>
            <Setting wrap label="Calidad" name="ajustes-calidad" value={quality} onChange={value => chooseQuality(value as QualitySetting)}
              options={(['auto', 'alto', 'medio', 'bajo'] as const).map(v => ({ value: v, label: QUALITY_LABELS[v] }))} />
            <p className={s.dim}>En automática, este dispositivo usa calidad {recommended}, y baja sola si la carrera va a tirones. Se aplica en la próxima carrera.</p>
            <CloudSelector value={effectiveClouds(clouds, browserDevice())} onChange={chooseClouds} />
            <p className={s.dim}>{clouds === 'auto'
              ? `Sin elegir, este dispositivo usa nubes ${deviceClouds}, y pasan solas a «sencillas» si la carrera va a tirones. Se aplica en la próxima carrera.`
              : 'Elegidas a mano: no cambian solas. Se aplica en la próxima carrera.'}</p>
          </section>

          {/* [Móvil P2] Lo que sale antes y después de correr, junto y con su título. */}
          <section className={s.settingsSection} aria-labelledby="ajustes-presentaciones">
            <h2 id="ajustes-presentaciones"><Flag size={20} aria-hidden="true" />Antes y después de la carrera</h2>
            <Setting wrap label="Presentación del circuito" name="ajustes-presentacion" value={presentationOn ? 'si' : 'no'} onChange={value => choosePresentation(value === 'si')}
              options={[{ value: 'si', label: 'Al entrar en cada Gran Premio' }, { value: 'no', label: 'No volver a verla' }]} />
            <p className={s.dim}>Sale sola la primera vez que entras al fin de semana de cada Gran Premio; desde el fin de semana se puede ver siempre.</p>
            <Setting wrap label="Previa de la carrera" name="ajustes-previa" value={preRaceOn ? 'si' : 'no'} onChange={value => choosePreRace(value === 'si')}
              options={[{ value: 'si', label: 'Antes de cada salida' }, { value: 'no', label: 'No volver a verla' }]} />
            <p className={s.dim}>La parrilla y la cuenta atrás antes del semáforo: unos 30 s, 15 s en la sprint, y siempre se puede saltar. No sale en el multijugador.</p>
            <Setting wrap label="Cortinillas" name="ajustes-cortinillas" value={curtainsOn ? 'si' : 'no'} onChange={value => chooseCurtains(value === 'si')}
              options={[{ value: 'si', label: 'Sí' }, { value: 'no', label: 'No' }]} />
            <p className={s.dim}>La entrada al Gran Premio, el ganador y el campeón: de 5 a 8 s, y siempre se pueden saltar. No salen en la sprint ni en el multijugador.</p>
          </section>

          <section className={s.settingsSection} aria-labelledby="ajustes-incidentes">
            <h2 id="ajustes-incidentes"><AlertTriangle size={20} aria-hidden="true" />Accidentes y repeticiones</h2>
            <AccidentSelector value={accidents} onChange={chooseAccidents} />
            <Setting wrap label="Repeticiones" name="ajustes-repeticiones" value={crashShotsOn ? 'si' : 'no'} onChange={value => chooseCrashShots(value === 'si')}
              options={[{ value: 'si', label: 'Sí' }, { value: 'no', label: 'No' }]} />
            <p className={s.dim}>Los accidentes, las salidas y las averías de los rivales, en una ventana abajo a la derecha, sin parar la carrera. Si le pasa a uno de tus coches, la carrera se pausa y lo ves en grande. Solo en la vista 3D.</p>
          </section>

          <section className={s.settingsSection} aria-labelledby="ajustes-controles">
            <h2 id="ajustes-controles"><Gamepad2 size={20} aria-hidden="true" />Controles</h2>
            <dl className={s.shortcuts}>
              {SHORTCUTS.map(([key, what]) => (<div key={key}><dt><kbd>{key}</kbd></dt><dd>{what}</dd></div>))}
            </dl>
            <p className={s.dim}>En el móvil, todo se maneja con el dedo: las teclas son para el escritorio.</p>
          </section>

          {/* [OF2] Si el navegador puede borrar el juego guardado, los modelos y las partidas. */}
          <section className={s.settingsSection} aria-labelledby="ajustes-datos">
            <h2 id="ajustes-datos"><HardDrive size={20} aria-hidden="true" />Datos guardados</h2>
            <BrowserStorageSettings />
          </section>

          <section className={`${s.settingsSection} ${s.settingsFeatured}`} aria-labelledby="ajustes-radio">
            <h2 id="ajustes-radio"><Radio size={20} aria-hidden="true" />Radio con IA</h2>
            <p className={s.dim}>Las descargas del modelo, la voz y el micro se hacen aquí, antes de correr. En carrera solo se enciende o se apaga.</p>
            {/* [MJ10, 20/11/2026] Para que no haya dudas en multijugador. */}
            <p className={s.dim} data-guest-note>Nada se descarga solo: cada modelo empieza al pulsar «Descargar». En una sala, la radio es del anfitrión; los invitados no la usan y no descargan nada.</p>
            <LiveAiStatusBadge />
            <RadioSettings {...radioProps} />
          </section>

          {devOn && (
            <section className={s.settingsSection} aria-labelledby="ajustes-desarrollo" data-dev-tools>
              <h2 id="ajustes-desarrollo"><Code2 size={20} aria-hidden="true" />Modo desarrollador</h2>
              <p className={s.dim}>Herramientas de revisión y de prueba. En carrera, el menú añade las pruebas de Safety Car y bandera roja, y en las salas se puede elegir el tiempo.</p>
              <ul className={s.devTools}>
                {DEV_TOOLS.map(tool => (
                  <li key={tool.id}><a href={toolHref(tool.query)} target="_blank" rel="noreferrer"><b>{tool.label}</b><span>{tool.description}</span><ExternalLink size={16} aria-hidden="true" /></a></li>
                ))}
              </ul>
              <button type="button" className={s.button} onClick={turnOff}>Apagar el modo desarrollador</button>
            </section>
          )}

          <footer className={s.settingsFoot}>
            <button type="button" className={s.versionButton} onClick={tapVersion} data-version>Versión {APP_VERSION}</button>
            {tapNote && <span className={s.dim} role="status">{tapNote}</span>}
          </footer>
        </div>
      </main>
    </div>
  );
}
