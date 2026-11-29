// NeuroTab — Montagem dos widgets: qual layout usar, quando remontar e entre grade e modo livre.
import { $, h } from '../lib/ui.js';
import { WIDGETS } from '../widgets/index.js';
import { gridColsFor } from '../lib/layout-geometry.js';
import { S, bus, heroEl, omniEl } from './state.js';
import { createScope } from '../lib/widget-scope.js';
import { windowButtons, restoreMax } from './wincontrols.js';
import { ctx } from './context.js';
import { paintModeButtons, removeWidget, renderFree, setWidget, paintLock } from './free.js';
import { pageMenu } from './pages.js';
import { renderGrid } from './grid.js';

/** Colunas da grade conforme a largura da área dos widgets (12, 6 ou 1). */
export const layoutCols = () => gridColsFor($('#widgets').clientWidth || innerWidth);

// ---------- Modo de layout ----------
export const isFree = () => S.data.settings.layoutMode === 'free' && innerWidth >= 700;
/** Automático (0.9.2.2): grade com linhas completas e simétricas, sem ajuste manual. */
export const isAuto = () => S.data.settings.layoutMode === 'auto';
/** JSON com as chaves em ordem: o armazenamento do navegador devolve os objetos com as chaves reordenadas. */
const stable = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((key) => [key, x[key]])) : x));
export const layoutSig = (s = S.data.settings) => stable([s.widgets, s.freeFixed, s.layoutMode]);

export function buildCard(w, idx) {
  const def = WIDGETS[w.id];
  const actions = h('div', { class: 'wact' });
  const body = h('div', { class: 'wbody' });
  const grip = h('div', { class: 'grip', title: 'Arraste para redimensionar · duplo clique: altura automática' });
  const header = h('header', {},
    h('span', { class: 'wt' }, def.icon, ' ', def.title),
    actions,
    h('div', { class: 'wtools' },
      h('button', { class: 'wgrid', title: 'Mais estreito', onclick: () => setWidget(idx, { w: Math.max(3, (w.w || 6) - 1) }) }, '−'),
      h('span', { class: 'wsize wgrid' }, `${w.w}/12`),
      h('button', { class: 'wgrid', title: 'Mais largo', onclick: () => setWidget(idx, { w: Math.min(12, (w.w || 6) + 1) }) }, '+'),
      h('button', { class: 'wpage', title: 'Mover para outra página', onclick: (e) => pageMenu(idx, e.currentTarget) }, '⇄'),
      h('button', { title: 'Remover', onclick: () => removeWidget(idx) }, '✕'),
    ),
  );
  const card = h('article', { class: 'widget', 'data-id': w.id, 'data-idx': idx }, header, body, grip);
  actions.after(windowButtons(card, w, idx));
  return { def, card, header, body, grip, actions };
}

/**
 * Monta um widget seguindo o contrato (docs/dev/WIDGETS.md): o widget recebe o ctx
 * e um escopo que limpa sozinho, ao desmontar, o que ele assinou (ctx.on) e agendou
 * (ctx.every, ctx.after, ctx.listen, ctx.onCleanup).
 */
export function mountCard({ def, body, actions }, w, idx) {
  const scope = createScope();
  try {
    const wctx = Object.assign(Object.create(ctx), {
      actions,
      saveWidget: (patch) => setWidget(idx, patch, true),
      on: (evt, fn) => scope.add(bus.on(evt, fn)),
      every: (ms, fn) => scope.every(ms, fn),
      after: (ms, fn) => scope.after(ms, fn),
      listen: (target, type, fn, opts) => scope.listen(target, type, fn, opts),
      onCleanup: (fn) => scope.add(fn),
    });
    Object.defineProperty(wctx, 'widget', { get: () => S.data.settings.widgets[idx] || w });
    const inst = def.mount(body, wctx);
    S.mounted.push({
      id: w.id,
      destroy: () => {
        try { inst?.destroy?.(); } finally { scope.dispose(); bus.emit('widget.unmounted', { id: w.id, idx }); }
      },
    });
    bus.emit('widget.mounted', { id: w.id, idx });
  } catch (err) {
    scope.dispose();
    console.error(err);
    body.append(h('p', { class: 'muted' }, 'Erro ao carregar este widget.'));
  }
}

export function renderWidgets() {
  restoreMax({ save: false }); // o cartão maximizado vai ser recriado (e volta maximizado se estiver salvo)
  S.mounted.forEach((m) => { try { m.destroy?.(); } catch (e) { console.error('NeuroTab: ao desmontar widget', e); } });
  S.mounted = [];
  $('#center').prepend(heroEl, omniEl); // tira de dentro dos quadros antes de redesenhar
  S.widgetsSig = layoutSig();
  const free = isFree();
  document.body.classList.toggle('free', free);
  document.body.classList.toggle('auto-layout', !free && isAuto());
  if (S.editing) paintModeButtons();
  paintLock();
  if (free) renderFree();
  else renderGrid();
  bus.emit('widgets.rendered'); // o Modo Clean leva a busca de volta para o lugar dele
}
