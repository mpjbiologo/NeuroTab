// NeuroTab Connect (0.9.6, #93): lê notificações de bancos e carteiras e vira lançamento nas Finanças.
// O celular só manda notificações dos apps que a pessoa marcou e que têm um valor em reais; aqui decidimos
// se é gasto ou recebimento, de quanto, com quem, por qual meio (cartão, Pix, TED, boleto) e em qual conta.
import { newId, today, makeTx } from './model.js';
import { suggestCategory } from './categorize.js';
import { markDuplicates } from './dedupe.js';

/** Bancos e carteiras conhecidos: id, nome, pacotes Android e palavras do nome do app. */
export const BANKS = [
  { id: 'nubank', name: 'Nubank', pkgs: ['com.nu.production'], words: ['nubank', 'nu '] },
  { id: 'itau', name: 'Itaú', pkgs: ['com.itau', 'com.itau.empresas', 'br.com.itau.cartoes', 'com.itau.iti', 'br.com.itau.personnalite'], words: ['itaú', 'itau', 'iti', 'personnalité'] },
  { id: 'bradesco', name: 'Bradesco', pkgs: ['com.bradesco', 'br.com.bradesco.cartoes', 'com.bradesco.bradescard', 'br.com.bradesco.prime'], words: ['bradesco', 'bradescard'] },
  { id: 'next', name: 'Next', pkgs: ['br.com.bradesco.next'], words: ['next'] },
  { id: 'bb', name: 'Banco do Brasil', pkgs: ['br.com.bb.android', 'br.com.bb.ourocard'], words: ['banco do brasil', 'bb ', 'ourocard'] },
  { id: 'caixa', name: 'Caixa', pkgs: ['br.com.gabba.Caixa', 'br.gov.caixa.tem', 'br.com.caixa.cartoes'], words: ['caixa'] },
  { id: 'santander', name: 'Santander', pkgs: ['com.santander.app', 'br.com.santander.way', 'com.santander.cartoes'], words: ['santander', 'way'] },
  { id: 'inter', name: 'Inter', pkgs: ['br.com.intermedium'], words: ['inter'] },
  { id: 'c6', name: 'C6 Bank', pkgs: ['com.c6bank.app'], words: ['c6'] },
  { id: 'mercadopago', name: 'Mercado Pago', pkgs: ['com.mercadopago.wallet'], words: ['mercado pago'] },
  { id: 'picpay', name: 'PicPay', pkgs: ['com.picpay'], words: ['picpay'] },
  { id: 'pagbank', name: 'PagBank', pkgs: ['br.com.uol.ps.myaccount'], words: ['pagbank', 'pagseguro'] },
  { id: 'neon', name: 'Neon', pkgs: ['br.com.neon'], words: ['neon'] },
  { id: 'btg', name: 'BTG Pactual', pkgs: ['com.btg.pactual.banking', 'com.btg.pactual.digital.mobile'], words: ['btg'] },
  { id: 'xp', name: 'XP', pkgs: ['br.com.xp.carteira', 'com.xpi.banking'], words: ['xp '] },
  { id: 'original', name: 'Banco Original', pkgs: ['br.com.original.bank'], words: ['original'] },
  { id: 'pan', name: 'Banco Pan', pkgs: ['br.com.bancopan.cartoes', 'br.com.bancopan.banking'], words: ['banco pan', 'pan '] },
  { id: 'digio', name: 'Digio', pkgs: ['br.com.digio'], words: ['digio'] },
  { id: 'will', name: 'Will Bank', pkgs: ['br.com.willbank'], words: ['will bank', 'willbank'] },
  { id: 'agibank', name: 'Agibank', pkgs: ['br.com.agibank.app'], words: ['agibank', 'agi'] },
  { id: 'bmg', name: 'Banco BMG', pkgs: ['br.com.bancobmg.bancodigital'], words: ['bmg'] },
  { id: 'safra', name: 'Safra', pkgs: ['br.com.safra.mobile', 'br.com.safra.digital'], words: ['safra'] },
  { id: 'sicoob', name: 'Sicoob', pkgs: ['br.com.sicoobnet', 'br.com.sicoob.cartoes'], words: ['sicoob'] },
  { id: 'sicredi', name: 'Sicredi', pkgs: ['br.com.sicredi.mobi'], words: ['sicredi'] },
  { id: 'banrisul', name: 'Banrisul', pkgs: ['br.com.banrisul'], words: ['banrisul'] },
  { id: 'brb', name: 'BRB', pkgs: ['br.com.brb.mobilidade', 'br.com.brb.nacao'], words: ['brb'] },
  { id: 'banestes', name: 'Banestes', pkgs: ['br.com.banestes.mobile'], words: ['banestes'] },
  { id: 'bnb', name: 'Banco do Nordeste', pkgs: ['br.gov.bnb.mobile'], words: ['banco do nordeste'] },
  { id: 'cora', name: 'Cora', pkgs: ['br.com.cora'], words: ['cora'] },
  { id: 'stone', name: 'Stone', pkgs: ['co.stone.banking.mobile'], words: ['stone'] },
  { id: 'ton', name: 'Ton', pkgs: ['br.com.ton.app'], words: ['ton '] },
  { id: 'infinitepay', name: 'InfinitePay', pkgs: ['io.cloudwalk.infinitepay'], words: ['infinitepay'] },
  { id: 'recargapay', name: 'RecargaPay', pkgs: ['com.recarga.recarga'], words: ['recargapay'] },
  { id: 'ame', name: 'Ame Digital', pkgs: ['com.ame.digital'], words: ['ame digital'] },
  { id: 'superdigital', name: 'Superdigital', pkgs: ['br.com.superdigital'], words: ['superdigital'] },
  { id: 'nomad', name: 'Nomad', pkgs: ['com.nomadglobal.app'], words: ['nomad'] },
  { id: 'wise', name: 'Wise', pkgs: ['com.transferwise.android'], words: ['wise'] },
  { id: 'porto', name: 'Porto Bank', pkgs: ['br.com.portoseguro.cartoes', 'br.com.portobank'], words: ['porto bank', 'porto seguro'] },
  { id: 'credicard', name: 'Credicard', pkgs: ['br.com.credicard'], words: ['credicard'] },
  { id: 'carrefour', name: 'Banco Carrefour', pkgs: ['br.com.carrefour.cartaocarrefour'], words: ['cartão carrefour', 'banco carrefour'] },
  { id: 'magalu', name: 'MagaluPay', pkgs: ['com.luizalabs.mlapp'], words: ['magalupay'] },
  { id: 'outro', name: 'Outro banco', pkgs: [], words: ['banco', 'bank', 'pay', 'cartão', 'cartões', 'carteira'] },
];

/** Qual banco: pelo pacote, depois pelo nome do app, depois pelo texto ("Nubank: …"). */
export function bankOf({ pkg = '', app = '', title = '', text = '' } = {}) {
  const p = String(pkg).toLowerCase();
  const byPkg = BANKS.find((b) => b.pkgs.some((x) => p === x.toLowerCase() || p.startsWith(`${x.toLowerCase()}.`)));
  if (byPkg) return byPkg;
  const hay = ` ${`${app} ${title} ${String(text).slice(0, 40)}`.toLowerCase()} `;
  return BANKS.find((b) => b.id !== 'outro' && b.words.some((w) => hay.includes(` ${w}`))) || BANKS.at(-1);
}

const SKIP = /\b(recusad|negad|n[aã]o (foi )?aprovad|n[aã]o autorizad|bloquead|agendad|programad|pendente|aguardando|em an[aá]lise|limite (dispon|liberad|aument)|fatura (fech|dispon|venc|aberta|atual|j[aá] est)|vencimento|vence (hoje|amanh|em)|c[oó]digo|token|senha|verifica[cç][aã]o|oferta|promo[cç]|cupom|pr[eé]-aprovad|empr[eé]stimo dispon|convite|boleto (gerado|dispon|emitido)|lembrete|lembra que|simula[cç]|cobran[cç]a (gerada|criada)|solicita[cç][aã]o de pix|pediu um pix|te cobrou|est[aá] te cobrando)/i;
const IN = /\b(recebe(u|mos)|recebid[oa]|voc[eê] recebeu|creditad[oa]|cr[eé]dito (em|na) (sua )?conta|dep[oó]sito (recebid|realizad|feito)|entrou (na|em)|caiu (na|em)|estorn|reembols|devolu[cç]|devolvid|rendimento|sal[aá]rio)/i;
const OUT = /\b(compra|pagamento|pagou|pago|enviou|enviad[oa]|transferiu|transfer[eê]ncia (realizada|enviada|feita|efetuada)|pix (realizado|enviado|feito|efetuado)|fez um pix|d[eé]bito|debitad[oa]|saque|sacou|recarga)/i;

/** "R$ 1.234,56" → 123456 (centavos). Ignora valores em outra moeda quando não há o equivalente em reais. */
export function amountOf(s) {
  const m = /R\$\s*-?\s*(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)(?!\d)/.exec(s) || /\bBRL\s*(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)/i.exec(s);
  if (!m) return 0;
  const [int, dec = ''] = m[1].replace(/\./g, '').split(',');
  return Number(int) * 100 + Number(dec.padEnd(2, '0').slice(0, 2));
}

const STOP = /\s*(?:,|;|\(|\|| -|–|—|\bno dia\b|\bem \d{1,2}\/|\bdia \d|\b[àa]s \d|\b\d{1,2}[:h]\d{2}\b|\bpara (?:o |a |seu |sua )?(?:cart|conta)|\bcom (?:o |seu )?cart|\bno (?:seu )?cart|\bna (?:sua )?conta|\bvia\b|\bpel[oa]\b|\bfoi\b|\bforam\b|\bcpf\b|\bcnpj\b|\bvalor\b|\bem \d+x\b|\bparcelad|\.(?:\s|$)|!|$)/i;
function cut(s) {
  const m = STOP.exec(s);
  const out = (m ? s.slice(0, m.index) : s).replace(/[.:\s]+$/, '').replace(/^[:\s-]+/, '').trim();
  return out.length > 80 ? `${out.slice(0, 78).trim()}…` : out;
}

/** Com quem: o estabelecimento ("em IFOOD"), quem recebeu ("para Fulano") ou quem mandou ("de Fulano"). */
function partyOf(text, kind) {
  const t = text.replace(/\s+/g, ' ')
    .replace(/(\b(?:em|no dia|dia)\s+)?\d{1,2}\/\d{1,2}(?:\/\d{2,4})?(?:\s*(?:[àa]s)?\s*\d{1,2}[:h]\d{2})?/gi, (m, pre) => (pre && /em/i.test(pre) ? ' em ' : ' '))
    .replace(/\bem\s+em\b/gi, 'em').replace(/\s+/g, ' ');
  const after = t.slice(Math.max(0, t.search(/R\$|BRL/i)));
  const refund = /estorn|reembols|devolu/i.test(t);
  const tries = kind === 'entrada' && !refund
    ? [/\b(?:de|do|da)\s+(?!R\$)(?!\d)([^\s].+)/i, /\bremetente:?\s+(.+)/i]
    : [/\b(?:em|no|na)\s+(?!\d)(?!(?:seu|sua|o|a)?\s*cart)(?!conta)(?!crédito|credito|débito|debito)([^\s].+)/i, /\b(?:para|pra|p\/|a)\s+(?!R\$)(?!\d)(?!(?:o|a|seu|sua)\s+(?:cart|conta))([^\s].+)/i, /\bestabelecimento:?\s+(.+)/i, /\bfavorecido:?\s+(.+)/i];
  for (const src of [after, t]) {
    for (const re of tries) {
      const m = re.exec(src);
      if (m) {
        const v = cut(m[1]);
        if (v && !/^(r\$|seu|sua|cart|conta|cr[eé]dito|d[eé]bito|\d)/i.test(v) && v.length >= 2) return v;
      }
    }
  }
  return '';
}

/**
 * Lê uma notificação. Devolve null quando não é um gasto ou recebimento já feito.
 * { bank, kind: 'saida'|'entrada', amount (centavos), desc, via: 'cartao'|'debito'|'pix'|'ted'|'boleto'|'saque'|'', card4, installments, date }
 */
export function parseBankNotification(n) {
  const title = String(n?.title || '').replace(/ /g, ' ').trim();
  const text = String(n?.text || '').replace(/ /g, ' ').trim();
  const all = `${title}\n${text}`;
  if (!text || SKIP.test(all)) return null;
  const amount = amountOf(text) || amountOf(title);
  if (!amount) return null;
  let kind = '';
  if (IN.test(all) && !/\bvoc[eê] (enviou|pagou|transferiu|fez)/i.test(all)) kind = 'entrada';
  else if (OUT.test(all)) kind = 'saida';
  if (!kind) return null;
  const via = /\bpix\b/i.test(all) ? 'pix' : /\b(ted|doc|transfer[eê]ncia|transferiu)\b/i.test(all) ? 'ted' : /\bboleto\b/i.test(all) ? 'boleto' : /\bsaque|sacou\b/i.test(all) ? 'saque'
    : /d[eé]bito/i.test(all) && !/cr[eé]dito/i.test(all) ? 'debito' : /cart[aã]o|cr[eé]dito|\bcompra\b|final \d{4}/i.test(all) ? 'cartao' : '';
  const card4 = (/final\s*:?\s*(\d{4})\b/i.exec(all) || /\*{2,}\s?(\d{4})\b/.exec(all) || [])[1] || '';
  const inst = Number((/\b(?:em|parcelad[oa] em)\s*(\d{1,2})\s*x\b/i.exec(all) || /\b(\d{1,2})\s*parcelas\b/i.exec(all) || [])[1] || 1);
  const bank = bankOf(n);
  const label = { pix: kind === 'entrada' ? 'Pix recebido' : 'Pix enviado', ted: kind === 'entrada' ? 'Transferência recebida' : 'Transferência enviada', boleto: 'Boleto', saque: 'Saque', debito: 'Compra no débito', cartao: 'Compra no cartão' }[via] || (kind === 'entrada' ? 'Recebimento' : 'Pagamento');
  const own = [bank.name, n?.app, ...bank.words].filter(Boolean).map((w) => String(w).trim().toLowerCase());
  const titleOk = title && !/aprovad|realizad|recebid|enviad|notifica|compra|pix|transfer|pagamento|boleto|estorno|cart[aã]o|banco/i.test(title) && !own.some((w) => w && title.toLowerCase().includes(w));
  const party = partyOf(text, kind) || (titleOk ? cut(title) : '');
  const at = Number(n?.at) || Date.now();
  return { bank: bank.id, bankName: bank.id === 'outro' ? (n?.app || bank.name) : bank.name, kind, amount, via, card4, installments: inst > 1 && inst <= 48 ? inst : 1, desc: party ? `${party}` : label, label, date: today(new Date(at)) };
}

export const PHONE_FIN_DEFAULT = { on: true, notify: true, vaultPass: true, map: {} }; // vaultPass (0.9.7.9): aceitar a senha do cofre vinda do app
export function sanitizePhoneFin(x) {
  const out = { on: x?.on !== false, notify: x?.notify !== false, vaultPass: x?.vaultPass !== false, map: {} };
  for (const [k, v] of Object.entries(x?.map || {})) {
    if (!/^[a-z0-9]{1,20}$/.test(k) || !v || typeof v !== 'object') continue;
    out.map[k] = { account: String(v.account || '').slice(0, 40), card: String(v.card || '').slice(0, 40) };
  }
  return out;
}

/** Onde lançar: o mapeamento do banco nas Configurações; senão, o cartão ou a conta com o nome do banco; senão, a primeira conta. */
export function targetFor(fin, p, cfg = PHONE_FIN_DEFAULT) {
  const m = cfg.map?.[p.bank] || {};
  const live = (l) => l.filter((x) => !x.archived);
  const named = (l) => live(l).find((x) => {
    const nm = x.name.toLowerCase();
    return nm.includes(p.bankName.toLowerCase()) || (p.card4 && nm.includes(p.card4));
  });
  const useCard = p.kind === 'saida' && p.via === 'cartao';
  const card = useCard ? (fin.cards.find((c) => c.id === m.card && !c.archived) || named(fin.cards)) : null;
  if (card) return { card: card.id, account: card.account || '' };
  const acc = fin.accounts.find((a) => a.id === m.account && !a.archived) || named(fin.accounts) || live(fin.accounts)[0] || fin.accounts[0];
  return { account: acc?.id || '' };
}

/**
 * Lança uma leva vinda do celular. Devolve { fin, done, log }: done = ids que podem sair da fila do celular
 * (lançados, repetidos ou que não eram gasto), log = o que aconteceu com cada um.
 */
export function applyPhoneItems(fin, items, cfg = PHONE_FIN_DEFAULT) {
  const done = [];
  const log = [];
  let tx = [...fin.tx];
  for (const it of items) {
    const id = String(it?.id || '').slice(0, 80);
    if (!id) continue;
    done.push(id);
    const p = parseBankNotification(it);
    if (!p) { log.push({ id, status: 'ignorado', app: String(it.app || '').slice(0, 40) }); continue; }
    const fitid = `cel:${id}`.slice(0, 80);
    const target = targetFor(fin, p, cfg);
    const desc = p.desc;
    const cat = suggestCategory(fin, desc, p.kind).cat;
    const base = { id: newId('t'), date: p.date, amount: p.amount, desc, cat, kind: p.kind, source: 'celular', fitid, note: `${p.bankName} · ${p.label}${p.card4 ? ` · final ${p.card4}` : ''}`, installments: p.installments, ...target };
    const [mark] = markDuplicates(tx, [{ ...base, fitid }]);
    if (mark.dup || tx.some((t) => t.fitid === fitid)) { log.push({ id, status: 'repetido', amount: p.amount, desc, kind: p.kind }); continue; }
    const made = makeTx({ ...fin, tx }, base);
    if (!made.length) { log.push({ id, status: 'ignorado', app: p.bankName }); continue; }
    tx = [...tx, ...made];
    log.push({ id, status: 'lancado', amount: p.amount, desc, kind: p.kind, bank: p.bankName, txIds: made.map((t) => t.id) });
  }
  return { fin: { ...fin, tx }, done, log };
}
