// [AV1, 18/12/2026] El sonido de los motores va en su propio trozo de código (import dinámico) y se pide la primera vez
// que puede sonar: con el sonido apagado, o sin una interacción previa del jugador, ni se carga el módulo ni se crea el
// contexto de audio. Esto es lo único que va en el paquete principal.
import type { EngineFrame, EngineHost, EngineSound } from './EngineSound';

export interface EngineSoundLoader { frame(input: EngineFrame): void; dispose(): void; readonly loaded: boolean }

export function engineSoundLoader(audio: EngineHost, load: () => Promise<{ EngineSound: typeof EngineSound }> = () => import('./EngineSound')): EngineSoundLoader {
  let sound: EngineSound | null = null, asked = false, gone = false;
  return {
    frame(input) {
      if (sound) sound.frame(input);
      else if (!asked && audio.ready) {
        asked = true;
        load().then(mod => { if (!gone) sound = new mod.EngineSound(audio); }, () => { /* sin motores: el resto del audio sigue */ });
      }
    },
    dispose() { gone = true; sound?.dispose(); sound = null; },
    get loaded() { return sound !== null; },
  };
}
