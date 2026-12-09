// NeuroTab — Aparência da nova aba: tema, barra lateral, plano de fundo e slides de fotos (Bing/NASA/pasta).
import { withKey } from './keys.js';
import { applyLiveBackground } from './anim-bg.js';
import { $, $$, h } from '../lib/ui.js';
import { photoList, photoUrl, preload } from '../lib/photos.js';
import { t } from '../lib/i18n.js';
import { applyLook, themeOf } from '../lib/theme.js';
import { themeWallPath } from '../lib/palettes.js';
import { paintSurface } from '../lib/surface.js';
import { sanitizeWidgetBg } from '../lib/store.js';
import { S, heroEl, omniEl } from './state.js';
import { dockPos, openPanel } from './rail.js';
import { applyDockMode } from './dock-hide.js';
import { applyCorner } from './corner.js';
import { paintTiles } from '../lib/tiles.js';
import { panoramaSlice } from '../lib/monitors.js';
import { currentMonitorId } from '../lib/monitor-view.js';

// ---------- Aparência ----------
export function applySettings() {
  const s = S.data.settings;
  const root = document.documentElement.style;
  root.setProperty('--cols', s.columns);
  paintTiles(document.documentElement, s);
  root.setProperty('--dim', s.bgDim);
  // Cor de fundo própria só se a pessoa trocou a padrão; senão vale a do tema.
  if (s.bgColor && !/^#141418$/i.test(s.bgColor)) root.setProperty('--bg-color', s.bgColor);
  else root.removeProperty('--bg-color');
  applyLook(s);
  // fundo dos widgets com as opções da dock (0.9.3.14)
  const wb = sanitizeWidgetBg(s.widgetBg);
  const de = document.documentElement;
  if (wb.custom) {
    de.dataset.wbg = wb.bg;
    de.dataset.wbborder = wb.border ? '1' : '0';
    const v = paintSurface(de, wb, 'wb');
    if ('--wb-text' in v) de.dataset.wbtext = '1'; else delete de.dataset.wbtext;
  } else {
    for (const k of ['wbg', 'wbborder', 'wbtext']) delete de.dataset[k];
    paintSurface(de, { bg: 'none', colorOn: false }, 'wb');
  }
  const b = document.body.classList;
  const pos = dockPos();
  ['left', 'right', 'top', 'bottom'].forEach((p) => b.toggle('dock-' + p, pos === p));
  b.toggle('narrow', innerWidth < 700);
  const lateral = pos === 'left' || pos === 'right';
  b.toggle('pinned', lateral && s.dockPinned && s.dockMode === 'always');
  applyDockMode();
  applyCorner();
  heroEl.hidden = !s.showClock;
  omniEl.hidden = !s.showSearch;
  $('#omni').placeholder = withKey('Pesquisar atalhos, notas ou na internet…  (Ctrl+K)', 'search', 'Ctrl+K');
  $('#dockHandle').title = withKey('Mostrar atalhos (Ctrl+.)', 'dock', 'Ctrl+.');
  $('#addGroup').hidden = !s.showAddButtons;
  $('#panelAdd').hidden = !s.showAddButtons;
  if (lateral && s.dockPinned && s.dockMode === 'always') openPanel(S.activeId, true);
  applyZoom(s.uiZoom);
  applyBackground();
}

// Tamanho da nova aba (0.9.8.1): o zoom desta aba (como Ctrl +/−), só nela; pode ser próprio de cada monitor.
let zoomNow = 100;
async function applyZoom(z = 100) {
  if (z === zoomNow) return;
  zoomNow = z;
  try {
    const tab = await chrome.tabs.getCurrent();
    if (!tab?.id) return;
    await chrome.tabs.setZoomSettings?.(tab.id, { mode: 'automatic', scope: 'per-tab' }).catch(() => {});
    await chrome.tabs.setZoom(tab.id, z / 100);
  } catch (e) { console.warn('NeuroTab: zoom da aba', e?.message || e); }
}

export function applyBackground() {
  const s = S.data.settings;
  const slides = s.bgEnabled && s.bgMode === 'slides';
  const live = s.bgEnabled && (s.bgMode === 'anim' || s.bgMode === 'video'); // 0.9.8.0: fundo animado ou vídeo
  applyLiveBackground(s);
  // fundo do tema (0.9.4.3): vem com a extensão e vale no lugar da imagem própria
  const themeWall = !slides && !live && s.bgEnabled && s.themeWall ? chrome.runtime.getURL(themeWallPath(themeOf(s))) : null;
  const want = themeWall || (!slides && !live && S.bgCache && s.bgEnabled ? S.bgCache : null);
  document.body.classList.toggle('theme-wall', !!themeWall);
  if (want !== applyBackground.last) {
    applyBackground.last = want;
    $('#bg').style.backgroundImage = want ? `url("${want}")` : 'none';
  }
  applyPanorama(want && !themeWall ? want : null);
  const key = slides ? `${s.slideSource}|${s.slideInterval}` : '';
  if (key === slideshow.key) return;
  slideshow.key = key;
  clearTimeout(slideshow.timer);
  if (!slides) {
    $$('.bgl').forEach((l) => l.classList.remove('on'));
    $('#bgCredit').hidden = true;
    return;
  }
  startSlideshow();
}

// Panorâmica (0.9.8.1): uma imagem só, esticada entre os monitores; cada tela mostra o seu pedaço.
const imgDims = { url: '', w: 0, h: 0 };
async function applyPanorama(url) {
  const el = $('#bg');
  const s = S.data.settings;
  const reset = () => { el.style.backgroundSize = ''; el.style.backgroundPosition = ''; document.body.classList.remove('bg-panorama'); };
  if (!url || !s.monitors?.panorama || !s.monitors?.on) return reset();
  if (imgDims.url !== url) {
    const img = new Image();
    img.src = url;
    try { await img.decode(); } catch { return reset(); }
    Object.assign(imgDims, { url, w: img.naturalWidth, h: img.naturalHeight });
  }
  const sl = panoramaSlice(s.monitors, currentMonitorId(), imgDims, { w: innerWidth, h: innerHeight });
  if (!sl) return reset();
  el.style.backgroundSize = `${sl.size[0]}px ${sl.size[1]}px`;
  el.style.backgroundPosition = `${sl.pos[0]}px ${sl.pos[1]}px`;
  document.body.classList.add('bg-panorama');
}
addEventListener('resize', () => { if (document.body.classList.contains('bg-panorama')) applyPanorama(applyBackground.last); });

const slideshow = { key: '', list: [], i: 0, timer: null, front: null };
async function startSlideshow() {
  const s = S.data.settings;
  slideshow.list = await photoList(s.slideSource);
  const L = slideshow.list;
  for (let k = L.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [L[k], L[j]] = [L[j], L[k]]; }
  slideshow.i = 0;
  if (!L.length) {
    const cr = $('#bgCredit');
    const msg = s.slideSource === 'local' ? t('Sem fotos para o slide — adicione em Configurações → Plano de fundo.') : '';
    cr.hidden = !msg;
    cr.classList.add('msg');
    cr.textContent = msg;
    return;
  }
  nextSlide();
}

async function nextSlide() {
  const L = slideshow.list;
  if (!L.length) return;
  const p = L[slideshow.i++ % L.length];
  const url = await photoUrl(p);
  if (url && (await preload(url))) {
    const layers = $$('.bgl');
    const back = slideshow.front === layers[0] ? layers[1] : layers[0];
    back.style.backgroundImage = `url("${url}")`;
    back.classList.add('on');
    slideshow.front?.classList.remove('on');
    slideshow.front = back;
    const cr = $('#bgCredit');
    cr.hidden = p.kind !== 'web';
    cr.classList.remove('msg');
    if (p.kind === 'web') {
      const label = `${p.title ? p.title + ' · ' : ''}${p.credit}`;
      cr.replaceChildren(h('a', { href: p.link || '#', target: '_blank', rel: 'noopener', title: label, 'aria-label': label },
        h('span', { class: 'cr-ic', 'aria-hidden': 'true' }, '📷'), h('span', { class: 'cr-txt' }, label)));
    }
  }
  clearTimeout(slideshow.timer);
  slideshow.timer = setTimeout(nextSlide, Math.max(0.25, S.data.settings.slideInterval || 5) * 60e3);
}
