// NeuroTab — nova aba: inicialização. Cada parte da tela fica em src/newtab/*.js (ver docs/dev/ARQUITETURA.md).
import { DATA_KEY, BG_KEY, ACTIVE_KEY, BRAIN_KEY, loadData, saveData, loadBg } from './lib/store.js';
import * as Brain from './lib/brain.js';
import { $ } from './lib/ui.js';
import { semanticOn, indexItems, embedConfig } from './lib/semantic.js';
import { initI18n, LOCALE } from './lib/i18n.js';
import { configureSpeech } from './lib/speech-engine.js';
import { startIconizer } from './lib/icons.js';
import { initWindowManager } from './lib/window-manager.js';
import { S, bus } from './newtab/state.js';
import { autoScale } from './lib/layout-geometry.js';
import { brainEvents } from './lib/events.js';
import { applyBackground, applySettings } from './newtab/appearance.js';
import { openItemDialog } from './newtab/editor.js';
import { repositionFree, setEditing } from './newtab/free.js';
import { setupClock } from './newtab/hero.js';
import { openWidgetPicker, renderLayoutPicker, setupLayouts } from './newtab/layouts.js';
import { editGroup, editLink, renderDock, setupExternalDrop, setupPanelBehaviour } from './newtab/rail.js';
import { hides, toggleHold, setupDockHide } from './newtab/dock-hide.js';
import { setupCorner } from './newtab/corner.js';
import { setupPilotBadge } from './newtab/pilot-badge.js';
import { setupOmni } from './newtab/search.js';
import { setupUpdates } from './newtab/updates.js';
import { setupVoice } from './newtab/voice.js';
import { setupModeFabs } from './newtab/modes.js';
import { setupClean } from './newtab/clean.js';
import { setupWallContrast } from './newtab/wall-contrast.js';
import { setupKeys } from './newtab/keys.js';
import { setupPages } from './newtab/pages.js';
import { setupWake, updateWake } from './newtab/wake.js';
import { setupWindowControls } from './newtab/wincontrols.js';
import { setupImageReader } from './newtab/image-reader.js';
import { showRoute } from './newtab/route-request.js';
import { isFree, layoutCols, layoutSig, renderWidgets } from './newtab/widgets.js';

init();

// Busca por significado: indexa notas novas/alteradas em segundo plano.
let indexTimer;
function scheduleIndex(delay = 6000) {
  clearTimeout(indexTimer);
  if (!semanticOn(S.data.settings) || !embedConfig(S.data.settings).supported) return;
  indexTimer = setTimeout(() => {
    indexItems(S.data.settings, S.items).catch((e) => console.warn('NeuroTab: indexação por significado falhou', e.message));
  }, delay);
}

/** "Traçar rota até…" do botão direito abre a nova aba com ?route=destino. */
function routeFromUrl() {
  const q = new URLSearchParams(location.search);
  const to = (q.get('route') || '').trim().slice(0, 160);
  if (!to) return;
  history.replaceState(null, '', location.pathname);
  showRoute({ from: null, to: { name: to, query: to }, mode: 'driving' });
}

async function init() {
  initWindowManager();
  S.data = await loadData();
  initI18n(S.data.settings.lang);
  const speechReady = configureSpeech(S.data.settings, S.data.settings.voiceLang || LOCALE);
  S.items = await Brain.loadItems();
  const r = await chrome.storage.local.get(ACTIVE_KEY);
  S.activeId = S.data.groups.some((g) => g.id === r[ACTIVE_KEY]) ? r[ACTIVE_KEY] : S.data.groups[0].id;
  S.bgCache = await loadBg();
  applySettings();
  renderDock();
  renderWidgets();
  setupOmni();
  setupClock();
  setupWindowControls();
  setupImageReader();
  scheduleIndex(3000);
  routeFromUrl();

  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'local') return;
    if (changes[DATA_KEY]) {
      const prevLang = S.data.settings.lang;
      S.data = await loadData();
      if ((S.data.settings.lang || 'auto') !== (prevLang || 'auto')) { location.reload(); return; }
      configureSpeech(S.data.settings, S.data.settings.voiceLang || LOCALE).then(() => updateWake());
      if (!S.data.groups.some((g) => g.id === S.activeId)) S.activeId = S.data.groups[0].id;
      applySettings();
      renderDock();
      if (layoutSig() !== S.widgetsSig) renderWidgets();
      if (S.editing) renderLayoutPicker();
      bus.emit('data.changed', S.data);
      scheduleIndex();
      updateWake(true);
    }
    if (changes[BRAIN_KEY]) {
      const prev = S.items;
      S.items = changes[BRAIN_KEY].newValue || [];
      bus.emit('brain.changed', S.items);
      for (const [evt, it] of brainEvents(prev, S.items)) bus.emit(evt, it);
      scheduleIndex();
    }
    if (changes[BG_KEY]) { S.bgCache = changes[BG_KEY].newValue || null; applyBackground(); }
  });

  $('#addGroup').addEventListener('click', () => editGroup());
  $('#panelAdd').addEventListener('click', () => editLink());
  $('#pinDock').addEventListener('click', async () => {
    if (hides()) { toggleHold(); return; }
    S.data.settings.dockPinned = !S.data.settings.dockPinned;
    await saveData(S.data);
  });
  $('#editLayout').addEventListener('click', () => setEditing(!S.editing));
  $('#doneEdit').addEventListener('click', () => setEditing(false));
  $('#addWidget').addEventListener('click', openWidgetPicker);
  setupLayouts();
  setupPanelBehaviour();
  setupDockHide();
  setupCorner();
  setupPilotBadge(); // selo do NeuroPilot no 🧩 (0.9.4)
  let rz;
  let lastNarrow = innerWidth < 700;
  window.addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => {
      const narrow = innerWidth < 700;
      if (narrow !== lastNarrow) { lastNarrow = narrow; applySettings(); renderDock(); }
      const freeNow = isFree();
      if (freeNow !== document.body.classList.contains('free')) renderWidgets();
      else if (freeNow) repositionFree();
      else if (layoutCols() !== S.gridCols) renderWidgets();
      else if (S.autoSpans && Math.abs(autoScale($('#widgets').clientWidth) - S.autoScale) > 0.04) renderWidgets(); // automático: refaz as linhas na nova largura
    }, 150);
  });
  setupUpdates();
  setupVoice();
  setupModeFabs();
  setupClean();
  const wall = setupWallContrast(); // texto que se adapta ao papel de parede (0.9.3.9)
  bus.on('data.changed', () => wall.refresh());
  setupPages();
  setupKeys(); // atalhos de teclado (#75), depois que todos registraram as ações
  // Armazenamento (#68): limpeza automática (caches, áudios de reuniões antigos), no máximo 1×/dia
  setTimeout(() => import('./lib/storage-usage.js').then((m) => m.autoClean(S.data.settings)).catch(() => {}), 4000);
  setupWake();
  startIconizer(); // ícones desenhados no lugar dos emojis da interface (#51)
  speechReady.then(() => updateWake()); // reconhecimento no computador confirmado: troca de motor se precisar
  setupExternalDrop();

  const m = location.hash.match(/item=([\w]+)/);
  if (m) {
    const it = S.items.find((x) => x.id === m[1]);
    if (it) openItemDialog(it);
    history.replaceState(null, '', location.pathname);
  }
  // Tour (0.9.7.9): na primeira vez, ou a pedido (#tour, vindo das Configurações)
  setTimeout(() => import('./lib/tour.js').then(async (tour) => {
    const { NEWTAB_TOUR } = await import('./lib/tour-steps.js');
    if (location.hash === '#tour') {
      history.replaceState(null, '', location.pathname);
      await tour.setTour({ newtab: await tour.runTour(NEWTAB_TOUR) });
    } else await tour.maybeTour('newtab', NEWTAB_TOUR, { invite: '👋 Novo: um tour rápido pela NeuroTab.' });
  }).catch(() => {}), 1200);
}
