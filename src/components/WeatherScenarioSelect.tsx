import React from 'react';
import { Cloud, CloudDrizzle, CloudLightning, CloudRain, MapPin, Sun } from '../icons';
import { WEATHER_SCENARIOS } from '../data/weatherScenarios';
import { CIRCUIT_WEATHER } from '../dev/devMode';
import { Segmented } from './ui/Segmented';
import ui from './ui/ui.module.css';

interface WeatherScenarioSelectProps {
  value: string;
  onChange: (id: string) => void;
  className?: string;
  /** [Móvil P2] Con la probabilidad de lluvia del circuito, se ofrece también «según el circuito» (lo sortea). */
  circuitRain?: number;
}

const ICONS: Record<string, typeof Sun> = { [CIRCUIT_WEATHER]: MapPin, seco: Sun, nubes: Cloud, chubasco: CloudDrizzle, 'mojado-inicial': CloudRain, tormenta: CloudLightning };

/** [R44] Meteorología de la carrera, elegida en el paddock. [V5] Un icono por escenario, sin desplegable. */
export const WeatherScenarioSelect: React.FC<WeatherScenarioSelectProps> = ({ value, onChange, className, circuitRain }) => {
  const scenarios: { id: string; label: string; description: string }[] = circuitRain === undefined ? [...WEATHER_SCENARIOS]
    : [{ id: CIRCUIT_WEATHER, label: 'Según el circuito', description: `lluvia ${Math.round(circuitRain)} %` }, ...WEATHER_SCENARIOS];
  const current = scenarios.find(s => s.id === value) ?? scenarios[0];
  return (
    <div className={`${ui.field} ${className ?? ''}`} title={current.description}>
      Meteorología · {current.label}{current.id === CIRCUIT_WEATHER ? ` (${current.description})` : ''}
      <Segmented compact label="Meteorología de la carrera" name="meteorologia" value={current.id} onChange={onChange}
        options={scenarios.map(s => { const Icon = ICONS[s.id] ?? Cloud; return { value: s.id, label: s.label, title: `${s.label}: ${s.description}`, content: <Icon size={20} aria-hidden="true" /> }; })} />
    </div>
  );
};
