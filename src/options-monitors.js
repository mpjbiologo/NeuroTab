// NeuroTab — Configurações → Aparência → Vários monitores (0.9.8.1).
// Lista os monitores conhecidos (este em destaque), os itens próprios de cada um, o mapa da disposição
// e o aviso no topo quando estas Configurações estão mudando os itens próprios do monitor em que estão abertas.
import { h } from './lib/ui.js';
import { t } from './lib/i18n.js';
import { DATA_KEY, BG_KEY, ACTIVE_KEY, normalize } from './lib/store.js';
import { sanitizeMonitors, setOwn, monitorName, MON_GROUP_IDS, MON_GROUP_LABEL, shapeOf } from './lib/monitors.js';
import { currentMonitorId, registerHere, detectAll, currentSig } from './lib/monitor-view.js';

const $ = (s) => document.querySelector(s);

export function setupMonitors({ getData, reload, toast }) {
  const list = $('#monList');
  if (!list) return { paint() {} };

  // muda o padrão guardado direto (sem passar pela visão do monitor, que separaria os itens próprios)
  async function editBase(fn) {
    const base = normalize((await chrome.storage.local.get(DATA_KEY))[DATA_KEY]);
    await fn(base);
    await chrome.storage.local.set({ [DATA_KEY]: base });
    await reload();
  }

  async function toggle(id, group, on) {
    await editBase(async (base) => {
      const act = (await chrome.storage.local.get(ACTIVE_KEY))[ACTIVE_KEY] || '';
      base.settings.monitors = setOwn(base.settings.monitors, id, group, on, base.settings, act);
      // fundo próprio começa com a imagem de agora
      if (group === 'bg' && on) {
        const img = (await chrome.storage.local.get(BG_KEY))[BG_KEY];
        if (img) await chrome.storage.local.set({ [`${BG_KEY}@${id}`]: img });
      }
      if (group === 'bg' && !on) await chrome.storage.local.remove(`${BG_KEY}@${id}`);
      if (group === 'group' && on && act) await chrome.storage.local.set({ [`${ACTIVE_KEY}@${id}`]: act });
    });
    toast(on ? t('Agora é próprio deste monitor.') : t('Voltou a seguir o padrão.'));
  }

  function paintBanner() {
    const ms = sanitizeMonitors(getData().settings.monitors);
    const m = ms.list[currentMonitorId()];
    const b = $('#monBanner');
    if (!b) return;
    b.hidden = !(ms.on && m?.own.length);
    if (b.hidden) return;
    b.replaceChildren('🖥 ', h('b', {}, monitorName(m, t)), ': ', t('aqui você muda os itens próprios deste monitor'), ` (${m.own.map((g) => t(MON_GROUP_LABEL[g])).join(', ')}). `, t('O resto vale para todos.'), ' ',
      h('a', { href: '#monitores' }, t('Ver monitores')));
  }

  function paintMap(ms, here) {
    const box = $('#monMap');
    const all = Object.values(ms.list).filter((m) => m.left != null);
    if (all.length < 2) { box.replaceChildren(); box.hidden = true; return; }
    box.hidden = false;
    const x0 = Math.min(...all.map((m) => m.left)); const y0 = Math.min(...all.map((m) => m.top));
    const W = Math.max(...all.map((m) => m.left + m.w)) - x0; const H = Math.max(...all.map((m) => m.top + m.h)) - y0;
    const sc = 220 / Math.max(W, H * 1.8);
    box.style.height = `${Math.round(H * sc) + 4}px`;
    box.replaceChildren(...all.map((m) => h('div', {
      class: 'mon-box' + (m.id === here ? ' here' : ''), title: monitorName(m, t),
      style: { left: `${(m.left - x0) * sc}px`, top: `${(m.top - y0) * sc}px`, width: `${m.w * sc - 3}px`, height: `${m.h * sc - 3}px` },
    }, m.id === here ? '★' : '')));
  }

  function paint() {
    const ms = sanitizeMonitors(getData().settings.monitors);
    const here = currentMonitorId();
    const sig = currentSig();
    $('#monInfo').textContent = `${t('Este monitor')}: ${Math.round(sig.w * sig.dpr)}×${Math.round(sig.h * sig.dpr)}${sig.dpr !== 1 ? ` (${t('escala')} ${Math.round(sig.dpr * 100)}%)` : ''}${typeof globalThis.getScreenDetails === 'function' ? '' : ` · ${t('Este navegador não informa os nomes dos monitores.')}`}`;
    $('#monDetect').hidden = typeof globalThis.getScreenDetails !== 'function';
    const mons = Object.values(ms.list).sort((a, b) => (b.id === here) - (a.id === here) || b.seen - a.seen);
    if (!ms.on) list.replaceChildren(h('p', { class: 'muted small' }, t('Ligue "Configurações por monitor" para dar a cada monitor os seus itens.')));
    else if (!mons.length) list.replaceChildren(h('p', { class: 'muted small' }, t('Nenhum monitor conhecido ainda. Abra a nova aba em cada monitor (ou use "Detectar monitores").')));
    else list.replaceChildren(...mons.map((m) => {
      const name = h('input', { type: 'text', class: 'txt mon-name', value: m.name, placeholder: monitorName({ ...m, name: '' }, t), maxlength: 40, 'aria-label': t('Nome do monitor') });
      name.addEventListener('change', () => editBase((base) => { const x = sanitizeMonitors(base.settings.monitors); if (x.list[m.id]) x.list[m.id].name = name.value.trim().slice(0, 40); base.settings.monitors = x; }));
      const shape = shapeOf(m);
      return h('div', { class: 'mon-card' + (m.id === here ? ' here' : ''), 'data-mon': m.id },
        h('div', { class: 'row mon-head' },
          h('span', { class: 'mon-ic' }, shape === 'vertical' ? '📱' : shape === 'ultrawide' ? '🖥️↔' : '🖥️'),
          name,
          h('small', { class: 'muted' }, `${Math.round(m.w * m.dpr)}×${Math.round(m.h * m.dpr)}${m.dpr !== 1 ? ` · ${Math.round(m.dpr * 100)}%` : ''}${m.primary ? ` · ${t('principal')}` : ''}`),
          m.id === here ? h('span', { class: 'mon-here' }, t('este monitor')) : null),
        h('div', { class: 'mon-own' }, ...MON_GROUP_IDS.map((g) => {
          const cb = h('input', { type: 'checkbox', checked: m.own.includes(g), 'data-own': g });
          cb.addEventListener('change', () => toggle(m.id, g, cb.checked));
          return h('label', { class: 'chk' }, cb, ' ', t(MON_GROUP_LABEL[g]));
        })),
        m.id !== here && m.own.length ? h('p', { class: 'small muted' }, t('Para mudar os itens próprios deste monitor, abra as Configurações nele.')) : null,
        h('div', { class: 'row', style: { justifyContent: 'flex-end' } },
          h('button', { class: 'btn sm', type: 'button', 'data-forget': m.id, onclick: async () => {
            if (!confirm(t('Esquecer este monitor e os itens próprios dele?'))) return;
            await editBase((base) => { const x = sanitizeMonitors(base.settings.monitors); delete x.list[m.id]; base.settings.monitors = x; });
            await chrome.storage.local.remove([`${BG_KEY}@${m.id}`, `${ACTIVE_KEY}@${m.id}`]);
          } }, t('Esquecer'))));
    }));
    paintMap(ms, here);
    paintBanner();
  }

  // ligar: registra este monitor na hora
  $('#monOn').addEventListener('change', (e) => { if (e.target.checked) setTimeout(async () => { await registerHere({ force: true }); await reload(); }, 150); });
  $('#monDetect').addEventListener('click', async () => {
    try {
      const n = await detectAll();
      await reload();
      toast(`🖥 ${n} ${t(n === 1 ? 'monitor encontrado' : 'monitores encontrados')}`);
    } catch (e) { toast(t(e?.message || 'Não deu para ver os monitores.')); }
  });
  paint();
  return { paint };
}
