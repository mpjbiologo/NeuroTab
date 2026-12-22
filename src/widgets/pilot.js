// Widget: Sugestões do NeuroPilot (0.9.4, #8) — o que pede atenção, com origem e motivo.
// Sem IA: regras locais (lib/pilot.js). Cada sugestão: Abrir · Adiar · Dispensar · Não sugerir mais.
import { h, showCtx } from '../lib/ui.js';
import { PILOT_KEY, RULES } from '../lib/pilot.js';
import { currentSuggestions, pilotAct } from '../lib/pilot-run.js';
import { directActions, runDirect } from '../lib/pilot-actions.js';
import { coalesce } from '../lib/coalesce.js';
import { FIN_KEY } from '../lib/finance/model.js';
import { t as tr } from '../lib/i18n.js';

const LEVEL = { 3: 'urgente', 2: 'atencao', 1: 'leve' };

/** Abre o menu junto do botão (também pelo teclado), sem o clique fechá-lo na hora. */
function menuAt(e, items) {
  e.stopPropagation();
  const r = e.currentTarget.getBoundingClientRect();
  showCtx({ preventDefault: () => e.preventDefault(), clientX: r.left, clientY: r.bottom }, items);
}

export default {
  id: 'pilot',
  title: 'Sugestões',
  icon: '🧭',
  description: 'NeuroPilot: tarefas atrasadas, prazos, contas a vencer, orçamento e itens parados, com o motivo de cada sugestão.',
  defaultW: 4,
  mount(el, ctx) {
    const list = h('div', { class: 'pilot-list', role: 'list' });
    const foot = h('p', { class: 'muted small pilot-foot' });
    el.append(list, foot);

    async function open(s) {
      await pilotAct(s, 'accept');
      if (s.target.kind === 'item') {
        const it = ctx.items.find((i) => i.id === s.target.id);
        if (it) ctx.openItem(it);
      } else if (s.target.kind === 'receipt') {
        chrome.tabs.create({ url: chrome.runtime.getURL(`src/finance.html#recibo=${s.target.id}`) });
      } else if (['event', 'parcel', 'habit'].includes(s.target.kind)) {
        // agenda, encomendas e hábitos vivem em widgets desta página
        const id = { event: 'agenda', parcel: 'parcels', habit: 'habits' }[s.target.kind];
        const w = document.querySelector(`.widget[data-id="${id}"]`);
        if (w) { w.scrollIntoView({ block: 'center', behavior: 'smooth' }); w.classList.add('flash'); setTimeout(() => w.classList.remove('flash'), 1600); } else ctx.toast(tr('Adicione o widget pela 🧩 para ver os detalhes.'));
      } else if (s.target.kind === 'study') {
        chrome.tabs.create({ url: chrome.runtime.getURL(`src/study.html#${s.target.id}`) });
      } else {
        const hash = s.target.kind === 'bill' ? 'pagar' : 'orcamento';
        chrome.tabs.create({ url: chrome.runtime.getURL(`src/finance.html#${hash}`) });
      }
    }
    // ações diretas (0.9.8.3, #138): fazem na hora, com Desfazer
    async function direct(s, a) {
      try {
        const r = await runDirect(s, a);
        await pilotAct(s, a);
        ctx.toast(tr(r.msg), tr('Desfazer'), async () => { await r.undo(); render(); });
      } catch (e) {
        ctx.toast(tr(e?.message || 'Não deu certo.'));
      }
      render();
    }
    async function act(s, a, opts, msg) {
      await pilotAct(s, a, opts);
      ctx.toast(msg);
      render();
    }

    function card(s) {
      const snooze = (e) => menuAt(e, [
        ['⏱ ' + tr('Daqui a 1 hora'), () => act(s, 'snooze', { until: 'hour' }, tr('Adiada por 1 hora'))],
        ['📅 ' + tr('Amanhã às 9h'), () => act(s, 'snooze', { until: 'tomorrow' }, tr('Adiada para amanhã'))],
        ['🗓 ' + tr('Daqui a uma semana'), () => act(s, 'snooze', { until: 'week' }, tr('Adiada por uma semana'))],
      ]);
      const more = (e) => menuAt(e, [
        ['🔕 ' + tr('Não sugerir mais isso'), () => act(s, 'mute', {}, tr('Não vou sugerir mais isso'))],
        ['⚙ ' + tr('Regras do NeuroPilot'), () => ctx.openSettings('#neuropilot')],
      ]);
      return h('div', { class: `pilot-item lvl-${LEVEL[s.urgency]}`, role: 'listitem', 'data-rule': s.rule },
        h('span', { class: 'pilot-ic', 'aria-hidden': 'true' }, s.icon),
        h('div', { class: 'pilot-txt' },
          h('b', { class: 'pilot-title' }, s.title),
          h('span', { class: 'pilot-why' }, s.why),
          h('small', { class: 'muted pilot-from' }, `${tr(RULES[s.rule].label)} · ${tr(s.from)}`, s.demoted ? h('span', { title: tr('Você costuma dispensar esta regra; ela ficou menos urgente.') }, ` · ${tr('menos urgente')}`) : null)),
        h('div', { class: 'pilot-acts' },
          ...directActions(s).map((d) => h('button', { class: 'chip primary', 'data-direct': d.act, onclick: () => direct(s, d.act), title: tr(d.label) }, `${d.icon} ${tr(d.label)}`)),
          h('button', { class: directActions(s).length ? 'chip' : 'chip primary', onclick: () => open(s), title: tr('Abrir o item') }, tr('Abrir')),
          h('button', { class: 'chip', onclick: snooze, title: tr('Adiar') }, '😴'),
          h('button', { class: 'chip', onclick: () => act(s, 'dismiss', {}, tr('Sugestão dispensada')), title: tr('Dispensar') }, '✕'),
          h('button', { class: 'chip', onclick: more, title: tr('Mais opções'), 'aria-label': tr('Mais opções') }, '⋯')));
    }

    // Um pedido de desenho que chega no meio de outro não é descartado: vira um "de novo" logo depois (0.9.9.1).
    // Antes ele se perdia e, se o desenho em andamento tinha lido o estado antes de um clique em "Dispensar",
    // o cartão dispensado continuava na tela.
    const render = coalesce(async () => {
      const { list: sug, prefs, finLocked } = await currentSuggestions({ data: ctx.data, items: ctx.items });
      if (!prefs.on) {
        list.replaceChildren(h('p', { class: 'empty' }, '🧭 O NeuroPilot está desligado.', ' ', h('button', { class: 'link', onclick: () => ctx.openSettings('#neuropilot') }, 'Ligar')));
        foot.textContent = '';
        return;
      }
      list.replaceChildren(...(sug.length ? sug.map(card) : [h('p', { class: 'empty' }, '✅ Tudo em dia. Nada pede atenção agora.')]));
      foot.textContent = finLocked ? tr('🔒 Finanças bloqueadas: contas e orçamento aparecem quando você desbloquear.') : '';
    });

    render();
    ctx.on('brain', render);
    ctx.on('data', render);
    ctx.every(60_000, render);
    const onStore = (c, area) => { if ((area === 'local' && (c[PILOT_KEY] || c[FIN_KEY])) || area === 'session') render(); };
    chrome.storage.onChanged.addListener(onStore);
    ctx.onCleanup(() => chrome.storage.onChanged.removeListener(onStore));
  },

};
