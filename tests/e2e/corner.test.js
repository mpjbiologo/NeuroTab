// 0.9.3.11: ⚙ e 🧩 no canto inferior direito, botões do canto que dá para esconder e barra de grupos desativada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './helpers.js';

test('botões do canto e barra de grupos desativada', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    // padrão: ⚙ e 🧩 no canto, fora da barra
    await p.locator('#cornerTools #openSettings').waitFor();
    assert.equal(await p.locator('#cornerTools #editLayout').count(), 1);
    assert.equal(await p.locator('#dock #openSettings, #dock #editLayout').count(), 0);
    await p.locator('#cornerTools #editLayout').click();
    assert.match(await p.evaluate(() => document.body.className), /editing/);
    await p.locator('#cornerTools #editLayout').click(); // a barra de organizar não cobre o canto
    assert.doesNotMatch(await p.evaluate(() => document.body.className), /editing/);

    // uma coluna só: cada botão logo acima do outro, sem nenhum encostar no 🎙
    let d0 = await x.storage(p, 'nt_data');
    d0.settings.voiceModeButtons = true;
    await x.seed(p, { nt_data: d0 });
    await p.locator('#meetFab').waitFor();
    const rects = await p.evaluate(() => ['#editLayout', '#openSettings', '#meetFab', '#chatFab', '#voiceFab'].map((s) => document.querySelector(s).getBoundingClientRect().toJSON()));
    for (let i = 1; i < rects.length; i++) {
      assert.ok(rects[i].top >= rects[i - 1].bottom, `botão ${i} abaixo do ${i - 1}`);
      assert.ok(Math.abs((rects[i].left + rects[i].right) / 2 - (rects[0].left + rects[0].right) / 2) < 2, 'mesma coluna');
    }

    // escondendo do canto: voltam para a barra; foto e voz somem
    let d = await x.storage(p, 'nt_data');
    d.settings.corner = { settings: false, widgets: true, photo: false, voice: false };
    await x.seed(p, { nt_data: d });
    await p.locator('#dock #openSettings').waitFor();
    assert.equal(await p.locator('#cornerTools #editLayout').count(), 1);
    assert.equal(await p.locator('#voiceFab').isVisible(), false);
    assert.match(await p.evaluate(() => document.body.className), /no-photo-credit/);

    // barra desativada: some a barra e a alça; o ⚙ escondido não volta para lugar nenhum, mas Ctrl+, abre
    d = await x.storage(p, 'nt_data');
    d.settings.dockMode = 'off';
    d.settings.corner = { settings: false, widgets: true, photo: true, voice: true };
    await x.seed(p, { nt_data: d });
    await p.waitForFunction(() => document.body.classList.contains('dock-off'));
    assert.equal(await p.locator('#dock').isVisible(), false);
    assert.equal(await p.locator('#dockHandle').isVisible(), false);
    assert.equal(await p.locator('#openSettings').isVisible(), false);
    await p.keyboard.press('Control+.');
    assert.equal(await p.locator('#dock').isVisible(), false, 'Ctrl+. não traz a barra desativada');
    await Promise.all([p.waitForURL(/options\.html/), p.keyboard.press('Control+Comma')]);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
