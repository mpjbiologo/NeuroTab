// Widget: meu cérebro — tudo o que foi salvo, com busca, filtros, seleção múltipla e lixeira.
import { h } from '../lib/ui.js';
import { t } from '../lib/i18n.js';
import { PLATFORMS } from '../lib/media-links.js';
import {
  TYPES, displayTitle, relTime, searchItems, updateItem, fmtDateTime, toMarkdown,
  trashItems, loadTrash, restoreFromTrash, purgeTrash, TRASH_DAYS,
} from '../lib/brain.js';
import { hostOf } from '../lib/store.js';
import { SOURCE_KINDS, sourceMeta, linkedItems, listSources, projectsOf, uncitedLinks, isSource } from '../lib/sources.js';
import { pickSourceFile } from '../lib/source-files.js';
import { selection } from '../lib/bulk.js';
import { bulkBar, analyzeAction } from './bulk-ui.js';
import { addItem } from '../lib/brain.js';

const FILTERS = [
  ['all', 'Tudo'], ['sources', '📚 Fontes'], ['note', '📝 Notas'], ['task', '☑️ Tarefas'], ['clip', '✂️ Trechos'], ['page', '🔖 Páginas'], ['idea', '💡 Ideias'], ['image', '🖼️ Imagens'], ['media', '🎬 Mídia'], ['summaries', '🧠 Resumos'], ['pinned', '📌'], ['trash', '🗑'],
];

export function itemRow(it, ctx, { checkbox = false, select = null, semantic = false, sources = null } = {}) {
  const tags = (it.tags || []).slice(0, 4).map((t) => h('span', { class: 'tag' }, '#' + t));
  const when = h('span', {}, it.deletedAt ? `apagado ${relTime(it.deletedAt)}` : relTime(it.createdAt));
  const meta = [when];
  if (semantic) meta.unshift(h('span', { class: 'sem-hit', title: 'Encontrado pelo significado' }, '✨'));
  if (it.url) meta.push(h('span', {}, '· ' + hostOf(it.url)));
  if (it.remindAt && !it.done && !it.deletedAt) {
    const late = it.remindAt < Date.now();
    const today = new Date(it.remindAt).toDateString() === new Date().toDateString();
    meta.push(h('span', { class: 'when' + (late ? ' late' : today ? ' today' : '') }, '⏰ ' + fmtDateTime(it.remindAt)));
  }
  // Caixinha de seleção sempre à esquerda (0.9.3.7): marcar uma abre a barra de ações; o resto da linha
  // continua abrindo o item, a não ser que já haja algo marcado (aí o clique na linha também marca).
  const pick = select ? h('input', { type: 'checkbox', class: 'sel-box bulk-pick', checked: select.has(it.id), 'aria-label': t('Selecionar'), title: t('Selecionar (Shift marca um intervalo)'), onclick: (e) => { e.stopPropagation(); select.toggle(it.id, e.target.checked, e.shiftKey); } }) : null;
  let lead;
  if (checkbox) {
    lead = h('input', { type: 'checkbox', checked: it.done, onclick: (e) => e.stopPropagation(), onchange: (e) => updateItem(it.id, { done: e.target.checked }) });
  } else {
    lead = h('span', { class: 'ic' }, it.pinned ? '📌' : it.type === 'media' ? PLATFORMS[it.media?.platform]?.icon || '🎬' : TYPES[it.type]?.icon || '📝');
  }
  if (it.type === 'media') {
    if (it.media?.category) meta.push(h('span', { class: 'tag cat' }, it.media.category));
    else meta.push(h('span', { class: 'when' }, '⏳ ' + t('resumo pendente')));
  }
  if (sources && isSource(it)) {
    // Fonte (0.9.3): tipo, autor, ano, projeto e quantos trechos/notas estão ligados
    const m = sourceMeta(it);
    if (!checkbox && !it.pinned) lead = h('span', { class: 'ic', title: t(SOURCE_KINDS[m.kind].label) }, SOURCE_KINDS[m.kind].icon);
    when.textContent = '· ' + when.textContent;
    meta.unshift(h('span', { class: 'src-kind' }, t(SOURCE_KINDS[m.kind].label)));
    if (m.author) meta.splice(1, 0, h('span', {}, '· ' + m.author));
    if (m.published) meta.splice(m.author ? 2 : 1, 0, h('span', {}, '· ' + m.published.slice(0, 4)));
    if (m.project) meta.push(h('span', { class: 'tag proj', title: t('Projeto') }, '📁 ' + m.project));
    const n = linkedItems(it, sources).length;
    if (n) meta.push(h('span', { class: 'tag', title: t('Trechos e notas ligados') }, `🔗 ${n}`));
    if (it.src?.file) meta.push(h('span', { title: it.src.file.name }, '· 📎'));
  }
  return h('div', {
    class: 'item' + (it.done ? ' done' : '') + (select?.has(it.id) ? ' picked' : ''),
    onclick: (e) => (select && (select.active?.() ?? true) ? select.toggle(it.id, undefined, e.shiftKey) : it.deletedAt ? null : ctx.openItem(it)),
  },
  pick,
  lead,
  h('div', { class: 'body' },
    h('div', { class: 'tt' }, displayTitle(it)),
    (it.summary || (it.title && it.text)) && h('div', { class: 'tx' }, it.summary || it.text),
    h('div', { class: 'mt' }, ...meta, ...tags)));
}

export default {
  id: 'brain',
  title: 'Meu cérebro',
  icon: '🧠',
  description: 'Notas, trechos, páginas e ideias salvas — com busca, filtros, seleção e lixeira.',
  defaultW: 6,
  mount(el, ctx) {
    let filter = 'all';
    let q = '';
    let limit = 25;
    let trash = [];
    let sem = null; // { key, list, semIds } — resultado da busca por significado
    let srcKind = '';
    let srcProject = '';
    let semTimer;
    const picked = selection(); // seleção múltipla compartilhada (0.9.3.4)
    const select = {
      has: (id) => picked.has(id),
      active: () => picked.size > 0 || filter === 'trash',
      toggle: (id, on, range = false) => { picked.toggle(id, { on: on ?? !picked.has(id), range, order: visible().map((i) => i.id) }); render(); },
    };
    const byIds = (ids) => { const set = new Set(ids); return ctx.items.filter((i) => set.has(i.id)); };
    const bulk = bulkBar({
      sel: picked, noun: 'itens', toast: ctx.toast,
      visible: () => visible().map((i) => i.id),
      onChange: () => render(),
      onClose: () => render(),
      actions: [
        { icon: '✓', label: 'Concluir', done: 'concluído(s)', each: (id) => updateItem(id, { done: true }).then((r) => !!r) },
        { icon: '📌', label: 'Fixar', done: 'atualizado(s)', title: 'Fixa os selecionados (ou desafixa, se todos já estão fixados)',
          run: async (ids) => { const its = byIds(ids); const pin = !its.every((i) => i.pinned); let ok = []; for (const i of its) if (await updateItem(i.id, { pinned: pin })) ok.push(i.id); return { ok, failed: ids.filter((x) => !ok.includes(x)).map((id) => ({ id, error: 'não encontrado' })) }; } },
        { icon: '#️⃣', label: 'Tag', done: 'com a tag', run: async (ids) => {
          const tag = prompt(t('Adicionar qual tag aos itens selecionados?'));
          if (!tag) return { ok: [], failed: [] };
          const tg = tag.trim().replace(/^#/, '').toLowerCase();
          const ok = [];
          for (const it of byIds(ids)) if (await updateItem(it.id, { tags: [...new Set([...(it.tags || []), tg])] })) ok.push(it.id);
          return { ok, failed: [] };
        } },
        { icon: '📁', label: 'Projeto', done: 'no projeto', hidden: () => filter !== 'sources', title: 'Mover as fontes selecionadas para um projeto', run: async (ids) => {
          const name = prompt(t('Mover para qual projeto? (vazio = sem projeto)'), srcProject && srcProject !== '-' ? srcProject : '');
          if (name == null) return { ok: [], failed: [] };
          const ok = [];
          for (const it of byIds(ids)) if (await updateItem(it.id, { src: { ...(it.src || {}), project: name.trim().slice(0, 80) } })) ok.push(it.id);
          return { ok, failed: [] };
        } },
        { icon: '⬇', label: '.md', keep: true, silent: true, title: 'Baixar os selecionados em Markdown', run: async (ids) => {
          const md = toMarkdown(byIds(ids));
          const a = h('a', { href: URL.createObjectURL(new Blob([md], { type: 'text/markdown' })), download: `neurotab-selecao-${new Date().toISOString().slice(0, 10)}.md` });
          a.click();
        } },
        analyzeAction({
          getSettings: () => ctx.settings, toast: ctx.toast,
          entries: async (ids) => byIds(ids).map((i) => ({ title: displayTitle(i), text: i.text || i.summary || i.url || '', meta: [TYPES[i.type]?.label, i.url && hostOf(i.url), i.tags?.length && '#' + i.tags.join(' #')].filter(Boolean).join(' · ') })),
          onSaveNote: (text, ents) => addItem({ type: 'note', title: `${t('Análise de')} ${ents.length} ${t('itens')}`, text, tags: ['analise'] }),
        }),
        { icon: '🗑', label: 'Excluir', danger: true, done: 'na lixeira',
          confirm: (n) => {
            const its = byIds(picked.ids());
            const linked = its.filter(isSource).reduce((a, s) => a + linkedItems(s, ctx.items).filter((x) => !picked.has(x.id)).length, 0);
            return `${t('Mandar')} ${n} ${t(n === 1 ? 'item' : 'itens')} ${t('para a lixeira')} (${TRASH_DAYS} ${t('dias')})?${linked ? `\n\n${linked} ${t('trechos e notas citam essas fontes; eles ficam no cérebro.')}` : ''}`;
          },
          run: async (ids) => { const moved = await trashItems(ids); const ok = moved.map((m) => m.id); return { ok, failed: ids.filter((x) => !ok.includes(x)).map((id) => ({ id, error: 'não encontrado' })) }; },
          undo: (ids) => restoreFromTrash(ids) },
      ],
    });

    const search = h('input', { type: 'search', placeholder: 'Buscar no cérebro…' });
    const chips = FILTERS.map(([k, label]) => h('button', { class: 'chip' + (k === filter ? ' sel' : ''), type: 'button', title: k === 'trash' ? `Lixeira (${TRASH_DAYS} dias)` : k === 'pinned' ? 'Fixados' : null, onclick: () => setFilter(k) }, label));
    const bar = h('div', { class: 'sel-bar', hidden: true });
    // Fontes (0.9.3): filtros por tipo e projeto, nova fonte e fonte a partir de um arquivo
    const kindSel = h('select', { class: 'small', title: t('Tipo de fonte'), onchange: () => { srcKind = kindSel.value; sem = null; render(); askSemantic(); } },
      new Option(t('Todos os tipos'), ''), ...Object.entries(SOURCE_KINDS).map(([k, x]) => new Option(`${x.icon} ${t(x.label)}`, k)));
    const projSel = h('select', { class: 'small', title: t('Projeto'), onchange: () => { srcProject = projSel.value; sem = null; render(); askSemantic(); } });
    const srcBar = h('div', { class: 'toolbar src-bar', hidden: true },
      kindSel, projSel, h('span', { class: 'grow' }),
      h('button', { class: 'chip', type: 'button', title: t('Cadastrar uma fonte: link, livro, artigo…'), onclick: () => ctx.newItem({ type: 'source', src: { kind: 'link', project: srcProject && srcProject !== '-' ? srcProject : '' } }) }, `＋ ${t('Nova fonte')}`),
      h('button', { class: 'chip', type: 'button', title: t('PDF, texto, áudio, vídeo… Guarda os dados e, quando dá, o texto para a busca. O arquivo não é copiado.'), onclick: async () => {
        try {
          const preset = await pickSourceFile();
          if (!preset) return;
          const { note, ...p } = preset;
          if (note) ctx.toast(note);
          ctx.newItem({ ...p, src: { ...p.src, project: srcProject && srcProject !== '-' ? srcProject : '' } });
        } catch (e) { ctx.toast(e.message); }
      } }, `📎 ${t('De um arquivo')}`));
    const paintProjects = () => {
      const ps = projectsOf(ctx.items);
      if (srcProject && srcProject !== '-' && !ps.includes(srcProject)) srcProject = '';
      projSel.replaceChildren(new Option(t('Todos os projetos'), ''), ...ps.map((p) => new Option('📁 ' + p, p)), new Option(t('Sem projeto'), '-'));
      projSel.value = srcProject;
    };
    const list = h('div', { class: 'items' });
    ctx.actions.append(h('button', { title: 'Nova nota', onclick: () => ctx.newItem({}) }, '＋'));
    search.addEventListener('input', () => { q = search.value; limit = 25; render(); askSemantic(); });

    // Busca por significado: roda depois de uma pausa na digitação e reordena a lista.
    function askSemantic() {
      clearTimeout(semTimer);
      const query = q.trim();
      if (!ctx.semanticOn() || filter === 'trash' || query.length < 3) return;
      const key = filter + srcKind + srcProject + '|' + query;
      if (sem?.key === key) return;
      semTimer = setTimeout(async () => {
        try {
          const res = await ctx.smartSearch(query, 200, base());
          if (q.trim() !== query) return;
          sem = { key, list: res.map((x) => x.it), semIds: new Set(res.filter((x) => x.sem && !x.kw).map((x) => x.it.id)) };
          render();
        } catch (e) { console.warn(e); }
      }, 450);
    }

    function setFilter(k) {
      filter = k;
      limit = 25;
      picked.clear();
      chips.forEach((c, i) => c.classList.toggle('sel', FILTERS[i][0] === k));
      srcBar.hidden = k !== 'sources';
      search.placeholder = t(k === 'sources' ? 'Buscar nas fontes (título, autor, projeto, DOI…)' : 'Buscar no cérebro…');
      if (k === 'sources') paintProjects();
      if (k === 'trash') loadTrash().then((t) => { trash = t; render(); });
      else { render(); askSemantic(); }
    }

    function base() {
      let arr = filter === 'trash' ? trash : ctx.items;
      if (filter === 'pinned') arr = arr.filter((i) => i.pinned);
      else if (filter === 'sources') arr = listSources(arr, { kind: srcKind, project: srcProject });
      else if (filter === 'summaries') arr = arr.filter((i) => i.source === 'summary'); // "Resumir página com o cérebro" (0.9.8.3)
      else if (filter !== 'all' && filter !== 'trash') arr = arr.filter((i) => i.type === filter);
      return arr;
    }

    function visible() {
      const arr = base();
      if (q.trim() && sem?.key === filter + srcKind + srcProject + '|' + q.trim()) {
        const live = new Map(arr.map((i) => [i.id, i]));
        return sem.list.map((i) => live.get(i.id)).filter(Boolean);
      }
      if (filter === 'sources') return q.trim() ? listSources(arr, { q }) : arr;
      return q.trim() ? searchItems(arr, q, 500) : [...arr].sort((a, b) => filter === 'trash' ? b.deletedAt - a.deletedAt : (b.pinned - a.pinned) || (b.createdAt - a.createdAt));
    }

    function renderBar(arr) {
      const inTrash = filter === 'trash';
      // A barra aparece sozinha quando algo é marcado (na lixeira, sempre: ela tem as ações dela).
      bar.hidden = !(picked.size || inTrash);
      if (bar.hidden) return;
      const n = picked.size;
      const ids = () => picked.ids();
      if (inTrash) {
        picked.keepOnly(arr.map((i) => i.id));
        const all = h('button', { class: 'chip', onclick: () => { if (picked.allOn(arr.map((i) => i.id))) picked.clear(); else picked.all(arr.map((i) => i.id)); render(); } }, picked.allOn(arr.map((i) => i.id)) ? t('Desmarcar todos') : `${t('Selecionar os')} ${arr.length} ${t('visíveis')}`);
        bar.className = 'sel-bar';
        bar.replaceChildren(
          h('span', { class: 'muted' }, `🗑 Itens apagados ficam ${TRASH_DAYS} dias aqui.`),
          h('span', { class: 'grow' }),
          all,
          h('button', { class: 'chip', disabled: !n, onclick: async () => { const c = await restoreFromTrash(ids()); picked.clear(); trash = await loadTrash(); ctx.toast(`${c} item(ns) restaurado(s)`); render(); } }, `↩ Restaurar${n ? ` (${n})` : ''}`),
          h('button', { class: 'chip danger', disabled: !trash.length, onclick: async () => {
            const target = n ? ids() : null;
            if (!confirm(target ? `Apagar definitivamente ${n} item(ns)? Não dá para desfazer.` : `Esvaziar a lixeira (${trash.length} itens)? Não dá para desfazer.`)) return;
            await purgeTrash(target);
            picked.clear();
            trash = await loadTrash();
            render();
          } }, n ? `Apagar de vez (${n})` : 'Esvaziar lixeira'));
        return;
      }
      bar.className = '';
      bar.replaceChildren(bulk.el);
      bulk.paint();
    }

    function render() {
      const arr = visible();
      renderBar(arr);
      list.replaceChildren();
      if (!arr.length) {
        list.append(h('p', { class: 'muted' }, filter === 'trash' ? 'A lixeira está vazia.' : filter === 'summaries' && !q.trim() ? 'Nenhum resumo ainda. Clique com o botão direito numa página → NeuroTab → 🧠 Resumir página com o cérebro.' : ctx.items.length
          ? 'Nada encontrado.'
          : h('span', { class: 'empty' }, '🧠 Tudo que você salvar aparece aqui: notas, trechos e páginas.')));
        if (filter === 'sources' && !q.trim()) {
          list.replaceChildren(h('p', { class: 'muted' }, t('📚 Páginas e mídias salvas aparecem aqui como fontes. Cadastre também livros, artigos, PDFs e arquivos em ＋ Nova fonte.')), ...uncitedBox());
        }
        return;
      }
      arr.slice(0, limit).forEach((it) => list.append(itemRow(it, ctx, { select, semantic: !!sem?.semIds.has(it.id) && sem.key === filter + srcKind + srcProject + '|' + q.trim(), sources: filter === 'sources' ? ctx.items : null })));
      if (arr.length > limit) list.append(h('button', { class: 'btn more', onclick: () => { limit += 50; render(); } }, `Ver mais (${arr.length - limit})`));
      if (filter === 'sources' && !q.trim()) list.append(...uncitedBox());
    }

    /** Links citados em trechos e notas sem fonte cadastrada: um clique vira fonte. */
    function uncitedBox() {
      const links = uncitedLinks(ctx.items);
      if (!links.length) return [];
      return [h('details', { class: 'src-uncited' },
        h('summary', {}, `🔗 ${t('Links citados sem fonte')} (${links.length})`),
        ...links.map((l) => h('div', { class: 'item' },
          h('span', { class: 'ic' }, '🔗'),
          h('div', { class: 'body' }, h('div', { class: 'tt' }, l.title || hostOf(l.url)), h('div', { class: 'mt' }, h('span', {}, hostOf(l.url)), h('span', {}, `· ${l.count} ${t('item(ns)')}`))),
          h('button', { class: 'chip', type: 'button', onclick: () => ctx.newItem({ type: 'source', url: l.url, title: l.title, src: { kind: 'link' } }) }, `＋ ${t('Fonte')}`))))];
    }

    el.append(search, h('div', { class: 'toolbar' }, ...chips), srcBar, bar, list);
    ctx.onCleanup?.(() => bulk.destroy());
    render();
    const off = ctx.on('brain', async () => {
      if (filter === 'trash') trash = await loadTrash();
      picked.keepOnly((filter === 'trash' ? trash : ctx.items).map((i) => i.id));
      sem = null;
      if (filter === 'sources') paintProjects();
      render();
      askSemantic();
    });
    return { destroy: off };
  },
};
