// Configurações → Modo Clean → Dock de atalhos (0.9.3.9, #87): grupos (mostrar e ordenar), grupo solto,
// prévia ao vivo e "restaurar o padrão". Os demais campos usam o data-k de sempre (clean.dock.*).
import { h } from './lib/ui.js';
import { t } from './lib/i18n.js';
import { sanitizeDock, DEFAULT_DOCK } from './lib/clean.js';
import { linkIconEl } from './lib/tiles.js';
import { faviconUrl, sanitizeWidgetBg } from './lib/store.js';
import { renderDock } from './newtab/clean-dock.js';

let api = null; // { getData, save }

/** Garante a dock completa nas configurações (para os campos data-k mostrarem os valores). */
export function ensureDock(data) {
  data.settings.clean = data.settings.clean || {};
  data.settings.clean.dock = sanitizeDock(data.settings.clean.dock);
  return data.settings.clean.dock;
}

/** Fundo dos widgets (0.9.3.14): as opções só aparecem com "como o da dock" ligado. */
function paintWidgetBg(data) {
  data.settings.widgetBg = sanitizeWidgetBg(data.settings.widgetBg);
  for (const el of document.querySelectorAll('.wb-opt')) el.hidden = !data.settings.widgetBg.custom;
}

export function paintDockOptions() {
  if (!api) return;
  const data = api.getData();
  const dock = ensureDock(data);
  paintWidgetBg(data);
  const flat = document.getElementById('dockFlat');
  if (flat) {
    flat.replaceChildren(new Option(t('Nenhum (todos como pastas)'), ''), ...data.groups.map((g) => new Option(`${g.icon || ''} ${g.name}`.trim(), g.id)));
    flat.value = dock.flat;
  }
  const box = document.getElementById('dockGroups');
  if (box) {
    const order = [...dock.groups.filter((id) => data.groups.some((g) => g.id === id)), ...data.groups.map((g) => g.id).filter((id) => !dock.groups.includes(id))];
    const move = async (i, d) => {
      const o = [...order];
      [o[i], o[i + d]] = [o[i + d], o[i]];
      ensureDock(api.getData()).groups = o; // sempre o objeto atual (as Configurações recarregam os dados)
      await api.save();
      paintDockOptions();
    };
    box.replaceChildren(...order.map((id, i) => {
      const g = data.groups.find((x) => x.id === id);
      const n = data.links.filter((l) => l.groupId === id).length;
      return h('div', { class: 'dk-grow', 'data-group': id },
        h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !dock.hidden.includes(id), onchange: async (e) => {
          const dk = ensureDock(api.getData());
          dk.hidden = e.target.checked ? dk.hidden.filter((x) => x !== id) : [...new Set([...dk.hidden, id])];
          await api.save();
          paintPreview();
        } }), ` ${g.icon || '📁'} ${g.name} `, h('small', { class: 'muted' }, `(${n})`)),
        h('span', { class: 'grow' }),
        h('button', { type: 'button', class: 'icon-btn', title: t('Subir'), 'aria-label': t('Subir'), disabled: i === 0, onclick: () => move(i, -1) }, '↑'),
        h('button', { type: 'button', class: 'icon-btn', title: t('Descer'), 'aria-label': t('Descer'), disabled: i === order.length - 1, onclick: () => move(i, 1) }, '↓'));
    }));
  }
  paintPreview();
}

function paintPreview() {
  const box = document.getElementById('dockPreview');
  if (!box || !api) return;
  const data = api.getData();
  const dock = ensureDock(data);
  const inner = h('nav', { class: 'cl-dock' });
  box.replaceChildren(inner);
  box.dataset.pos = dock.position;
  renderDock(inner, data, { ...dock, behavior: 'always' }, { preview: true, popHost: box, iconStyle: data.settings.groupIconStyle, iconEl: (l) => linkIconEl(l, (x) => x.favicon || faviconUrl(x.url, 64)) });
}

export function setupDock({ getData, save, toast = () => {} }) {
  api = { getData, save };
  document.getElementById('cleanDockReset')?.addEventListener('click', async () => {
    const data = getData();
    const cur = ensureDock(data);
    data.settings.clean.dock = { ...DEFAULT_DOCK, on: cur.on, normal: cur.normal }; // onde aparece continua como está
    await save();
    document.dispatchEvent(new CustomEvent('nt-refill'));
    paintDockOptions();
  });
  // fundo dos widgets: copiar da dock e para a dock
  const SURF = ['bg', 'opacity', 'border', 'colorOn', 'color'];
  const copy = async (toWidgets) => {
    const data = getData();
    const dock = ensureDock(data);
    const wb = sanitizeWidgetBg(data.settings.widgetBg);
    for (const k of SURF) { if (toWidgets) wb[k] = dock[k]; else dock[k] = wb[k]; }
    if (toWidgets) wb.custom = true;
    data.settings.widgetBg = wb;
    await save();
    document.dispatchEvent(new CustomEvent('nt-refill'));
    paintDockOptions();
    if (!toWidgets) {
      // leva até as opções da dock, para ver o resultado (e ligá-la, se estiver desligada)
      location.hash = 'clean';
      setTimeout(() => {
        const el = document.getElementById('cleanDock');
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        el?.classList.add('flash');
        setTimeout(() => el?.classList.remove('flash'), 1600);
      }, 120);
      toast(dock.on || dock.normal ? t('Visual levado para a dock.') : t('Visual levado para a dock. Ela está desligada: ligue aqui, em "Dock de atalhos".'));
    } else toast(t('Os widgets agora têm o visual da dock.'));
  };
  document.getElementById('wbFromDock')?.addEventListener('click', () => copy(true));
  document.getElementById('wbToDock')?.addEventListener('click', () => copy(false));
  document.querySelector('[data-k="widgetBg.custom"]')?.addEventListener('change', () => setTimeout(() => paintWidgetBg(getData()), 30));
  // qualquer campo da dock muda a prévia
  for (const el of document.querySelectorAll('[data-k^="clean.dock."]')) el.addEventListener(el.type === 'range' ? 'input' : 'change', () => setTimeout(paintPreview, 30));
  paintDockOptions();
}
