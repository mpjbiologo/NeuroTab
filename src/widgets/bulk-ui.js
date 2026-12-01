// NeuroTab — a tela da seleção múltipla (0.9.3.4, #86), igual em todas as listas:
// Caixinhas sempre à esquerda dos itens (0.9.3.7; Shift+clique marca um intervalo) → com algo marcado, barra com "N selecionados",
// "Selecionar os X visíveis" (só o que o filtro e a busca mostram), as ações e Cancelar (ou Esc).
// Excluir pede confirmação com o número; o resultado diz o que deu e o que falhou, com Tentar de novo.
// E "🧠 Analisar" manda os selecionados para a IA (janela abaixo).
import { h, miniMarkdown, toast as pageToast } from '../lib/ui.js';
import { t } from '../lib/i18n.js';
import { runBulk, bulkMessage } from '../lib/bulk.js';
import { ANALYZE_MODES, analyzeSelected, MAX_ITEMS } from '../lib/bulk-analyze.js';
import { modelChip, confirmReserve } from '../lib/ai-ui.js';
import { setHTML } from '../lib/safe-html.js';

/** Caixinha de um item. `order()` = ids na ordem visível (para o Shift). */
export function pickBox(sel, id, { order = () => [], onChange = () => {}, label = 'Selecionar' } = {}) {
  const box = h('input', { type: 'checkbox', class: 'bulk-pick', checked: sel.has(id), 'aria-label': t(label), title: t('Selecionar (Shift marca um intervalo)') });
  box.addEventListener('click', (e) => {
    e.stopPropagation();
    sel.toggle(id, { on: box.checked, range: e.shiftKey, order: order() });
    onChange();
  });
  return box;
}

/**
 * Barra da seleção. actions: [{ id, icon, label, danger, confirm(n) → texto|null, done: 'na lixeira',
 *   run(ids) → { ok, failed } | número | void, each(id) (alternativa a run, um por vez), disabled(n) }]
 * `visible()` devolve os ids visíveis; `noun` = 'itens', 'lembretes'…; `toast(msg, label, fn)`.
 */
export function bulkBar({ sel, visible, actions = [], onChange = () => {}, onClose = () => {}, toast = pageToast, noun = 'itens' }) {
  const el = h('div', { class: 'bulk-bar', role: 'toolbar', 'aria-label': t('Ações para os selecionados') });
  let busy = false;
  const onKey = (e) => { if (e.key === 'Escape' && el.isConnected && !el.hidden && !document.querySelector('dialog[open]')) { e.preventDefault(); close(); } };
  document.addEventListener('keydown', onKey);
  function close() { sel.clear(); onClose(); }

  async function exec(a, ids) {
    if (!ids.length || busy) return;
    const ask = a.confirm?.(ids.length);
    if (ask && !confirm(t(ask))) return;
    busy = true;
    paint();
    let res;
    try {
      if (a.each) res = await runBulk(ids, a.each);
      else {
        const r = await a.run(ids);
        res = r && Array.isArray(r.ok) ? r : { ok: ids, failed: [] };
      }
    } catch (e) { res = { ok: [], failed: ids.map((id) => ({ id, error: e.message })) }; }
    busy = false;
    if (a.keep) { /* a ação não muda a lista (ex.: analisar): mantém a seleção */ } else {
      sel.clear();
      for (const f of res.failed) sel.toggle(f.id, { on: true }); // o que falhou continua marcado
    }
    onChange();
    if (a.silent) return;
    const msg = bulkMessage(res, t(a.done || 'feito(s)'), { of: t('de'), failed: t('não deu') });
    if (res.failed.length) toast(`⚠️ ${msg}`, t('Tentar de novo'), () => exec({ ...a, confirm: null }, res.failed.map((f) => f.id)));
    else if (a.undo && res.ok.length) toast(`✓ ${msg}`, t('Desfazer'), async () => { await a.undo(res.ok); onChange(); });
    else toast(`✓ ${msg}`);
  }

  function paint() {
    const vis = visible();
    sel.keepOnly(vis); // o que o filtro ou a busca esconderam sai da seleção: nada some sem estar à vista
    const n = sel.size;
    const allOn = sel.allOn(vis);
    el.replaceChildren(
      h('b', { class: 'bulk-count', 'aria-live': 'polite' }, n ? `${n} ${t(n === 1 ? 'selecionado' : 'selecionados')}` : t('Marque os itens')),
      h('button', { class: 'chip', type: 'button', disabled: !vis.length, title: t('Só o que aparece agora (filtro e busca valem)'), onclick: () => { if (allOn) sel.clear(); else sel.all(vis); onChange(); } },
        allOn ? t('Desmarcar todos') : `${t('Selecionar os')} ${vis.length} ${t('visíveis')}`),
      h('span', { class: 'grow' }),
      ...actions.filter((a) => !a.hidden?.()).map((a) => h('button', { class: 'chip' + (a.danger ? ' danger' : ''), type: 'button', disabled: busy || !n || a.disabled?.(n), title: a.title ? t(a.title) : null, onclick: () => exec(a, sel.ids()) },
        `${a.icon ? a.icon + ' ' : ''}${t(a.label)}`)),
      h('button', { class: 'chip', type: 'button', title: 'Esc', onclick: close }, t('Cancelar')));
  }
  paint();
  return { el, paint, destroy: () => document.removeEventListener('keydown', onKey) };
}

/** Ação "🧠 Analisar" pronta: `entries(ids)` → [{ title, text, meta }]. */
export function analyzeAction({ getSettings, entries, onSaveNote = null, toast = pageToast }) {
  return {
    id: 'analyze', icon: '🧠', label: 'Analisar', keep: true, silent: true, title: 'Usar o cérebro (a IA) para analisar os selecionados',
    run: async (ids) => { openAnalyze({ getSettings, entries: await entries(ids), onSaveNote, toast }); return { ok: ids, failed: [] }; },
  };
}

/** Janela da análise: modo, pergunta, IA usada, resultado, copiar e salvar como nota. */
export function openAnalyze({ getSettings, entries, onSaveNote = null, toast = pageToast }) {
  let mode = 'summary';
  let last = '';
  const chip = modelChip(getSettings, 'chat');
  const q = h('input', { type: 'text', placeholder: t('Sua pergunta sobre os selecionados'), hidden: true });
  const out = h('div', { class: 'bulk-out', 'aria-live': 'polite' });
  const status = h('small', { class: 'muted' });
  const modes = Object.entries(ANALYZE_MODES).map(([k, m]) => h('button', { class: 'chip' + (k === mode ? ' sel' : ''), type: 'button', 'data-mode': k, onclick: () => { mode = k; modes.forEach((b) => b.classList.toggle('sel', b.dataset.mode === k)); q.hidden = k !== 'ask'; if (k === 'ask') q.focus(); } }, `${m.icon} ${t(m.label)}`));
  const go = h('button', { class: 'btn primary', type: 'button' }, `🧠 ${t('Analisar')}`);
  const copy = h('button', { class: 'btn', type: 'button', hidden: true, onclick: async () => { try { await navigator.clipboard.writeText(last); toast(t('Copiado')); } catch { /* sem permissão */ } } }, `📋 ${t('Copiar')}`);
  const save = onSaveNote ? h('button', { class: 'btn', type: 'button', hidden: true, onclick: async () => { await onSaveNote(last, entries); toast(t('Salvo como nota no cérebro 🧠')); dlg.close(); } }, `📝 ${t('Salvar como nota')}`) : null;
  const n = entries.length;
  const dlg = h('dialog', { class: 'dlg dlg-wide bulk-dlg' },
    h('form', { method: 'dialog' },
      h('h2', {}, `🧠 ${t('Analisar com o cérebro')}`),
      h('p', { class: 'muted' }, `${n} ${t(n === 1 ? 'item selecionado' : 'itens selecionados')}${n > MAX_ITEMS ? ` · ${t('vão os primeiros')} ${MAX_ITEMS}` : ''}. ${t('Só eles vão para a IA escolhida, e só quando você clicar em Analisar.')}`),
      h('div', { class: 'row' }, ...modes),
      q,
      h('div', { class: 'row' }, chip.el, h('span', { class: 'grow' }), go),
      status,
      out,
      h('div', { class: 'actions' }, copy, save, h('button', { class: 'btn', value: 'cancel' }, t('Fechar')))));
  go.addEventListener('click', async () => {
    go.disabled = true;
    status.textContent = t('Analisando…');
    const run = (allowCloudReserve) => analyzeSelected(getSettings(), entries, { mode, question: q.value, override: chip.override(), allowCloudReserve, lang: document.documentElement.lang || 'pt-BR' });
    try {
      let r;
      try { r = await run(false); } catch (e) { if (!confirmReserve(e)) throw e; r = await run(true); }
      last = r.answer;
      setHTML(out, miniMarkdown(r.answer));
      status.textContent = r.used < r.total ? `${t('Analisados')} ${r.used} ${t('de')} ${r.total} (${t('o resto passou do limite de texto')})` : '';
      copy.hidden = false;
      if (save) save.hidden = false;
    } catch (e) { status.textContent = `⚠️ ${t(e.message)}`; }
    go.disabled = false;
  });
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go.click(); } });
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  return dlg;
}
