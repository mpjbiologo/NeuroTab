// Tour (0.9.7.9): abre sozinho na 1ª vez, pula paradas sem alvo, Esc pula, convite para quem já usava.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './helpers.js';

test('tour: nova aba e Configurações', async () => {
  const x = await launch({ tour: true });
  try {
    const p = await x.open('src/newtab.html', { wait: 0 });
    const bubble = p.locator('.tour-bubble');
    await bubble.waitFor({ timeout: 8000 });
    assert.match(await bubble.textContent(), /Bem-vindo/);
    await p.keyboard.press('ArrowRight');
    await p.locator('.tour-title', { hasText: 'Pesquisa' }).waitFor();
    const count = await p.textContent('.tour-count');
    await p.locator('.tour-bubble button', { hasText: 'Voltar' }).click();
    await p.locator('.tour-title', { hasText: 'Bem-vindo' }).waitFor();
    // até o fim
    const total = Number(count.split('/')[1]);
    for (let i = 0; i < total - 1; i++) await p.locator('.tour-bubble button.primary').click();
    await p.locator('.tour-bubble button.primary', { hasText: 'Concluir' }).click();
    await p.locator('.tour').waitFor({ state: 'detached' });
    assert.equal((await x.storage(p, 'nt_tour')).newtab, 'done');
    await p.reload();
    await p.waitForTimeout(2000);
    assert.equal(await p.locator('.tour').count(), 0, 'não volta sozinho');

    // Configurações: abre sozinho também; Esc pula
    const o = await x.open('src/options.html', { wait: 0 });
    await o.locator('.tour-bubble').waitFor({ timeout: 8000 });
    await o.keyboard.press('Escape');
    await o.locator('.tour').waitFor({ state: 'detached' });
    assert.equal((await x.storage(o, 'nt_tour')).options, 'skipped');
    // refazer pelos botões em Sistema → Sobre
    await o.goto(o.url().replace(/#.*$/, '') + '#creditos');
    await o.click('#tourOptions');
    await o.locator('.tour-title', { hasText: 'As Configurações' }).waitFor();
    await o.keyboard.press('ArrowRight');
    await o.locator('.tour-title', { hasText: 'Buscar' }).waitFor();
    await o.keyboard.press('Escape');

    // quem já usava: só um convite
    await x.seed(p, { nt_tour: { invite: true } });
    await p.locator('.tour-invite').waitFor({ timeout: 6000 });
    await p.locator('.tour-invite button', { hasText: 'Agora não' }).click();
    assert.equal((await x.storage(p, 'nt_tour')).newtab, 'skipped');
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
