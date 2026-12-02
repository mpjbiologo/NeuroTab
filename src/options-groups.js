// NeuroTab — Configurações → Atalhos → Ícones dos grupos (0.9.4.1): trocar o ícone de cada grupo por
// coleções de temas, escolher o estilo do desenho e deixar a NeuroTab sugerir o ícone (pelo nome, sem IA,
// ou pela IA da pessoa, opcional). Nada muda sem a pessoa ver a prévia e confirmar.
import { h } from './lib/ui.js';
import { t } from './lib/i18n.js';
import { ICON_THEMES, ICON_STYLES, groupIconEl, searchIcons, suggestIconLocal, aiIconPrompt, readAiIcons } from './lib/group-icons.js';
import { isConfigured, complete, parseJson } from './lib/ai.js';
import { confirmReserve } from './lib/ai-ui.js';

let api = null;

const style = () => api.data().settings.groupIconStyle || 'emoji';

/** Seletor de ícone: coleções por tema, busca e emoji livre. Resolve com o emoji escolhido ou null. */
function pickIcon(current, groupName) {
  return new Promise((resolve) => {
    let theme = 'todos';
    const grid = h('div', { class: 'gi-grid', role: 'listbox', 'aria-label': t('Ícones') });
    const search = h('input', { type: 'search', placeholder: t('Buscar (ex.: trabalho, saúde, viagem)'), 'aria-label': t('Buscar ícone') });
    const free = h('input', { type: 'text', maxlength: '8', placeholder: '🙂', 'aria-label': t('Outro emoji'), class: 'gi-free' });
    const tabs = h('div', { class: 'gi-tabs chips' });
    const dlg = h('dialog', { class: 'bulk-dlg gi-dlg' });
    const done = (v) => { dlg.close(); dlg.remove(); resolve(v); };
    const paint = () => {
      const list = search.value.trim() ? searchIcons(search.value) : theme === 'todos' ? ICON_THEMES.flatMap((x) => x.icons) : ICON_THEMES.find((x) => x.id === theme).icons;
      grid.replaceChildren(...[...new Set(list)].map((e) => h('button', { type: 'button', class: `gi-cell${e === current ? ' sel' : ''}`, role: 'option', 'aria-selected': String(e === current), title: e, onclick: () => done(e) }, groupIconEl(e, style()))));
      tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.dataset.id === theme && !search.value.trim()));
    };
    tabs.append(...[{ id: 'todos', name: 'Todos' }, ...ICON_THEMES].map((x) => h('button', { type: 'button', class: 'chip', 'data-id': x.id, onclick: () => { theme = x.id; search.value = ''; paint(); } }, t(x.name))));
    search.addEventListener('input', paint);
    const sug = suggestIconLocal(groupName);
    dlg.append(h('form', { method: 'dialog', onsubmit: (e) => e.preventDefault() },
      h('h2', {}, `${t('Ícone do grupo')} "${groupName}"`),
      sug ? h('p', { class: 'muted small' }, t('Combina com o nome:'), ' ', h('button', { type: 'button', class: 'gi-cell sug', onclick: () => done(sug), title: t('Usar a sugestão') }, groupIconEl(sug, style()))) : '',
      search, tabs, grid,
      h('div', { class: 'row-inline' }, h('span', { class: 'muted small' }, t('Outro emoji:')), free,
        h('button', { type: 'button', class: 'btn', onclick: () => { const v = free.value.trim(); if (v) done(v); } }, t('Usar')),
        h('span', { style: 'flex:1' }),
        h('button', { type: 'button', class: 'btn', onclick: () => done(null) }, t('Cancelar')))));
    dlg.addEventListener('cancel', () => done(null));
    document.body.append(dlg);
    paint();
    dlg.showModal();
    search.focus();
  });
}

/** Prévia das sugestões: a pessoa marca quais aplicar. Resolve com { id: emoji } ou null. */
function preview(proposal, title) {
  return new Promise((resolve) => {
    const groups = api.data().groups.filter((g) => proposal[g.id] && proposal[g.id] !== g.icon);
    if (!groups.length) { api.toast(t('Os ícones atuais já combinam com os grupos.')); resolve(null); return; }
    const dlg = h('dialog', { class: 'bulk-dlg gi-dlg' });
    const rows = groups.map((g) => {
      const cb = h('input', { type: 'checkbox', checked: true, 'data-id': g.id });
      return h('label', { class: 'gi-prev' }, cb, groupIconEl(g.icon, style()), h('span', { class: 'muted' }, '→'), groupIconEl(proposal[g.id], style()), h('b', {}, g.name));
    });
    const done = (v) => { dlg.close(); dlg.remove(); resolve(v); };
    dlg.append(h('form', { method: 'dialog', onsubmit: (e) => e.preventDefault() },
      h('h2', {}, title), h('p', { class: 'muted small' }, t('Desmarque o que não quiser trocar.')), ...rows,
      h('div', { class: 'row-inline' },
        h('button', { type: 'button', class: 'btn primary', onclick: () => done(Object.fromEntries([...dlg.querySelectorAll('input:checked')].map((c) => [c.dataset.id, proposal[c.dataset.id]]))) }, t('Aplicar')),
        h('button', { type: 'button', class: 'btn', onclick: () => done(null) }, t('Cancelar')))));
    dlg.addEventListener('cancel', () => done(null));
    document.body.append(dlg);
    dlg.showModal();
  });
}

async function apply(map) {
  if (!map || !Object.keys(map).length) return;
  const d = api.data();
  for (const g of d.groups) if (map[g.id]) g.icon = map[g.id];
  await api.save(d);
  api.toast(`${t('Ícones trocados')}: ${Object.keys(map).length}`);
  paintGroupIcons();
}

export function paintGroupIcons() {
  const box = document.getElementById('groupIcons');
  if (!box || !api) return;
  const d = api.data();
  box.replaceChildren(...d.groups.map((g) => {
    const n = d.links.filter((l) => l.groupId === g.id).length;
    return h('div', { class: 'gi-row' },
      h('button', { type: 'button', class: 'gi-cell big', title: t('Trocar o ícone'), 'aria-label': `${t('Trocar o ícone de')} ${g.name}`, onclick: async () => {
        const v = await pickIcon(g.icon, g.name);
        if (v) await apply({ [g.id]: v });
      } }, groupIconEl(g.icon, style())),
      h('b', {}, g.name), h('small', { class: 'muted' }, `${n} ${t(n === 1 ? 'atalho' : 'atalhos')}`));
  }));
  const ai = document.getElementById('giAI');
  if (ai) ai.title = isConfigured(d.settings, 'organize') ? '' : t('Configure uma IA em Inteligência artificial para usar');
}

export function setupGroupIcons({ data, save, toast }) {
  api = { data, save, toast };
  const sel = document.querySelector('[data-k="groupIconStyle"]');
  if (sel && !sel.options.length) sel.append(...Object.entries(ICON_STYLES).map(([v, l]) => new Option(t(l), v)));
  sel?.addEventListener('change', () => setTimeout(paintGroupIcons, 50));
  document.getElementById('giLocal')?.addEventListener('click', async () => {
    const map = {};
    for (const g of data().groups) { const s = suggestIconLocal(g.name); if (s) map[g.id] = s; }
    await apply(await preview(map, t('Ícones sugeridos pelo nome dos grupos')));
  });
  document.getElementById('giAI')?.addEventListener('click', async (e) => {
    const d = data();
    if (!isConfigured(d.settings, 'organize')) { toast(t('Configure uma IA em Configurações → Inteligência artificial.')); return; }
    const btn = e.currentTarget;
    btn.disabled = true;
    const old = btn.textContent;
    btn.textContent = t('Pensando…');
    try {
      const groups = d.groups.map((g) => ({ id: g.id, name: g.name, links: d.links.filter((l) => l.groupId === g.id).map((l) => l.title).filter(Boolean) }));
      const p = aiIconPrompt(groups);
      const ask = (allowCloudReserve) => complete(d.settings, { task: 'organize', allowCloudReserve, system: p.system, messages: [{ role: 'user', content: p.user }], json: true, maxTokens: 700 });
      let raw;
      try { raw = await ask(false); } catch (err) { if (!confirmReserve(err)) throw err; raw = await ask(true); }
      const map = readAiIcons(parseJson(raw), d.groups.map((g) => g.id));
      if (!Object.keys(map).length) { toast(t('A IA não devolveu ícones válidos. Tente de novo ou use a sugestão pelo nome.')); return; }
      await apply(await preview(map, t('Ícones escolhidos pela IA')));
    } catch (err) {
      toast(`${t('Não deu para usar a IA')}: ${err.message || err}`);
    } finally {
      btn.disabled = false;
      btn.textContent = old;
    }
  });
  paintGroupIcons();
}
