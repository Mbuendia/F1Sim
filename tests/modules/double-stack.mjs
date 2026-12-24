import { readFileSync } from 'node:fs';
import { buildTaskIndex, synchronizeIndex } from '../../scripts/sync-task-index.mjs';

// Extraído de la suite original; conserva sus aserciones y límites.
export default async function run({assert, server}) {
  const { RaceSimulation } = await server.ssrLoadModule('/src/simulation/RaceSimulation.ts');
    console.log('\n--- TEST GROUP 16: Q11 — Gestión Dual y Double Stack ---');
    {
      const originalRandom = Math.random;
      Math.random = () => 0.99; // Aislar aleatoriedad
      try {
        const setup = () => {
          const sim = new RaceSimulation('barcelona');
          sim.lightState = 'racing'; sim.isPaused = false; sim.totalLaps = 30;
          // Q20 (revisión autorizada 29/09/2026): el escenario forzado incluye su línea de compromiso.
          sim.activeTrack = { ...sim.activeTrack, pitEntryT: 0.9, pitExitT: 0.15, pitCommitmentT: 0.875 };
          
          const mclarenCars = sim.cars.filter(c => c.driver.teamId === 'mclaren');
          const redbullCars = sim.cars.filter(c => c.driver.teamId === 'redbull');
          sim.cars = [mclarenCars[0], mclarenCars[1], redbullCars[0], redbullCars[1]];
          sim.cars.forEach(c => {
            c.progress = 1.85; c.trackT = ((c.progress % 1) + 1) % 1;
            c.currentLap = 1; c.currentSpeedKmh = 250;
            c.pitStop.scheduledLap = 0;
            c.status = 'running';
          });
          return { sim, car1: sim.cars[0], car2: sim.cars[1], rb1: sim.cars[2], rb2: sim.cars[3] };
        };
        const until = (sim, predicate, limit = 18000) => {
          for (let i = 0; i < limit && !predicate(); i++) sim.update(0.02);
          return predicate();
        };

        {
          const {sim, car1, car2, rb1} = setup();
          car1.progress = 1.86;
          car2.progress = 1.859; // Llegada casi simultánea, justo detrás
          rb1.progress = 1.86;   // RB llegando a la vez
          
          sim.issueBoxOrder(car1.id, 'hard');
          sim.issueBoxOrder(car2.id, 'medium');
          sim.issueBoxOrder(rb1.id, 'soft');
          
          // Avanzar hasta que car1 esté en servicio y car2 haya llegado al cajón
          until(sim, () => car1.pitStop.currentStopTimer > 0 && car2.pitStop.waitingForBox);
          
          assert(car1.currentSpeedKmh === 0 && !car1.pitStop.waitingForBox, 'Q11: Primer coche recibe servicio normal');
          assert(car2.currentSpeedKmh === 0 && car2.pitStop.waitingForBox && car2.pitStop.boxWaitTimer > 0, 'Q11: Segundo coche espera en cola (speed=0, waitingForBox=true)');
          assert(car2.pitStop.currentStopTimer === 0, 'Q11: Reloj de servicio del segundo coche no avanza mientras espera');
          assert(!rb1.pitStop.waitingForBox, 'Q11: Equipos distintos no se bloquean entre sí');
          
          // Avanzar hasta que car1 termine
          until(sim, () => !car1.isInPitLane);
          
          assert(car2.pitStop.totalPitStops === 1 && car2.pitStop.currentStopTimer >= car2.pitStop.stopDuration, 'Q11: Segundo coche recibe servicio después de liberación');
          assert(car2.pitStop.boxWaitTimer >= car1.pitStop.stopDuration - 0.5, 'Q11: Tiempo de espera acumulado refleja el tiempo del compañero');
        }

        {
          const {sim, car1, car2} = setup();
          car1.progress = 1.86; car2.progress = 1.859;
          sim.issueBoxOrder(car1.id, 'hard');
          sim.issueBoxOrder(car2.id, 'medium');
          until(sim, () => car2.pitStop.waitingForBox);
          car2.status = 'out';
          sim.update(0.1);
          assert(sim.issueBoxOrder(car2.id, 'hard') === null, 'Q11: Segundo coche retirado mientras espera no bloquea ni admite órdenes');
        }

        {
          const {sim, car1, car2} = setup();
          car1.progress = 1.86; car2.progress = 1.859;
          sim.issueBoxOrder(car1.id, 'hard');
          sim.issueBoxOrder(car2.id, 'medium');
          until(sim, () => car2.pitStop.waitingForBox);
          sim.initRace();
          assert(sim.cars.every(c => !c.pitStop.waitingForBox && c.pitStop.boxWaitTimer === 0), 'Q11: Reset limpia el estado de cola de todos los coches');
        }

        // [Contrato del 24/12/2026] El cajón solo lo ocupa quien se para en él, y es suyo hasta que acaba.
        {
          // Una pasada por boxes de los dos compañeros, uno pegado al otro: segundos de cola de cada uno. `done` pide además que
          // cada cual haya hecho lo suyo (montar ruedas o cumplir su sanción).
          const visit = (first, second) => {
            const {sim, car1, car2} = setup();
            car1.progress = 1.86; car2.progress = 1.855;
            const pair = [{ car: car1, queue: 0, ...first }, { car: car2, queue: 0, ...second }];
            for (const { car, penalty, tyres } of pair) {
              if (penalty) sim.imposePenalty(car.id, penalty, 'S54.3', 'Prueba');
              if (tyres) sim.issueBoxOrder(car.id, tyres);
            }
            const left = until(sim, () => {
              for (const p of pair) if (p.car.isInPitLane) { p.entered = true; p.queue = Math.max(p.queue, p.car.pitStop.boxWaitTimer); }
              return pair.every(p => p.entered && !p.car.isInPitLane);
            });
            const done = left && pair.every(p => p.car.pitStop.totalPitStops === (p.tyres ? 1 : 0)) && sim.stewards.decisions.every(d => d.status === 'cumplida');
            return { done, first: pair[0].queue, second: pair[1].queue, text: pair.map(p => p.queue.toFixed(1) + ' s').join(' / ') };
          };
          const ahead = visit({ penalty: 'drive-through' }, { tyres: 'hard' });
          assert(ahead.done && ahead.second === 0, 'Q11: si el de delante cumple un drive-through, el segundo para sin esperar', ahead.text);
          const behind = visit({ tyres: 'hard' }, { penalty: 'drive-through' });
          assert(behind.done && behind.first === 0, 'Q11: un drive-through que pasa de largo no detiene al compañero que está en el cajón', behind.text);
          const stopGo = visit({ penalty: 'stop-go' }, { tyres: 'hard' });
          assert(stopGo.done && stopGo.first === 0 && stopGo.second > 5 && stopGo.second < 10, 'Q11: el segundo espera a que acabe el stop-and-go, que cumple sus 10 s seguidos', stopGo.text);
          const timed = visit({ penalty: 'time-5', tyres: 'hard' }, { tyres: 'medium' });
          assert(timed.done && timed.first === 0 && timed.second > 5, 'Q11: el segundo espera la sanción de 5 s y el servicio del primero, sin cortarlos', timed.text);

          const {sim, car1, car2} = setup();
          car1.progress = 1.86; car2.progress = 1.6;
          sim.imposePenalty(car1.id, 'drive-through', 'S54.3', 'Prueba');
          const passed = until(sim, () => car1.isInPitLane && car1.pitStop.pitLaneProgress > 0.8);
          const estimate = sim.getRejoinEstimate(car2.id);
          assert(passed && estimate.available && !/double stack/.test(estimate.source), 'Q11: el muro no cuenta cola por un compañero que pasa de largo', estimate.source);
        }

        // [Contrato del 24/12/2026] Averiado en pleno servicio: ocupa el cajón hasta que se lo llevan (20 s aquí), no el resto de la carrera.
        {
          const {sim, car1, car2} = setup();
          car1.progress = 1.86; car2.progress = 1.855;
          sim.issueBoxOrder(car1.id, 'hard');
          sim.issueBoxOrder(car2.id, 'medium');
          const serving = until(sim, () => car1.pitStop.currentStopTimer > 0);
          sim.reportIncident(car1, 'dnf');
          let queue = 0;
          const back = until(sim, () => {
            queue = Math.max(queue, car2.pitStop.boxWaitTimer);
            return car2.pitStop.totalPitStops === 1 && !car2.isInPitLane;
          }, 6000);
          assert(serving && back && queue > 15 && queue < 21, 'Q11: el cajón de un coche averiado queda libre cuando se lo llevan: el segundo espera, para y sale', queue.toFixed(1) + ' s');
        }
      } finally { Math.random = originalRandom; }
    }

}
