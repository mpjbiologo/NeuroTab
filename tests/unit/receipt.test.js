import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReceipt as P, readReceiptAI, receiptNote } from '../../src/lib/finance/receipt.js';

const NOW = Date.parse('2026-12-04T12:00:00-03:00');
const pick = (r) => r && [r.kind, r.amount, r.date, r.payer, r.payee, r.method, r.unsure];

test('comprovantes de vários bancos', () => {
  const cases = [
    ['Nubank Pix enviado (seções Destino/Origem)', `Comprovante de transferência
03 DEZ 2026 - 14:22:10
Valor
R$ 150,00
Tipo de transferência
Pix
Destino
Nome Maria da Silva Souza
CPF ***.456.789-**
Instituição BANCO INTER
Origem
Nome Marcos de Paula Junior
Instituição NU PAGAMENTOS
ID da transação: E18236120202612031722s0123456789A`, ['saida', 15000, '2026-12-03', 'Marcos de Paula Junior', 'Maria da Silva Souza', 'pix', true]],
    ['Itaú TED (rótulos com dois pontos)', `Itaú
comprovante de transferência
TED
valor: R$ 1.250,00
data da transferência: 02/12/2026
de: MARCOS DE PAULA JUNIOR
para: CLINICA HARMONIZE LTDA
autenticação: 8A3F.21C9.0000`, ['saida', 125000, '2026-12-02', 'MARCOS DE PAULA JUNIOR', 'CLINICA HARMONIZE LTDA', 'ted', true]],
    ['Pix recebido (Inter)', `Pix recebido
Você recebeu R$ 200,00
Data 01/12/2026
Quem pagou
Ana Paula Ribeiro
CPF •••.123.456-••
Quem recebeu
Marcos de Paula Junior`, ['entrada', 20000, '2026-12-01', 'Ana Paula Ribeiro', 'Marcos de Paula Junior', 'pix', false]],
    ['Boleto (Bradesco)', `Comprovante de pagamento de boleto
Beneficiário: CEMIG DISTRIBUICAO S.A.
CNPJ: 06.981.180/0001-16
Valor pago: R$ 287,43
Data do pagamento: 28/11/2026
Autenticação mecânica: 4F2A9C`, ['saida', 28743, '2026-11-28', '', 'CEMIG DISTRIBUICAO S.A', 'boleto', false]],
    ['Cupom fiscal', `SUPERMERCADO BAHAMAS LTDA
CNPJ 12.345.678/0001-90
DOCUMENTO AUXILIAR DA NOTA FISCAL DE CONSUMIDOR ELETRÔNICA
ARROZ 5KG 1 UN 27,90
VALOR A PAGAR R$ 84,37
Cartão de Crédito 84,37
Emissão: 30/11/2026 18:42`, ['saida', 8437, '2026-11-30', '', 'SUPERMERCADO BAHAMAS LTDA', 'cartao', false]],
  ];
  const bad = cases.filter(([, t, exp]) => JSON.stringify(pick(P(t, { now: NOW }))) !== JSON.stringify(exp)).map(([name, t, exp]) => `${name}\n  got ${JSON.stringify(pick(P(t, { now: NOW })))}\n  exp ${JSON.stringify(exp)}`);
  assert.equal(bad.join('\n'), '');
  assert.equal(P(cases[0][1], { now: NOW }).txid, 'E18236120202612031722s0123456789A');
  // com o nome da pessoa, sem dúvida: no Nubank ela enviou; no Itaú, idem
  assert.equal(P(cases[0][1], { now: NOW, myNames: ['Marcos de Paula Junior'] }).unsure, false);
  const forwarded = P(cases[0][1], { now: NOW, myNames: ['Maria da Silva'] });
  assert.deepEqual([forwarded.kind, forwarded.desc], ['entrada', 'Marcos de Paula Junior'], 'comprovante que a paciente mandou: é recebimento');
});

test('quem é a pessoa decide se é gasto ou recebimento', () => {
  const t = `Comprovante Pix
Valor R$ 80,00
Data 03/12/2026
De: João Pereira
Para: Marcos de Paula Junior`;
  const sem = P(t, { now: NOW });
  assert.equal(sem.unsure, true, 'sem saber o nome, fica a confirmar');
  const com = P(t, { now: NOW, myNames: ['Marcos de Paula'] });
  assert.deepEqual([com.kind, com.unsure, com.desc], ['entrada', false, 'João Pereira']);
});

test('o que não é comprovante feito', () => {
  for (const t of [
    'Reunião de equipe amanhã às 10h na sala 3',
    'Promoção! Tudo por R$ 9,90 nesta loja',
    'Pix agendado\nValor R$ 100,00\nPara: Fulano\nData 10/12/2026',
    'Pagamento não realizado\nValor R$ 50,00\nComprovante',
    'Comprovante de residência\nRua das Flores, 123',
  ]) assert.equal(P(t, { now: NOW }), null, t);
});

test('leitura da IA e observação', () => {
  const r = readReceiptAI({ comprovante: true, tipo: 'entrada', valor: '1.200,50', data: '2026-12-01', pagador: 'Empresa X', recebedor: 'Marcos', meio: 'pix', id: 'E123' }, { now: NOW });
  assert.deepEqual([r.kind, r.amount, r.desc, r.label, r.unsure], ['entrada', 120050, 'Empresa X', 'Pix recebido', false]);
  assert.equal(readReceiptAI({ comprovante: false }), null);
  assert.equal(readReceiptAI({ comprovante: true, tipo: 'incerto', valor: '10,00' }).unsure, true);
  assert.equal(receiptNote(r), 'Pix recebido · de Empresa X · para Marcos · ID E123');
});
