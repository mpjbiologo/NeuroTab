// NeuroTab — seleção múltipla e ações em lote (0.9.3.4, #86): a parte sem tela.
// Cada lista guarda um `selection()`; as ações rodam com `runBulk`, que nunca chama de "tudo certo"
// uma operação que falhou em parte: devolve o que deu certo e o que falhou (com o motivo).

export function selection() {
  const set = new Set();
  let anchor = null; // último marcado, para o Shift+clique
  return {
    get size() { return set.size; },
    has: (id) => set.has(id),
    ids: () => [...set],
    /** Marca/desmarca; com `range` (Shift) marca tudo entre o último e este, na ordem visível. */
    toggle(id, { on = !set.has(id), range = false, order = [] } = {}) {
      if (range && anchor != null && order.includes(anchor) && order.includes(id)) {
        const [a, b] = [order.indexOf(anchor), order.indexOf(id)].sort((x, y) => x - y);
        for (const x of order.slice(a, b + 1)) set.add(x);
      } else if (on) set.add(id); else set.delete(id);
      anchor = id;
    },
    /** Todos os visíveis (filtrados): nunca o que o filtro ou a busca escondem. */
    all(visibleIds) { for (const id of visibleIds) set.add(id); },
    allOn: (visibleIds) => visibleIds.length > 0 && visibleIds.every((id) => set.has(id)),
    /** Tira o que não está mais na lista (apagado por outra tela, filtro mudou). */
    keepOnly(validIds) { const ok = new Set(validIds); for (const id of [...set]) if (!ok.has(id)) set.delete(id); },
    clear() { set.clear(); anchor = null; },
  };
}

/**
 * Roda `fn(id)` para cada id, um de cada vez. `fn` pode devolver false para "não deu" (sem motivo).
 * Devolve { ok: [ids], failed: [{ id, error }] }.
 */
export async function runBulk(ids, fn) {
  const ok = [];
  const failed = [];
  for (const id of ids) {
    try {
      const r = await fn(id);
      if (r === false) failed.push({ id, error: 'não encontrado' }); else ok.push(id);
    } catch (e) { failed.push({ id, error: e?.message || String(e) }); }
  }
  return { ok, failed };
}

/** Frase do resultado: "12 na lixeira" / "10 de 12 na lixeira; 2 falharam (motivo)". */
export function bulkMessage(res, done = 'feito(s)', words = { of: 'de', failed: 'não deu' }) {
  const n = res.ok.length;
  const total = n + res.failed.length;
  if (!res.failed.length) return `${n} ${done}`;
  const why = [...new Set(res.failed.map((f) => f.error))].slice(0, 2).join('; ');
  return `${n} ${words.of} ${total} ${done}; ${res.failed.length} ${words.failed} (${why})`;
}
