// Finanças (0.9.7.9): o que o widget mostra, em que ordem. Puro (testável); fica em settings.finance.widget.
import { today, monthOf, upcomingBills, accountBalance, cardInvoices, cardUsed } from './model.js';

export const SECTIONS = [
  { id: 'summary', label: 'Resumo do mês', on: true },
  { id: 'quick', label: 'Lançamento rápido', on: true },
  { id: 'accounts', label: 'Saldo das contas', on: true },
  { id: 'cards', label: 'Cartões', on: true },
  { id: 'cats', label: 'Gastos por categoria', on: true },
  { id: 'budget', label: 'Orçamento', on: true },
  { id: 'bills', label: 'Contas a pagar', on: true },
  { id: 'recent', label: 'Últimos lançamentos', on: true },
  { id: 'series', label: 'Últimos 6 meses', on: false },
  { id: 'forecast', label: 'Previsão do fim do mês', on: false },
];

export const DEFAULT_WIDGET = SECTIONS.map(({ id, on }) => ({ id, on }));

/** Lista válida: só seções conhecidas, sem repetir; as que faltarem entram no fim com o padrão. */
export function sanitizeWidget(list) {
  const known = new Map(SECTIONS.map((s) => [s.id, s]));
  const out = [];
  for (const x of Array.isArray(list) ? list : []) {
    const id = typeof x === 'string' ? x : x?.id;
    if (!known.has(id) || out.some((o) => o.id === id)) continue;
    out.push({ id, on: typeof x === 'string' ? true : x.on !== false });
  }
  for (const s of SECTIONS) if (!out.some((o) => o.id === s.id)) out.push({ id: s.id, on: s.on });
  return out;
}

/** Move uma seção para cima (-1) ou para baixo (+1). */
export function moveSection(list, id, dir) {
  const l = sanitizeWidget(list);
  const i = l.findIndex((s) => s.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= l.length) return l;
  [l[i], l[j]] = [l[j], l[i]];
  return l;
}

export const toggleSection = (list, id, on) => sanitizeWidget(list).map((s) => (s.id === id ? { ...s, on: !!on } : s));

export const SOURCE_ICON = { manual: '✍️', voz: '🎙️', captura: '✂️', ofx: '📄', csv: '📄', pdf: '📄', recorrente: '🔁', celular: '📱', comprovante: '🧾', pluggy: '🏦' };

/** Gastos por categoria no mês: as `n` maiores, com a fração da maior (para a barra). */
export function topCategories(byCat, n = 5) {
  const list = Object.entries(byCat || {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, n);
  const max = list[0]?.[1] || 1;
  return list.map(([cat, v]) => ({ cat, amount: v, frac: v / max }));
}

/** Os últimos lançamentos (data mais nova primeiro; transferências também). */
export function recentTx(fin, n = 5) {
  return fin.tx.slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id))).slice(0, n);
}

/** Saldo de cada conta ativa e o total. */
export function accountBalances(fin, until = today()) {
  const list = fin.accounts.filter((a) => !a.archived).map((a) => ({ id: a.id, name: a.name, balance: accountBalance(fin, a.id, until) }));
  return { list, total: list.reduce((s, a) => s + a.balance, 0) };
}

/** Cartões ativos: fatura aberta (ou a próxima a vencer), limite usado e vencimento. */
export function cardStatus(fin, now = today()) {
  return fin.cards.filter((c) => !c.archived).map((c) => {
    const inv = cardInvoices(fin, c.id, now).filter((i) => i.status !== 'paga').sort((a, b) => a.due.localeCompare(b.due))[0] || null;
    return { id: c.id, name: c.name, limit: c.limit, used: cardUsed(fin, c.id), invoice: inv };
  });
}

/**
 * Previsão do fim do mês: saldo das contas hoje menos as contas a pagar e as faturas que ainda vencem neste mês.
 * Devolve { now, bills, invoices, end }.
 */
export function monthForecast(fin, now = today()) {
  const m = monthOf(now);
  const end = m + '-31';
  const { total } = accountBalances(fin, now);
  const bills = upcomingBills(fin, now).filter((o) => o.due <= end && monthOf(o.due) <= m).reduce((s, o) => s + o.amount, 0);
  const invoices = cardStatus(fin, now).filter((c) => c.invoice && c.invoice.due >= now && c.invoice.due <= end).reduce((s, c) => s + Math.max(0, c.invoice.total), 0);
  return { now: total, bills, invoices, end: total - bills - invoices };
}
