// Widget: lembretes e tarefas.
import { h } from '../lib/ui.js';
import { itemRow } from './brain.js';
import { trashItems, restoreFromTrash, updateItem, displayTitle, addItem, fmtDateTime, TRASH_DAYS } from '../lib/brain.js';
import { t as tr } from '../lib/i18n.js';
import { selection } from '../lib/bulk.js';
import { bulkBar, analyzeAction } from './bulk-ui.js';

const DAY = 864e5;
/** Adia um lembrete: amanhã no mesmo horário (ou amanhã às 9h, sem horário). */
export function snoozeTomorrow(it, now = Date.now()) {
  const base = it.remindAt && it.remindAt > now ? it.remindAt : now;
  const d = new Date(base + DAY);
  if (!it.remindAt) d.setHours(9, 0, 0, 0);
  return d.getTime();
}

export default {
  id: 'reminders',
  title: 'Lembretes e tarefas',
  icon: '⏰',
  description: 'O que está atrasado, para hoje e para os próximos dias.',
  defaultW: 6,
  mount(el, ctx) {
    let showDone = false;
    let selecting = false;
    let shown = []; // ids na ordem visível (para "selecionar os visíveis" e o Shift)
    const sel = selection();
    const byIds = (ids) => { const set = new Set(ids); return ctx.items.filter((i) => set.has(i.id)); };
    const list = h('div', { class: 'items' });
    const bar = bulkBar({
      sel, toast: ctx.toast, noun: 'lembretes',
      visible: () => shown,
      onChange: () => render(),
      onClose: () => { selecting = false; render(); },
      actions: [
        { icon: '✓', label: 'Concluir', done: 'concluído(s)', each: (id) => updateItem(id, { done: true }).then((r) => !!r) },
        { icon: '↩', label: 'Reabrir', done: 'reaberto(s)', hidden: () => !showDone, each: (id) => updateItem(id, { done: false }).then((r) => !!r) },
        { icon: '📅', label: 'Para amanhã', done: 'adiado(s)', title: 'Amanhã no mesmo horário (sem horário: amanhã às 9h)', each: (id) => { const it = ctx.items.find((i) => i.id === id); return it ? updateItem(id, { remindAt: snoozeTomorrow(it), done: false }).then((r) => !!r) : false; } },
        analyzeAction({
          getSettings: () => ctx.settings, toast: ctx.toast,
          entries: async (ids) => byIds(ids).map((i) => ({ title: displayTitle(i), text: i.text || '', meta: [i.remindAt && `${tr('lembrete')} ${fmtDateTime(i.remindAt)}`, i.done ? tr('concluída') : tr('pendente')].filter(Boolean).join(' · ') })),
          onSaveNote: (text, ents) => addItem({ type: 'note', title: `${tr('Análise de')} ${ents.length} ${tr('lembretes e tarefas')}`, text, tags: ['analise'] }),
        }),
        { icon: '🗑', label: 'Excluir', danger: true, done: 'na lixeira', confirm: (n) => `${tr('Mandar')} ${n} ${tr(n === 1 ? 'item' : 'itens')} ${tr('para a lixeira')} (${TRASH_DAYS} ${tr('dias')})?`,
          run: async (ids) => { const ok = (await trashItems(ids)).map((m) => m.id); return { ok, failed: ids.filter((x) => !ok.includes(x)).map((id) => ({ id, error: 'não encontrado' })) }; },
          undo: (ids) => restoreFromTrash(ids) },
      ],
    });
    const toggle = h('button', { title: 'Mostrar concluídas', onclick: () => { showDone = !showDone; toggle.textContent = showDone ? '🙈' : '✓'; render(); } }, '✓');
    const clean = h('button', { title: 'Limpar concluídas (vão para a lixeira)', onclick: async () => {
      const done = ctx.items.filter((i) => (i.type === 'task' || i.remindAt) && i.done);
      if (!done.length) return ctx.toast('Nenhuma tarefa concluída para limpar');
      const moved = await trashItems(done.map((i) => i.id));
      ctx.toast(`${moved.length} concluída(s) na lixeira`, 'Desfazer', () => restoreFromTrash(moved.map((m) => m.id)));
    } }, '🧹');
    const selBtn = h('button', { title: 'Selecionar vários', 'aria-pressed': 'false', onclick: () => { selecting = !selecting; sel.clear(); render(); } }, '☑');
    ctx.actions.append(selBtn, clean, toggle, h('button', { title: 'Nova tarefa', onclick: () => ctx.newItem({ type: 'task' }) }, '＋'));
    const select = { has: (id) => sel.has(id), toggle: (id, on, range = false) => { sel.toggle(id, { on: on ?? !sel.has(id), range, order: shown }); render(); } };

    function render() {
      const now = Date.now();
      const endToday = new Date(); endToday.setHours(23, 59, 59, 999);
      const relevant = ctx.items.filter((i) => (i.type === 'task' || i.remindAt) && (showDone || !i.done));
      const groups = [
        ['Atrasados', relevant.filter((i) => !i.done && i.remindAt && i.remindAt < now)],
        ['Hoje', relevant.filter((i) => !i.done && i.remindAt && i.remindAt >= now && i.remindAt <= endToday)],
        ['Próximos', relevant.filter((i) => !i.done && i.remindAt && i.remindAt > endToday)],
        ['Sem data', relevant.filter((i) => !i.done && !i.remindAt)],
        ['Concluídas', showDone ? relevant.filter((i) => i.done).slice(0, 20) : []],
      ];
      list.replaceChildren();
      let total = 0;
      shown = [];
      for (const [label, arr] of groups) {
        if (!arr.length) continue;
        total += arr.length;
        arr.sort((a, b) => (a.remindAt || a.createdAt) - (b.remindAt || b.createdAt));
        list.append(h('div', { class: 'group-label' }, `${label} · ${arr.length}`));
        arr.slice(0, 30).forEach((it) => { shown.push(it.id); list.append(itemRow(it, ctx, selecting ? { select } : { checkbox: true })); });
      }
      bar.el.hidden = !selecting;
      selBtn.classList.toggle('sel', selecting);
      selBtn.setAttribute('aria-pressed', String(selecting));
      if (selecting) bar.paint();
      if (!total) list.append(h('p', { class: 'empty', title: 'Escreva “me lembre amanhã às 9h de…” na Captura rápida ou fale pelo microfone.' }, '✅ Nada pendente. Tente: “me lembre amanhã às 9h de…”'));
    }
    el.append(bar.el, list);
    render();
    const off = ctx.on('brain', render);
    const t = setInterval(render, 60_000);
    return { destroy: () => { off(); clearInterval(t); bar.destroy(); } };
  },
};
