/** [AV9] El hilo que calcula las texturas de las superficies: recibe el tamaño y devuelve los puntos, sin copiarlos. */
import { finish } from '../../utils/breath';
import { bakeSteps, type Layer } from './surfaceRecipes';

self.onmessage = (event: MessageEvent<{ side: number; only?: readonly Layer[] }>) => {
  const data = finish(bakeSteps(event.data.side, event.data.only));
  (self as unknown as { postMessage(message: unknown, transfer: Transferable[]): void }).postMessage(data, [data.buffer]);
};
