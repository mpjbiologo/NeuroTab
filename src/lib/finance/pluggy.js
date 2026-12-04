// NeuroTab — Open Finance pelo Meu Pluggy (0.9.7, #74).
// A pessoa conecta os bancos dela no Meu Pluggy (grátis, uso pessoal), cria uma aplicação de desenvolvimento
// no painel da Pluggy e cola aqui o client_id, o client_secret e os IDs dos itens. A NeuroTab não tem servidor
// nem chave própria: fala direto com api.pluggy.ai, com as credenciais da pessoa, guardadas no cofre das Finanças.

export const PLUGGY = 'https://api.pluggy.ai';
export const PLUGGY_KEY = 'nt_pluggy_key'; // chave temporária da API (2 h), só na sessão
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const IS_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const today = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const str = (v, n) => String(v ?? '').trim().slice(0, n);

export const OF_DEFAULT = { clientId: '', clientSecret: '', items: [], links: {}, lastSync: 0, auto: true, since: '' };

export function sanitizeOpenFinance(x) {
  if (!x || typeof x !== 'object') return { ...OF_DEFAULT, items: [], links: {} };
  const items = (Array.isArray(x.items) ? x.items : []).filter((i) => i && IS_UUID.test(String(i.id))).slice(0, 20).map((i) => ({
    id: str(i.id, 40).toLowerCase(), name: str(i.name, 60), status: str(i.status, 30), error: str(i.error, 200), lastSync: Number(i.lastSync) || 0,
    accounts: (Array.isArray(i.accounts) ? i.accounts : []).slice(0, 30).map((a) => ({
      id: str(a.id, 40), name: str(a.name, 80), type: a.type === 'CREDIT' ? 'CREDIT' : 'BANK', subtype: str(a.subtype, 30), number: str(a.number, 30),
      balance: a.balance != null && Number.isFinite(Number(a.balance)) ? Math.round(Number(a.balance)) : null, currency: str(a.currency, 3) || 'BRL', // saldo em centavos (itemSummary já converte)
    })),
  }));
  const links = {};
  for (const [k, v] of Object.entries(x.links || {})) if (/^[\w-]{1,60}$/.test(k) && /^(a|c):[\w-]{1,40}$|^skip$/.test(v)) links[k] = v;
  return {
    clientId: str(x.clientId, 80), clientSecret: str(x.clientSecret, 200), items, links,
    lastSync: Number(x.lastSync) || 0, auto: x.auto !== false, since: /^\d{4}-\d{2}-\d{2}$/.test(x.since || '') ? x.since : '',
  };
}

/** IDs de itens colados (um por linha, separados por vírgula, ou no meio de um texto). */
export function parseItemIds(text) {
  return [...new Set((String(text || '').match(UUID) || []).map((s) => s.toLowerCase()))].slice(0, 20);
}

export class PluggyError extends Error {
  constructor(msg, code) { super(msg); this.code = code; }
}

function friendly(status, body) {
  if (status === 401 || status === 403) return new PluggyError('A Pluggy recusou o client_id ou o client_secret. Confira no painel da Pluggy (Aplicações).', 'auth');
  if (status === 404) return new PluggyError('Item não encontrado. Confira o ID copiado do Meu Pluggy.', 'notfound');
  if (status === 429) return new PluggyError('Muitas consultas seguidas à Pluggy. Tente de novo em alguns minutos.', 'rate');
  return new PluggyError(`A Pluggy respondeu com erro ${status}${body?.message ? `: ${body.message}` : ''}.`, 'http');
}

/** Cliente da API com cache da chave temporária (2 h) na sessão do navegador. */
export function pluggyClient(cfg, { fetchImpl = (...a) => fetch(...a), session = globalThis.chrome?.storage?.session, now = () => Date.now() } = {}) {
  let mem = null;
  async function key(force = false) {
    if (!force) {
      if (mem && mem.exp > now() && mem.id === cfg.clientId) return mem.k;
      const s = session ? (await session.get(PLUGGY_KEY))[PLUGGY_KEY] : null;
      if (s && s.exp > now() && s.id === cfg.clientId) { mem = s; return s.k; }
    }
    if (!cfg.clientId || !cfg.clientSecret) throw new PluggyError('Falta o client_id ou o client_secret.', 'auth');
    let res;
    try {
      res = await fetchImpl(`${PLUGGY}/auth`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId: cfg.clientId, clientSecret: cfg.clientSecret }) });
    } catch { throw new PluggyError('Sem conexão com a Pluggy.', 'net'); }
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.apiKey) throw friendly(res.status, body);
    mem = { k: body.apiKey, exp: now() + 110 * 60e3, id: cfg.clientId }; // vale 2 h; renova antes
    if (session) await session.set({ [PLUGGY_KEY]: mem });
    return mem.k;
  }
  async function get(path, retry = true) {
    let res;
    try {
      res = await fetchImpl(`${PLUGGY}${path}`, { headers: { 'X-API-KEY': await key(), 'Content-Type': 'application/json' } });
    } catch (e) { if (e instanceof PluggyError) throw e; throw new PluggyError('Sem conexão com a Pluggy.', 'net'); }
    if ((res.status === 401 || res.status === 403) && retry) { await key(true); return get(path, false); }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw friendly(res.status, body);
    return body;
  }
  return {
    key,
    item: (id) => get(`/items/${encodeURIComponent(id)}`),
    accounts: async (itemId) => (await get(`/accounts?itemId=${encodeURIComponent(itemId)}`)).results || [],
    /** Transações da conta desde `from` (AAAA-MM-DD), página por página (cursor da v2). */
    async transactions(accountId, from, { maxPages = 30 } = {}) {
      const out = [];
      let q = `?accountId=${encodeURIComponent(accountId)}${from ? `&from=${from}` : ''}`;
      for (let i = 0; i < maxPages && q; i++) {
        const r = await get(`/v2/transactions${q}`);
        out.push(...(r.results || []));
        q = r.next || '';
      }
      return from ? out.filter((t) => String(t.date || '').slice(0, 10) >= from) : out;
    },
  };
}

/** Resumo de um item (banco conectado) e das contas dele. */
export function itemSummary(item, accounts) {
  return {
    id: String(item.id).toLowerCase(), name: str(item.connector?.name || item.connector?.institutionUrl || 'Banco', 60),
    status: str(item.status, 30), error: str(item.error?.message || (item.status === 'LOGIN_ERROR' || item.status === 'OUTDATED' ? item.statusDetail?.message || '' : ''), 200),
    lastSync: item.lastUpdatedAt ? Date.parse(item.lastUpdatedAt) || 0 : 0,
    accounts: accounts.map((a) => ({ id: a.id, name: str(a.marketingName || a.name, 80), type: a.type === 'CREDIT' ? 'CREDIT' : 'BANK', subtype: str(a.subtype, 30), number: str(a.number, 30), balance: Number.isFinite(a.balance) ? Math.round(a.balance * 100) : null, currency: a.currencyCode || 'BRL' })),
  };
}

// Categorias da Pluggy (em inglês) → categorias da NeuroTab, quando a regra local não decide.
const CATS = [
  [/groceries|supermarket/i, 'mercado'], [/food|restaurant|delivery|eating/i, 'alimentacao'],
  [/transport|taxi|ride|fuel|gas station|parking|toll|airline|travel/i, 'transporte'], [/rent|housing|home|mortgage/i, 'moradia'],
  [/telecom|internet|electricity|water|utilities|phone/i, 'contas'], [/health|pharmac|drugstore|hospital|clinic|insurance/i, 'saude'],
  [/education|school|course|book/i, 'educacao'], [/entertainment|leisure|tickets|gaming|bar|night/i, 'lazer'],
  [/streaming|subscription|digital services|software/i, 'assinaturas'], [/shopping|clothing|electronics|retail|online purchase/i, 'compras'],
  [/tax|fine|government/i, 'impostos'], [/pet/i, 'pets'], [/salary|payroll/i, 'salario'], [/investment|savings|fixed income|stocks/i, 'investimentos'],
  [/transfer|pix|ted|doc/i, 'transferencia'],
];
export function pluggyCategory(cat) {
  for (const [re, id] of CATS) if (re.test(String(cat || ''))) return id;
  return '';
}

/**
 * Uma transação da Pluggy → lançamento para a prévia. Devolve null para o que não deve entrar:
 * pendentes (mudam de id quando confirmam) e, no cartão, o pagamento da fatura (já sai pela conta).
 */
export function mapTx(t, acc) {
  if (!t || !t.id || !t.date) return null;
  if (String(t.status || '').toUpperCase() === 'PENDING') return null;
  const isCard = acc?.type === 'CREDIT';
  const raw = Number(t.amountInAccountCurrency ?? t.amount);
  if (!Number.isFinite(raw) || !raw) return null;
  const amount = Math.round(Math.abs(raw) * 100);
  let kind;
  if (isCard) kind = raw > 0 ? 'saida' : 'entrada';
  else kind = t.type === 'CREDIT' ? 'entrada' : t.type === 'DEBIT' ? 'saida' : raw > 0 ? 'entrada' : 'saida';
  const desc0 = str(t.description || t.descriptionRaw, 160);
  if (isCard && kind === 'entrada' && /pagamento|payment|pagto/i.test(desc0)) return null;
  const pd = t.paymentData || {};
  const other = kind === 'saida' ? pd.receiver : pd.payer;
  const party = str(t.merchant?.businessName || t.merchant?.name || other?.name, 80);
  const desc = party && !desc0.toLowerCase().includes(party.toLowerCase()) && /pix|ted|transf|pagamento|compra/i.test(desc0) ? party : desc0 || party || 'Lançamento';
  const cm = t.creditCardMetadata || {};
  const inst = cm.totalInstallments > 1 ? { n: Number(cm.installmentNumber) || 1, of: Number(cm.totalInstallments) } : null;
  const method = str(pd.paymentMethod, 12);
  const note = [method, other?.name && other.name !== desc ? `${kind === 'saida' ? 'para' : 'de'} ${other.name}` : '', pd.referenceNumber ? `ref ${pd.referenceNumber}` : ''].filter(Boolean).join(' · ');
  return { date: String(t.date).slice(0, 10), amount, kind, desc: desc.slice(0, 160), fitid: `pg:${t.id}`.slice(0, 80), inst, pcat: pluggyCategory(t.category), note: note.slice(0, 300) };
}

/** Para qual conta ou cartão da NeuroTab vai cada conta da Pluggy (sugestão; a pessoa confirma). */
export function guessLink(fin, acc, bankName = '') {
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const words = norm(`${bankName} ${acc.name}`).split(/\W+/).filter((w) => w.length >= 3 && !/conta|corrente|cartao|credito|banco|pagamentos|s\/a|ltda/.test(w));
  const pick = (list) => list.filter((x) => !x.archived).find((x) => words.some((w) => norm(x.name).includes(w)) || (acc.number && norm(x.name).includes(String(acc.number).slice(-4))));
  if (acc.type === 'CREDIT') {
    const c = pick(fin.cards);
    return c ? `c:${c.id}` : '';
  }
  const a = pick(fin.accounts);
  return a ? `a:${a.id}` : '';
}

/** Data inicial da busca: a última sincronização menos uma folga (lançamentos atrasados), ou 60 dias na primeira vez. */
export function syncFrom(cfg, now = Date.now()) {
  if (cfg.lastSync) return today(new Date(cfg.lastSync - 7 * 864e5));
  return cfg.since || today(new Date(now - 60 * 864e5));
}
