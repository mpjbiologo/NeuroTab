// Widget: Calculadora com teclado e abas Básica, Científica, Financeira, Gráficos, Livre (IA) e Saúde.
// As telas ficam em calc-views.js e são as mesmas da página em tela cheia (src/calc.html).
import { h } from '../lib/ui.js';
import { t } from '../lib/i18n.js';
import { TABS, VIEWS } from './calc-views.js';

/** Endereço da página em tela cheia, já na aba (e com as séries do gráfico, se houver). */
export function calcPageUrl(tab = 'basica', params = null) {
  const q = params ? `?p=${encodeURIComponent(JSON.stringify(params))}` : '';
  return chrome.runtime.getURL(`src/calc.html#${tab}${q}`);
}

export default {
  id: 'calc',
  title: 'Calculadora',
  icon: '🧮',
  description: 'Calculadora com teclado: básica, científica (complexos e matrizes), financeira (HP 12C, SAC e Price), gráficos, modo livre com IA e saúde.',
  defaultW: 4,
  mount(el, ctx) {
    const st = { ...(ctx.widget.calc || {}) };
    if (!st.healthData && ctx.widget.healthData) st.healthData = ctx.widget.healthData; // antes da 0.9.3.8
    let tab = TABS.some(([k]) => k === st.tab) ? st.tab : 'basica';
    let saveT;
    const env = {
      compact: true,
      state: st,
      getSettings: () => ctx.settings,
      toast: ctx.toast,
      save(partial) { Object.assign(st, partial); clearTimeout(saveT); saveT = setTimeout(() => ctx.saveWidget({ calc: { ...st } }), 600); },
      // tabs.create (e não window.open): a página aberta por window.open nasce sem as APIs da extensão
      openPage(k, params) { chrome.tabs.create({ url: calcPageUrl(k, params) }); },
    };
    ctx.actions.append(h('button', { title: t('Abrir em tela cheia'), 'aria-label': t('Abrir em tela cheia'), onclick: () => env.openPage(tab) }, '⤢'));
    const tabsRow = h('div', { class: 'calc-tabs', role: 'tablist' });
    const body = h('div', { class: 'calc compact' });
    el.append(tabsRow, body);

    function paint() {
      tabsRow.replaceChildren(...TABS.map(([k, ic, l]) => h('button', {
        type: 'button', role: 'tab', class: 'calc-tab' + (tab === k ? ' sel' : ''), 'aria-selected': String(tab === k), 'data-tab': k, title: t(l),
        onclick: () => { tab = k; env.save({ tab: k }); paint(); },
      }, h('span', { 'aria-hidden': 'true' }, ic), h('span', { class: 'lbl' }, t(l)))));
      body.dataset.tab = tab;
      body.replaceChildren(...VIEWS[tab](env));
      body.querySelector('input.calc-in')?.focus({ preventScroll: true });
    }
    paint();
  },
};
