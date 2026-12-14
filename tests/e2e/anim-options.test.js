import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fakeMicWav, waitFor } from './helpers.js';

// 0.9.8.0: Configurações do fundo animado, fórmula, som e vídeo
test('Configurações: galeria, fórmula (aplicar, erro, salvar, exportar/importar)', async () => {
  const x = await launch();
  try {
    const o = await x.open('src/options.html#fundo-animado', { wait: 1500 });
    assert.equal(await o.locator('.anim-thumb').count(), 31);
    // miniaturas desenhadas
    await o.waitForFunction(() => [...document.querySelectorAll('.anim-thumb canvas')].every((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 400) if (d[i] || d[i + 1] || d[i + 2]) return true; return false; }), null, { timeout: 15000 });
    await o.locator('.anim-thumb[data-style="galaxia"]').click();
    await waitFor(o, async () => { const s = (await chrome.storage.local.get('nt_data')).nt_data.settings; return s.bgMode === 'anim' && s.anim.style === 'galaxia' && s.bgEnabled; });
    assert.equal(await o.locator('.anim-thumb[data-style="galaxia"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await o.evaluate(() => document.querySelector('[data-k="bgMode"]').value), 'anim');
    // "Minhas cores" mostra os seletores
    assert.equal(await o.locator('#animColors').isHidden(), true);
    await o.locator('#animPalette').selectOption('custom');
    await o.waitForFunction(() => !document.querySelector('#animColors').hidden);

    await o.evaluate(() => { location.hash = 'fundo-formula'; });
    await o.locator('#animFx').fill('alert(1) + cookie');
    await o.locator('#animFxApply').click();
    await o.locator('#animFxErr', { hasText: 'Função desconhecida: alert' }).waitFor();
    await o.locator('#animFx').fill('fract(r*4 - t*0.5) * (0.5 + som)');
    await o.locator('#animFxApply').click();
    await waitFor(o, async () => (await chrome.storage.local.get('nt_data')).nt_data.settings.anim.formula === 'fract(r*4 - t*0.5) * (0.5 + som)');
    assert.equal(await o.evaluate(async () => (await chrome.storage.local.get('nt_data')).nt_data.settings.anim.style), 'formula');
    // a prévia da fórmula desenha
    await o.waitForFunction(() => [...document.querySelectorAll('#animFxPreview canvas')].some((c) => c.style.display !== 'none'));
    await o.locator('#animFxSave').click();
    await o.locator('#animFxErr', { hasText: 'Dê um nome' }).waitFor();
    await o.locator('#animFxName').fill('Anéis com som');
    await o.locator('#animFxSave').click();
    await o.locator('#animFxList', { hasText: 'Anéis com som' }).waitFor();
    // exportar baixa um arquivo; importar lê de volta (as inválidas ficam de fora)
    const [dl] = await Promise.all([o.waitForEvent('download'), o.locator('#animFxExport').click()]);
    assert.match(dl.suggestedFilename(), /neurotab-formulas\.json/);
    await o.locator('#animFxImport').setInputFiles({ name: 'f.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ formulas: [{ name: 'Boa', src: 'sin(t)' }, { name: 'Má', src: 'fetch(1)' }] })) });
    await o.locator('#animFxList', { hasText: 'Boa' }).waitFor();
    assert.equal(await o.locator('#animFxList', { hasText: 'Má' }).count(), 0);
    // exemplo aplica direto
    await o.locator('#animFxEx button', { hasText: 'Espiral' }).click();
    await waitFor(o, async () => /a\/\(2\*pi\)/.test((await chrome.storage.local.get('nt_data')).nt_data.settings.anim.formula));
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('Microfone: o fundo recebe os níveis do som', async () => {
  const x = await launch({ fakeMic: fakeMicWav([[6, 0.6]]) });
  try {
    const p = await x.open('src/newtab.html');
    const d = await x.storage(p, 'nt_data');
    d.settings.bgEnabled = true;
    d.settings.bgMode = 'anim';
    d.settings.anim = { style: 'pontos', audio: { source: 'mic', sens: 80, react: true } };
    await x.seed(p, { nt_data: d });
    await p.waitForFunction(() => (globalThis.__ntAnim.audio?.levels().level || 0) > 0.05, null, { timeout: 10000 });
    // na página de opções, o medidor também anda
    const o = await x.open('src/options.html#fundo-som', { wait: 1500 });
    await o.waitForFunction(() => [...document.querySelectorAll('#auMeter i')].some((i) => Number(i.style.getPropertyValue('--v')) > 0.05), null, { timeout: 10000 });
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('Vídeo de fundo: escolher, tocar na nova aba, remover', async () => {
  const x = await launch();
  try {
    const o = await x.open('src/options.html#fundo-video', { wait: 1200 });
    // um vídeo de 1 s gerado aqui mesmo (canvas → MediaRecorder)
    const b64 = await o.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 160; c.height = 90;
      const g = c.getContext('2d');
      const rec = new MediaRecorder(c.captureStream(20), { mimeType: 'video/webm' });
      const parts = []; rec.ondataavailable = (e) => parts.push(e.data);
      rec.start();
      for (let i = 0; i < 20; i++) { g.fillStyle = `hsl(${i * 18},80%,50%)`; g.fillRect(0, 0, 160, 90); await new Promise((r) => setTimeout(r, 50)); }
      rec.stop(); await new Promise((r) => { rec.onstop = r; });
      const buf = await new Blob(parts, { type: 'video/webm' }).arrayBuffer();
      let s = ''; new Uint8Array(buf).forEach((v) => { s += String.fromCharCode(v); });
      return btoa(s);
    });
    await o.locator('#videoFile').setInputFiles({ name: 'ondas.webm', mimeType: 'video/webm', buffer: Buffer.from(b64, 'base64') });
    await o.locator('#videoInfo', { hasText: 'ondas.webm' }).waitFor({ timeout: 10000 });
    const s = await o.evaluate(async () => (await chrome.storage.local.get('nt_data')).nt_data.settings);
    assert.equal(s.bgMode, 'video');
    assert.equal(s.video.name, 'ondas.webm');
    const p = await x.open('src/newtab.html', { wait: 1500 });
    await p.waitForFunction(() => { const v = document.querySelector('#bg video.bg-video'); return v && v.readyState >= 2 && v.muted && v.loop; }, null, { timeout: 10000 });
    // não-vídeo é recusado
    await o.locator('#videoFile').setInputFiles({ name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('oi') });
    await o.locator('#videoInfo', { hasText: 'Escolha um arquivo de vídeo' }).waitFor();
    await o.locator('#videoRemove').click();
    await waitFor(o, async () => (await chrome.storage.local.get('nt_data')).nt_data.settings.bgMode === 'image');
    await p.reload(); await p.waitForTimeout(800);
    assert.equal(await p.locator('#bg video').count(), 0);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('Popup: botão de ouvir a aba só aparece com o fundo animado', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    const d = await x.storage(p, 'nt_data');
    const pop = await x.open('src/popup.html', { wait: 800 });
    assert.equal(await pop.locator('#auBar').isHidden(), true);
    d.settings.bgEnabled = true; d.settings.bgMode = 'anim';
    await x.seed(p, { nt_data: d }, { reload: false });
    // o popup só mostra o botão em páginas da web: simula abrindo-o com uma aba da web ativa
    const web = await x.ctx.newPage();
    await web.goto('https://example.com/').catch(() => {});
    const st = await pop.evaluate(async () => chrome.runtime.sendMessage({ type: 'au:tab-status' }));
    assert.equal(st.on, false);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

// 0.9.9.0: as prévias param quando saem da tela (antes seguiam rodando escondidas e pesavam a página)
test('Configurações: prévias do fundo animado e da fórmula param ao trocar de página', async () => {
  const x = await launch();
  try {
    const o = await x.open('src/options.html#fundo-animado', { wait: 1200 });
    await waitFor(o, () => !!document.querySelector('#animPreview canvas.anim-2d'));
    await o.evaluate(() => { location.hash = 'fundo-formula'; });
    await waitFor(o, () => !document.querySelector('#animPreview canvas'), null, { timeout: 5000 });
    await waitFor(o, () => !!document.querySelector('#animFxPreview canvas.anim-2d'));
    await o.evaluate(() => { location.hash = 'tema'; });
    await waitFor(o, () => !document.querySelector('#animFxPreview canvas'), null, { timeout: 5000 });
    // voltando, desenha de novo
    await o.evaluate(() => { location.hash = 'fundo-animado'; });
    await waitFor(o, () => !!document.querySelector('#animPreview canvas.anim-2d'));
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
