// GS1 — El suelo de los garajes, parte 1 de 3 (contrato propuesto el 31/12/2026). Interlagos enseñaba una franja de hierba y tierra entre el
// garaje y el carril, y otros 16 circuitos también. Lo que se comprueba y cómo se mide, en tests/support/garages.mjs.
import { garagesCheck } from '../support/garages.mjs';

export default t => garagesCheck(t, ['interlagos', 'zandvoort', 'bahrain', 'miami', 'shanghai', 'lusail', 'monza', 'las-vegas']);
