// NeuroTab — "desenhe de novo, sem perder pedido" (0.9.9.1).
// Envolve uma função assíncrona (ex.: o render de um widget): nunca roda duas ao mesmo tempo, e um pedido que chega
// no meio de uma execução não é descartado: a função roda mais uma vez logo depois (vários pedidos viram um só).
// Assim a última execução sempre começa depois do último pedido e mostra o estado mais novo.
export function coalesce(fn) {
  let running = null;
  let again = false;
  const run = async (...args) => {
    if (running) { again = true; return running; }
    running = (async () => {
      try {
        do {
          again = false;
          try { await fn(...args); } catch (e) { console.warn('NeuroTab:', e); }
        } while (again);
      } finally { running = null; }
    })();
    return running;
  };
  return run;
}
