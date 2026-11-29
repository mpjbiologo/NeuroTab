// NeuroTab — Configurações: 🗑 Lixeira (todas, num lugar só) e o gerenciador de atalhos (0.9.3.4, #86).
// Cada módulo guarda o que foi excluído por 30 dias; aqui dá para ver, restaurar ou apagar de vez.
// As Finanças guardam a lixeira dentro do cofre (abra a página de Finanças).
import { h } from './lib/ui.js';
import { t } from './lib/i18n.js';
import { selection } from './lib/bulk.js';
import { bulkBar, pickBox } from './widgets/bulk-ui.js';
import { daysLeft } from './lib/trash.js';
import { loadTrash, restoreFromTrash, purgeTrash, displayTitle, TYPES } from './lib/brain.js';
import { listTrashedCaptures, restoreCaptures, purgeCaptures } from './lib/image-index.js';
import { inboxTrash, restoreInbox, purgeInboxTrash, INBOX_TRASH_KEY } from './lib/media-inbox.js';
import { loadClipTrash, restoreClips, purgeClipTrash, CLIP_TRASH_KEY } from './lib/clipboard.js';
import { calendarTrash, restoreEvents, purgeCalendarTrash, CAL_TRASH_KEY } from './lib/calendar.js';
import { trashLinks, restoreLinks, linksTrash, purgeLinksTrash, LINKS_TRASH_KEY } from './lib/links-trash.js';
import { TRASH_KEY } from './lib/store.js';

const $ = (s) => document.querySelector(s);
const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const when = (ts) => (ts ? new Date(ts).toLocaleDateString() : '');
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

// ---------- 🗑 Lixeira ----------
export function setupTrash({ data, save, toast }) {
  const root = $('#trashAll');
  if (!root) return;
  const SOURCES = [
    { id: 'brain', icon: '🧠', title: 'Meu cérebro (notas, tarefas, fontes, posts…)', key: TRASH_KEY,
      load: async () => (await loadTrash()).map((i) => ({ id: i.id, title: displayTitle(i), sub: TYPES[i.type]?.label || '', at: i.deletedAt })),
      restore: (ids) => restoreFromTrash(ids), purge: (ids) => purgeTrash(ids) },
    { id: 'images', icon: '🖼', title: 'Imagens da biblioteca', key: null,
      load: async () => (await listTrashedCaptures().catch(() => [])).map((r) => ({ id: r.id, title: r.fileName || r.pageTitle || t('Imagem'), sub: hostOf(r.pageUrl || ''), at: r.deletedAt })),
      restore: (ids) => restoreCaptures(ids), purge: (ids) => purgeCaptures(ids) },
    { id: 'inbox', icon: '📥', title: 'Do celular (a lista; os arquivos continuam na pasta)', key: INBOX_TRASH_KEY,
      load: async () => (await inboxTrash()).map((e) => ({ id: e.item.id, title: e.item.name, sub: e.item.from || '', at: e.deletedAt })),
      restore: (ids) => restoreInbox(ids), purge: (ids) => purgeInboxTrash(ids) },
    { id: 'clips', icon: '📋', title: 'Área de transferência', key: CLIP_TRASH_KEY,
      load: async () => (await loadClipTrash()).map((e) => ({ id: e.item.id, title: e.item.kind === 'image' ? t('Imagem copiada') : String(e.item.text || '').slice(0, 120), sub: hostOf(e.item.source?.url || ''), at: e.deletedAt })),
      restore: (ids) => restoreClips(ids), purge: (ids) => purgeClipTrash(ids) },
    { id: 'agenda', icon: '📅', title: 'Agenda própria', key: CAL_TRASH_KEY,
      load: async () => (await calendarTrash()).map((e) => ({ id: e.item.id, title: e.item.title || t('Compromisso'), sub: String(e.item.start || '').replace('T', ' '), at: e.deletedAt })),
      restore: (ids) => restoreEvents(ids), purge: (ids) => purgeCalendarTrash(ids) },
    { id: 'links', icon: '🔗', title: 'Atalhos', key: LINKS_TRASH_KEY,
      load: async () => (await linksTrash()).map((e) => ({ id: e.item.id, title: e.item.title || hostOf(e.item.url), sub: [hostOf(e.item.url), e.groupName].filter(Boolean).join(' · '), at: e.deletedAt })),
      restore: async (ids) => { const d = data(); const back = await restoreLinks(d, ids); await save(d); return back; },
      purge: (ids) => purgeLinksTrash(ids) },
  ];
  const sections = SOURCES.map((src) => section(src));
  root.replaceChildren(
    ...sections.map((s) => s.el),
    h('p', { class: 'hint' }, '💸 ', t('Os lançamentos das Finanças ficam na lixeira dentro do cofre:'), ' ',
      h('a', { href: chrome.runtime.getURL('src/finance.html#lixeira'), target: '_blank' }, t('abrir as Finanças'))));

  function section(src) {
    const sel = selection();
    let rows = [];
    let q = '';
    const list = h('div', { class: 'trash-list' });
    const count = h('small', { class: 'muted' });
    const search = h('input', { type: 'search', placeholder: t('Buscar na lixeira'), oninput: () => { q = search.value; paint(); } });
    const vis = () => rows.filter((r) => !q || fold(`${r.title} ${r.sub}`).includes(fold(q))).map((r) => r.id);
    const bar = bulkBar({
      sel, toast, visible: vis, onChange: () => paint(), onClose: () => paint(),
      actions: [
        { icon: '↩', label: 'Restaurar', done: 'restaurado(s)', run: async (ids) => { await src.restore(ids); await reload(); } },
        { icon: '🔥', label: 'Apagar de vez', danger: true, done: 'apagado(s) de vez', confirm: (n) => `${t('Apagar de vez')} ${n} ${t(n === 1 ? 'item' : 'itens')}? ${t('Não dá para desfazer.')}`,
          run: async (ids) => { await src.purge(ids); await reload(); } },
      ],
    });
    const empty = h('button', { class: 'btn sm danger', type: 'button', onclick: async () => {
      if (!rows.length || !confirm(`${t('Esvaziar')} "${t(src.title)}" (${rows.length})? ${t('Não dá para desfazer.')}`)) return;
      await src.purge(null);
      await reload();
      toast(t('Lixeira esvaziada'));
    } }, t('Esvaziar'));
    const el = h('details', { class: 'trash-sec', 'data-src': src.id },
      h('summary', {}, `${src.icon} ${t(src.title)} `, count),
      h('div', { class: 'row' }, search, empty), bar.el, list);
    async function reload() { rows = await src.load(); paint(); }
    function paint() {
      const ids = vis();
      count.textContent = rows.length ? `(${rows.length})` : `· ${t('vazia')}`;
      empty.disabled = !rows.length;
      bar.el.hidden = !rows.length;
      bar.paint();
      list.replaceChildren(...rows.filter((r) => ids.includes(r.id)).map((r) => h('label', { class: 'trash-row' },
        pickBox(sel, r.id, { order: () => ids, onChange: () => paint() }),
        h('span', { class: 'tt', title: r.title }, r.title || '—'),
        h('small', { class: 'muted' }, [r.sub, `${t('sai em')} ${daysLeft(r.at)} ${t('dias')}`].filter(Boolean).join(' · ')))));
      if (!rows.length) list.append(h('p', { class: 'muted' }, t('Nada aqui.')));
    }
    reload();
    if (src.key) chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch[src.key]) reload(); });
    return { el, reload };
  }
}

// ---------- 🔗 Gerenciar atalhos (seleção, mover de grupo, excluir) ----------
export function setupLinksManager({ data, save, toast }) {
  const root = $('#linksManage');
  if (!root) return;
  const sel = selection();
  let q = '';
  let group = '';
  const search = h('input', { type: 'search', placeholder: t('Buscar nos atalhos'), oninput: () => { q = search.value; paint(); } });
  const groupSel = h('select', { onchange: () => { group = groupSel.value; paint(); } });
  const list = h('div', { class: 'trash-list' });
  const vis = () => data().links.filter((l) => (!group || l.groupId === group) && (!q || fold(`${l.title} ${l.url}`).includes(fold(q)))).map((l) => l.id);
  const bar = bulkBar({
    sel, toast, visible: vis, onChange: () => paint(), onClose: () => paint(),
    actions: [
      { icon: '📁', label: 'Mover para…', done: 'movido(s)', run: async (ids) => {
        const gid = await chooseGroup(data().groups);
        if (!gid) return { ok: [], failed: [] };
        const d = data();
        const set = new Set(ids);
        d.links = d.links.map((l) => (set.has(l.id) ? { ...l, groupId: gid } : l));
        await save(d);
        return { ok: ids, failed: [] };
      } },
      { icon: '🗑', label: 'Excluir', danger: true, done: 'na lixeira', confirm: (n) => `${t('Mandar')} ${n} ${t(n === 1 ? 'atalho' : 'atalhos')} ${t('para a lixeira')} (30 ${t('dias')})?`,
        run: async (ids) => { const d = data(); const moved = await trashLinks(d, ids); await save(d); const ok = moved.map((l) => l.id); return { ok, failed: ids.filter((x) => !ok.includes(x)).map((id) => ({ id, error: t('não encontrado') })) }; },
        undo: async (ids) => { const d = data(); await restoreLinks(d, ids); await save(d); } },
    ],
  });
  root.replaceChildren(h('div', { class: 'row' }, search, groupSel), bar.el, list);
  function paint() {
    const d = data();
    if (!d) return;
    groupSel.replaceChildren(new Option(t('Todos os grupos'), ''), ...d.groups.map((g) => new Option(`${g.icon || '📁'} ${g.name}`, g.id)));
    if (group && !d.groups.some((g) => g.id === group)) group = '';
    groupSel.value = group;
    const ids = vis();
    bar.paint();
    const gname = (gid) => d.groups.find((g) => g.id === gid)?.name || '';
    list.replaceChildren(...d.links.filter((l) => ids.includes(l.id)).map((l) => h('label', { class: 'trash-row' },
      pickBox(sel, l.id, { order: () => ids, onChange: () => paint() }),
      h('span', { class: 'tt', title: l.url }, l.title || hostOf(l.url)),
      h('small', { class: 'muted' }, [hostOf(l.url), gname(l.groupId)].filter(Boolean).join(' · ')))));
    if (!ids.length) list.append(h('p', { class: 'muted' }, t('Nenhum atalho com esse filtro.')));
  }
  paint();
  return { paint };
}

function chooseGroup(groups) {
  return new Promise((resolve) => {
    const s = h('select', {}, ...groups.map((g) => new Option(`${g.icon || '📁'} ${g.name}`, g.id)));
    const dlg = h('dialog', { class: 'bulk-dlg' }, h('form', { method: 'dialog' },
      h('h2', {}, `📁 ${t('Mover para qual grupo?')}`), s,
      h('div', { class: 'actions' }, h('button', { class: 'btn', value: 'cancel' }, t('Cancelar')), h('button', { class: 'btn primary', value: 'ok' }, t('Mover')))));
    dlg.addEventListener('close', () => { resolve(dlg.returnValue === 'ok' ? s.value : ''); dlg.remove(); });
    document.body.append(dlg);
    dlg.showModal();
  });
}
