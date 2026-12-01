// NeuroTab — botões do canto inferior direito (0.9.3.11). Configurações (⚙) e Organizar widgets (🧩) saem
// da barra de grupos e ficam ao lado do botão de voz. Cada botão do canto pode ser escondido
// (Configurações → Aparência → Botões do canto); se ⚙ ou 🧩 ficarem escondidos aqui, voltam para a barra
// de grupos (quando ela está ligada), para nunca sumirem de vez. A foto do dia (📷) e a voz (🎙) também.
import { $ } from '../lib/ui.js';
import { S } from './state.js';
import { registerHotkey } from './keys.js';

export const CORNER_DEFAULT = { settings: true, widgets: true, photo: true, voice: true };
export const cornerConf = (s = S.data.settings) => ({ ...CORNER_DEFAULT, ...(s.corner || {}) });

let railParent = null; // a barra de grupos (⚙ e 🧩 eram os últimos botões dela)

export function applyCorner() {
  const c = cornerConf();
  const box = $('#cornerTools');
  const settings = $('#openSettings');
  const widgets = $('#editLayout');
  if (!box || !settings || !widgets) return;
  if (!railParent) railParent = settings.parentNode;
  const railOff = document.body.classList.contains('dock-off');
  // ⚙ e 🧩: no canto se ligados; senão de volta à barra (se a barra está desligada, ficam no canto mesmo)
  const place = (el, inCorner) => {
    el.classList.toggle('corner-btn', inCorner);
    el.classList.toggle('rail-btn', !inCorner);
    (inCorner ? box : railParent).append(el); // na ordem: 🧩 e depois ⚙
    el.hidden = false;
  };
  place(widgets, c.widgets || railOff);
  place(settings, c.settings || railOff);
  if (railOff) { widgets.hidden = !c.widgets; settings.hidden = !c.settings; }
  box.hidden = ![widgets, settings].some((el) => el.parentNode === box && !el.hidden);
  const b = document.body.classList;
  b.toggle('no-photo-credit', !c.photo);
  b.toggle('no-voice-fab', !c.voice);
  b.toggle('has-corner', !box.hidden);
}

/** Ctrl+, abre as Configurações (útil com a barra desativada e o ⚙ escondido). */
export function setupCorner() {
  registerHotkey('settings', () => { location.href = 'options.html'; });
  // altura da coluna do canto → o crédito da foto do dia fica logo acima dela
  const stack = $('#cornerStack');
  if (!stack) return;
  let raf = 0;
  const measure = () => {
    raf = 0;
    const r = stack.getBoundingClientRect();
    document.body.style.setProperty('--stack-top', `${Math.max(0, Math.round(innerHeight - r.top))}px`);
  };
  const later = () => { if (!raf) raf = requestAnimationFrame(measure); };
  if (typeof ResizeObserver === 'function') new ResizeObserver(later).observe(stack);
  new MutationObserver(later).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  addEventListener('resize', later);
  later();
}
