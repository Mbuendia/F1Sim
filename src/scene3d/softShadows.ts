/**
 * [MC, 25/12/2026] Sombras suaves de verdad. three.js ya no tiene el tipo «suave» (usa el normal, con cinco muestras y el mismo borde en todas
 * partes). Aquí el borde es nítido al pie de lo que da la sombra y se abre según está más alto, como con el sol de verdad: primero se mira
 * cuánto de lo que tapa está lejos del suelo y con eso se decide el ancho. Solo con `shadow.radius` de 1,5 o más (calidad alta).
 */
import * as THREE from 'three';

/** Altura sobre el suelo (en la profundidad del mapa) a partir de la que lo que tapa cuenta como lejano. */
const HIGH = 0.006;
const OLD = /shadow = \(\s*(?:texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( \d, 5, phi \) \* radius, shadowCoord\.z \) \)[\s+]*){5}\) \* 0\.2;/;

const chunk = THREE.ShaderChunk as unknown as Record<string, string>, five = chunk.shadowmap_pars_fragment.match(OLD)?.[0];
if (five) chunk.shadowmap_pars_fragment = chunk.shadowmap_pars_fragment.replace(OLD, () => `if ( shadowRadius < 1.5 ) { ${five} } else {
  float cerca = 0.0; for ( int i = 0; i < 4; i ++ ) cerca += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 4, phi ) * radius * 2.4, shadowCoord.z - ${HIGH} ) );
  float ancho = radius * mix( 2.3, 0.55, cerca * 0.25 ); shadow = 0.0;
  for ( int i = 0; i < 12; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 12, phi ) * ancho, shadowCoord.z ) );
  shadow /= 12.0; }`);
/** Si se ha podido cambiar (lo mira la prueba; con otra versión de three.js, se queda la sombra normal). */
export const SOFT_SHADOWS = Boolean(five);
export const SOFT_RADIUS = 2.2;
