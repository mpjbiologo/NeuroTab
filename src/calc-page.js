// Calculadora em tela cheia: as mesmas telas do widget (widgets/calc-views.js), com mais espaço.
// O endereço guarda a aba (#cientifica) e, vindo do modo Livre, as séries do gráfico (#graficos?p=…).
import { h, toast } from './lib/ui.js';
import { loadData } from './lib/store.js';
import { initI18n, t } from './lib/i18n.js';
import { startIconizer } from './lib/icons.js';
import { TABS, VIEWS } from './widgets/calc-views.js';

const KEY = 'nt_calc_page';
let data;
let st = {};
let tab = 'basica';
let params = null;
let saveT;

const env = {
  compact: false,
  get state() { return st; },
  get params() { return params; },
  getSettings: () => data.settings,
  toast,
  save(partial) { Object.assign(st, partial); clearTimeout(saveT); saveT = setTimeout(() => chrome.storage.local.set({ [KEY]: st }), 500); },
  openPage(k, p) { params = p || null; go(k); },
};

function readHash() {
  const [k, q] = location.hash.slice(1).split('?');
  params = null;
  if (q?.startsWith('p=')) { try { params = JSON.parse(decodeURIComponent(q.slice(2))); } catch { params = null; } }
  return TABS.some(([x]) => x === k) ? k : null;
}

function go(k) {
  tab = k;
  st.tab = k;
  env.save({});
  history.replaceState(null, '', `#${k}`);
  paint();
}

function paint() {
  const tabs = document.getElementById('tabs');
  tabs.replaceChildren(...TABS.map(([k, ic, l]) => h('button', {
    type: 'button', role: 'tab', class: 'calc-tab' + (tab === k ? ' sel' : ''), 'aria-selected': String(tab === k), 'data-tab': k,
    onclick: () => { params = null; go(k); },
  }, h('span', { 'aria-hidden': 'true' }, ic), h('span', { class: 'lbl' }, t(l)))));
  const body = document.getElementById('body');
  body.dataset.tab = tab;
  body.replaceChildren(...VIEWS[tab](env));
  params = null; // séries vindas do modo Livre entram uma vez só
  body.querySelector('input.calc-in')?.focus({ preventScroll: true });
}

(async () => {
  data = await loadData();
  initI18n(data.settings.lang);
  startIconizer();
  st = (await chrome.storage.local.get(KEY))[KEY] || {};
  tab = readHash() || st.tab || 'basica';
  document.title = `NeuroTab — ${t('Calculadora')}`;
  paint();
  addEventListener('hashchange', () => { const k = readHash(); if (k && k !== tab) { tab = k; paint(); } });
})();
