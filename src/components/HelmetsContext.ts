// [PW7, 11/12/2026] Los cascos que has cambiado, por piloto: App los pone aquí y cada casco del juego busca el suyo
// (los demás llevan el de por defecto). Va aparte para que la app no cargue el dibujo del casco.
import { createContext } from 'react';
import type { HelmetConfig } from '../data/helmets';

export const HelmetsContext = createContext<Record<string, HelmetConfig> | undefined>(undefined);
