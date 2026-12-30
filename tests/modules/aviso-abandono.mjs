// El aviso «ABANDONO · DNF» no se cerraba nunca solo durante la carrera (visto el 27/12/2026 imitando un iPhone: un abandono de
// la primera vuelta seguía tapando la pista en la cuarta). App se redibuja cada segundo y cada vez reiniciaba la cuenta.
// Contrato aprobado por el usuario el 31/12/2026, un solo test con el aviso de verdad y un reloj simulado:
//  1. Se cierra a los 7 s aunque la pantalla se redibuje cada segundo.
//  2. Los 7 s no cuentan mientras una cortinilla lo tapa (AV7): empiezan cuando se destapa.
import { createElement } from 'react';

/** Lo justo de un documento para que react-dom monte un componente: la suite no tiene DOM. */
class Nodo {
  constructor(name, type = 1) { Object.assign(this, { nodeName: name, tagName: name, nodeType: type, childNodes: [], parentNode: null, style: {}, namespaceURI: 'http://www.w3.org/1999/xhtml', ownerDocument: globalThis.document }); }
  get firstChild() { return this.childNodes[0] ?? null; }
  get lastChild() { return this.childNodes.at(-1) ?? null; }
  set textContent(text) { this.childNodes = []; if (text) this.appendChild(Object.assign(new Nodo('#text', 3), { nodeValue: text })); }
  appendChild(n) { n.parentNode = this; this.childNodes.push(n); return n; }
  insertBefore(n, next) { n.parentNode = this; this.childNodes.splice(this.childNodes.indexOf(next), 0, n); return n; }
  removeChild(n) { this.childNodes.splice(this.childNodes.indexOf(n), 1); n.parentNode = null; return n; }
  setAttribute() {}
  removeAttribute() {}
  addEventListener() {}
  removeEventListener() {}
}

export default async function run({ server, assert, test }) {
  const document = globalThis.document = new Nodo('#document', 9);
  Object.assign(document, { documentElement: new Nodo('HTML'), body: new Nodo('BODY'), activeElement: null, defaultView: globalThis, createElement: name => new Nodo(name.toUpperCase()), createElementNS: (_, name) => new Nodo(name), createTextNode: text => Object.assign(new Nodo('#text', 3), { nodeValue: text }) });
  globalThis.window = globalThis; globalThis.HTMLIFrameElement = class {};
  const { createRoot } = await import('react-dom/client'), { flushSync } = await import('react-dom');
  const { DnfNotificationModal } = await server.ssrLoadModule('/src/components/DnfNotificationModal.tsx'), { curtainStage } = await server.ssrLoadModule('/src/state/curtainStage.ts');
  const notification = { id: 'dnf_23_1', driverName: 'Piloto de prueba', driverNumber: 23, driverCountryFlag: '', teamName: 'Equipo', teamColor: '#ffffff', reason: 'AVERÍA', lap: 1, sector: 3 };

  /** Una carrera de un minuto que se redibuja cada segundo, como App: a qué segundos pide cerrarse el aviso. `curtain`: tapado de un segundo a otro. */
  const race = (curtain = null) => {
    const real = { set: globalThis.setTimeout, clear: globalThis.clearTimeout, current: curtainStage.current }, closed = [], failed = [], host = new Nodo('DIV');
    let now = 0, timers = [], shown = notification;
    globalThis.setTimeout = (f, ms) => { const timer = { f, at: now + ms }; timers.push(timer); return timer; };
    globalThis.clearTimeout = timer => { timers = timers.filter(t => t !== timer); };
    curtainStage.current = () => (curtain && now >= curtain[0] * 1000 && now < curtain[1] * 1000 ? notification : null);
    try {
      const root = createRoot(host, { onUncaughtError: error => failed.push(String(error)) }), draw = () => flushSync(() => root.render(createElement(DnfNotificationModal, { notification: shown, onDismiss: () => { closed.push(now / 1000); shown = null; } })));
      draw(); const mounted = host.childNodes.length === 1;
      for (let second = 1; second <= 60; second++) {
        for (let due; (due = timers.filter(t => t.at <= second * 1000).sort((a, b) => a.at - b.at)[0]);) { now = due.at; timers = timers.filter(t => t !== due); due.f(); }
        now = second * 1000; draw();
      }
      const gone = host.childNodes.length === 0; root.unmount();
      return { closed, ok: mounted && gone && !failed.length, detail: `${closed.length ? `se cierra a los ${closed.join(' y ')} s` : 'no se cierra en un minuto'}${failed.length ? ` · ${failed[0]}` : ''}` };
    } finally { globalThis.setTimeout = real.set; globalThis.clearTimeout = real.clear; curtainStage.current = real.current; }
  };

  await test('El aviso de abandono se cierra solo a los 7 s', () => {
    const plain = race(), covered = race([3, 12]);
    assert(plain.ok && plain.closed.join() === '7', 'Aviso de abandono: se cierra a los 7 s aunque la pantalla se redibuje cada segundo', plain.detail);
    assert(covered.ok && covered.closed.join() === '19', 'Aviso de abandono: los 7 s no cuentan mientras una cortinilla lo tapa', covered.detail);
  });
}
