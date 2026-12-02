// Dock de atalhos do Modo Clean (0.9.3.9, #87 parte 3). Usada na nova aba e na prévia das Configurações.
// Grupos viram pastas: clique abre um leque (ou painel em grade) com os atalhos do grupo.
import { paintSurface, surfaceVars } from '../lib/surface.js';
import { groupIconEl } from '../lib/group-icons.js';
import { h } from '../lib/ui.js';
import { t } from '../lib/i18n.js';
import { dockItems } from '../lib/clean.js';

let openPop = null;
function closePop() { openPop?.remove(); openPop?.__btn?.setAttribute('aria-expanded', 'false'); openPop = null; }

/**
 * Desenha a dock em `box`.
 * opts: { iconEl(link) → elemento, open(url, event), preview: true na prévia (não abre nada) }
 */
export function renderDock(box, data, dock, opts) {
  closePop();
  box.className = `cl-dock${opts.normal ? ' normal' : ''} pos-${dock.position} al-${dock.align} bg-${dock.bg}${dock.border ? ' bordered' : ''}${dock.magnify ? ' magnify' : ''}${dock.labels ? ' labels' : ''}${dock.behavior !== 'always' && !opts.preview ? ` autohide${dock.behavior === 'vanish' ? ' vanish' : ''}` : ''}`;
  box.style.setProperty('--dk-size', `${dock.size}px`);
  box.style.setProperty('--dk-gap', `${dock.gap}px`);
  paintSurface(box, dock, 'dk'); // --dk-alpha, --dk-base e texto legível sobre a cor própria
  box.setAttribute('aria-label', t('Dock de atalhos'));
  const items = dockItems(data, dock);
  const bar = h('div', { class: 'dk-bar', role: 'toolbar', 'aria-orientation': ['left', 'right'].includes(dock.position) ? 'vertical' : 'horizontal' });
  const linkBtn = (l, cls = 'dk-item') => {
    const name = l.title || l.url;
    const a = h('a', { class: cls, href: l.url, title: name, 'aria-label': name, 'data-id': l.id }, h('span', { class: 'dk-ic' }, opts.iconEl(l)), h('span', { class: 'dk-name' }, name));
    a.addEventListener('click', (e) => {
      if (opts.preview) { e.preventDefault(); return; }
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return;
      e.preventDefault();
      closePop();
      opts.open(l.url, e);
    });
    return a;
  };
  for (const it of items) {
    if (it.kind === 'link') { bar.append(linkBtn(it.link)); continue; }
    const g = it.group;
    const btn = h('button', { type: 'button', class: 'dk-item dk-folder', title: g.name, 'aria-label': `${g.name} (${it.links.length})`, 'aria-haspopup': 'true', 'aria-expanded': 'false', 'data-group': g.id },
      h('span', { class: 'dk-ic dk-folder-ic' }, h('span', { class: 'dk-emoji' }, groupIconEl(g.icon || '📁', opts.iconStyle || 'emoji')), it.links.length ? h('span', { class: 'dk-count' }, String(it.links.length)) : ''),
      h('span', { class: 'dk-name' }, g.name));
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (openPop?.__btn === btn) { closePop(); return; }
      closePop();
      // menu (lista/grade) ou janela larga, do tamanho da dock; o fundo segue o da dock (0.9.3.13)
      const kind = dock.open === 'window' ? 'window grid' : dock.open === 'grid' ? 'grid' : 'fan';
      const pop = h('div', { class: `dk-pop ${kind} pos-${dock.position} bg-${dock.bg}${dock.border ? ' bordered' : ''}`, role: 'menu', 'aria-label': g.name, style: Object.entries(surfaceVars(dock, 'dk')).map(([k, v]) => `${k}:${v}`).join(';') },
        h('div', { class: 'dk-pop-h' }, `${g.icon || '📁'} ${g.name}`, dock.open === 'window' ? h('small', { class: 'muted' }, ` · ${it.links.length}`) : ''),
        ...(it.links.length ? it.links.map((l, i) => { const a = linkBtn(l, 'dk-pop-item'); a.style.setProperty('--i', String(i)); return a; }) : [h('p', { class: 'muted small' }, t('Grupo vazio'))]));
      pop.__btn = btn;
      btn.setAttribute('aria-expanded', 'true');
      (opts.popHost || box).append(pop);
      if (dock.open === 'window') placeWindow(pop, bar, dock.position); else placePop(pop, btn, dock.position);
      openPop = pop;
      pop.querySelector('a')?.focus({ preventScroll: true });
    });
    bar.append(btn);
  }
  if (!items.length) bar.append(h('span', { class: 'muted small dk-empty' }, t('Sem atalhos para mostrar')));
  box.replaceChildren(bar);
  // ímã: o ícone sob o mouse cresce e os vizinhos um pouco (estilo macOS)
  if (dock.magnify) {
    const vertical = ['left', 'right'].includes(dock.position);
    // Centros pelo layout (offsetLeft/Top), que não mudam com o aumento: medir o retângulo já aumentado
    // fazia os ícones "tremerem" (cada aumento mudava o centro, que mudava o aumento…).
    let raf = 0;
    let last = null;
    const apply = () => {
      raf = 0;
      if (!last) return;
      const br = bar.getBoundingClientRect();
      const pos = vertical ? last.clientY - br.top : last.clientX - br.left;
      for (const el of bar.children) {
        const c = vertical ? el.offsetTop + el.offsetHeight / 2 : el.offsetLeft + el.offsetWidth / 2;
        const d = Math.abs(pos - c) / (dock.size * 1.8);
        const k = Math.max(0, 1 - d);
        el.style.setProperty('--dk-scale', (1 + 0.32 * k * k * (3 - 2 * k)).toFixed(3)); // suave (smoothstep)
      }
    };
    bar.addEventListener('mousemove', (e) => { last = e; if (!raf) raf = requestAnimationFrame(apply); });
    bar.addEventListener('mouseleave', () => { last = null; cancelAnimationFrame(raf); raf = 0; for (const el of bar.children) el.style.removeProperty('--dk-scale'); });
  }
}

function placePop(pop, btn, position) {
  const r = btn.getBoundingClientRect();
  const host = pop.offsetParent?.getBoundingClientRect() || { left: 0, top: 0 };
  const pw = pop.offsetWidth;
  const ph = pop.offsetHeight;
  let x;
  let y;
  if (position === 'bottom') { x = r.left + r.width / 2 - pw / 2; y = r.top - ph - 10; }
  else if (position === 'top') { x = r.left + r.width / 2 - pw / 2; y = r.bottom + 10; }
  else if (position === 'left') { x = r.right + 10; y = r.top + r.height / 2 - ph / 2; }
  else { x = r.left - pw - 10; y = r.top + r.height / 2 - ph / 2; }
  x = Math.max(8, Math.min(innerWidth - pw - 8, x));
  y = Math.max(8, Math.min(innerHeight - ph - 8, y));
  pop.style.left = `${x - host.left}px`;
  pop.style.top = `${y - host.top}px`;
}

/** Janela larga: mesma largura da dock (ou altura, nas laterais), encostada nela. */
function placeWindow(pop, bar, position) {
  const r = bar.getBoundingClientRect();
  const host = pop.offsetParent?.getBoundingClientRect() || { left: 0, top: 0 };
  const vertical = position === 'left' || position === 'right';
  if (vertical) {
    const w = Math.min(640, innerWidth - r.width - 48);
    pop.style.width = `${Math.max(320, w)}px`;
    pop.style.height = `${Math.max(260, Math.min(innerHeight - 16, r.height))}px`;
  } else {
    pop.style.width = `${Math.max(420, Math.min(innerWidth - 16, r.width))}px`;
    pop.style.maxHeight = `${Math.round(innerHeight * 0.6)}px`;
  }
  const pw = pop.offsetWidth;
  const ph = pop.offsetHeight;
  let x;
  let y;
  if (position === 'bottom') { x = r.left + r.width / 2 - pw / 2; y = r.top - ph - 10; }
  else if (position === 'top') { x = r.left + r.width / 2 - pw / 2; y = r.bottom + 10; }
  else if (position === 'left') { x = r.right + 10; y = r.top + r.height / 2 - ph / 2; }
  else { x = r.left - pw - 10; y = r.top + r.height / 2 - ph / 2; }
  x = Math.max(8, Math.min(innerWidth - pw - 8, x));
  y = Math.max(8, Math.min(innerHeight - ph - 8, y));
  pop.style.left = `${x - host.left}px`;
  pop.style.top = `${y - host.top}px`;
}

document.addEventListener('click', (e) => { if (openPop && !openPop.contains(e.target)) closePop(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && openPop) { const b = openPop.__btn; closePop(); b?.focus(); } });
