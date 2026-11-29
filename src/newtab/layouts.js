// NeuroTab — Layouts salvos e o seletor de widgets para adicionar ao painel.
import { uid } from '../lib/store.js';
import { $, h, toast } from '../lib/ui.js';
import { WIDGETS } from '../widgets/index.js';
import { CATEGORIES, catalogOf, searchWidgets } from '../widgets/catalog.js';
import { t } from '../lib/i18n.js';
import { S } from './state.js';
import { autoPlace, rearrangeFree, saveWidgets, setLayoutMode, setLocked, isLocked, paintLock } from './free.js';
import { isFree, renderWidgets } from './widgets.js';

// ---------- Layouts salvos ----------
export function renderLayoutPicker() {
  const s = S.data.settings;
  const sel = $('#layoutSel');
  const opts = [new Option('— Layout atual —', '')];
  for (const l of s.layouts) opts.push(new Option(l.name, l.id));
  sel.replaceChildren(...opts);
  sel.value = s.layouts.some((l) => l.id === s.activeLayout) ? s.activeLayout : '';
  $('#layoutDel').hidden = !sel.value;
}

export function setupLayouts() {
  $('#layoutSel').addEventListener('change', async (e) => {
    const s = S.data.settings;
    const cur = s.layouts.find((l) => l.id === s.activeLayout);
    if (cur) Object.assign(cur, { widgets: structuredClone(s.widgets), mode: s.layoutMode, freeFixed: structuredClone(s.freeFixed || {}), locked: !!s.layoutLock }); // guarda o layout que estava aberto
    const next = s.layouts.find((l) => l.id === e.target.value);
    if (next) {
      s.widgets = structuredClone(next.widgets);
      if (next.mode) s.layoutMode = next.mode;
      if (next.freeFixed) s.freeFixed = structuredClone(next.freeFixed);
      s.layoutLock = !!next.locked;
    }
    s.activeLayout = next ? next.id : '';
    await saveWidgets();
    renderWidgets();
    renderLayoutPicker();
    paintLock();
    if (next) toast(`Layout "${next.name}"${next.locked ? ' 🔒' : ''}`);
  });
  $('#layoutSave').addEventListener('click', async () => {
    const s = S.data.settings;
    const name = prompt('Nome do layout (ex.: Trabalho, Casa, Estudos):', s.layouts.find((l) => l.id === s.activeLayout)?.name || '');
    if (!name?.trim()) return;
    let l = s.layouts.find((x) => x.name.toLowerCase() === name.trim().toLowerCase());
    const snap = { widgets: structuredClone(s.widgets), mode: s.layoutMode, freeFixed: structuredClone(s.freeFixed || {}), locked: !!s.layoutLock };
    if (l) Object.assign(l, snap);
    else { l = { id: uid(), name: name.trim(), ...snap }; s.layouts.push(l); }
    s.activeLayout = l.id;
    await saveWidgets();
    renderLayoutPicker();
    toast(`Layout "${l.name}" salvo`);
  });
  $('#layoutLock').addEventListener('click', async () => {
    const on = !isLocked();
    await setLocked(on);
    toast(t(on ? '🔒 Layout travado: os widgets funcionam, mas não se movem nem mudam de tamanho.' : '🔓 Layout destravado'));
  });
  $('#modeGrid').addEventListener('click', () => setLayoutMode('grid'));
  $('#modeAuto').addEventListener('click', () => setLayoutMode('auto'));
  $('#modeFree').addEventListener('click', () => setLayoutMode('free'));
  $('#rearrange').addEventListener('click', rearrangeFree);
  $('#layoutDel').addEventListener('click', async () => {
    const s = S.data.settings;
    const l = s.layouts.find((x) => x.id === s.activeLayout);
    if (!l || !confirm(`Excluir o layout "${l.name}"? Os widgets na tela continuam.`)) return;
    s.layouts = s.layouts.filter((x) => x !== l);
    s.activeLayout = '';
    await saveWidgets();
    renderLayoutPicker();
  });
}

// ---------- Galeria "＋ Widget" (0.9.3.5, #87) ----------
// Busca (nome, descrição, categoria, palavras), categorias, cartões com prévia em texto e o que cada widget
// precisa; mostra o que já está na tela, com Remover. Leve: nada do widget é montado até adicionar.
let pickCat = '';
export function openWidgetPicker() {
  const dlg = $('#widgetDlg');
  const list = $('#widgetList');
  const search = $('#widgetSearch');
  const cats = $('#widgetCats');
  const defs = Object.values(WIDGETS);
  search.value = '';
  const count = (id) => S.data.settings.widgets.filter((w) => w.id === id).length;
  async function add(def) {
    if (isLocked()) return toast(t('Destrave o layout para adicionar widgets.'));
    const nw = { id: def.id, w: def.defaultW || 6 };
    if (isFree()) Object.assign(nw, autoPlace(nw, $('#widgets').clientWidth), { fz: ++S.zTop });
    S.data.settings.widgets.push(nw);
    await saveWidgets();
    renderWidgets();
    dlg.close();
    $(`.widget[data-idx="${S.data.settings.widgets.length - 1}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast(`${def.icon} ${t(def.title)} ${t('adicionado')}`);
  }
  async function remove(def) {
    if (isLocked()) return toast(t('Destrave o layout para remover widgets.'));
    const i = S.data.settings.widgets.map((w) => w.id).lastIndexOf(def.id);
    if (i < 0) return;
    S.data.settings.widgets.splice(i, 1);
    await saveWidgets();
    renderWidgets();
    paint();
    toast(`${def.icon} ${t(def.title)} ${t('removido da tela')}`);
  }
  function paintCats() {
    const n = (c) => defs.filter((d) => catalogOf(d.id).cat === c).length;
    const btn = (id, label) => h('button', { type: 'button', class: 'chip' + (pickCat === id ? ' sel' : ''), 'aria-pressed': String(pickCat === id), onclick: () => { pickCat = id; paint(); } }, label);
    cats.replaceChildren(btn('', `${t('Todos')} · ${defs.length}`), ...CATEGORIES.filter((c) => n(c.id)).map((c) => btn(c.id, `${c.icon} ${t(c.label)} · ${n(c.id)}`)),
      btn('_on', `✓ ${t('Na tela')} · ${defs.filter((d) => count(d.id)).length}`));
  }
  function card(def) {
    const c = catalogOf(def.id);
    const n = count(def.id);
    const locked = isLocked();
    const acts = [];
    if (!n || def.multiple) acts.push(h('button', { type: 'button', class: 'btn sm primary', disabled: locked, onclick: () => add(def) }, n ? `＋ ${t('Adicionar outro')}` : `＋ ${t('Adicionar')}`));
    if (n) acts.push(h('button', { type: 'button', class: 'btn sm', disabled: locked, title: t('Tirar da tela (as configurações dele somem junto)'), onclick: () => remove(def) }, `✕ ${t('Remover')}`));
    return h('article', { class: 'wcard' + (n ? ' on' : ''), 'data-id': def.id },
      h('div', { class: 'wcard-head' }, h('span', { class: 'wi', 'aria-hidden': 'true' }, def.icon),
        h('div', {}, h('b', {}, t(def.title)), h('small', { class: 'muted' }, `${CATEGORIES.find((x) => x.id === c.cat)?.icon || ''} ${t(CATEGORIES.find((x) => x.id === c.cat)?.label || '')}${n ? ` · ✓ ${t('na tela')}${n > 1 ? ` (${n})` : ''}` : ''}`))),
      h('p', { class: 'wcard-desc' }, t(def.description || '')),
      c.preview?.length ? h('div', { class: 'wcard-prev', 'aria-hidden': 'true' }, ...c.preview.map((l) => h('div', {}, l))) : null,
      h('ul', { class: 'wcard-needs' }, ...(c.needs?.length ? c.needs : [{ icon: '✅', text: 'Funciona sem permissão nem conta' }]).map((x) => h('li', {}, `${x.icon} ${t(x.text)}`))),
      h('div', { class: 'wcard-acts' }, ...acts));
  }
  function paint() {
    paintCats();
    const q = search.value;
    let shown = searchWidgets(defs, q, pickCat === '_on' ? '' : pickCat, t);
    if (pickCat === '_on') shown = shown.filter((d) => count(d.id));
    list.replaceChildren(...(shown.length ? shown.map(card) : [h('p', { class: 'muted wcard-empty' }, t('Nenhum widget com essa busca.'))]));
    $('#widgetLockNote').hidden = !isLocked();
  }
  search.oninput = paint;
  search.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); list.querySelector('.wcard .btn.primary:not(:disabled)')?.click(); } };
  paint();
  dlg.showModal();
  search.focus();
}
