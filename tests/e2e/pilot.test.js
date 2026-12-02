// NeuroPilot (0.9.4, #8): widget Sugestões, ações, selo no 🧩, configurações e aviso do urgente.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './helpers.js';

const D = 864e5;

test('sugestões do NeuroPilot: widget, ações, selo e configurações', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    await p.locator('.widget').first().waitFor();
    const now = Date.now();
    const task = (id, title, o = {}) => ({ id, type: 'task', title, text: '', tags: [], done: false, remindAt: null, createdAt: now - 3 * D, updatedAt: now - 3 * D, ...o });
    const d = await x.storage(p, 'nt_data');
    d.settings.widgets = [{ id: 'pilot', w: 6 }, { id: 'reminders', w: 6 }];
    delete d.settings.pages;
    await x.seed(p, {
      nt_data: d,
      nt_brain: [task('t1', 'Enviar relatório', { remindAt: now - 2 * D }), task('t2', 'Ligar para o banco', { remindAt: now + 2 * 3600e3 }), task('t3', 'Arrumar a garagem')],
      nt_finance: { bills: [{ id: 'luz', name: 'Conta de luz', amount: 18000, day: new Date(now).getDate(), every: 'month', remind: 3, active: true, paid: {}, start: new Date(now - new Date(now).getTimezoneOffset() * 6e4).toISOString().slice(0, 8) + '01' }] },
    });
    const w = p.locator('.pilot-list');
    await w.locator('.pilot-item').first().waitFor();
    const titles = await w.locator('.pilot-title').allTextContents();
    assert.ok(titles.includes('Enviar relatório') && titles.includes('Ligar para o banco') && titles.includes('Arrumar a garagem'), titles.join(' | '));
    assert.ok(titles.some((t) => /Conta de luz/.test(t)), 'conta a pagar de hoje');
    assert.match(await w.locator('.pilot-item.lvl-urgente').first().textContent(), /Enviar relatório|Conta de luz/);
    // selo no 🧩
    await p.waitForFunction(() => document.querySelector('#editLayout')?.dataset.pilot === '4');
    assert.match(await p.locator('#editLayout').getAttribute('class'), /pilot-urgent/);

    // dispensar e adiar
    const row = (t) => w.locator('.pilot-item', { hasText: t });
    await row('Arrumar a garagem').locator('button[title="Dispensar"]').click();
    await row('Arrumar a garagem').waitFor({ state: 'detached' });
    await row('Ligar para o banco').locator('button[title="Adiar"]').click();
    await p.locator('#ctx button', { hasText: 'Amanhã às 9h' }).click();
    await row('Ligar para o banco').waitFor({ state: 'detached' });
    await p.waitForFunction(() => document.querySelector('#editLayout')?.dataset.pilot === '2');
    // não sugerir mais
    await row('Enviar relatório').locator('button[title="Mais opções"]').click();
    await p.locator('#ctx button', { hasText: 'Não sugerir mais isso' }).click();
    await row('Enviar relatório').waitFor({ state: 'detached' });
    const st = await x.storage(p, 'nt_pilot');
    assert.equal(Object.keys(st.muted).length, 1);
    assert.equal(JSON.stringify(st).includes('relatório'), false, 'o estado não guarda o conteúdo');
    // abrir uma conta leva às Finanças
    const [fin] = await Promise.all([x.ctx.waitForEvent('page'), row('Conta de luz').locator('button', { hasText: 'Abrir' }).click()]);
    assert.match(fin.url(), /finance\.html#pagar/);
    await fin.close();

    // configurações: voltar a sugerir tudo, e desligar
    const o = await x.open('src/options.html#neuropilot');
    await o.locator('#pilotUnmute').waitFor();
    assert.match(await o.locator('#pilotStateInfo').textContent(), /Silenciadas: 1/);
    await o.locator('#pilotUnmute').click();
    await o.waitForFunction(async () => Object.keys((await chrome.storage.local.get('nt_pilot')).nt_pilot.muted).length === 0);
    await row('Enviar relatório').waitFor();
    await o.locator('label.sw:has([data-k="pilot.on"])').click();
    await p.locator('.pilot-list', { hasText: 'desligado' }).waitFor();
    await p.waitForFunction(() => !document.querySelector('#editLayout')?.dataset.pilot);

    // aviso do urgente (uma vez por dia), só com a opção ligada
    const d2 = await x.storage(o, 'nt_data');
    d2.settings.pilot = { ...d2.settings.pilot, on: true, notify: true };
    await x.seed(o, { nt_data: d2 }, { reload: false });
    const sw = x.ctx.serviceWorkers()[0];
    const first = await sw.evaluate(async () => (await globalThis.__nt.runPilot({ force: true }))?.length || 0);
    assert.ok(first >= 1);
    const again = await sw.evaluate(async () => (await globalThis.__nt.runPilot({}))?.length || 0);
    assert.equal(again, 0, 'no máximo um aviso por dia');
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
