import React from 'react';
import { HexColorPicker } from 'react-colorful';
import styles from './ColorPicker.module.css';

/**
 * [Móvil P2, 27/12/2026] El selector de color de la livery y del casco. Los degradados del cuadro y de la barra van en
 * nuestro CSS: los de react-colorful los pone la librería al montarse, y si no llegan el cuadro se queda de un solo color.
 */
export const ColorPicker: React.FC<{ color: string; onChange: (color: string) => void }> = ({ color, onChange }) => (
  <div className={styles.root}><HexColorPicker color={color} onChange={onChange} /></div>
);
