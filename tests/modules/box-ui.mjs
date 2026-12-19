import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {raceFactory,fixedRandom} from '../support/race.mjs';
import { viewsFactory } from '../support/views.mjs';
export default async function run({server,assert,test}){
  const wallProps = await viewsFactory(server); // [N3] el muro se monta con las vistas del motor
  const make=await raceFactory(server);
  const {BoxControls}=await server.ssrLoadModule('/src/components/BoxControls.tsx');
  await fixedRandom(.99,async()=>{
    await test('Q9/Q10 UI',()=>{
      const sim=make(),car=sim.cars[0];
      const render=()=>renderToStaticMarkup(createElement(BoxControls,wallProps(sim,car)));
      let html=render();
      assert(['soft','medium','hard','intermediate','wet'].every(c=>html.includes(`value="${c}"`)),'Q9 UI: ofrece los cinco compuestos');
      sim.issueBoxOrder(car.id,'wet');html=render();
      assert(html.includes('WET')&&html.includes('ACEPTADA'),'Q9 UI: acuse muestra compuesto aceptado');
      car.progress=car.pitStop.activeBoxOrder.commitmentProgress;sim.cancelBoxOrder(car.id);html=render();
      const buttons=[...html.matchAll(/<button([^>]*)>/g)].filter(m=>!m[1].includes('data-radio')&&!m[1].includes('speedometer')); // [IA1] el botón de radio no es de la parada; [UX7] el velocímetro tampoco
      // [PW1, 10/12/2026] Cambio autorizado por el usuario: el morro ya no es una casilla sino un chip (un botón más), así
      // que con la parada confirmada son tres botones desactivados: BOX, el chip de morro y Seguir (antes, dos).
      assert(buttons.length===3&&buttons.every(m=>m[1].includes('disabled'))&&buttons.some(m=>m[1].includes('data-nose-chip')),'Q10 UI: compromiso bloquea cambio, morro y cancelación');
      assert(html.includes('CONFIRMADA'),'Q10 UI: muestra orden comprometida');
    });
    await test('Q11 UI dual',()=>{
      const sim=make('barcelona',2),[car,other]=sim.cars;
      // Fixture de dos coches del mismo equipo, copias aisladas.
      other.driver.teamId=car.driver.teamId;other.team=structuredClone(car.team);
      other.pitStop.waitingForBox=true;other.pitStop.boxWaitTimer=1.2;
      const html=renderToStaticMarkup(createElement(BoxControls,wallProps(sim,car,sim.cars)));
      assert(html.includes(`Compuesto para ${car.driver.code}`)&&html.includes(`Compuesto para ${other.driver.code}`),'Q11 UI: controles independientes para ambos pilotos');
      assert(html.includes('ESPERANDO')&&html.includes('1.2'),'Q11 UI: muestra cola y tiempo real del segundo piloto');
    });
  });
}
