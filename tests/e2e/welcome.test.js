// 0.9.4.3: boas-vindas na instalação, questionário, layout gerado, nota no cérebro, desfazer e temas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './helpers.js';

test('boas-vindas: abre na instalação, monta o layout e guarda as preferências', async () => {
  const x = await launch({ welcome: true });
  try {
    // abriu sozinha depois de instalar
    let w = x.ctx.pages().find((p) => p.url().includes('welcome.html'));
    if (!w) w = await x.ctx.waitForEvent('page', { predicate: (p) => p.url().includes('welcome.html'), timeout: 5000 });
    await w.close();
    const p = await x.open('src/welcome.html');
    await p.locator('#startQuiz').click();
    const pick = (label) => p.locator('.wl-opt', { hasText: label }).click();
    // 1 usos (múltipla)
    await pick('Finanças pessoais');
    await p.locator('#qNext').click();
    // 2 visual e 3 cor: a página já mostra o tema
    await pick('Colorido e vibrante');
    await p.locator('#qNext').click();
    await pick('Roxo');
    await p.waitForFunction(() => document.documentElement.dataset.palette === 'cyberpunk');
    await p.locator('#qNext').click();
    for (let i = 0; i < 6; i++) await p.locator('#qSkip').click();
    await p.locator('#qNext').click(); // última pergunta → resumo
    await p.locator('#stepSummary:not([hidden])').waitFor();
    assert.match(await p.locator('#sumList').textContent(), /Roxo/);
    await p.locator('#generate').click();
    await p.locator('#stepDone:not([hidden])').waitFor();
    assert.match(await p.locator('#doneList').textContent(), /Tema Cyberpunk.*Finanças/s);
    const d = await x.storage(p, 'nt_data');
    assert.equal(d.settings.theme, 'cyberpunk');
    assert.ok(d.settings.widgets.some((w2) => w2.id === 'finance'));
    assert.equal(d.settings.layoutPrefs.answers.color, 'purple');
    const brain = await x.storage(p, 'nt_brain');
    assert.match(brain.find((it) => it.id === 'pref-layout').text, /Colorido e vibrante/);
    assert.ok(await x.storage(p, 'nt_onboarded'));
    // nova aba com o fundo do tema
    const n = await x.open('src/newtab.html');
    await n.waitForFunction(() => /assets\/walls\/cyberpunk\.webp/.test(document.getElementById('bg').style.backgroundImage));
    // desfazer
    await p.locator('#undoLayout').click();
    await p.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data.settings.theme === 'futurista');
    // Configurações: refazer com as preferências guardadas
    const o = await x.open('src/options.html#layout');
    await o.locator('#layoutReapply:not([disabled])').click();
    await o.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data.settings.theme === 'cyberpunk');
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
