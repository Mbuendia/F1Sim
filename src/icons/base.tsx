// Generado por scripts/build-icons.mjs a partir de design/icons (VectorCraft). No editar a mano.
import { forwardRef, type ReactNode, type SVGProps } from 'react';

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'ref'> {
  size?: number | string;
  color?: string;
  strokeWidth?: number | string;
}

/** Componente de icono: rejilla de 24, trazo redondeado de 2 en currentColor; sin nombre accesible, oculto a los lectores de pantalla. */
export function makeIcon(name: string, shapes: ReactNode) {
  const C = forwardRef<SVGSVGElement, IconProps>(({ size = 24, color = 'currentColor', strokeWidth = 2, className, ...rest }, ref) => {
    const labelled = rest['aria-label'] != null || rest['aria-labelledby'] != null;
    return (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={['f1-icon', `f1-icon-${name}`, className].filter(Boolean).join(' ')}
        aria-hidden={labelled ? undefined : true}
        role={labelled ? 'img' : undefined}
        {...rest}
      >
        {shapes}
      </svg>
    );
  });
  C.displayName = name;
  return C;
}

export type Icon = ReturnType<typeof makeIcon>;
