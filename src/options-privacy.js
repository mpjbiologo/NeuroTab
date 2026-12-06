// NeuroTab — Privacidade → Fluxo de dados (#28, 0.9.7.6): o que sai do computador, para onde e quando,
// recurso por recurso, com o estado de agora e o atalho para desligar.
import { h } from './lib/ui.js';
import { t } from './lib/i18n.js';
import { FEATURES, hasFeature, revokeFeature, grantedSites } from './lib/permissions.js';
import { resolveFlows, flowSummary, flowReport, WHERE, LOCAL_ONLY } from './lib/data-flow.js';
import { DATA_KEY, mergeSettings } from './lib/store.js';
import { ACCOUNTS_KEY } from './lib/accounts.js';
import { SYNC_KEY } from './lib/sync.js';
import { CLIP_CFG_KEY } from './lib/clipboard.js';

const $ = (s) => document.querySelector(s);
let filter = 'all';
let busy = false;

/** Lê, sem pedir nada, o que está ligado agora. */
export async function flowContext() {
  const got = await chrome.storage.local.get([DATA_KEY, ACCOUNTS_KEY, SYNC_KEY, CLIP_CFG_KEY]);
  const settings = mergeSettings(got[DATA_KEY]?.settings || {});
  const granted = new Set();
  for (const id of Object.keys(FEATURES)) if (!FEATURES[id].perSite && await hasFeature(id)) granted.add(id);
  const sites = (await grantedSites()).length;
  const lan = got[CLIP_CFG_KEY]?.share?.lan || {};
  return {
    settings, granted, sites,
    aiServers: settings.ai?.servers || [],
    accounts: (got[ACCOUNTS_KEY]?.accounts || []).length,
    sync: got[SYNC_KEY] || { enabled: false },
    lan: { on: !!lan.on, ble: !!lan.ble },
  };
}

async function turnOff(f) {
  const names = f.granted.map((id) => FEATURES[id]?.label).filter(Boolean).map(t).join(', ');
  if (!confirm(t('Remover o acesso de "{0}"? Os recursos que dependem dele param até você permitir de novo.').replace('{0}', names))) return;
  for (const id of f.granted) await revokeFeature(id);
  paint();
}

function card(f) {
  const w = WHERE[f.where] || WHERE.cloud;
  const removable = f.granted.filter((id) => !FEATURES[id]?.required);
  return h('article', { class: 'flow-card' + (f.on ? ' on' : ''), 'data-flow': f.id, 'data-where': f.where },
    h('div', { class: 'flow-h' },
      h('span', { class: 'flow-ic', 'aria-hidden': 'true' }, f.icon),
      h('b', {}, f.label),
      h('span', { class: 'flow-where' }, `${w.icon} ${t(w.label)}`),
      h('span', { class: 'perm-state ' + (f.on ? 'on' : 'off') }, f.on ? t('Ligado') : t('Desligado'))),
    h('dl', { class: 'flow-dl' },
      h('dt', {}, t('Para onde')), h('dd', {}, f.dest),
      h('dt', {}, t('O que sai')), h('dd', {}, f.sends),
      h('dt', {}, t('Quando')), h('dd', {}, f.when)),
    (f.page || removable.length) ? h('div', { class: 'flow-act' },
      f.page ? h('a', { class: 'btn sm', href: '#' + f.page }, t('Configurar')) : null,
      removable.length ? h('button', { class: 'btn sm', type: 'button', onclick: () => turnOff({ ...f, granted: removable }) }, t('Remover o acesso')) : null) : null);
}

export async function paint() {
  const box = $('#flowList');
  if (!box || busy) return;
  busy = true;
  try {
    const flows = resolveFlows(await flowContext());
    const sum = flowSummary(flows);
    const chips = [['all', t('Todos')], ['cloud', `🌍 ${t('Internet')} · ${sum.cloud}`], ['lan', `🏠 ${t('Rede de casa')} · ${sum.lan}`], ['local', `💻 ${t('Só este computador')} · ${sum.local}`], ['off', `○ ${t('Desligados')} · ${sum.off}`]];
    $('#flowSummary').replaceChildren(
      h('p', { class: 'flow-big' }, sum.cloud
        ? t('{0} recurso(s) podem mandar dados para a internet agora. Cada um manda só o que está descrito abaixo.').replace('{0}', sum.cloud)
        : t('Nada está ligado para mandar dados à internet agora.')),
      h('div', { class: 'chips', role: 'group', 'aria-label': t('Filtrar') }, ...chips.map(([k, label]) => h('button', {
        class: 'chip' + (filter === k ? ' on' : ''), type: 'button', 'aria-pressed': String(filter === k), 'data-filter': k,
        onclick: () => { filter = k; paint(); },
      }, label))));
    const shown = flows.filter((f) => (filter === 'all' ? true : filter === 'off' ? !f.on : f.on && f.where === filter))
      .sort((a, b) => Number(b.on) - Number(a.on));
    box.replaceChildren(...(shown.length ? shown.map(card) : [h('p', { class: 'hint' }, t('Nada nesta categoria.'))]));
    $('#flowLocal').replaceChildren(...LOCAL_ONLY.map((x) => h('li', {}, `${x.icon} `, h('b', {}, x.label), x.note ? h('span', { class: 'muted' }, ` — ${x.note}`) : null)));
    $('#flowCopy').onclick = async () => {
      await navigator.clipboard.writeText(flowReport(flows, new Date(), t));
      $('#flowCopy').textContent = '✓ ' + t('Copiado');
      setTimeout(() => { $('#flowCopy').textContent = '📋 ' + t('Copiar o relatório'); }, 1800);
    };
  } finally { busy = false; }
}

export function setupPrivacy() {
  if (!$('#flowList')) return;
  paint();
  chrome.permissions.onAdded?.addListener(paint);
  chrome.permissions.onRemoved?.addListener(paint);
  chrome.storage.onChanged.addListener((c, area) => {
    if (area === 'local' && (c[DATA_KEY] || c[ACCOUNTS_KEY] || c[SYNC_KEY] || c[CLIP_CFG_KEY])) paint();
  });
}
