#!/usr/bin/env node
// Teste noturno (0.9.9.0): junta o resultado das rodadas da noite e mantém UMA issue, "🌙 Teste noturno",
// com as últimas 14 noites e a sequência de noites verdes (critério da 1.0: 7 seguidas).
// Noite verde: só edita o texto da issue (sem e-mail). Noite com falha: comenta com os testes que falharam
// (o GitHub avisa por e-mail e no app) e reabre a issue se estiver fechada.
// Uso: GITHUB_TOKEN=… GITHUB_REPOSITORY=dono/repo node scripts/nightly-report.mjs pasta-dos-resultados RUN_URL
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const TITLE = '🌙 Teste noturno';
export const GOAL = 7;
const STATE_RE = /<!-- noturno: (\{.*\}) -->/;

/** Lê as rodadas: cada subpasta tem status.txt (ok|falhou) e falhas.txt (uma linha "not ok N - nome" por falha). */
export function readRuns(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => {
    const read = (f) => (existsSync(join(dir, d.name, f)) ? readFileSync(join(dir, d.name, f), 'utf8') : '');
    const fails = read('falhas.txt').split('\n').map((l) => l.replace(/^\s*not ok \d+ - /, '').trim()).filter(Boolean);
    const status = read('status.txt').trim();
    return { name: d.name, ok: status === 'ok' && !fails.length, fails, missing: !status };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

export const parseState = (body) => { try { return JSON.parse(STATE_RE.exec(body || '')?.[1] || '{}'); } catch { return {}; } };

/** Soma a noite ao histórico (últimas 14) e recalcula a sequência verde. */
export function addNight(state, { date, runs, url }) {
  const ok = runs.length > 0 && runs.every((r) => r.ok);
  const fails = [...new Set(runs.flatMap((r) => r.fails.map((f) => `${r.name}: ${f}`)))].slice(0, 20);
  // cada rodada conta uma vez (0.9.9.1): o GitHub atrasa o agendamento em horas, então duas rodadas podem cair
  // no mesmo dia (UTC) e um dia pode ficar sem nenhuma. A regra da 1.0 é de rodadas seguidas, não de datas.
  const nights = [...(state.nights || []).filter((n) => n.url !== url || !url), { date, ok, fails: fails.length, url }].slice(-14);
  // a sequência continua além das 14 rodadas mostradas; só é recontada quando a mesma rodada é relatada de novo
  const again = !!url && (state.nights || []).some((n) => n.url === url);
  let streak = 0;
  if (again) for (let i = nights.length - 1; i >= 0 && nights[i].ok; i--) streak++;
  else streak = ok ? (state.streak || 0) + 1 : 0;
  return { state: { nights, streak, best: Math.max(state.best || 0, streak) }, ok, fails };
}

export function renderBody(state) {
  const rows = [...state.nights].reverse().map((n) => `| ${n.date} | ${n.ok ? '✅ tudo verde' : `❌ ${n.fails} falha(s)`} | [ver rodada](${n.url}) |`);
  const goal = state.streak >= GOAL ? `🎉 **${state.streak} rodadas noturnas verdes seguidas**: critério da 1.0 cumprido.` : `**${state.streak} de ${GOAL}** rodadas noturnas verdes seguidas para a 1.0 (melhor sequência: ${state.best}).`;
  return [
    'Esta issue é atualizada sozinha toda noite pelo fluxo **Teste noturno** (bateria completa no Chromium 3 vezes, mais Firefox atual e 140 ESR).',
    'O GitHub costuma atrasar o horário agendado (3h de Brasília) em algumas horas; cada rodada conta uma vez.',
    'Quando algo falha, entra um comentário aqui com os testes que falharam (o GitHub avisa por e-mail e no app).',
    '',
    goal,
    '',
    '| Rodada (data UTC) | Resultado | Detalhes |',
    '|---|---|---|',
    ...rows,
    '',
    `<!-- noturno: ${JSON.stringify(state)} -->`,
  ].join('\n');
}

async function gh(path, { method = 'GET', body } = {}) {
  const res = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}${path}`, {
    method, headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path}: HTTP ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

async function main() {
  const [dir = 'resultados', url = ''] = process.argv.slice(2);
  const runs = readRuns(dir);
  const date = new Date().toISOString().slice(0, 10);
  const found = (await gh(`/issues?state=all&labels=noturno&per_page=10`)).find((i) => i.title === TITLE && !i.pull_request);
  const { state, ok, fails } = addNight(parseState(found?.body), { date, runs, url });
  const body = renderBody(state);
  let issue = found;
  if (!issue) issue = await gh('/issues', { method: 'POST', body: { title: TITLE, body, labels: ['noturno'] } });
  else await gh(`/issues/${issue.number}`, { method: 'PATCH', body: { body, ...(ok ? {} : { state: 'open' }) } });
  if (!ok) {
    const list = fails.length ? fails.map((f) => `- ${f}`).join('\n') : '- (uma rodada não terminou: veja o log)';
    await gh(`/issues/${issue.number}/comments`, { method: 'POST', body: { body: `❌ **Noite de ${date}: falhou.** A sequência verde voltou a zero.\n\n${list}\n\n[Ver a rodada](${url})` } });
  }
  console.log(ok ? `verde · sequência ${state.streak}` : `falhou · ${fails.length} falha(s)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
