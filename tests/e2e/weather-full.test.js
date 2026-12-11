// 0.9.3.9: Clima completo (widget e tela cheia), alertas da Defesa Civil/INMET, texto que se adapta ao fundo
// e a dock de atalhos do Modo Clean.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch, showAdv } from './helpers.js';

const ITAUNA = { id: 'p1', name: 'Itaúna', region: 'Minas Gerais, BR', lat: -20.07, lon: -44.57, tz: 'America/Sao_Paulo' };
const grantAll = (x) => x.ctx.addInitScript(() => { if (globalThis.chrome?.permissions) { chrome.permissions.request = async () => true; chrome.permissions.contains = async () => true; } });
const CAP = (id, sev, poly) => `<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2"><identifier>${id}</identifier><sender>dc</sender><sent>2026-12-01T10:00:00-03:00</sent><status>Actual</status><msgType>Alert</msgType>
<info><language>pt-BR</language><event>Chuvas intensas</event><severity>${sev}</severity><expires>2099-01-01T00:00:00Z</expires><senderName>Defesa Civil de MG</senderName><headline>Alerta ${id}</headline>
<description>Risco de alagamento.</description><instruction>Evite áreas alagadas.</instruction><web>https://idap.mdr.gov.br/${id}</web><area><areaDesc>região</areaDesc><polygon>${poly}</polygon></area></info></alert>`;

test('Clima: widget completo, tela cheia, qualidade do ar e alertas oficiais', async () => {
  const x = await launch();
  try {
    await grantAll(x);
    const feed = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><content type="text/xml">${CAP('dentro', 'Severe', '-20.2,-44.7 -20.2,-44.4 -19.9,-44.4 -19.9,-44.7')}</content></entry><entry><content type="text/xml">${CAP('fora', 'Extreme', '-10,-40 -10,-39 -9,-39 -9,-40')}</content></entry></feed>`;
    await x.ctx.route('https://idapfile.mdr.gov.br/**', (r) => r.fulfill({ body: feed, contentType: 'application/xml', headers: { 'access-control-allow-origin': '*' } }));
    await x.ctx.route('https://apiprevmet3.inmet.gov.br/**', (r) => r.fulfill({ json: { hoje: [{ id: 7, descricao: 'Tempestade', severidade: 'Perigo potencial', inicio: '2026-12-01 10:00:00', fim: '2099-01-01 00:00:00', municipios: 'Itaúna, Divinópolis', estados: 'MG' }], futuro: [] }, headers: { 'access-control-allow-origin': '*' } }));
    const p = await x.open('src/newtab.html');
    const data = await x.storage(p, 'nt_data');
    data.settings.widgets = [{ id: 'weather', w: 6 }];
    data.settings.places = [ITAUNA];
    await x.seed(p, { nt_data: data });
    const w = p.locator('.widget[data-id="weather"]');
    await w.locator('.wx-grid').waitFor();
    assert.match(await w.locator('.wx-grid').textContent(), /Umidade55%.*UV7,2 · alto/);
    assert.ok(await w.locator('svg.wx-hourly').count());
    assert.equal(await w.locator('.wx-day').count(), 7);
    await w.locator('button:has-text("14 dias")').click();
    assert.equal(await w.locator('.wx-day').count(), 14);
    assert.match(await w.locator('.wx-sun').textContent(), /Nascer05:12.*Pôr18:41.*Dia claro13h29/);
    assert.match(await w.locator('.wx-moon').textContent(), /% iluminada/);
    // qualidade do ar (permissão já concedida neste teste)
    await w.locator('.wx-aqi').waitFor();
    assert.match(await w.locator('.wx-aq').textContent(), /28Ar razoável.*PM2,5 9,4/);

    // tela cheia: liga os alertas e mostra só os da cidade (Defesa Civil por polígono + INMET por município)
    const o = await x.open('src/weather.html#alertas');
    await o.locator('button:has-text("Ligar alertas")').click();
    await o.locator('.wx-alert').first().waitFor();
    const titles = await o.locator('.wx-alert summary').allTextContents();
    assert.equal(titles.length, 2);
    assert.match(titles[0], /Alto.*Chuvas intensas.*Defesa Civil/);
    assert.match(titles[1], /Moderado.*Tempestade.*INMET/);
    assert.match(await o.locator('.wx-alert').first().textContent(), /Evite áreas alagadas/);
    assert.equal((await x.storage(o, 'nt_data')).settings.weatherAlerts.on, true);
    assert.equal(await o.locator('.wx-day').count(), 14);
    assert.equal(await o.locator('.wx-moon .small').count(), 4, 'as quatro próximas fases');
    // o aviso no fundo: notifica cada alerta novo uma vez (o da Defesa Civil já foi visto na página)
    const sw = x.ctx.serviceWorkers()[0];
    await sw.evaluate(() => { chrome.permissions.contains = async () => true; return chrome.storage.local.remove('nt_civil_alerts'); });
    const shown = await sw.evaluate(() => globalThis.__nt.runCivilAlerts().then((l) => l.map((a) => a.id)));
    assert.deepEqual(shown, ['dentro', 'inmet-7']);
    assert.deepEqual(await sw.evaluate(() => globalThis.__nt.runCivilAlerts().then((l) => l.length)), 0, 'não repete');
    // clima junto do relógio: mais informações, também nas outras cidades
    const d2 = await x.storage(p, 'nt_data');
    d2.settings.places = [ITAUNA, { id: 'p2', name: 'Lisboa', region: 'Lisboa, PT', lat: 38.7, lon: -9.1, tz: 'Europe/Lisbon' }];
    d2.settings.heroWx = { icon: true, temp: true, minmax: true, rain: true, wind: true, moon: true, sun: true, alert: true, others: true };
    await x.seed(p, { nt_data: d2 });
    await p.locator('#heroWx .wxp.mm').waitFor();
    const pillTxt = await p.locator('#heroWx').textContent();
    assert.match(pillTxt, /24°↑29° ↓18°💧10%🌬️8 L.*🌅05:12 🌇18:41.*Itaúna/);
    await p.locator('#heroWx .wx-alert-dot').waitFor();
    await p.locator('.pl-chip .pl-wx .wxp.rn').waitFor();
    d2.settings.heroWx = { ...d2.settings.heroWx, others: false };
    await x.seed(p, { nt_data: d2 });
    await p.locator('.pl-chip .pl-wx .wxp.temp').waitFor();
    assert.equal(await p.locator('.pl-chip .pl-wx .wxp').count(), 2, 'outras cidades: só ícone e temperatura');
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('texto sobre o papel de parede e dock do Modo Clean', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    const img = (c) => p.evaluate(async (col) => { const cv = new OffscreenCanvas(64, 36); const g = cv.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, 64, 36); const b = await cv.convertToBlob(); return new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); }); }, c);
    const data = await x.storage(p, 'nt_data');
    data.settings.bgEnabled = true;
    data.groups = [{ id: 'g1', name: 'Trabalho', icon: '💼' }, { id: 'g2', name: 'Lazer', icon: '🎮' }];
    data.links = [['g1', 'Gmail', 'https://mail.google.com'], ['g1', 'Drive', 'https://drive.google.com'], ['g2', 'YouTube', 'https://youtube.com']].map(([g, t, u], i) => ({ id: `l${i}`, groupId: g, title: t, url: u, color: '#3366ff', favicon: '' }));
    await x.seed(p, { nt_data: data, nt_bg: await img('#f2f2f2') });
    await p.locator('#hero.wall-light').waitFor();
    await p.evaluate(async (u) => chrome.storage.local.set({ nt_bg: u }), await img('#151515'));
    await p.locator('#hero.wall-dark').waitFor();
    // forçado nas Configurações
    let d = await x.storage(p, 'nt_data');
    d.settings.wallText = 'dark';
    await x.seed(p, { nt_data: d });
    await p.locator('#hero.wall-light').waitFor();

    // dock: grupos viram pastas; Lazer solto; ordem e grupos ocultos
    d = await x.storage(p, 'nt_data');
    d.settings.clean = { on: true, dock: { on: true, flat: 'g2', position: 'left', labels: true } };
    await x.seed(p, { nt_data: d });
    const dock = p.locator('#clDock');
    await dock.locator('.dk-bar').waitFor();
    assert.match(await dock.getAttribute('class'), /pos-left/);
    assert.deepEqual(await dock.locator('.dk-item .dk-name').allTextContents(), ['Trabalho', 'YouTube']);
    await dock.locator('.dk-folder').click();
    assert.deepEqual(await p.locator('.dk-pop .dk-pop-item .dk-name').allTextContents(), ['Gmail', 'Drive']);
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('.dk-pop').count(), 0);
    // a pasta usa o fundo da dock; e pode abrir como janela larga, do tamanho da dock
    d = await x.storage(p, 'nt_data');
    const dk0 = { ...d.settings.clean.dock };
    d.settings.clean.dock = { ...dk0, position: 'bottom', bg: 'solid', open: 'window', size: 64 };
    await x.seed(p, { nt_data: d });
    await dock.locator('.dk-folder').click();
    const pop = p.locator('.dk-pop');
    assert.match(await pop.getAttribute('class'), /window.*bg-solid|bg-solid.*window/);
    const [pw, bw] = await Promise.all([pop.evaluate((e) => e.offsetWidth), dock.locator('.dk-bar').evaluate((e) => e.offsetWidth)]);
    assert.ok(pw >= Math.max(420, bw) - 2, `${pw} ≥ ${bw}`);
    await p.keyboard.press('Escape');
    d.settings.clean.dock = dk0;
    await x.seed(p, { nt_data: d });
    await dock.locator('.dk-bar').waitFor();
    assert.equal(await p.locator('#clean').getAttribute('data-dock'), 'left');

    // ímã sem tremida: o mesmo ponto do mouse dá sempre o mesmo aumento (antes oscilava a cada movimento)
    const first = dock.locator('.dk-item').first();
    const box = await first.boundingBox();
    const scales = [];
    for (let i = 0; i < 4; i++) {
      await p.mouse.move(box.x + box.width / 2 + (i % 2), box.y + box.height / 2);
      await p.waitForTimeout(60);
      await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await p.waitForTimeout(60);
      scales.push(await dock.locator('.dk-item').evaluateAll((els) => els.map((e) => e.style.getPropertyValue('--dk-scale')).join('|')));
    }
    assert.equal(new Set(scales).size, 1, scales.join(' / '));

    // a mesma dock no modo normal
    d = await x.storage(p, 'nt_data');
    d.settings.clean = { on: false, dock: { on: true, normal: true, position: 'bottom' } };
    await x.seed(p, { nt_data: d });
    await p.locator('#ntDock .dk-bar').waitFor();
    assert.equal(await p.locator('#clDock .dk-bar').isVisible().catch(() => false), false);
    assert.match(await p.evaluate(() => document.body.className), /has-sdock.*sdock-bottom|sdock-bottom.*has-sdock/);
    assert.deepEqual(await p.locator('#ntDock .dk-name').allTextContents(), ['Trabalho', 'Lazer']);
    // por cima dos widgets ela esmaece; "desaparecer" some de todo e volta com o mouse
    await p.evaluate(() => { const w = document.querySelector('#widgets'); w.style.minHeight = '3000px'; const f = document.createElement('div'); f.className = 'widget'; f.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:300px'; w.append(f); dispatchEvent(new Event('scroll')); });
    await p.locator('#ntDock.over-content').waitFor();
    d = await x.storage(p, 'nt_data');
    d.settings.clean.dock = { ...d.settings.clean.dock, behavior: 'vanish' };
    await x.seed(p, { nt_data: d });
    await p.locator('#ntDock.vanish .dk-bar').waitFor({ state: 'attached' });
    assert.equal(await p.locator('#ntDock .dk-bar').evaluate((e) => getComputedStyle(e).opacity), '0');
    const band = await p.locator('#ntDock').boundingBox();
    await p.mouse.move(band.x + band.width / 2, band.y + band.height - 4);
    await p.waitForFunction(() => getComputedStyle(document.querySelector('#ntDock .dk-bar')).opacity === '1');

    // Configurações: prévia e ordem dos grupos
    const o = await x.open('src/options.html#clean');
    await showAdv(o);
    await o.locator('#dockPreview .dk-bar').waitFor();
    await o.locator('#dockFlat').selectOption('');
    await o.locator('.dk-grow[data-group="g2"] button[aria-label="Subir"]').click();
    await o.waitForTimeout(300);
    assert.deepEqual(await o.locator('#dockPreview .dk-name').allTextContents(), ['Lazer', 'Trabalho']);
    await o.locator('.dk-grow[data-group="g1"] input[type=checkbox]').uncheck();
    await o.waitForTimeout(300);
    assert.deepEqual(await o.locator('#dockPreview .dk-name').allTextContents(), ['Lazer']);
    const dock2 = (await x.storage(o, 'nt_data')).settings.clean.dock;
    assert.deepEqual([dock2.groups, dock2.hidden, dock2.flat], [['g2', 'g1'], ['g1'], '']);
    await o.locator('#cleanDockReset').click();
    await o.waitForTimeout(300);
    const dock3 = (await x.storage(o, 'nt_data')).settings.clean.dock;
    assert.deepEqual([dock3.on, dock3.position, dock3.hidden], [true, 'bottom', []]);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
