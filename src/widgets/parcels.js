// Widget: Encomendas (0.9.8.1) — vários rastreios de uma vez, com apelido, etapas e histórico.
// A lista fica em nt_parcels (só neste computador); toda mudança passa pelo service worker (mensagens parcels:*),
// que também faz a consulta automática quando a pessoa liga uma chave de serviço.
import { h } from '../lib/ui.js';
import { t, LOCALE } from '../lib/i18n.js';
import { findCodes, carrierName, CARRIERS, trackUrl, carrierUrl } from '../lib/parcels/detect.js';
import {
  PARCELS_KEY, sanitizeState, sanitizeParcelsCfg, listFor, stageOf, actionOf, STATUS_LABEL, STATUS_ICON, ACTION_LABEL, STAGES, parcelsText,
} from '../lib/parcels/model.js';

const send = (msg) => chrome.runtime.sendMessage(msg).catch((e) => ({ ok: false, error: e.message }));

// cópia da lista para o cérebro (brainContext precisa responder na hora)
let cache = null;
try {
  chrome.storage?.local?.get?.(PARCELS_KEY).then((r) => { cache = sanitizeState(r?.[PARCELS_KEY]); }).catch(() => {});
  chrome.storage?.onChanged?.addListener?.((c, area) => { if (area === 'local' && c[PARCELS_KEY]) cache = sanitizeState(c[PARCELS_KEY].newValue); });
} catch { /* fora da extensão (testes) */ }

function ago(ts) {
  if (!ts) return '';
  const s = Math.round((ts - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });
  const a = Math.abs(s);
  if (a < 3600) return rtf.format(Math.round(s / 60), 'minute');
  if (a < 86400) return rtf.format(Math.round(s / 3600), 'hour');
  return rtf.format(Math.round(s / 86400), 'day');
}
const when = (ts) => new Date(ts).toLocaleString(LOCALE, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export default {
  id: 'parcels',
  title: 'Encomendas',
  icon: '📦',
  description: 'Acompanhe várias encomendas de uma vez: cole os códigos (ou o e-mail da loja), veja as etapas e o histórico e receba avisos quando o andamento mudar.',
  defaultW: 4,
  mount(el, ctx) {
    let state = sanitizeState(null);
    let tab = 'onway';
    let open = '';
    let adding = false;
    const lang = () => (ctx.settings.lang && ctx.settings.lang !== 'auto' ? ctx.settings.lang : LOCALE);
    const cfg = () => sanitizeParcelsCfg(ctx.settings.parcels);

    const addBtn = h('button', { title: t('Adicionar encomendas'), 'data-pk': 'add', onclick: () => { adding = !adding; render(); if (adding) ta.focus(); } }, '＋');
    const refreshBtn = h('button', { title: t('Atualizar agora'), 'data-pk': 'refresh', onclick: async () => {
      refreshBtn.disabled = true;
      const r = await send({ type: 'parcels:refresh' });
      refreshBtn.disabled = false;
      ctx.toast(r?.ran ? (r.changes ? `📦 ${r.changes} ${t('atualização(ões)')}` : t('📦 Nada novo.')) : t('Nada para consultar agora.'));
    } }, '↻');
    const openAll = h('button', { title: t('Abrir todas no 17TRACK'), 'data-pk': 'open-all', onclick: () => {
      const codes = listFor(state, tab === 'archived' ? 'archived' : tab).map((p) => p.code);
      if (codes.length) chrome.tabs.create({ url: trackUrl(codes, lang()) });
    } }, '🔗');
    ctx.actions.append(addBtn, refreshBtn, openAll);

    // ---- adicionar ----
    const ta = h('textarea', { rows: 3, class: 'pk-input', placeholder: t('Cole um ou vários códigos, ou o texto do e-mail da loja. Ex.: Tênis NB123456789BR') });
    const preview = h('div', { class: 'pk-found muted' });
    const doAdd = h('button', { class: 'btn primary', type: 'button', 'data-pk': 'do-add', onclick: async () => {
      const text = ta.value.trim();
      if (!text) return ta.focus();
      doAdd.disabled = true;
      const r = await send({ type: 'parcels:add', text });
      doAdd.disabled = false;
      if (!r?.added) { ctx.toast(t('Não deu para adicionar.')); return; }
      if (!r.added.length) { ctx.toast(r.dup.length ? t('📦 Essa encomenda já estava na lista') : t('📦 Nenhum código de rastreio no texto')); return; }
      ta.value = ''; updPreview();
      adding = false; tab = 'onway';
      ctx.toast(`📦 ${r.added.length} ${t(r.added.length === 1 ? 'encomenda adicionada' : 'encomendas adicionadas')}`);
    } }, t('Adicionar'));
    const updPreview = () => {
      const txt = ta.value.trim();
      const single = txt && !/\s/.test(txt);
      const f = findCodes(txt, { single });
      preview.replaceChildren(...(f.length ? [h('b', {}, `${f.length} ${t(f.length === 1 ? 'código' : 'códigos')}: `),
        ...f.slice(0, 8).map((x) => h('span', { class: 'pk-chip' }, `${CARRIERS[x.carrier]?.icon || '📦'} ${x.nick ? x.nick + ' · ' : ''}${x.code}${x.warn ? ' ⚠️' : ''}`)),
        f.length > 8 ? h('span', {}, ` +${f.length - 8}`) : null] : txt ? [t('Nenhum código reconhecido ainda.')] : []));
      doAdd.disabled = !f.length;
    };
    ta.addEventListener('input', updPreview);
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); doAdd.click(); } });
    const addBox = h('div', { class: 'pk-add' }, ta, preview, h('div', { class: 'row', style: { gap: '6px', justifyContent: 'flex-end' } },
      h('button', { class: 'btn', type: 'button', onclick: () => { adding = false; render(); } }, t('Cancelar')), doAdd));
    updPreview();

    const tabsEl = h('div', { class: 'pk-tabs', role: 'tablist' });
    const listEl = h('div', { class: 'pk-list' });
    const foot = h('div', { class: 'pk-foot muted' });
    el.append(addBox, tabsEl, listEl, foot);

    async function act(p, patch) { await send({ type: 'parcels:edit', id: p.id, patch }); }

    function card(p) {
      const st = stageOf(p.status);
      const a = actionOf(p);
      const isOpen = open === p.id;
      const name = p.nick || p.code;
      const bar = h('div', { class: 'pk-bar', 'aria-label': t(STAGES[Math.max(0, st)]) },
        ...STAGES.map((s, i) => h('i', { class: i <= st ? 'on' : '', title: t(s) })));
      const head = h('button', { class: 'pk-head', type: 'button', 'aria-expanded': String(isOpen), onclick: () => { open = isOpen ? '' : p.id; render(); } },
        h('span', { class: 'pk-ic', title: carrierName(p.carrier, p.code) }, CARRIERS[p.carrier]?.icon || '📦'),
        h('span', { class: 'pk-main' },
          h('span', { class: 'pk-name' }, name),
          h('span', { class: 'pk-sub' }, p.nick ? h('code', {}, p.code) : null, ` ${p.svcCarrier || carrierName(p.carrier, p.code)}`)),
        h('span', { class: `pk-st st-${p.status}${a ? ' act' : ''}` }, `${STATUS_ICON[p.status] || ''} ${t(a ? ACTION_LABEL[a] : STATUS_LABEL[p.status])}`));
      const lastLine = p.last
        ? h('div', { class: 'pk-last' }, h('span', {}, p.last.text), h('small', { class: 'muted' }, [p.last.loc, ago(p.last.t)].filter(Boolean).join(' · ')))
        : h('div', { class: 'pk-last muted' }, p.via === 'manual' || !cfg().auto ? t('Use 🔗 para ver o andamento no site.') : t('Aguardando a primeira consulta.'));
      const kids = [head, bar, lastLine];
      if (p.err) kids.push(h('div', { class: 'pk-err small' }, '⚠️ ', t(p.err)));
      if (isOpen) {
        const tl = p.events.length
          ? h('ol', { class: 'pk-tl' }, ...p.events.map((e) => h('li', {}, h('time', {}, when(e.t)), h('span', {}, e.text), e.loc ? h('small', { class: 'muted' }, e.loc) : null)))
          : h('p', { class: 'muted small' }, t('Sem histórico ainda.'));
        const eta = p.eta && p.status !== 'delivered' ? h('p', { class: 'small' }, '📅 ', t('Previsão de entrega'), ': ', new Date(p.eta).toLocaleDateString(LOCALE)) : null;
        const tools = h('div', { class: 'pk-tools' },
          h('button', { class: 'btn sm', type: 'button', 'data-pk': 'rename', onclick: () => {
            const v = prompt(t('Apelido da encomenda:'), p.nick);
            if (v != null) act(p, { nick: v });
          } }, '✏️ ', t('Apelido')),
          h('button', { class: 'btn sm', type: 'button', onclick: () => chrome.tabs.create({ url: trackUrl(p.code, lang()) }) }, '🔗 17TRACK'),
          CARRIERS[p.carrier]?.site ? h('button', { class: 'btn sm', type: 'button', onclick: () => chrome.tabs.create({ url: carrierUrl(p.carrier, p.code, lang()) }) }, '🌐 ', t('Site da transportadora')) : null,
          h('button', { class: 'btn sm', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(p.code); ctx.toast(t('Código copiado.')); } catch { ctx.toast(p.code); } } }, '📋 ', t('Copiar código')),
          p.status !== 'delivered'
            ? h('button', { class: 'btn sm', type: 'button', 'data-pk': 'delivered', onclick: () => act(p, { delivered: true }) }, '✅ ', t('Marcar como entregue'))
            : h('button', { class: 'btn sm', type: 'button', onclick: () => act(p, { delivered: false }) }, '↩ ', t('Ainda não chegou')),
          h('button', { class: 'btn sm', type: 'button', onclick: () => act(p, { archived: !p.archived }) }, p.archived ? '📤 ' : '🗄 ', t(p.archived ? 'Tirar do arquivo' : 'Arquivar')),
          h('button', { class: 'btn sm danger', type: 'button', 'data-pk': 'remove', onclick: async () => {
            if (!confirm(t('Remover esta encomenda da lista?'))) return;
            await send({ type: 'parcels:remove', id: p.id });
          } }, '🗑 ', t('Remover')));
        kids.push(eta, tl, tools);
      }
      return h('article', { class: 'pk-card' + (a ? ' needs' : '') + (isOpen ? ' open' : ''), 'data-code': p.code, 'data-status': p.status }, ...kids);
    }

    function render() {
      const counts = { onway: listFor(state, 'onway').length, delivered: listFor(state, 'delivered').length, all: listFor(state, 'all').length, archived: listFor(state, 'archived').length };
      if (tab === 'archived' && !counts.archived) tab = 'onway';
      const tabs = [['onway', 'A caminho'], ['delivered', 'Entregues'], ['all', 'Todas']];
      if (counts.archived) tabs.push(['archived', '🗄']);
      tabsEl.replaceChildren(...tabs.map(([id, label]) => h('button', { type: 'button', role: 'tab', class: 'chip' + (tab === id ? ' sel' : ''), 'aria-selected': String(tab === id), 'data-tab': id, onclick: () => { tab = id; render(); } },
        id === 'archived' ? `🗄 ${counts.archived}` : `${t(label)} · ${counts[id]}`)));
      const empty = !counts.all && !counts.archived;
      addBox.hidden = !(adding || empty);
      addBtn.classList.toggle('sel', !addBox.hidden);
      refreshBtn.hidden = !cfg().auto;
      tabsEl.hidden = empty;
      const items = listFor(state, tab);
      listEl.replaceChildren(...(items.length ? items.map(card) : empty ? [] : [h('p', { class: 'muted pk-empty' }, t(tab === 'delivered' ? 'Nenhuma entregue por enquanto.' : 'Nada aqui.'))]));
      foot.replaceChildren(...(cfg().auto ? [] : [h('small', {}, t('Atualização automática desligada.'), ' ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); ctx.openSettings('#encomendas'); } }, t('Configurar')))]));
    }

    const load = async () => { state = sanitizeState((await chrome.storage.local.get(PARCELS_KEY))[PARCELS_KEY]); render(); };
    const onCh = (c, area) => { if (area === 'local' && c[PARCELS_KEY]) { state = sanitizeState(c[PARCELS_KEY].newValue); render(); } };
    chrome.storage.onChanged.addListener(onCh);
    ctx.onCleanup(() => chrome.storage.onChanged.removeListener(onCh));
    ctx.on('data.changed', render);
    ctx.every(60e3, render); // "há 5 minutos" continua certo
    load();
  },
  /** Para o cérebro: só apelidos e situação (sem os códigos), e só quando a pergunta é sobre encomendas. */
  brainContext(_settings, question) {
    if (!/encomend|pacote|rastrei|entrega|chegou|correios|package|parcel|deliver|shipment|paquete|env[ií]o/i.test(String(question || ''))) return null;
    if (!cache?.list?.some((p) => !p.archived)) return null;
    const s = { ...cache, list: cache.list.map((p) => ({ ...p, nick: p.nick || carrierName(p.carrier, p.code), code: '' })) };
    return { title: 'ENCOMENDAS', note: 'Situação das encomendas que a pessoa acompanha (apelido: situação).', text: parcelsText(s) };
  },
};
