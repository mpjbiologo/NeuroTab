// NeuroTab — comprovantes nas imagens (0.9.6.3).
// O texto que o computador leu de uma imagem (OCR) passa por aqui: se for um comprovante (Pix, transferência,
// boleto, cartão, cupom fiscal), sai o que precisa para lançar nas Finanças: tipo, valor, data, de quem, para quem,
// meio e identificador. Tudo local; a IA só entra quando a pessoa pede para conferir.
import { today } from './model.js';

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const clean = (s, n = 80) => String(s || '').replace(/\s+/g, ' ').replace(/^[\s:;.,–—-]+|[\s:;.,–—-]+$/g, '').slice(0, n).trim();

// Sinais de comprovante (cada um soma 1; precisa de 2 e de um valor)
const SIGNS = [
  /comprovante/, /\brecibo\b/, /\bpix\b/, /transfer[eê]ncia/, /\bted\b|\bdoc\b/, /pagamento (realizado|efetuado|aprovado|confirmado)|pagamento de boleto/,
  /id da transa[cç][aã]o|identificador|autentica[cç][aã]o|\bnsu\b|codigo da transacao|e2e|end ?to ?end/, /\bpagador\b|\brecebedor\b|\bfavorecido\b|\bbeneficiario\b|\bdestinatario\b|\bremetente\b/,
  /\borigem\b|\bdestino\b/, /\bcpf\b|\bcnpj\b/, /\bcupom fiscal\b|\bnfc-?e\b|\bdocumento auxiliar\b|\bvalor a pagar\b/, /voce (recebeu|enviou|pagou|transferiu)/,
  /\bagencia\b|\binstituicao\b/,
];

/** "R$ 1.234,56" → centavos. */
function cents(s) {
  const m = /(\d{1,3}(?:[.\s]\d{3})+|\d+)(?:,(\d{1,2}))?/.exec(s);
  if (!m) return 0;
  return Number(m[1].replace(/[.\s]/g, '')) * 100 + Number((m[2] || '0').padEnd(2, '0'));
}

function amountOf(lines, flat) {
  // 1) linha com "valor"/"total" e R$ (na mesma linha ou na seguinte)
  for (let i = 0; i < lines.length; i++) {
    const l = norm(lines[i]);
    if (/^(valor( (pago|da transferencia|do pagamento|do pix|total|transferido|recebido|enviado))?|total( a pagar| pago)?|valor a pagar|quantia)\b/.test(l) || /\b(valor|total)\s*:?\s*r\$/.test(l)) {
      const here = /R\$\s*-?\s*([\d.\s]+,\d{2})/.exec(lines[i]) || /\b([\d.]+,\d{2})\b/.exec(lines[i]);
      if (here) return cents(here[1]);
      const next = lines[i + 1] && (/R\$\s*-?\s*([\d.\s]+,\d{2})/.exec(lines[i + 1]) || /^\s*([\d.]+,\d{2})\s*$/.exec(lines[i + 1]));
      if (next) return cents(next[1]);
    }
  }
  // 2) o primeiro R$ do texto
  const m = /R\$\s*-?\s*([\d.\s]{1,12},\d{2})/.exec(flat);
  return m ? cents(m[1]) : 0;
}

const MONTHS = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
function dateOf(flat, now) {
  const fix = (y, m, d) => {
    y = Number(y); m = Number(m); d = Number(d);
    if (y < 100) y += 2000;
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 2000 && y <= 2100)) return '';
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  };
  const cands = [];
  for (const m of flat.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/g)) cands.push(fix(m[3], m[2], m[1]));
  for (const m of norm(flat).matchAll(/\b(\d{1,2})\s*(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\.?\s*(?:de\s+)?(\d{4})\b/g)) cands.push(fix(m[3], MONTHS[m[2]], m[1]));
  const ok = cands.filter(Boolean).filter((d) => d <= today(new Date(now + 864e5)));
  return ok[0] || '';
}

// Rótulos de quem paga e de quem recebe
const PAYER = /^(pagador|dados do pagador|origem|de|quem pagou|quem enviou|remetente|enviado por|conta de origem|nome do pagador|debitado de)\b/;
const PAYEE = /^(recebedor|dados do recebedor|destino|para|quem recebeu|favorecido|beneficiario|destinatario|nome do favorecido|nome do beneficiario|creditado para|estabelecimento|loja|razao social)\b/;
const NOISE = /^(nome|cpf|cnpj|chave|instituicao|banco|agencia|conta|tipo|valor|data|id|r\$|\*|•|\d)/;

/** Nome depois de um rótulo: na mesma linha ("Para: Fulano") ou nas linhas seguintes ("Destino" ↵ "Nome Fulano"). */
function partyAfter(lines, re) {
  for (let i = 0; i < lines.length; i++) {
    const l = norm(lines[i]).trim();
    if (!re.test(l)) continue;
    const rest = clean(lines[i].replace(/^[^:]*?(pagador|recebedor|origem|destino|de|para|favorecido|benefici[aá]rio|destinat[aá]rio|remetente|quem (pagou|recebeu|enviou)|enviado por|estabelecimento|loja|raz[aã]o social|conta de origem|debitado de|creditado para|nome do (pagador|favorecido|benefici[aá]rio)|dados do (pagador|recebedor))\s*:?/i, ''));
    if (rest && !NOISE.test(norm(rest)) && /[a-z]{2}/i.test(rest)) return rest;
    for (let k = i + 1; k < Math.min(lines.length, i + 5); k++) {
      const raw = lines[k].trim();
      const n = norm(raw);
      if (PAYER.test(n) || PAYEE.test(n)) break;
      const named = /^nome\s*:?\s*(.+)$/i.exec(raw);
      if (named && /[a-z]{2}/i.test(named[1])) return clean(named[1]);
      if (raw && !NOISE.test(n) && /^[A-Za-zÀ-ú][A-Za-zÀ-ú .&'-]{2,}$/.test(raw)) return clean(raw);
    }
  }
  return '';
}

/** Primeira linha com cara de nome de loja (cupom fiscal). */
function storeOf(lines) {
  for (const raw of lines.slice(0, 6)) {
    const n = norm(raw);
    if (/[a-z]{3}/.test(n) && !/cnpj|cupom|nfc|documento|consumidor|endereco|rua |av\.|ie:|im:/.test(n)) return clean(raw);
  }
  return '';
}

/**
 * Lê o texto de uma imagem. Devolve null quando não parece comprovante; senão
 * { kind, amount, date, payer, payee, method, txid, unsure, label, desc }.
 * `myNames`: nomes da pessoa (para saber se ela pagou ou recebeu).
 */
export function parseReceipt(text, { now = Date.now(), myNames = [] } = {}) {
  const raw = String(text || '').replace(/\r/g, '');
  const lines = raw.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const flat = lines.join('\n');
  const n = norm(flat);
  const score = SIGNS.reduce((a, re) => a + (re.test(n) ? 1 : 0), 0);
  if (score < 2) return null;
  const amount = amountOf(lines, flat);
  if (!amount || amount > 1e11) return null;
  if (/agendad|programad|nao (foi )?(realizad|concluid|aprovad)|recusad|cancelad|estornad|falhou|pendente/.test(n) && !/comprovante de (estorno|cancelamento)/.test(n)) return null;
  const cupom = /cupom fiscal|nfc-?e|documento auxiliar|valor a pagar/.test(n);
  const method = /\bpix\b/.test(n) ? 'pix' : /\bted\b|\bdoc\b|transferencia/.test(n) ? 'ted' : /boleto|codigo de barras|linha digitavel/.test(n) ? 'boleto'
    : /cartao|credito|debito|\bvisa\b|master|elo\b|\bnsu\b/.test(n) ? 'cartao' : cupom ? 'compra' : /deposito/.test(n) ? 'deposito' : '';
  let payer = partyAfter(lines, PAYER);
  let payee = partyAfter(lines, PAYEE);
  if (!payee && cupom) payee = storeOf(lines);
  if (!payee) payee = clean((/(?:para|a)\s+([A-ZÀ-Ú][\wÀ-ú .&'-]{2,60})/.exec(flat.replace(/\n/g, ' ')) || [])[1]);
  const txid = clean((/\b(E\d{8}[0-9A-Za-z]{20,})\b/.exec(flat) || /(?:id da transa[cç][aã]o|identificador|autentica[cç][aã]o|c[oó]digo da transa[cç][aã]o|\bnsu\b)\s*:?\s*\n?\s*([0-9A-Za-z.\-/ ]{6,60})/i.exec(flat) || [])[1], 60).replace(/\s/g, '');
  // quem pagou: frases e nomes da pessoa
  const mine = myNames.map(norm).filter((x) => x.length >= 3);
  const isMe = (s) => !!s && mine.some((m) => norm(s).includes(m) || m.includes(norm(s)));
  let kind = '';
  if (/voce recebeu|comprovante de recebimento|pix recebido|transferencia recebida|deposito recebido|credito em conta|recebimento de/.test(n)) kind = 'entrada';
  else if (/voce (enviou|pagou|transferiu)|pix enviado|transferencia (enviada|realizada|efetuada)|pagamento (realizado|efetuado|aprovado)|comprovante de pagamento|pagamento de boleto/.test(n) || cupom) kind = 'saida';
  if (isMe(payee) && !isMe(payer)) kind = 'entrada';
  else if (isMe(payer) && !isMe(payee)) kind = 'saida';
  const unsure = !kind;
  if (!kind) kind = 'saida';
  const label = { pix: kind === 'entrada' ? 'Pix recebido' : 'Pix enviado', ted: kind === 'entrada' ? 'Transferência recebida' : 'Transferência', boleto: 'Boleto pago', cartao: 'Compra no cartão', compra: 'Compra', deposito: 'Depósito' }[method] || (kind === 'entrada' ? 'Recebimento' : 'Pagamento');
  const other = kind === 'entrada' ? payer : payee;
  return {
    kind, amount, date: dateOf(flat, now) || today(new Date(now)), payer, payee, method, txid, unsure, label,
    desc: clean(other, 80) || label, score,
  };
}

/** Lançamento sugerido a partir do comprovante (para o formulário das Finanças). */
export function receiptNote(r) {
  return [r.label, r.payer && `de ${r.payer}`, r.payee && `para ${r.payee}`, r.txid && `ID ${r.txid}`].filter(Boolean).join(' · ').slice(0, 480);
}

/** Pede à IA (com visão) para ler o comprovante: devolve os mesmos campos que parseReceipt. */
export const RECEIPT_AI_PROMPT = `Você lê comprovantes financeiros brasileiros (Pix, TED, boleto, cartão, cupom fiscal) em imagens.
Responda SOMENTE com JSON válido:
{"comprovante": true|false, "tipo": "saida"|"entrada"|"incerto", "valor": "1234,56", "data": "AAAA-MM-DD", "pagador": "nome de quem pagou", "recebedor": "nome de quem recebeu", "meio": "pix"|"ted"|"boleto"|"cartao"|"compra"|"deposito"|"", "id": "identificador da transação ou vazio"}
"tipo" é do ponto de vista da pessoa dona do comprovante: "saida" se ela pagou ou enviou, "entrada" se recebeu. Se não der para saber, "incerto". Não invente: campo que não aparece fica vazio.`;

export function readReceiptAI(obj, { now = Date.now() } = {}) {
  if (!obj || typeof obj !== 'object' || obj.comprovante === false) return null;
  const amount = cents(String(obj.valor || '').replace(/[^\d.,]/g, ''));
  if (!amount) return null;
  const method = ['pix', 'ted', 'boleto', 'cartao', 'compra', 'deposito'].includes(obj.meio) ? obj.meio : '';
  const kind = obj.tipo === 'entrada' ? 'entrada' : 'saida';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(obj.data || '') ? obj.data : today(new Date(now));
  const r = { kind, amount, date, payer: clean(obj.pagador), payee: clean(obj.recebedor), method, txid: clean(obj.id, 60).replace(/\s/g, ''), unsure: obj.tipo !== 'entrada' && obj.tipo !== 'saida', ai: true };
  r.label = { pix: kind === 'entrada' ? 'Pix recebido' : 'Pix enviado', ted: kind === 'entrada' ? 'Transferência recebida' : 'Transferência', boleto: 'Boleto pago', cartao: 'Compra no cartão', compra: 'Compra', deposito: 'Depósito' }[method] || (kind === 'entrada' ? 'Recebimento' : 'Pagamento');
  r.desc = (kind === 'entrada' ? r.payer : r.payee) || r.label;
  return r;
}
