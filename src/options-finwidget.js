// Configurações → Finanças → "O que o widget mostra" (0.9.7.9): as mesmas seções do ⚙ do widget.
import { h } from './lib/ui.js';
import { t } from './lib/i18n.js';
import { loadData, saveData, DATA_KEY } from './lib/store.js';
import { SECTIONS, sanitizeWidget, moveSection, toggleSection } from './lib/finance/widget-sections.js';

async function paint() {
  const box = document.querySelector('#finWidget');
  if (!box) return;
  const data = await loadData();
  const list = sanitizeWidget(data.settings.finance?.widget);
  const save = async (w) => {
    const d = await loadData();
    d.settings.finance = { ...d.settings.finance, widget: w };
    await saveData(d);
  };
  const label = (id) => SECTIONS.find((x) => x.id === id)?.label || id;
  box.replaceChildren(h('ul', { class: 'fin-secs' }, ...list.map((sec, k) => h('li', { 'data-sec': sec.id },
    h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: sec.on, onchange: (e) => save(toggleSection(list, sec.id, e.target.checked)) }), ' ', t(label(sec.id))),
    h('span', { class: 'spacer' }),
    h('button', { type: 'button', class: 'btn sm', title: t('Subir'), 'aria-label': `${t('Subir')} ${t(label(sec.id))}`, disabled: k === 0, onclick: () => save(moveSection(list, sec.id, -1)) }, '↑'),
    h('button', { type: 'button', class: 'btn sm', title: t('Descer'), 'aria-label': `${t('Descer')} ${t(label(sec.id))}`, disabled: k === list.length - 1, onclick: () => save(moveSection(list, sec.id, 1)) }, '↓')))));
}

export function setupFinWidget() {
  if (!document.querySelector('#finWidget')) return;
  paint();
  chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c[DATA_KEY]) paint(); });
}
