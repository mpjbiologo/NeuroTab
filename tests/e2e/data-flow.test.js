// Fluxo de dados (#28, 0.9.7.6): Privacidade → Fluxo de dados mostra o que sai, para onde e quando.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './helpers.js';

test('fluxo de dados: cartões com o estado de agora, filtros e tradução', async () => {
  const x = await launch();
  try {
    const o = await x.open('src/options.html#fluxo');
    await x.settings(o, { ai: { servers: [
      { id: 'g1', type: 'gemini', name: '', base: 'https://generativelanguage.googleapis.com', on: true, models: [] },
      { id: 'o1', type: 'ollama', name: 'Ollama da sala', base: 'http://192.168.0.9:11434', on: true, models: [] },
    ] } });
    await o.reload();
    await o.waitForSelector('#flowList .flow-card');
    const cloud = o.locator('.flow-card[data-flow=ai-cloud]');
    await cloud.waitFor();
    await o.waitForFunction(() => document.querySelector('.flow-card[data-flow=ai-cloud]')?.classList.contains('on'));
    assert.match(await cloud.textContent(), /Gemini/);
    assert.match(await cloud.textContent(), /O que sai/);
    assert.match(await o.textContent('#flowSummary'), /podem mandar dados para a internet/);
    await o.click('[data-filter=lan]');
    await o.waitForFunction(() => [...document.querySelectorAll('#flowList .flow-card')].every((c) => c.dataset.where === 'lan'));
    assert.match(await o.textContent('#flowList'), /Ollama da sala/);
    await o.click('[data-filter=off]');
    await o.waitForSelector('.flow-card[data-flow=phone]');
    assert.match(await o.textContent('#flowLocal'), /Finanças/);
    await o.click('.flow-card[data-flow=phone] a.btn');
    await o.waitForFunction(() => location.hash === '#celular');
    // inglês
    await x.settings(o, { lang: 'en' });
    await o.goto(o.url().replace(/#.*$/, '#fluxo'));
    await o.reload();
    await o.waitForSelector('.flow-card[data-flow=ai-cloud]');
    await o.waitForFunction(() => document.querySelector('#page-fluxo')?.textContent.includes('Online AI') && document.querySelector('#page-fluxo').textContent.includes('Where to'));
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
