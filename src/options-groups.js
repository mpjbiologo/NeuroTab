// NeuroTab — Configurações → Atalhos → Ícones dos grupos (0.9.4.1): trocar o ícone de cada grupo por
// coleções de temas, escolher o estilo do desenho e deixar a NeuroTab sugerir o ícone (pelo nome, sem IA,
// ou pela IA da pessoa, opcional). Nada muda sem a pessoa ver a prévia e confirmar.
import { h } from './lib/ui.js';
import { t } from './lib/i18n.js';
import { ICON_THEMES, ICON_STYLES, groupIconEl, searchIcons, suggestIconLocal, aiIconPrompt, readAiIcons } from './lib/group-icons.js';
import { isConfigured, complete, parseJson } from './lib/ai.js';
import { confirmReserve } from './lib/ai-ui.js';
import { localPlan, orgPrompt, readOrg, chunks, applyPlan, domainOf } from './lib/organize-links.js';
import { uid, PALETTE } from './lib/store.js';
import { flattenTree, parseBookmarksHtml, dedupe, folders, folderName, folderBuckets } from './lib/bookmarks-import.js';

const UNDO_KEY = 'nt_org_undo';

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

/** Prévia da organização: grupos (novos ou existentes) com os atalhos que vão para cada um. */
function orgPreview(plan, title, { pool = null, importing = false } = {}) {
  return new Promise((resolve) => {
    const d = api.data();
    const all = pool || d.links;
    const moving = plan.groups.filter((g) => g.linkIds.some((id) => all.find((l) => l.id === id)?.groupId !== g.existingId));
    if (!moving.length) { api.toast(t('Os atalhos já estão organizados assim.')); resolve(null); return; }
    const dlg = h('dialog', { class: 'bulk-dlg gi-dlg org-dlg' });
    const done = (v) => { dlg.close(); dlg.remove(); resolve(v); };
    const rows = moving.map((g) => {
      const names = g.linkIds.map((id) => all.find((l) => l.id === id)?.title).filter(Boolean);
      return h('label', { class: 'org-g' },
        h('input', { type: 'checkbox', checked: true, 'data-key': g.key }),
        groupIconEl(g.icon, style()),
        h('span', { class: 'org-t' }, h('b', {}, g.name), ' ', h('small', { class: 'muted' }, g.existingId ? t('grupo existente') : t('grupo novo')), h('small', { class: 'org-links muted' }, names.slice(0, 12).join(' · ') + (names.length > 12 ? ` +${names.length - 12}` : ''))),
        h('span', { class: 'org-n' }, String(g.linkIds.length)));
    });
    const rm = h('input', { type: 'checkbox', id: 'orgRmEmpty' });
    dlg.append(h('form', { method: 'dialog', onsubmit: (e) => e.preventDefault() },
      h('h2', {}, title),
      h('p', { class: 'muted small' }, importing ? t('Desmarque os grupos que não quiser criar. Os favoritos deles, e os que não tiverem categoria, vão para o grupo "Favoritos do navegador".') : t('Desmarque os grupos que não quiser criar ou mudar.'),
        !importing && plan.unknown.length ? ` ${t('Ficam onde estão')}: ${plan.unknown.length} ${t(plan.unknown.length === 1 ? 'atalho' : 'atalhos')}.` : '',
        importing && plan.unknown.length ? ` ${t('Sem categoria')}: ${plan.unknown.length}.` : ''),
      h('div', { class: 'org-list' }, ...rows),
      importing ? '' : h('label', { class: 'row-inline small' }, rm, t('Apagar os grupos que ficarem vazios')),
      h('div', { class: 'row-inline' },
        h('button', { type: 'button', class: 'btn primary', onclick: () => done({ keys: [...dlg.querySelectorAll('[data-key]:checked')].map((c) => c.dataset.key), removeEmpty: rm.checked }) }, importing ? t('Importar') : t('Organizar')),
        h('button', { type: 'button', class: 'btn', onclick: () => done(null) }, t('Cancelar')))));
    dlg.addEventListener('cancel', () => done(null));
    document.body.append(dlg);
    dlg.showModal();
  });
}

/** Guarda como estavam os grupos e atalhos, para "Desfazer" (organizar ou importar). */
async function snapshot(kind, added = []) {
  const d = api.data();
  await chrome.storage.local.set({ [UNDO_KEY]: { at: Date.now(), kind, added, groups: d.groups, links: d.links.map((l) => ({ id: l.id, groupId: l.groupId })) } });
}

async function runOrg(plan, title) {
  const choice = await orgPreview(plan, title);
  if (!choice || !choice.keys.length) return;
  const d = api.data();
  await snapshot('org');
  const r = applyPlan(d, plan, { keys: choice.keys, newId: uid, removeEmpty: choice.removeEmpty });
  Object.assign(d, { groups: r.data.groups, links: r.data.links });
  await api.save(d);
  api.toast(`${t('Atalhos organizados')}: ${r.moved} ${t('movidos')}, ${r.created} ${t('grupos novos')}${r.removed ? `, ${r.removed} ${t('grupos vazios apagados')}` : ''}.`);
  paintGroupIcons();
}

async function undoOrg() {
  const u = (await chrome.storage.local.get(UNDO_KEY))[UNDO_KEY];
  if (!u) return;
  const d = api.data();
  const added = new Set(u.added || []);
  d.links = d.links.filter((l) => !added.has(l.id)); // importados saem
  const prev = new Map(u.links.map((l) => [l.id, l.groupId]));
  const groups = [...u.groups, ...d.groups.filter((g) => !u.groups.some((x) => x.id === g.id) && d.links.some((l) => l.groupId === g.id && !prev.has(l.id)))];
  d.groups = groups;
  for (const l of d.links) if (prev.has(l.id) && groups.some((g) => g.id === prev.get(l.id))) l.groupId = prev.get(l.id);
  await api.save(d);
  await chrome.storage.local.remove(UNDO_KEY);
  api.toast(u.kind === 'import' ? `${t('Importação desfeita')}: ${added.size} ${t('favoritos removidos')}.` : t('Organização desfeita.'));
  paintGroupIcons();
}

/** Plano pela IA, em lotes (a IA recebe só título e domínio de cada atalho). */
async function aiPlan(links, groups, settings, progress = () => {}) {
  const answers = [];
  const known = [];
  let allowCloudReserve = false;
  const parts = chunks(links, 120);
  for (let i = 0; i < parts.length; i++) {
    progress(parts.length > 1 ? `${t('Pensando…')} ${i + 1}/${parts.length}` : t('Pensando…'));
    const p = orgPrompt(parts[i], groups, { known });
    const ask = () => complete(settings, { task: 'organize', allowCloudReserve, system: p.system, messages: [{ role: 'user', content: p.user }], json: true, maxTokens: 3000 });
    let raw;
    try { raw = await ask(); } catch (err) { if (!confirmReserve(err)) throw err; allowCloudReserve = true; raw = await ask(); }
    const obj = parseJson(raw);
    answers.push(obj);
    for (const g of obj?.grupos || []) if (g?.nome) known.push(String(g.nome));
  }
  return readOrg(answers, links, groups);
}

// ---------- importar favoritos do navegador (0.9.4.2) ----------
const FAV_GROUP = 'Favoritos do navegador';

/** Diálogo: pastas a importar e como organizar. Resolve com { mode, folders } ou null. */
function importDialog(items, dupes, aiOk) {
  return new Promise((resolve) => {
    const fl = folders(items, t('Sem pasta'));
    const dlg = h('dialog', { class: 'bulk-dlg gi-dlg org-dlg imp-dlg' });
    const done = (v) => { dlg.close(); dlg.remove(); resolve(v); };
    const opt = (v, label, hint, disabled = false) => h('label', { class: `imp-mode${disabled ? ' off' : ''}` }, h('input', { type: 'radio', name: 'impMode', value: v, disabled, checked: v === (aiOk ? 'ai' : 'local') }), h('span', {}, h('b', {}, label), h('small', { class: 'muted' }, hint)));
    dlg.append(h('form', { method: 'dialog', onsubmit: (e) => e.preventDefault() },
      h('h2', {}, `⭐ ${t('Importar favoritos')}`),
      h('p', { class: 'muted small' }, `${items.length} ${t(items.length === 1 ? 'favorito novo' : 'favoritos novos')}`, dupes ? ` · ${dupes} ${t('já existiam e ficam de fora')}` : ''),
      h('b', { class: 'small' }, t('Pastas')),
      h('div', { class: 'imp-folders' }, ...fl.map((f) => h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: true, 'data-folder': f.name }), ` ${f.name} `, h('small', { class: 'muted' }, `(${f.count})`)))),
      h('b', { class: 'small' }, t('Como organizar')),
      opt('ai', `🧠 ${t('Distribuir pelas categorias com IA')}`, aiOk ? t('Cada favorito vai para o grupo da sua categoria; vão só o título e o domínio.') : t('Configure uma IA em Inteligência artificial para usar.'), !aiOk),
      opt('local', `🗂️ ${t('Distribuir pelos sites conhecidos (sem IA)')}`, t('O que não for reconhecido vai para "Favoritos do navegador".')),
      opt('folders', `📁 ${t('Manter as pastas do navegador como grupos')}`, t('Cada pasta vira um grupo (ou usa o grupo de mesmo nome).')),
      opt('single', `⭐ ${t('Tudo num grupo próprio')}`, t('Um grupo só: "Favoritos do navegador".')),
      h('div', { class: 'row-inline' },
        h('button', { type: 'button', class: 'btn primary', onclick: () => done({ mode: dlg.querySelector('[name=impMode]:checked').value, folders: [...dlg.querySelectorAll('[data-folder]:checked')].map((c) => c.dataset.folder) }) }, t('Continuar')),
        h('button', { type: 'button', class: 'btn', onclick: () => done(null) }, t('Cancelar')))));
    dlg.addEventListener('cancel', () => done(null));
    document.body.append(dlg);
    dlg.showModal();
  });
}

async function runImport(raw, btn) {
  const d = api.data();
  const { fresh, dupes } = dedupe(raw, d.links);
  if (!fresh.length) { api.toast(raw.length ? t('Todos esses favoritos já estão nos seus atalhos.') : t('Nenhum favorito encontrado.')); return; }
  const aiOk = isConfigured(d.settings, 'organize');
  const choice = await importDialog(fresh, dupes, aiOk);
  if (!choice) return;
  const noFolder = t('Sem pasta');
  const picked = fresh.filter((it) => choice.folders.includes(folderName(it) || noFolder));
  if (!picked.length) { api.toast(t('Nenhuma pasta marcada.')); return; }
  const fresh2 = picked.map((it, i) => ({ id: uid(), groupId: '', title: (it.title || domainOf(it.url)).slice(0, 80), url: it.url, color: PALETTE[i % PALETTE.length], favicon: '', folderName: folderName(it) }));
  let plan;
  let keys = null;
  if (choice.mode === 'ai' || choice.mode === 'local') {
    const old = btn?.textContent;
    try {
      if (btn) btn.disabled = true;
      plan = choice.mode === 'ai' ? await aiPlan(fresh2, d.groups, d.settings, (m) => { if (btn) btn.textContent = m; }) : localPlan(fresh2, d.groups);
    } catch (err) { api.toast(`${t('Não deu para usar a IA')}: ${err.message || err}`); return; } finally { if (btn) { btn.disabled = false; btn.textContent = old; } }
    const pick = await orgPreview(plan, choice.mode === 'ai' ? t('Favoritos distribuídos pela IA') : t('Favoritos distribuídos pelos sites conhecidos'), { pool: fresh2, importing: true });
    if (!pick) return;
    keys = pick.keys;
  } else {
    plan = readOrg([{ grupos: folderBuckets(fresh2, { single: choice.mode === 'single', fallback: t(FAV_GROUP) }).map((b) => ({ nome: b.name, atalhos: b.linkIds })) }], fresh2, d.groups);
  }
  await snapshot('import', fresh2.map((l) => l.id));
  // quem ficou sem grupo (desmarcado ou sem categoria) vai para "Favoritos do navegador"
  const placed = new Set(plan.groups.filter((g) => !keys || keys.includes(g.key)).flatMap((g) => g.linkIds));
  const rest = fresh2.filter((l) => !placed.has(l.id));
  if (rest.length) {
    let fav = d.groups.find((g) => g.name.toLowerCase() === t(FAV_GROUP).toLowerCase());
    if (!fav) { fav = { id: uid(), name: t(FAV_GROUP), icon: '⭐' }; d.groups.push(fav); }
    rest.forEach((l) => { l.groupId = fav.id; });
  }
  const tempGroup = d.groups[0].id;
  d.links.push(...fresh2.map((l) => ({ id: l.id, groupId: l.groupId || tempGroup, title: l.title, url: l.url, color: l.color, favicon: '' })));
  const r = applyPlan(d, plan, { keys, newId: uid });
  Object.assign(d, { groups: r.data.groups, links: r.data.links });
  await api.save(d);
  api.toast(`⭐ ${t('Favoritos importados')}: ${fresh2.length}${r.created ? ` · ${r.created} ${t('grupos novos')}` : ''}. ${t('Dá para desfazer em Atalhos.')}`);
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
  chrome.storage.local.get(UNDO_KEY).then((o) => { const b = document.getElementById('orgUndo'); if (b) b.hidden = !o[UNDO_KEY]; });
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
  // organizar os atalhos em grupos por categoria (com prévia e desfazer)
  document.getElementById('orgLocal')?.addEventListener('click', () => {
    const d = data();
    runOrg(localPlan(d.links, d.groups), t('Organizar pelos sites conhecidos'));
  });
  document.getElementById('orgUndo')?.addEventListener('click', undoOrg);
  // favoritos: do navegador (pede a permissão só agora) ou de um arquivo .html exportado
  document.getElementById('bmImport')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    if (!chrome.bookmarks && !(await chrome.permissions.request({ permissions: ['bookmarks'] }).catch(() => false))) { toast(t('Sem permissão para ler os favoritos.')); return; }
    if (!chrome.bookmarks) { toast(t('Permissão concedida. Clique de novo para importar.')); return; }
    await runImport(flattenTree(await chrome.bookmarks.getTree()), btn);
  });
  const file = document.getElementById('bmFile');
  document.getElementById('bmFileBtn')?.addEventListener('click', () => file?.click());
  file?.addEventListener('change', async () => {
    const f = file.files?.[0];
    file.value = '';
    if (f) await runImport(parseBookmarksHtml(await f.text()), document.getElementById('bmFileBtn'));
  });
  document.getElementById('orgAI')?.addEventListener('click', async (e) => {
    const d = data();
    if (!isConfigured(d.settings, 'organize')) { toast(t('Configure uma IA em Configurações → Inteligência artificial.')); return; }
    if (!d.links.length) { toast(t('Ainda não há atalhos para organizar.')); return; }
    const btn = e.currentTarget;
    const old = btn.textContent;
    btn.disabled = true;
    try {
      const plan = await aiPlan(d.links, d.groups, d.settings, (m) => { btn.textContent = m; });
      if (!plan.groups.length) { toast(t('A IA não devolveu grupos válidos. Tente de novo.')); return; }
      await runOrg(plan, t('Organização sugerida pela IA'));
    } catch (err) {
      toast(`${t('Não deu para usar a IA')}: ${err.message || err}`);
    } finally {
      btn.disabled = false;
      btn.textContent = old;
    }
  });
  paintGroupIcons();
}
