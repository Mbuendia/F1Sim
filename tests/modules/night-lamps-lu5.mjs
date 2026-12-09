// LU5 — Farolas realistas de noche (Sprint 18). Decisiones del grill: farola urbana de brazo curvo en Las Vegas, Singapur
// y Yeda; torre de focos en Baréin, Lusail y Yas Marina; cabeza encendida y luz sobre el asfalto, sin halo grande ni cono
// en el aire; primero el render de Blender. Contrato escrito el 09/12/2026 en el modo seguido que pide el usuario («quiero
// que hagas lo que falta del sprint de una sola vez»):
//  1. Dos modelos con medidas comprobables, las mismas que el modelo de Blender (scripts/blender/lu5-farolas.py).
//  2. De noche la cabeza brilla y la pista entera tiene luz, sin huecos: en todo el asfalto (cada 2 m a lo largo y 5
//     puntos a lo ancho) la luz es al menos la mitad de la típica de la pista; lejos de la pista, nada. La luz es del color
//     de la farola y se suma al color de cada superficie (asfalto, pianos y líneas), como una luz de verdad, sin manchas
//     sueltas. Sin halo grande: brillo de la cabeza de 1,6 m o menos en la urbana y de 1,2 m o menos por foco en la torre
//     (antes, 9 m). Sin conos en el aire.
//     [Cambiado el 09/12/2026 tras la revisión del usuario («en una carrera de fórmula uno de noche no puede haber espacios
//     sin iluminar»), en modo seguido: antes pedía un charco de 7 a 12 m por farola.]
//  3. De día, sin brillo y sin luz en el suelo.
//  4. Todas las farolas de un circuito en 4 llamadas de dibujo o menos; las 8 luces de verdad más cercanas se siguen
//     encendiendo, a la altura de la cabeza.
//  5. Render de noche de las dos en Blender, en docs/lu5/.
// Supuesto (en el panel): en el juego las farolas se hacen en código con las medidas del modelo de Blender, sin .glb nuevo,
// porque los modelos están a 0,2 KB de su límite (PF8).
import { readFileSync, existsSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const canon = v => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])])) : v;
const pngWidth = f => { if (!existsSync(f)) return 0; const b = readFileSync(f); return b.subarray(1, 4).toString() === 'PNG' ? b.readUInt32BE(16) : 0; };
const NIGHT = ['las-vegas', 'marina-bay', 'jeddah', 'bahrain', 'lusail', 'yas-marina'];

export default async function run({ server, assert, test }) {
  if (!existsSync('src/scene3d/lampSpecs.ts') || !existsSync('src/scene3d/nightLights.ts')) {
    assert(false, 'LU5: existen src/scene3d/lampSpecs.ts (medidas) y src/scene3d/nightLights.ts (farolas de la escena 3D)', 'faltan');
    return;
  }
  const { LAMP_SPECS, NIGHT_LAMP_STYLE, lampHead, lampLights } = await server.ssrLoadModule('/src/scene3d/lampSpecs.ts');
  const { NightLights, lampGeometry } = await server.ssrLoadModule('/src/scene3d/nightLights.ts');
  const { kitPlacementFor } = await server.ssrLoadModule('/src/scene3d/kitPlacement.ts');
  const { nearestFloodlights } = await server.ssrLoadModule('/src/scene3d/sunLight.ts');
  const { RaceSimulation } = await server.ssrLoadModule('/src/simulation/RaceSimulation.ts');
  const THREE = await server.ssrLoadModule('three');
  const ground = existsSync('src/scene3d/lampGround.ts') ? await server.ssrLoadModule('/src/scene3d/lampGround.ts') : null;
  const tracks = Object.fromEntries(NIGHT.map(id => [id, new RaceSimulation(id).activeTrack]));
  const lamps = id => kitPlacementFor(tracks[id], id).pieces.filter(p => p.piece === 'poste_luz');
  const box = g => { g.computeBoundingBox(); return g.boundingBox; };
  const drawn = group => { const out = []; group.traverse(o => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) out.push(o); }); return out; };
  const part = (nl, name) => nl.group.getObjectByName(name);
  const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  /** Puntos del asfalto: cada 2 m a lo largo del eje y 5 a lo ancho (del 5 % al 95 % del ancho). */
  const asphalt = track => {
    const pts = track.points, n = pts.length, lap = track.lapLengthMeters || n * 2, stride = Math.max(1, Math.round(2 / (lap / n))), half = (track.trackWidthMeters || 12) / 2, out = [];
    for (let i = 0; i < n; i += stride) {
      const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n], tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1, nx = -ty / l, ny = tx / l;
      for (const f of [-0.9, -0.45, 0, 0.45, 0.9]) out.push({ x: pts[i].x + nx * f * half, y: pts[i].y + ny * f * half });
    }
    return out;
  };
  /** Puntos a 80 m o más de la pista y de las farolas (a 120 m del eje, a cada lado). */
  const far = (track, list) => {
    const pts = track.points, n = pts.length, out = [];
    for (let i = 0; i < n; i += 25) {
      const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n], tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1;
      for (const s of [1, -1]) {
        const p = { x: pts[i].x - ty / l * 120 * s, y: pts[i].y + tx / l * 120 * s };
        if (pts.every(q => Math.hypot(q.x - p.x, q.y - p.y) >= 80) && list.every(q => Math.hypot(q.x - p.x, q.y - p.y) >= 80)) out.push(p);
      }
    }
    return out;
  };

  await test('LU5.1: dos modelos con las medidas del modelo de Blender', () => {
    const m = src('scripts/blender/lu5-farolas.py').match(/SPECS = json\.loads\('''([\s\S]*?)'''\)/);
    const blender = m ? JSON.parse(m[1]) : null;
    const same = Boolean(blender) && JSON.stringify(canon(blender)) === JSON.stringify(canon(JSON.parse(JSON.stringify(LAMP_SPECS))));
    const u = LAMP_SPECS.urbana, t = LAMP_SPECS.torre;
    const ub = box(lampGeometry('urbana').body), tb = box(lampGeometry('torre').body);
    const wide = Math.max(-tb.min.z, tb.max.z);
    // Urbana: de pie en el suelo, alto del mástil más la subida del brazo; el brazo y la cabeza salen hacia la pista (+X).
    const urbanOk = Math.abs(ub.min.y) < 0.05 && ub.max.y >= u.poleHeight + u.armRise - 0.1 && ub.max.y <= u.poleHeight + u.armRise + 0.4
      && ub.max.x >= u.armReach + u.headLength * 0.8 && ub.max.x <= u.armReach + u.headLength + 0.3;
    // Torre: mástil más el bastidor de focos, tan ancho como su cabezal.
    const towerOk = Math.abs(tb.min.y) < 0.05 && tb.max.y >= t.mastHeight + 0.8 && tb.max.y <= t.mastHeight + 1.8 && wide >= t.headWidth / 2 && wide <= t.headWidth / 2 + 0.4;
    const faces = lampGeometry('torre').glows.length, heads = lampGeometry('urbana').glows.length;
    const styles = Object.keys(NIGHT_LAMP_STYLE).sort().join() === [...NIGHT].sort().join()
      && ['las-vegas', 'marina-bay', 'jeddah'].every(id => NIGHT_LAMP_STYLE[id] === 'urbana') && ['bahrain', 'lusail', 'yas-marina'].every(id => NIGHT_LAMP_STYLE[id] === 'torre');
    assert(same && urbanOk && towerOk && faces === t.rows * t.cols && heads === 1 && styles,
      'LU5: farola urbana (mástil de 10 m y brazo curvo de 2,6 m) y torre de 18 m con 8 focos, con las mismas medidas que el modelo de Blender',
      JSON.stringify({ same, urbana: { alto: +ub.max.y.toFixed(2), brazo: +ub.max.x.toFixed(2) }, torre: { alto: +tb.max.y.toFixed(2), ancho: +(wide * 2).toFixed(2) }, faces, heads, styles }));
  });

  await test('LU5.2: de noche, cabeza encendida y la pista entera con luz, sin huecos ni manchas sueltas, sin halo grande ni conos', () => {
    if (!ground) { assert(false, 'LU5: existe src/scene3d/lampGround.ts (la luz de las farolas sobre el suelo)', 'falta'); return; }
    const { GROUND_LIGHT, groundLightAt, litByLamps } = ground;
    const bad = [];
    for (const id of ['jeddah', 'bahrain']) {
      const list = lamps(id), style = NIGHT_LAMP_STYLE[id], track = tracks[id], nl = new NightLights(list, style, track);
      nl.setNight(true);
      const glow = part(nl, 'farolas:brillo'), lit = part(nl, 'farolas:luz');
      const perLamp = style === 'urbana' ? 1 : LAMP_SPECS.torre.rows * LAMP_SPECS.torre.cols;
      const size = glow?.material?.uniforms?.size?.value ?? Infinity;
      const glowOk = glow?.isPoints && glow.visible && glow.geometry.attributes.position.count === list.length * perLamp && size <= (style === 'urbana' ? 1.6 : 1.2) && size >= 0.3;
      const litOk = lit?.isInstancedMesh && lit.count === list.length && (lit.material.emissiveIntensity ?? 0) >= 1;
      const noHalo = drawn(nl.group).every(o => !o.isSprite && o.geometry?.type !== 'ConeGeometry' && /^farolas:/.test(o.name));
      const noPools = !part(nl, 'farolas:charcos');
      // La luz sobre el suelo: cada 2 m a lo largo de la pista y 5 puntos a lo ancho del asfalto; lejos, a 80 m o más de la
      // pista y de las farolas.
      const on = nl.ground ? asphalt(track).map(p => groundLightAt(nl.ground, p.x, p.y)) : [0], typical = median(on), low = Math.min(...on);
      const away = nl.ground ? far(track, list).map(p => groundLightAt(nl.ground, p.x, p.y)) : [];
      const lightOk = Boolean(nl.ground) && typical > 0 && low >= 0.5 * typical && away.length > 20 && Math.max(...away) <= 0.05 * typical;
      const want = style === 'urbana' ? 'ffe8c8' : 'f2f6ff';
      const used = GROUND_LIGHT.lampStrength.value > 0 && Boolean(nl.ground) && GROUND_LIGHT.lampMap.value?.image?.data === nl.ground.data && GROUND_LIGHT.lampColor.value.getHexString() === want;
      if (!glowOk || !litOk || !noHalo || !noPools || !lightOk || !used) bad.push({ id, glowOk, size, litOk, noHalo, noPools, lightOk, low: typical ? +(low / typical).toFixed(2) : null, away: away.length ? +(Math.max(...away) / typical).toFixed(3) : null, used });
      nl.dispose();
    }
    // Se suma al color de cada superficie, como una luz de verdad: el parche entra en los shaders de three que usa el
    // escenario (estándar, físico, Lambert y Phong), y la escena se lo pone al escenario y le pasa la pista a las farolas.
    const kinds = { standard: THREE.MeshStandardMaterial, physical: THREE.MeshPhysicalMaterial, lambert: THREE.MeshLambertMaterial, phong: THREE.MeshPhongMaterial };
    const once = (text, piece) => text.split(piece).length === 2;
    const shaders = Object.entries(kinds).filter(([kind, Mat]) => {
      const m = new Mat();
      if (!litByLamps(m)) return true;
      const shader = { uniforms: {}, defines: {}, vertexShader: THREE.ShaderLib[kind].vertexShader, fragmentShader: THREE.ShaderLib[kind].fragmentShader };
      m.onBeforeCompile(shader, {});
      return !(once(shader.vertexShader, 'vLampW = ') && once(shader.fragmentShader, 'totalEmissiveRadiance += diffuseColor.rgb * lampColor')
        && shader.uniforms.lampMap === GROUND_LIGHT.lampMap && /lamp/.test(m.customProgramCacheKey()));
    }).map(([kind]) => kind);
    const scene = src('src/scene3d/RaceScene3D.ts');
    const oldFx = scene.includes('buildLampFx') || /halo\.scale\.set\(9, 9/.test(scene);
    const wired = /litByLamps\(/.test(scene) && /new NightLights\([^)]*track/.test(scene);
    assert(bad.length === 0 && shaders.length === 0 && !oldFx && wired,
      'LU5: de noche la cabeza brilla (1,6 m o menos; 1,2 m por foco en la torre) y la pista entera tiene luz, sin huecos (en todo el asfalto, la mitad de la típica o más) ni manchas sueltas, del color de la farola y sumada al color de cada superficie; lejos de la pista, nada; fuera el halo de 9 m y los conos',
      JSON.stringify({ bad, shaders, oldFx, wired }));
  });

  await test('LU5.3: de día, sin brillo y sin luz en el suelo', () => {
    if (!ground) { assert(false, 'LU5: existe src/scene3d/lampGround.ts', 'falta'); return; }
    const bad = [];
    for (const id of ['las-vegas', 'lusail']) {
      const nl = new NightLights(lamps(id), NIGHT_LAMP_STYLE[id], tracks[id]);
      nl.setNight(true);
      nl.setNight(false);
      const glow = part(nl, 'farolas:brillo'), lit = part(nl, 'farolas:luz');
      if (!glow || !lit || glow.visible || lit.material.emissiveIntensity !== 0 || !part(nl, 'farolas:cuerpo')?.visible || ground.GROUND_LIGHT.lampStrength.value !== 0) bad.push(id);
      nl.dispose();
    }
    assert(bad.length === 0, 'LU5: de día las farolas están apagadas: sin brillo, sin luz en el suelo y con la cabeza sin luz (el cuerpo, sí)', JSON.stringify(bad));
  });

  await test('LU5.4: todas las farolas en 4 llamadas de dibujo; las 8 luces de verdad, en la cabeza', () => {
    const bad = [];
    for (const id of NIGHT) {
      const list = lamps(id), nl = new NightLights(list, NIGHT_LAMP_STYLE[id]);
      const calls = drawn(nl.group).length;
      const lights = lampLights(list);
      const head = lampHead(list[0]);
      const near = nearestFloodlights(lights, lights[0].x, lights[0].y, 8);
      const atHead = lights.length === list.length && lights.every((l, k) => { const h = lampHead(list[k]); return Math.abs(l.x - h.x) < 1e-6 && Math.abs(l.y - h.y) < 1e-6 && Math.abs(l.z - h.z) < 1e-6; });
      const height = NIGHT_LAMP_STYLE[id] === 'urbana' ? [10.3, 11] : [17.8, 19];
      if (calls > 4 || !atHead || near.length !== 8 || head.z < height[0] || head.z > height[1]) bad.push({ id, calls, atHead, near: near.length, head: +head.z.toFixed(2) });
    }
    const scene = src('src/scene3d/RaceScene3D.ts');
    const wired = /lampLights\(/.test(scene) && /W\(f\.x, f\.y, f\.z\)/.test(scene) && /nearestFloodlights\(this\.floodlights/.test(scene);
    assert(bad.length === 0 && wired, 'LU5: las farolas de cada circuito en 4 llamadas de dibujo o menos, y las 8 luces de verdad más cercanas salen de la cabeza de cada farola',
      JSON.stringify({ bad, wired }));
  });

  await test('LU5.5: render de noche de las dos en Blender', () => {
    const files = ['docs/lu5/farola-urbana-noche.png', 'docs/lu5/torre-focos-noche.png'];
    const widths = files.map(pngWidth);
    assert(widths.every(w => w >= 1200), 'LU5: render de noche de la farola urbana y de la torre de focos en docs/lu5/ (hecho con scripts/blender/lu5-farolas.py)', JSON.stringify(widths));
  });
}
