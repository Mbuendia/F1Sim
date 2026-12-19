// [PW7, 11/12/2026] El casco de perfil (mirando a la derecha, 240 × 200) y sus 8 diseños, dibujados en VectorCraft
// (docs/design/pw7-vectorcraft/cascos.vectorcraft) y sacados de su SVG con scratch/pw7/extraer.mjs. No se edita a mano:
// se cambia el dibujo y se vuelve a sacar. Ningún casco real.
import type { HelmetDesign } from './helmets';

export const HELMET_VIEWBOX = '0 0 240 200';

/** Las piezas: la calota (la forma, que recorta el diseño), la sombra, la mentonera, el brillo, el borde de goma, el
 * alerón trasero, la visera con su reflejo, las rejillas, el tornillo de la visera y el anclaje del HANS. */
export const HELMET_PARTS = {
  calota: "M58 158 C42 146 31 126 31 102 C32 62 64 28 112 22 C158 17 196 36 210 66 C214 74 216 80 216 86 L218 112 C222 120 224 132 222 142 C220 156 212 166 198 169 C160 174 98 168 58 158 Z",
  sombra: "M58 158 C42 146 31 126 31 102 C36 128 52 146 82 154 C122 163 170 166 198 169 C160 174 98 168 58 158 Z",
  mentonera: "M150 116 L218 114 C222 122 224 132 222 142 C220 156 212 166 198 169 C182 172 164 171 152 167 C146 152 145 130 150 116 Z",
  brillo: "M64 64 C78 40 114 26 152 29 C120 32 92 44 74 68 Z",
  borde: "M58 158 C98 168 160 174 198 169 L197 163 C160 168 100 162 60 152 Z",
  aleron: "M52 64 L26 54 C23 53 23 49 27 48 L60 38 C64 37 67 41 64 44 Z",
  visera: "M118 80 C146 71 190 71 214 79 L217 112 C196 114 160 114 136 112 C124 111 114 104 114 95 C114 88 116 83 118 80 Z",
  reflejo: "M132 82 C160 76 194 76 212 83 L212.5 88 C192 83 160 83 134 88 C130 87 129 84 132 82 Z",
  rejillas: "M204 124 L216 123 L216.5 126 L204 127 ZM205 131 L217.5 130 L218 133 L205 134 ZM205 138 L218 137 L218 140 L205 141 Z",
  tornillo: "M131 96 A7 7 0 1 1 117 96 A7 7 0 1 1 131 96 Z",
  anclaje: "M91 150 A5 5 0 1 1 81 150 A5 5 0 1 1 91 150 Z"
} as const;

/** El hueco de color que pinta cada capa: el segundo, el detalle, la base o el degradado de la base al segundo. */
export type DesignFill = 'second' | 'detail' | 'base' | 'gradient';
export interface DesignLayer { fill: DesignFill; d: string }

export const DESIGN_ART: Record<HelmetDesign, readonly DesignLayer[]> = {
  franjas: [
    {
      fill: "second",
      d: "M0 126 C70 90 140 64 240 58 L240 78 C142 84 74 108 0 146 Z"
    },
    {
      fill: "detail",
      d: "M0 152 C74 112 142 90 240 84 L240 90 C144 96 76 120 0 159 Z"
    }
  ],
  estrellas: [
    {
      fill: "second",
      d: "M70 59 L73.4 67.3 L82.4 68 L75.6 73.8 L77.6 82.5 L70 77.8 L62.4 82.5 L64.4 73.8 L57.6 68 L66.6 67.3 ZM104 40 L106.6 46.4 L113.5 46.9 L108.3 51.4 L109.9 58.1 L104 54.5 L98.1 58.1 L99.7 51.4 L94.5 46.9 L101.4 46.4 ZM142 28 L145.2 35.6 L153.4 36.3 L147.1 41.7 L149.1 49.7 L142 45.4 L134.9 49.7 L136.9 41.7 L130.6 36.3 L138.8 35.6 ZM92 103 L94.4 108.7 L100.6 109.2 L95.9 113.3 L97.3 119.3 L92 116 L86.7 119.3 L88.1 113.3 L83.4 109.2 L89.6 108.7 ZM58 98 L60.1 103.1 L65.6 103.5 L61.4 107.1 L62.7 112.5 L58 109.6 L53.3 112.5 L54.6 107.1 L50.4 103.5 L55.9 103.1 ZM134 57 L135.9 61.5 L140.7 61.8 L137 65 L138.1 69.7 L134 67.2 L129.9 69.7 L131 65 L127.3 61.8 L132.1 61.5 ZM178 42 L180.1 47.1 L185.6 47.5 L181.4 51.1 L182.7 56.5 L178 53.6 L173.3 56.5 L174.6 51.1 L170.4 47.5 L175.9 47.1 Z"
    },
    {
      fill: "detail",
      d: "M0 148 C80 132 160 128 240 132 L240 141 C160 137 80 141 0 157 Z"
    }
  ],
  llamas: [
    {
      fill: "detail",
      d: "M245 181 L245 127 C231 127 219 117 205 121 C191 111 181 97 163 89 C173 103 175 109 169 115 C155 103 135 93 115 91 C131 105 135 115 129 123 C115 115 97 109 77 111 C95 121 101 131 95 137 C83 133 67 135 53 143 C69 149 77 157 75 167 L75 181 Z"
    },
    {
      fill: "second",
      d: "M240 176 L240 122 C226 122 214 112 200 116 C186 106 176 92 158 84 C168 98 170 104 164 110 C150 98 130 88 110 86 C126 100 130 110 124 118 C110 110 92 104 72 106 C90 116 96 126 90 132 C78 128 62 130 48 138 C64 144 72 152 70 162 L70 176 Z"
    }
  ],
  chevron: [
    {
      fill: "second",
      d: "M14 52 L142 104 L14 156 L14 130 L92 104 L14 78 Z"
    },
    {
      fill: "detail",
      d: "M58 52 L186 104 L58 156 L58 145 L160 104 L58 63 Z"
    }
  ],
  rayo: [
    {
      fill: "detail",
      d: "M27 99 L121 79 L107 101 L235 73 L125 129 L139 105 L27 133 Z"
    },
    {
      fill: "second",
      d: "M24 96 L118 76 L104 98 L232 70 L122 126 L136 102 L24 130 Z"
    }
  ],
  cuadros: [
    {
      fill: "second",
      d: "M-6 98 L9 96 L9 108 L-6 110 ZM9 110 L24 108 L24 120 L9 122 ZM24 98 L39 96 L39 108 L24 110 ZM39 110 L54 108 L54 120 L39 122 ZM54 98 L69 96 L69 108 L54 110 ZM69 110 L84 108 L84 120 L69 122 ZM84 98 L99 96 L99 108 L84 110 ZM99 110 L114 108 L114 120 L99 122 ZM114 98 L129 96 L129 108 L114 110 ZM129 110 L144 108 L144 120 L129 122 ZM144 98 L159 96 L159 108 L144 110 ZM159 110 L174 108 L174 120 L159 122 ZM174 98 L189 96 L189 108 L174 110 ZM189 110 L204 108 L204 120 L189 122 ZM204 98 L219 96 L219 108 L204 110 ZM219 110 L234 108 L234 120 L219 122 ZM234 98 L249 96 L249 108 L234 110 Z"
    },
    {
      fill: "detail",
      d: "M0 96 L240 64 L240 68 L0 100 ZM0 124 L240 92 L240 96 L0 128 Z"
    }
  ],
  corona: [
    {
      fill: "second",
      d: "M0 0 L240 0 L240 56 C180 50 130 48 70 60 L0 78 Z"
    },
    {
      fill: "detail",
      d: "M0 78 L70 60 C130 48 180 50 240 56 L240 63 C180 57 130 55 70 67 L0 85 Z"
    }
  ],
  degradado: [
    {
      fill: "gradient",
      d: "M0 0 L240 0 L240 200 L0 200 Z"
    },
    {
      fill: "detail",
      d: "M0 140 C80 120 160 116 240 120 L240 127 C160 123 80 127 0 147 Z"
    }
  ]
};
