// #92 (Google Workspace, níveis de uso e regra do MCP para agentes de IA): os dados das contas Google
// nunca entram num pedido à IA, e a NeuroTab recua quando o Google diz "ocupado".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { isRateLimited, waitFor, noteBusy, noteOk, backoffActive } from '../../src/lib/google-backoff.js';

const ROOT = new URL('../../src/', import.meta.url).pathname;
const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (!/vendor|i18n/.test(f)) walk(p); } else if (f.endsWith('.js')) files.push(p); } };
walk(ROOT);
const src = (p) => readFileSync(p, 'utf8');
const importsOf = (code) => [...code.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
const GOOGLE_DATA = /\/(gcal|sync)\.js$/; // Agenda do Google e Drive (sincronização)
const AI = /\/(ai|bulk-analyze|calc-free|semantic|assistant)\.js$/;

test('nenhum arquivo mistura dados das contas Google com pedidos à IA', () => {
  const both = files.filter((p) => { const imps = importsOf(src(p)); return imps.some((i) => GOOGLE_DATA.test(i)) && imps.some((i) => AI.test(i)); })
    .map((p) => p.slice(ROOT.length));
  // background.js e options.js só orquestram (alarmes, telas); nada ali junta eventos do Google a um prompt
  assert.deepEqual(both.filter((p) => !['background.js', 'options.js'].includes(p)), []);
});

test('a análise com o cérebro na agenda só aceita compromissos da agenda própria', () => {
  const agenda = src(join(ROOT, 'widgets/agenda.js'));
  assert.match(agenda, /o\.calendar\.id !== LOCAL_CAL/);
  for (const p of files.filter((f) => /brainContext/.test(src(f)))) {
    assert.doesNotMatch(src(p), /from\s+['"][^'"]*gcal\.js['"]/, `${p.slice(ROOT.length)} manda contexto ao cérebro e lê o Google Agenda`);
  }
});

test('recuo progressivo: 429 e 403 por cota, dobrando até 4 h, e volta ao normal', async () => {
  assert.equal(isRateLimited(429), true);
  assert.equal(isRateLimited(403, 'userRateLimitExceeded'), true);
  assert.equal(isRateLimited(403, 'insufficientPermissions'), false);
  assert.deepEqual([0, 1, 2, 3, 9].map((n) => waitFor('calendar', n)), [10, 20, 40, 80, 240]);
  const t0 = Date.now();
  assert.equal(await backoffActive('drive', t0), false);
  const a = await noteBusy('drive', t0);
  assert.equal(a.level, 0);
  assert.equal(await backoffActive('drive', t0 + 4 * 60e3), true);
  assert.equal(await backoffActive('drive', t0 + 6 * 60e3), false);
  assert.equal((await noteBusy('drive', t0)).level, 1);
  await noteOk('drive');
  assert.equal(await backoffActive('drive', t0 + 60e3), false);
});
