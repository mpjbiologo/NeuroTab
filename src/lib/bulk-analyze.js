// NeuroTab — "🧠 Analisar com o cérebro" para os itens selecionados (0.9.3.4, #86).
// Vale em qualquer lista com seleção: cada módulo transforma o que foi marcado em entradas
// { title, text, meta } e a IA (a central de IA, com as regras de sempre: IA no computador ou
// consentimento para a da internet) resume, acha temas e ligações, lista o que fazer ou responde
// uma pergunta, citando [1], [2]… Nada é enviado sem a pessoa clicar.
import { complete } from './ai.js';

export const ANALYZE_MODES = {
  summary: { icon: '📝', label: 'Resumir', ask: 'Faça um resumo claro e curto do conjunto, com os pontos principais.' },
  themes: { icon: '🧩', label: 'Temas e ligações', ask: 'Agrupe os itens por tema, mostre o que se liga ao quê, o que se repete e o que se contradiz.' },
  actions: { icon: '✅', label: 'O que fazer', ask: 'Liste as próximas ações concretas que saem desses itens, em ordem de importância, com prazos quando houver.' },
  ask: { icon: '💬', label: 'Perguntar', ask: '' },
};
export const MAX_ITEMS = 60;
export const MAX_EACH = 2000;
export const MAX_TOTAL = 24000;

/** Monta o texto que vai para a IA (com limites) e diz quantos itens couberam. */
export function analyzeContext(entries) {
  let total = 0;
  const parts = [];
  for (const [i, e] of entries.slice(0, MAX_ITEMS).entries()) {
    const body = String(e.text || '').replace(/\s+\n/g, '\n').trim().slice(0, MAX_EACH);
    const line = `[${i + 1}] ${String(e.title || 'Sem título').slice(0, 200)}${e.meta ? ` (${String(e.meta).slice(0, 200)})` : ''}${body ? `\n${body}` : ''}`;
    if (total + line.length > MAX_TOTAL && parts.length) break;
    parts.push(line);
    total += line.length;
  }
  return { text: parts.join('\n\n'), used: parts.length, total: entries.length };
}

export function analyzePrompt(mode, question, ctxText, lang = 'pt-BR') {
  const m = ANALYZE_MODES[mode] || ANALYZE_MODES.summary;
  const task = mode === 'ask' ? String(question || '').trim() : m.ask;
  return {
    system: `Você é o "segundo cérebro" da pessoa. Analise SOMENTE os itens abaixo, que ela selecionou. Cite os itens como [1], [2]. Não invente o que não está nos itens; se faltar informação, diga. Responda no idioma ${lang}, em Markdown curto (títulos pequenos e listas).\n\nITENS SELECIONADOS:\n${ctxText}`,
    user: task || m.ask,
  };
}

/** Roda a análise. `override` e `allowCloudReserve` como no Perguntar ao cérebro. */
export async function analyzeSelected(settings, entries, { mode = 'summary', question = '', lang = 'pt-BR', override = null, allowCloudReserve = false } = {}) {
  if (!entries.length) throw new Error('Selecione ao menos um item.');
  if (mode === 'ask' && !String(question).trim()) throw new Error('Escreva a pergunta.');
  const c = analyzeContext(entries);
  const p = analyzePrompt(mode, question, c.text, lang);
  const answer = await complete(settings, { task: 'chat', override, allowCloudReserve, system: p.system, messages: [{ role: 'user', content: p.user }], maxTokens: 1400 });
  return { answer: String(answer || '').trim(), used: c.used, total: c.total };
}
