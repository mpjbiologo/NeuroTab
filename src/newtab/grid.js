// NeuroTab — Modo grade: widgets organizados em colunas responsivas.
import { $, h } from '../lib/ui.js';
import { WIDGETS } from '../widgets/index.js';
import { S } from './state.js';
import { applyWidgetSize, saveWidgets, setupResize } from './free.js';
import { clearDropMarks } from './rail.js';
import { buildCard, isAuto, layoutCols, mountCard, renderWidgets } from './widgets.js';
import { autoRows, autoScale } from '../lib/layout-geometry.js';

// =====================================================================
// GRADE
// =====================================================================
export function renderGrid() {
  const center = $('#center');
  const box = $('#widgets');
  box.replaceChildren();
  box.style.height = '';
  S.gridCols = layoutCols();
  box.style.gridTemplateColumns = `repeat(${S.gridCols}, minmax(0, 1fr))`;
  const list = S.data.settings.widgets;
  // Automático (0.9.2.2): linhas completas e simétricas, calculadas na hora (as larguras salvas não mudam).
  const auto = isAuto();
  box.classList.toggle('auto-layout', auto);
  S.autoScale = auto ? autoScale(box.clientWidth) : 1; // usa a tela toda (0.9.2.4)
  S.autoSpans = auto ? Object.fromEntries(autoRows(list, S.gridCols, { scale: S.autoScale }).flat().map((c) => [c.idx, c.span])) : null;
  list.forEach((w, idx) => addGridCard(w, idx));
  if (!list.length) {
    box.append(h('p', { class: 'muted', style: { gridColumn: '1 / -1', textAlign: 'center' } }, 'Nenhum widget. Clique em 🧩 na barra para adicionar.'));
  }
}

/** Monta um widget na grade sem redesenhar os outros (usado também para acrescentar um só). */
export function addGridCard(w, idx) {
  const box = $('#widgets');
  if (!WIDGETS[w.id]) return;
  const parts = buildCard(w, idx);
  const { card, grip } = parts;
  card.draggable = S.editing && !S.data.settings.layoutLock;
  applyWidgetSize(card, w);
  setupResize(card, grip, idx);
  card.addEventListener('dragstart', (e) => { if (!S.editing || S.data.settings.layoutLock || e.target !== card) return e.preventDefault(); S.drag = { type: 'widget', id: idx }; card.classList.add('dragging'); });
  card.addEventListener('dragend', () => { S.drag = null; card.classList.remove('dragging'); clearDropMarks(); });
  card.addEventListener('dragover', (e) => { if (S.drag?.type === 'widget' && S.drag.id !== idx) { e.preventDefault(); card.classList.add('drop-target'); } });
  card.addEventListener('dragleave', () => card.classList.remove('drop-target'));
  card.addEventListener('drop', async (e) => {
    if (S.drag?.type !== 'widget') return;
    e.preventDefault();
    const arr = S.data.settings.widgets;
    const [moved] = arr.splice(S.drag.id, 1);
    arr.splice(idx, 0, moved);
    S.drag = null;
    await saveWidgets();
    renderWidgets();
  });
  box.append(card);
  mountCard(parts, w, idx);
}
