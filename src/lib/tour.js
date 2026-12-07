// NeuroTab — tour (0.9.7.9): destaca uma parte da tela por vez, com um balão explicando o que ela faz.
// Sem biblioteca. Pula as paradas cujo alvo não está na tela (cada pessoa monta a nova aba do seu jeito).
// Teclado: → / Enter avança, ← volta, Esc pula. Tudo é texto em português traduzido pelo i18n da página.
import { h } from './ui.js';
import { t } from './i18n.js';

export const TOUR_KEY = 'nt_tour'; // { newtab, options: 'done'|'skipped', auto, invite, off }

/** Estado guardado. */
export async function tourState() {
  return (await chrome.storage.local.get(TOUR_KEY))[TOUR_KEY] || {};
}

export async function setTour(patch) {
  const cur = await tourState();
  await chrome.storage.local.set({ [TOUR_KEY]: { ...cur, ...patch } });
}

/** Deve abrir sozinho? 'auto' (instalou agora), 'invite' (já usava: só um convite) ou ''. */
export function tourMode(st, which) {
  if (st.off || st[which]) return '';
  if (st.auto) return 'auto';
  if (st.invite && !st.invited?.[which]) return 'invite';
  return '';
}

/** Só as paradas que dá para mostrar: sem alvo (centralizadas) ou com o alvo visível. */
export function visibleSteps(steps, doc = document) {
  return steps.filter((s) => {
    if (!s.target) return true;
    const el = doc.querySelector(s.target);
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  });
}

/**
 * Roda o tour. steps: [{ target?, title, text, before?() }]. Devolve uma promessa com 'done' ou 'skipped'.
 */
export function runTour(allSteps, { label = 'Tour' } = {}) {
  return new Promise((resolve) => {
    document.querySelector('.tour')?.remove();
    let steps = visibleSteps(allSteps);
    if (!steps.length) { resolve('done'); return; }
    let i = 0;
    const prevFocus = document.activeElement;
    const hole = h('div', { class: 'tour-hole', 'aria-hidden': 'true' });
    const title = h('h2', { class: 'tour-title', id: 'tourTitle' });
    const text = h('p', { class: 'tour-text', id: 'tourText' });
    const count = h('span', { class: 'tour-count' });
    const back = h('button', { type: 'button', class: 'btn', onclick: () => show(i - 1) }, t('Voltar'));
    const next = h('button', { type: 'button', class: 'btn primary', onclick: () => (i >= steps.length - 1 ? end('done') : show(i + 1)) });
    const skip = h('button', { type: 'button', class: 'btn ghost tour-skip', onclick: () => end('skipped') }, t('Pular o tour'));
    const bubble = h('div', { class: 'tour-bubble', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tourTitle', 'aria-describedby': 'tourText' },
      count, title, text, h('div', { class: 'tour-actions' }, skip, h('span', { class: 'spacer' }), back, next));
    const root = h('div', { class: 'tour', 'aria-label': t(label) }, hole, bubble);
    // clique fora do balão não faz nada (para não sair sem querer); Esc pula
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); end('skipped'); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); next.click(); }
      else if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); show(i - 1); }
      else if (e.key === 'Tab') { // foco preso no balão
        const f = [...bubble.querySelectorAll('button:not([disabled])')];
        if (!f.length) return;
        const k = f.indexOf(document.activeElement);
        if (e.shiftKey && k <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && k === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    };
    const place = () => {
      const s = steps[i];
      const el = s.target && document.querySelector(s.target);
      const vw = innerWidth, vh = innerHeight, pad = 8;
      if (!el) {
        hole.style.cssText = `left:${vw / 2}px;top:${vh / 2}px;width:0;height:0`;
        bubble.classList.add('center');
        bubble.style.left = bubble.style.top = '';
        return;
      }
      bubble.classList.remove('center');
      const r = el.getBoundingClientRect();
      const x = Math.max(4, r.left - pad), y = Math.max(4, r.top - pad);
      const w = Math.min(vw - 8, r.width + pad * 2), hh = Math.min(vh - 8, r.height + pad * 2);
      hole.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${hh}px`;
      const b = bubble.getBoundingClientRect();
      if (hh > vh * 0.55) { // alvo grande (ex.: todos os widgets): balão embaixo, no meio, sem cobrir o começo dele
        bubble.style.left = Math.max(12, vw / 2 - b.width / 2) + 'px';
        bubble.style.top = Math.max(8, vh - b.height - 24) + 'px';
        return;
      }
      const below = y + hh + 12, above = y - b.height - 12;
      let top = below + b.height <= vh - 8 ? below : above >= 8 ? above : Math.max(8, Math.min(vh - b.height - 8, y + 12));
      let left = Math.min(vw - b.width - 12, Math.max(12, x + w / 2 - b.width / 2));
      if (top === Math.max(8, Math.min(vh - b.height - 8, y + 12)) && w < vw / 2) { // ao lado, se não couber em cima nem embaixo
        left = x + w + 12 + b.width <= vw ? x + w + 12 : Math.max(12, x - b.width - 12);
      }
      bubble.style.left = left + 'px';
      bubble.style.top = top + 'px';
    };
    async function show(k) {
      steps = visibleSteps(allSteps);
      i = Math.max(0, Math.min(steps.length - 1, k));
      const s = steps[i];
      await s.before?.();
      const el = s.target && document.querySelector(s.target);
      el?.scrollIntoView?.({ block: 'center', inline: 'nearest' });
      title.textContent = t(s.title);
      text.textContent = t(s.text);
      count.textContent = `${i + 1} / ${steps.length}`;
      back.disabled = i === 0;
      next.textContent = i >= steps.length - 1 ? t('Concluir') : t('Próximo');
      requestAnimationFrame(place);
      next.focus();
    }
    function end(how) {
      removeEventListener('keydown', onKey, true);
      removeEventListener('resize', place);
      removeEventListener('scroll', place, true);
      root.remove();
      prevFocus?.focus?.();
      resolve(how);
    }
    addEventListener('keydown', onKey, true);
    addEventListener('resize', place);
    addEventListener('scroll', place, true);
    document.body.append(root);
    show(0);
  });
}

/** Convite discreto (para quem já usava): "Fazer o tour" / "Agora não". */
export function tourInvite(text, onYes, onNo) {
  document.querySelector('.tour-invite')?.remove();
  const box = h('div', { class: 'tour-invite', role: 'status' },
    h('span', {}, text),
    h('button', { type: 'button', class: 'btn primary sm', onclick: () => { box.remove(); onYes(); } }, t('Fazer o tour')),
    h('button', { type: 'button', class: 'btn ghost sm', onclick: () => { box.remove(); onNo(); } }, t('Agora não')));
  document.body.append(box);
  return box;
}

/** Abre sozinho (instalou agora) ou convida (já usava), uma vez por página. */
export async function maybeTour(which, steps, { invite }) {
  const st = await tourState();
  const mode = tourMode(st, which);
  const start = async () => { const how = await runTour(steps); await setTour({ [which]: how }); };
  if (mode === 'auto') return start();
  if (mode === 'invite') {
    await setTour({ invited: { ...(st.invited || {}), [which]: true } });
    tourInvite(t(invite), start, () => setTour({ [which]: 'skipped' }));
  }
}
