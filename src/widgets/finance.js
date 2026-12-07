// Widget: Finanças (0.9.1, #66) — resumo do mês, lançamento rápido e próximas contas.
// Os dados ficam só neste computador (nt_finance); não vão para a IA (sem brainContext).
import { h } from '../lib/ui.js';
import { LOCALE } from '../lib/i18n.js';
import { fmtMoney } from '../lib/finance/money.js';
import { today, monthOf, monthSummary, monthSeries, upcomingBills, budgetStatus, makeTx } from '../lib/finance/model.js';
import { SECTIONS, sanitizeWidget, moveSection, toggleSection, SOURCE_ICON, topCategories, recentTx, accountBalances, cardStatus, monthForecast } from '../lib/finance/widget-sections.js';
import { suggestCategory } from '../lib/finance/categorize.js';
import { parseQuick, matchVia } from '../lib/finance/phrases.js';
import { billMails } from '../lib/finance/notices.js';
import { loadFinance, saveFinance, unlockFinance, onFinanceChange } from '../lib/finance/store.js';
import { MAIL_KEY } from '../lib/mail.js';

const pageUrl = (hash = '') => chrome.runtime.getURL('src/finance.html' + hash);

export default {
  id: 'finance',
  title: 'Finanças',
  icon: '💰',
  description: 'Resumo do mês, lançamento rápido ("45 mercado"), contas, cartões, categorias, orçamento, contas a pagar e últimos lançamentos: você escolhe o que aparece (⚙). Fica só neste computador, com cofre opcional.',
  defaultW: 4,
  mount(el, ctx) {
    let st = null;
    let mails = [];
    let reveal = false;
    const body = h('div', { class: 'fin' });
    const prefs = () => ctx.settings.finance;
    const hidden = () => prefs().discreet && !reveal;
    const money = (c, o = {}) => fmtMoney(c, { currency: prefs().currency, lang: LOCALE, hidden: hidden(), ...o });
    const eye = h('button', { title: 'Mostrar ou esconder os valores', 'aria-label': 'Modo discreto', onclick: () => { if (prefs().discreet) reveal = !reveal; else ctx.saveSettings({ finance: { ...prefs(), discreet: true } }); render(); } }, '👁');
    const open = h('button', { title: 'Abrir as Finanças', 'aria-label': 'Abrir as Finanças', onclick: () => chrome.tabs.create({ url: pageUrl() }) }, '↗');
    let editing = false;
    const gear = h('button', { title: 'Escolher o que o widget mostra', 'aria-label': 'Escolher o que o widget mostra', 'aria-expanded': 'false', onclick: () => { editing = !editing; gear.setAttribute('aria-expanded', String(editing)); render(); } }, '⚙');
    ctx.actions.append(eye, gear, open);
    el.append(body);

    async function load() {
      st = await loadFinance();
      if (prefs().mailHint) {
        try { mails = billMails((await chrome.storage.local.get(MAIL_KEY))[MAIL_KEY]); } catch { mails = []; }
      } else mails = [];
      render();
    }

    function render() {
      eye.textContent = hidden() ? '🙈' : '👁';
      eye.setAttribute('aria-pressed', String(hidden()));
      if (!st) return;
      body.replaceChildren(...(editing ? [sectionsEditor()] : []), ...(st.state === 'locked' ? lockedView() : openView()));
    }

    function lockedView() {
      const pass = h('input', { type: 'password', class: 'fin-pass', placeholder: 'Senha do cofre', 'aria-label': 'Senha do cofre', autocomplete: 'current-password' });
      const msg = h('span', { class: 'small muted', role: 'status' });
      const go = async () => {
        try { await unlockFinance(pass.value, prefs().lockMin); await load(); } catch (e) { msg.textContent = e.code === 'wrong_key' ? 'Senha incorreta.' : String(e.message || e); }
      };
      pass.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      return [h('p', { class: 'muted' }, '🔒 Finanças bloqueadas.'), h('div', { class: 'row' }, pass, h('button', { class: 'btn', onclick: go }, 'Abrir')), msg];
    }

    // ⚙: quais seções e em que ordem (0.9.7.9)
    function sectionsEditor() {
      const list = sanitizeWidget(prefs().widget);
      const save = (w) => ctx.saveSettings({ finance: { ...prefs(), widget: w } });
      const label = (id) => SECTIONS.find((x) => x.id === id)?.label || id;
      return h('div', { class: 'fin-edit', role: 'group', 'aria-label': 'Seções do widget' },
        h('p', { class: 'small muted' }, 'Marque o que aparece e mude a ordem com as setas.'),
        h('ul', {}, ...list.map((sec, k) => h('li', { 'data-sec': sec.id },
          h('label', {}, h('input', { type: 'checkbox', checked: sec.on, onchange: (e) => save(toggleSection(list, sec.id, e.target.checked)) }), ' ', label(sec.id)),
          h('span', { class: 'spacer' }),
          h('button', { class: 'icon-btn', title: 'Subir', 'aria-label': 'Subir ' + label(sec.id), disabled: k === 0, onclick: () => save(moveSection(list, sec.id, -1)) }, '↑'),
          h('button', { class: 'icon-btn', title: 'Descer', 'aria-label': 'Descer ' + label(sec.id), disabled: k === list.length - 1, onclick: () => save(moveSection(list, sec.id, 1)) }, '↓')))),
        h('button', { class: 'btn sm', onclick: () => { editing = false; gear.setAttribute('aria-expanded', 'false'); render(); } }, 'Pronto'));
    }

    function openView() {
      const fin = st.fin;
      const now = today();
      const m = monthOf(now);
      const s = monthSummary(fin, m);
      const catOf = (id) => fin.categories.find((c) => c.id === id);
      const kpi = (label, v, cls) => h('div', { class: 'fin-kpi' }, h('span', {}, label), h('b', { class: cls }, money(v)));
      const head = (t) => h('h4', { class: 'fin-h' }, t);
      const date = (d) => new Date(d + 'T12:00:00').toLocaleDateString(LOCALE, { day: '2-digit', month: 'short' });

      const build = {
        summary: () => [h('div', { class: 'fin-kpis', 'data-sec': 'summary' }, kpi('Entradas', s.income, 'pos'), kpi('Saídas', s.expense, 'neg'), kpi('Saldo', s.balance, s.balance < 0 ? 'neg' : 'pos'))],
        quick: () => quickEntry(fin),
        accounts: () => {
          const { list, total } = accountBalances(fin, now);
          if (!list.length) return [];
          return [h('div', { class: 'fin-sec', 'data-sec': 'accounts' }, head('Contas'),
            h('ul', { class: 'fin-list' }, ...list.map((a) => h('li', {}, h('span', {}, a.name), h('span', { class: 'spacer' }), h('span', { class: 'money ' + (a.balance < 0 ? 'neg' : '') }, money(a.balance)))),
              list.length > 1 ? h('li', { class: 'fin-total' }, h('span', {}, 'Total'), h('span', { class: 'spacer' }), h('b', { class: 'money ' + (total < 0 ? 'neg' : '') }, money(total))) : null))];
        },
        cards: () => {
          const cs = cardStatus(fin, now);
          if (!cs.length) return [];
          return [h('div', { class: 'fin-sec', 'data-sec': 'cards' }, head('Cartões'),
            h('ul', { class: 'fin-list' }, ...cs.map((c) => {
              const pct = c.limit ? Math.min(1, c.used / c.limit) : 0;
              const inv = c.invoice;
              return h('li', { class: 'fin-card' },
                h('div', { class: 'row' }, h('span', {}, '💳 ' + c.name), h('span', { class: 'spacer' }), inv ? h('span', { class: 'money ' + (inv.status === 'vencida' ? 'neg' : '') }, money(Math.max(0, inv.total))) : h('span', { class: 'small muted' }, 'sem fatura')),
                inv ? h('div', { class: 'small muted' }, `${inv.status === 'aberta' ? 'Fatura aberta' : inv.status === 'fechada' ? 'Fatura fechada' : 'Fatura vencida'} · vence ${date(inv.due)}`, c.limit ? ` · ${Math.round(pct * 100)}% do limite` : '') : null,
                c.limit ? h('div', { class: 'fin-bar ' + (pct >= 1 ? 'over' : pct >= 0.8 ? 'warn' : '') }, h('i', { style: { width: Math.round(pct * 100) + '%' } })) : null);
            })))];
        },
        cats: () => {
          const top = topCategories(s.byCat, 5);
          if (!top.length) return [];
          return [h('div', { class: 'fin-sec', 'data-sec': 'cats' }, head('Gastos por categoria'),
            h('ul', { class: 'fin-list fin-cats' }, ...top.map((x) => {
              const c = catOf(x.cat);
              return h('li', {}, h('span', { class: 'fin-cat-name' }, c ? `${c.icon} ${c.name}` : x.cat),
                h('span', { class: 'fin-cat-bar' }, h('i', { style: { width: Math.max(4, Math.round(x.frac * 100)) + '%' } })),
                h('span', { class: 'money' }, money(x.amount)));
            })))];
        },
        budget: () => {
          const bs = budgetStatus(fin, m);
          if (!bs.length) return [];
          const lim = bs.reduce((a, b) => a + b.limit, 0), spent = bs.reduce((a, b) => a + Math.min(b.spent, b.limit * 2), 0);
          const pct = lim ? spent / lim : 0;
          const over = bs.filter((b) => b.level !== 'ok');
          return [h('div', { class: 'fin-budget', 'data-sec': 'budget' },
            h('div', { class: 'small row' }, h('span', {}, 'Orçamento'), h('span', { class: 'spacer' }), h('span', { class: pct >= 1 ? 'neg' : pct >= 0.8 ? 'warn' : '' }, `${Math.round(pct * 100)}%`)),
            h('div', { class: 'fin-bar ' + (pct >= 1 ? 'over' : pct >= 0.8 ? 'warn' : '') }, h('i', { style: { width: Math.min(100, Math.round(pct * 100)) + '%' } })),
            over.length ? h('ul', { class: 'fin-list small' }, ...over.slice(0, 4).map((b) => h('li', {}, h('span', {}, `${catOf(b.cat)?.icon || ''} ${catOf(b.cat)?.name || b.cat}`), h('span', { class: 'spacer' }), h('span', { class: b.level === 'over' ? 'neg' : 'warn' }, `${Math.round(b.pct * 100)}%`)))) : null)];
        },
        bills: () => {
          const n = prefs().widgetBills;
          const bills = n ? upcomingBills(fin).slice(0, n) : [];
          const out = [];
          if (bills.length) {
            out.push(h('div', { class: 'fin-sec', 'data-sec': 'bills' }, head('Contas a pagar'), h('ul', { class: 'fin-bills' }, ...bills.map((o) => h('li', {},
              h('span', {}, o.name), h('span', { class: 'small ' + (o.status === 'atrasada' ? 'neg' : o.status === 'hoje' ? 'warn' : 'muted') },
                o.status === 'atrasada' ? ' atrasada' : o.status === 'hoje' ? ' hoje' : ' ' + date(o.due)),
              h('span', { class: 'spacer' }), h('span', { class: 'money' }, money(o.amount)))))));
          }
          if (mails.length) {
            out.push(h('p', { class: 'small fin-mail' }, '✉️ ', mails.length === 1 ? 'Chegou um e-mail que parece de conta: ' : `${mails.length} e-mails parecem de contas, como `, h('a', { href: mails[0].link, target: '_blank', rel: 'noopener' }, `"${mails[0].subject.slice(0, 60)}"`), '. Já lançou?'));
          }
          return out;
        },
        recent: () => {
          const list = recentTx(fin, 5);
          if (!list.length) return [];
          return [h('div', { class: 'fin-sec', 'data-sec': 'recent' }, head('Últimos lançamentos'),
            h('ul', { class: 'fin-list' }, ...list.map((t) => h('li', { title: t.source || '' },
              h('span', { 'aria-hidden': 'true' }, SOURCE_ICON[t.source] || '•'),
              h('span', { class: 'fin-desc' }, t.desc || catOf(t.cat)?.name || '—'),
              h('span', { class: 'small muted' }, date(t.date)),
              h('span', { class: 'spacer' }),
              h('span', { class: 'money ' + (t.kind === 'entrada' ? 'pos' : t.kind === 'saida' ? 'neg' : '') }, (t.kind === 'entrada' ? '+' : t.kind === 'saida' ? '−' : '⇄ ') + money(t.amount))))))];
        },
        series: () => {
          const ser = monthSeries(fin, m, 6);
          const max = Math.max(1, ...ser.flatMap((x) => [x.income, x.expense]));
          return [h('div', { class: 'fin-sec', 'data-sec': 'series' }, head('Últimos 6 meses'),
            h('div', { class: 'fin-series', role: 'img', 'aria-label': ser.map((x) => `${x.month}: +${x.income / 100} −${x.expense / 100}`).join('; ') },
              ...ser.map((x) => h('div', { class: 'fin-col', title: `${x.month}\nEntradas: ${fmtMoney(x.income, { currency: prefs().currency, lang: LOCALE })}\nSaídas: ${fmtMoney(x.expense, { currency: prefs().currency, lang: LOCALE })}` },
                h('div', { class: 'fin-bars' }, h('i', { class: 'in', style: { height: Math.round((x.income / max) * 100) + '%' } }), h('i', { class: 'out', style: { height: Math.round((Math.max(0, x.expense) / max) * 100) + '%' } })),
                h('span', {}, new Date(x.month + '-15T12:00:00').toLocaleDateString(LOCALE, { month: 'short' }))))))];
        },
        forecast: () => {
          const f = monthForecast(fin, now);
          return [h('div', { class: 'fin-sec', 'data-sec': 'forecast' }, head('Previsão do fim do mês'),
            h('ul', { class: 'fin-list small' },
              h('li', {}, h('span', {}, 'Saldo das contas hoje'), h('span', { class: 'spacer' }), h('span', { class: 'money' }, money(f.now))),
              f.bills ? h('li', {}, h('span', {}, 'Contas a pagar até o fim do mês'), h('span', { class: 'spacer' }), h('span', { class: 'money neg' }, '−' + money(f.bills))) : null,
              f.invoices ? h('li', {}, h('span', {}, 'Faturas que vencem no mês'), h('span', { class: 'spacer' }), h('span', { class: 'money neg' }, '−' + money(f.invoices))) : null,
              h('li', { class: 'fin-total' }, h('span', {}, 'Sobra no fim do mês'), h('span', { class: 'spacer' }), h('b', { class: 'money ' + (f.end < 0 ? 'neg' : 'pos') }, money(f.end)))))];
        },
      };
      const out = [];
      for (const sec of sanitizeWidget(prefs().widget)) if (sec.on && build[sec.id]) out.push(...build[sec.id]());
      if (!fin.tx.length && !fin.bills.length) {
        out.push(h('p', { class: 'small muted' }, 'Digite acima ou ', h('a', { href: pageUrl('#importar'), target: '_blank' }, 'importe um extrato'), '. ', h('span', { title: 'Não sincroniza e não vai para a IA.' }, '🔒 Só neste computador.')));
      }
      if (!out.length) out.push(h('p', { class: 'small muted' }, 'Nada escolhido para mostrar. Toque em ⚙ para escolher.'));
      return out;
    }

    // Lançamento rápido
    function quickEntry(fin) {
      const input = h('input', { type: 'text', class: 'fin-quick', placeholder: '45 mercado · +1200 salário · 300 tênis 3x', 'aria-label': 'Lançamento rápido', maxlength: 160 });
      const hint = h('p', { class: 'fin-hint small muted', role: 'status' });
      const parse = () => {
        const p = parseQuick(input.value);
        if (!p) { hint.textContent = input.value.trim() ? 'Comece pelo valor: "45 mercado" ou "+1200 salário".' : ''; return null; }
        const cat = suggestCategory(fin, p.desc, p.kind).cat;
        const c = fin.categories.find((x) => x.id === cat);
        const via = matchVia(fin, p.via);
        const where = via.card ? '💳 ' + fin.cards.find((x) => x.id === via.card).name : via.account ? fin.accounts.find((x) => x.id === via.account).name : fin.accounts.find((a) => !a.archived)?.name;
        hint.textContent = `${p.kind === 'entrada' ? 'Entrada' : 'Saída'} · ${fmtMoney(p.amount, { currency: prefs().currency, lang: LOCALE })}${p.installments > 1 ? ` em ${p.installments}x` : ''} · ${c ? c.icon + ' ' + c.name : cat} · ${where} — Enter para lançar`;
        return { ...p, cat, via };
      };
      input.addEventListener('input', parse);
      input.addEventListener('keydown', async (e) => {
        if (e.key !== 'Enter') return;
        const p = parse();
        if (!p) return;
        const list = makeTx(fin, { date: today(), amount: p.amount, desc: p.desc, cat: p.cat, kind: p.kind, account: p.via.account || fin.accounts.find((a) => !a.archived)?.id, card: p.via.card, installments: p.installments, source: 'manual' });
        try {
          st.fin = await saveFinance({ ...fin, tx: [...fin.tx, ...list] });
          ctx.toast(`Lançado: ${p.desc || 'sem descrição'}`, 'Desfazer', async () => { const cur = await loadFinance(); if (cur.state === 'open') await saveFinance({ ...cur.fin, tx: cur.fin.tx.filter((t) => !list.some((x) => x.id === t.id)) }); load(); });
          render();
          body.querySelector('.fin-quick')?.focus();
        } catch (err) { ctx.toast(err.code === 'locked' ? 'O cofre bloqueou. Desbloqueie para lançar.' : String(err.message || err)); load(); }
      });
      return [input, hint];
    }

    ctx.onCleanup(onFinanceChange(() => load()));
    ctx.on('data.changed', () => render());
    load();
    return { destroy() {} };
  },
};

