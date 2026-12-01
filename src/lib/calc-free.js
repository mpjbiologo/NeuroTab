// Modo Livre da Calculadora: a pessoa descreve o problema, a IA MONTA as contas e o motor local CALCULA.
// A IA nunca dá o número final por conta própria: cada passo é uma expressão que o math.js avalia aqui.
import { complete, parseJson } from './ai.js';
import { createEngine, formatValue } from './calc-engine.js';

export const FREE_MAX = 1200;

export function freePrompt(question, lang = 'pt-BR') {
  return {
    system: `Você monta contas para uma calculadora. NÃO calcule nada de cabeça: escreva expressões que a calculadora (sintaxe do math.js) vai avaliar.
Responda SOMENTE com JSON, sem texto fora dele:
{"explicacao": "o raciocínio em 1-3 frases, no idioma ${lang}",
 "passos": [{"nome": "identificador_sem_espaco", "rotulo": "o que é, no idioma ${lang}", "expr": "expressão"}],
 "resposta": "nome do passo que responde à pergunta",
 "unidade": "unidade da resposta, ex.: R$, m, %, dias (ou vazio)",
 "grafico": null ou {"series": ["y = expressão em x", ...], "x": [mínimo, máximo]},
 "aba": null ou "financeira" ou "cientifica"}
Regras das expressões: ponto decimal (2.5), vírgula separa argumentos, ^ potência, sqrt, log10, log (natural), sin/cos/tan em GRAUS, pi, e, i (complexo), matrizes [1,2;3,4], det, inv, mean, median, std, sum, unidades ("5 km to mi").
Cada passo pode usar os nomes dos passos anteriores.
Financeiras (taxas em PORCENTAGEM por período; dinheiro que sai é negativo, como na HP 12C):
pmt(i, n, pv, fv=0, inicio=0) parcela · fv(i, n, pmt, pv=0) valor futuro · pv(i, n, pmt, fv=0) valor presente · nper(i, pmt, pv, fv=0) prazo · rate(n, pmt, pv, fv=0) taxa
sac1(valor, i, n) 1ª parcela SAC · sactotal(valor, i, n) total pago no SAC · pricetotal(valor, i, n) total pago na Price
npv(i, [fluxos]) VPL · irr([fluxos]) TIR · taxaequiv(i, de_periodos, para_periodos) · nominalefetiva(i_nominal, m) · taxareal(nominal, inflacao) · corrigir(valor, inflacao, n)
Converta taxas anuais para o período certo com taxaequiv(i_anual, 12, 1) quando o prazo for em meses.
Se a pergunta não for de conta, use "passos": [] e explique em "explicacao".`,
    user: String(question || '').trim().slice(0, FREE_MAX),
  };
}

/** Avalia os passos devolvidos pela IA. Cada passo vira { nome, rotulo, expr, value?, text?, error? }. */
export function runPlan(plan, engine = createEngine()) {
  const steps = (Array.isArray(plan?.passos) ? plan.passos : []).slice(0, 25);
  const out = [];
  for (const [k, s] of steps.entries()) {
    const nome = String(s?.nome || `p${k + 1}`).replace(/[^\w]/g, '_').replace(/^(\d)/, '_$1') || `p${k + 1}`;
    const expr = String(s?.expr ?? '').trim();
    const row = { nome, rotulo: String(s?.rotulo || nome), expr };
    try {
      if (!expr) throw new Error('passo sem conta');
      const v = engine.evaluate(expr);
      engine.scope.set(nome, v);
      Object.assign(row, { value: v, text: formatValue(v).text });
    } catch (e) {
      row.error = String(e.message || e);
    }
    out.push(row);
  }
  const ans = out.find((r) => r.nome === String(plan?.resposta || '').replace(/[^\w]/g, '_')) || [...out].reverse().find((r) => !r.error) || null;
  const g = plan?.grafico && Array.isArray(plan.grafico.series) ? {
    series: plan.grafico.series.slice(0, 6).map(String),
    x: Array.isArray(plan.grafico.x) && plan.grafico.x.length === 2 && plan.grafico.x.every(Number.isFinite) ? plan.grafico.x : null,
  } : null;
  return {
    explicacao: String(plan?.explicacao || ''),
    steps: out,
    answer: ans,
    unidade: String(plan?.unidade || ''),
    grafico: g,
    aba: ['financeira', 'cientifica'].includes(plan?.aba) ? plan.aba : null,
  };
}

/** Pergunta à IA e calcula localmente. `override` e `allowCloudReserve` como nas outras telas de IA. */
export async function solveFree(settings, question, { lang = 'pt-BR', override = null, allowCloudReserve = false } = {}) {
  const q = String(question || '').trim();
  if (!q) throw new Error('Descreva o que quer calcular.');
  const p = freePrompt(q, lang);
  const text = await complete(settings, { task: 'chat', override, allowCloudReserve, json: true, system: p.system, messages: [{ role: 'user', content: p.user }], maxTokens: 1200 });
  const plan = parseJson(String(text || ''));
  if (!plan || typeof plan !== 'object') throw new Error('A IA não devolveu um plano de contas. Tente descrever de outro jeito.');
  return runPlan(plan, createEngine({ angle: 'deg' }));
}
