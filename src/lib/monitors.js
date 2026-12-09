// NeuroTab — vários monitores (0.9.8.1). Puro, para os testes; quem lê a tela é lib/monitor-view.js.
//
// Cada monitor ganha uma "impressão digital" (tamanho, escala e posição). Com "Configurações por monitor" ligado,
// cada um pode ter itens próprios (fundo, qualidade do fundo animado, widgets, tamanho, dock, grupo inicial);
// o que não for próprio vem do padrão. A nova aba e as Configurações abertas num monitor enxergam a versão
// "efetiva" dos dados (applyView) e, ao salvar, o que é próprio volta para o perfil do monitor (splitView).

export const MON_MAX = 12;
/** Itens que um monitor pode ter próprios e os campos de settings que cada um cobre. */
export const MON_GROUPS = {
  bg: ['bgEnabled', 'bgMode', 'slideSource', 'slideInterval', 'bgDim', 'bgColor', 'themeWall', 'anim', 'video'],
  quality: [], // só anim.quality (tratado à parte)
  widgets: ['widgets', 'layoutMode', 'freeFixed', 'pages', 'page', 'layoutLock', 'activeLayout'],
  zoom: ['uiZoom'],
  dock: ['dockPosition', 'dockPinned', 'dockMode', 'dockHideDelay'],
  group: [], // o grupo de atalhos aberto (guardado à parte, ver activeKeyFor)
};
export const MON_GROUP_IDS = Object.keys(MON_GROUPS);
export const MON_GROUP_LABEL = {
  bg: 'Fundo', quality: 'Qualidade do fundo animado', widgets: 'Widgets e posições', zoom: 'Tamanho (zoom)', dock: 'Dock', group: 'Grupo de atalhos inicial',
};
export const ZOOMS = [67, 75, 80, 90, 100, 110, 125, 150, 175];

export const MONITORS_DEFAULT = { on: false, autoArrange: true, panorama: false, list: {} };

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));

/** Hash curto e estável (FNV-1a) para o id do monitor. */
function hash(s) {
  let h = 0x811c9dc5;
  for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

/**
 * Impressão digital a partir do que a tela informa: { w, h, dpr, left, top, label, primary }.
 * left/top podem faltar (null): aí o monitor é reconhecido só pelo tamanho e pela escala.
 */
export function monitorSig(x = {}) {
  const w = Math.round(num(x.w ?? x.width)); const h = Math.round(num(x.h ?? x.height));
  const dpr = Math.round(num(x.dpr ?? x.devicePixelRatio, 1) * 100) / 100 || 1;
  const pos = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Math.round(Number(v)));
  const left = pos(x.left ?? x.availLeft); const top = pos(x.top ?? x.availTop);
  return { w, h, dpr, left, top, label: clip(x.label, 60), primary: x.primary === true || x.isPrimary === true };
}
export const monitorId = (sig) => 'm' + hash(`${sig.w}x${sig.h}@${sig.dpr}|${sig.left ?? '?'},${sig.top ?? '?'}`);

export function sanitizeMonitor(m, id) {
  if (!m || typeof m !== 'object') return null;
  const own = (Array.isArray(m.own) ? m.own : []).filter((g) => MON_GROUP_IDS.includes(g));
  const over = m.over && typeof m.over === 'object' ? m.over : {};
  const o = {};
  for (const g of own) {
    if (g === 'quality') { if (typeof over.quality === 'string') o.quality = over.quality.slice(0, 10); continue; }
    if (g === 'group') { if (typeof over.group === 'string') o.group = over.group.slice(0, 60); continue; }
    if (over[g] && typeof over[g] === 'object') {
      o[g] = {};
      for (const f of MON_GROUPS[g]) if (over[g][f] !== undefined) o[g][f] = clone(over[g][f]);
    }
  }
  const sig = monitorSig(m);
  return {
    id: typeof id === 'string' && /^m[a-z0-9]{1,12}$/.test(id) ? id : monitorId(sig),
    name: clip(m.name, 40), label: sig.label, w: sig.w, h: sig.h, dpr: sig.dpr, left: sig.left, top: sig.top, primary: sig.primary,
    seen: num(m.seen), own: [...new Set(own)], over: o,
  };
}

export function sanitizeMonitors(x) {
  const o = x && typeof x === 'object' ? x : {};
  const list = {};
  const entries = Object.entries(o.list && typeof o.list === 'object' ? o.list : {})
    .map(([id, m]) => sanitizeMonitor(m, id)).filter((m) => m && m.w > 0 && m.h > 0)
    .sort((a, b) => b.seen - a.seen).slice(0, MON_MAX);
  for (const m of entries) list[m.id] = m;
  return { on: o.on === true, autoArrange: o.autoArrange !== false, panorama: o.panorama === true, list };
}

/** Reconhece o monitor: mesmo id; ou o único com o mesmo nome e tamanho (mudou de posição); ou, sem posição, o único com o mesmo tamanho e escala. */
export function matchMonitor(monitors, sig) {
  const list = Object.values(sanitizeMonitors(monitors).list);
  const id = monitorId(sig);
  const exact = list.find((m) => m.id === id);
  if (exact) return exact;
  // dois monitores iguais lado a lado são comuns: com as duas posições conhecidas e diferentes, é outro monitor
  // quase igual (arredondamento do zoom da aba, que no Firefox também muda o tamanho da tela em pixels da página)
  const near = (a, b, tol) => a != null && b != null && Math.abs(a - b) <= tol;
  const close = list.filter((m) => near(m.w, sig.w, Math.max(4, m.w * 0.015)) && near(m.h, sig.h, Math.max(4, m.h * 0.015)) && near(m.dpr, sig.dpr, 0.05)
    && (m.left == null || sig.left == null || (near(m.left, sig.left, Math.max(4, m.w * 0.015)) && near(m.top, sig.top, Math.max(4, m.h * 0.015)))));
  if (close.length === 1) return close[0];
  if (sig.label) { const byLabel = list.filter((m) => m.label && m.label === sig.label && m.w === sig.w && m.h === sig.h); if (byLabel.length === 1) return byLabel[0]; }
  const same = list.filter((m) => m.w === sig.w && m.h === sig.h && m.dpr === sig.dpr && (m.left == null || sig.left == null));
  if (same.length === 1) return same[0];
  return null;
}

/** Nome para mostrar. */
export function monitorName(m, tr = (s) => s) {
  if (!m) return '';
  return m.name || m.label || `${tr('Monitor')} ${Math.round(m.w * m.dpr)}×${Math.round(m.h * m.dpr)}${m.primary ? ` (${tr('principal')})` : ''}`;
}

/** Forma do monitor: vertical, ultrawide ou normal. */
export function shapeOf(m) {
  const r = m.w / Math.max(1, m.h);
  return r < 0.9 ? 'vertical' : r > 2.2 ? 'ultrawide' : 'normal';
}

/** Widgets arrumados para um monitor vertical (mais largos, em grade) ou ultrawide (mais estreitos, mais por linha). */
export function arrangeFor(shape, settings) {
  const base = { widgets: clone(settings.widgets || []), layoutMode: settings.layoutMode || 'grid', freeFixed: clone(settings.freeFixed || {}) };
  if (shape === 'vertical') {
    base.layoutMode = 'grid';
    base.widgets = base.widgets.map((w) => ({ ...w, w: (w.w || 6) >= 6 ? 12 : 6 }));
  } else if (shape === 'ultrawide') {
    if (base.layoutMode === 'free') base.layoutMode = 'auto';
    base.widgets = base.widgets.map((w) => ({ ...w, w: Math.max(3, Math.round((w.w || 6) * 2 / 3)) }));
  }
  return base;
}

/** Acrescenta/atualiza o monitor visto agora. Devolve { monitors, mon, isNew }. */
export function registerMonitor(monitors0, sig, settings, now = Date.now()) {
  const monitors = sanitizeMonitors(monitors0);
  let mon = matchMonitor(monitors, sig);
  const isNew = !mon;
  if (!mon) {
    mon = sanitizeMonitor({ ...sig, seen: now, own: [], over: {} });
    const shape = shapeOf(mon);
    if (monitors.autoArrange && shape !== 'normal') { mon.own.push('widgets'); mon.over.widgets = arrangeFor(shape, settings); }
    // limite: sai o visto há mais tempo
    const ids = Object.values(monitors.list).sort((a, b) => a.seen - b.seen).map((m) => m.id);
    while (ids.length >= MON_MAX) delete monitors.list[ids.shift()];
  } else {
    const keep = { ...mon };
    mon = { ...keep, ...(sig.left != null ? { left: sig.left, top: sig.top } : {}), label: sig.label || keep.label, primary: sig.primary || keep.primary, seen: now };
    if (mon.id !== monitorId({ ...mon })) { delete monitors.list[keep.id]; mon.id = monitorId({ ...mon }); } // mudou de posição: novo id
  }
  monitors.list[mon.id] = mon;
  return { monitors, mon, isNew };
}

/** Passa a ter (ou deixa de ter) um item próprio. Ao ligar, começa com os valores de agora. */
export function setOwn(monitors0, id, group, on, settings, activeGroup = '') {
  const monitors = sanitizeMonitors(monitors0);
  const m = monitors.list[id];
  if (!m || !MON_GROUP_IDS.includes(group)) return monitors;
  m.own = m.own.filter((g) => g !== group);
  delete m.over[group];
  if (on) {
    m.own.push(group);
    if (group === 'quality') m.over.quality = settings.anim?.quality || 'auto';
    else if (group === 'group') m.over.group = activeGroup || '';
    else m.over[group] = Object.fromEntries(MON_GROUPS[group].filter((f) => settings[f] !== undefined).map((f) => [f, clone(settings[f])]));
  }
  return monitors;
}

const owns = (m, g) => !!m?.own?.includes(g);

/** Os dados como este monitor os vê. data = { settings, … } já normalizado. */
export function applyView(data, monId) {
  const ms = sanitizeMonitors(data?.settings?.monitors);
  const m = ms.on ? ms.list[monId] : null;
  if (!m || !m.own.length) return data;
  const out = { ...data, settings: { ...data.settings } };
  const s = out.settings;
  for (const g of m.own) {
    if (!MON_GROUPS[g].length) continue;
    for (const f of MON_GROUPS[g]) if (m.over[g]?.[f] !== undefined) s[f] = clone(m.over[g][f]);
  }
  if (owns(m, 'bg') && s.anim) s.anim = { ...s.anim, formulas: clone(data.settings.anim?.formulas || []) }; // fórmulas salvas valem para todos
  if (owns(m, 'quality') && m.over.quality) s.anim = { ...(s.anim || {}), quality: m.over.quality };
  return out;
}

/**
 * O contrário: separa o que é próprio do monitor. eff = dados efetivos (como a tela os vê e mudou);
 * base = o que está guardado agora. Devolve os dados a guardar.
 */
export function splitView(eff, base, monId) {
  const ms = sanitizeMonitors(eff?.settings?.monitors);
  // a lista de monitores vem do que está guardado (outra aba pode ter registrado um monitor agora há pouco)
  const keep = (list) => {
    const bl = sanitizeMonitors(base?.settings?.monitors).list;
    return base ? { ...bl, ...(list[monId] && bl[monId] ? { [monId]: list[monId] } : {}) } : list;
  };
  const m = ms.on ? ms.list[monId] : null;
  if (!m || !m.own.length) {
    if (!base) return eff;
    return { ...eff, settings: { ...eff.settings, monitors: { ...ms, list: keep(ms.list) } } };
  }
  const out = { ...eff, settings: { ...eff.settings } };
  const s = out.settings; const b = base?.settings || {};
  for (const g of m.own) {
    if (!MON_GROUPS[g].length) continue;
    m.over[g] = {};
    for (const f of MON_GROUPS[g]) {
      if (s[f] !== undefined) m.over[g][f] = clone(s[f]);
      if (b[f] !== undefined) s[f] = clone(b[f]); else delete s[f];
    }
  }
  if (owns(m, 'bg')) { // as fórmulas salvas continuam no padrão (valem para todos os monitores)
    const fx = clone(eff.settings.anim?.formulas || []);
    if (m.over.bg.anim) m.over.bg.anim = { ...m.over.bg.anim, formulas: [] };
    s.anim = { ...(s.anim || {}), formulas: fx };
  }
  if (owns(m, 'quality')) {
    m.over.quality = eff.settings.anim?.quality || 'auto';
    if (!owns(m, 'bg')) s.anim = { ...(s.anim || {}), quality: b.anim?.quality ?? 'auto' };
  }
  ms.list[m.id] = m;
  s.monitors = { ...ms, list: keep(ms.list) };
  return out;
}

export const activeKeyFor = (key, monitors, monId) => {
  const ms = sanitizeMonitors(monitors);
  return ms.on && owns(ms.list[monId], 'group') ? `${key}@${monId}` : key;
};
export const bgKeyFor = (key, monitors, monId) => {
  const ms = sanitizeMonitors(monitors);
  return ms.on && owns(ms.list[monId], 'bg') ? `${key}@${monId}` : key;
};

/**
 * Panorâmica: que pedaço da imagem este monitor mostra. Monitores com posição conhecida formam o "desktop";
 * a imagem cobre o desktop inteiro (como background-size: cover) e cada tela mostra a sua parte.
 * Devolve { size: [w, h], pos: [x, y] } em pixels da página, ou null (sem dados suficientes).
 */
export function panoramaSlice(monitors0, monId, img, view) {
  const ms = sanitizeMonitors(monitors0);
  const all = Object.values(ms.list).filter((m) => m.left != null && m.top != null && !owns(m, 'bg'));
  const cur = ms.list[monId];
  if (!ms.panorama || all.length < 2 || !cur || cur.left == null || owns(cur, 'bg') || !img?.w || !img?.h) return null;
  const bx = Math.min(...all.map((m) => m.left)); const by = Math.min(...all.map((m) => m.top));
  const bw = Math.max(...all.map((m) => m.left + m.w)) - bx; const bh = Math.max(...all.map((m) => m.top + m.h)) - by;
  const sc = Math.max(bw / img.w, bh / img.h);
  const iw = img.w * sc; const ih = img.h * sc;
  const ox = (bw - iw) / 2; const oy = (bh - ih) / 2;
  const f = (view?.w || cur.w) / cur.w;
  const px = cur.left - bx - ox; const py = cur.top - by - oy;
  const r = (v) => Math.round(v * 100) / 100 + 0; // + 0: sem -0
  return { size: [r(iw * f), r(ih * f)], pos: [r(-px * f), r(-py * f)], desk: { x: bx, y: by, w: bw, h: bh } };
}
