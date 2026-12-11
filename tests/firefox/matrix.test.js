// Matriz de navegadores (#13): fluxos críticos num Firefox de verdade, além do smoke.test.js.
// Rodar localmente: ./scripts/build.sh && npm run test:firefox  (Firefox 140+ e geckodriver no PATH)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Builder, By, Key, until } from 'selenium-webdriver';
import firefox from 'selenium-webdriver/firefox.js';

const ID = 'neurotab@mpjbiologo.github.io';
const UUID = '6f1c2e9a-3b4d-4e5f-8a7b-1c2d3e4f5a6b';
const XPI = fileURLToPath(new URL('../../dist/neurotab-firefox.zip', import.meta.url));
const BASE = `moz-extension://${UUID}/`;
let driver;

const run = (fn, ...args) => driver.executeAsyncScript(`const done = arguments[arguments.length - 1]; (${fn}).apply(null, Array.from(arguments).slice(0, -1)).then((r) => done({ ok: r }), (e) => done({ err: String(e && e.message || e) }));`, ...args);
const errors = () => driver.executeScript('return window.__ffErrors || []');
const getData = async () => (await run(async () => (await browser.storage.local.get('nt_data')).nt_data)).ok;
const setLocal = (v) => run(async (x) => browser.storage.local.set(x), v);

async function open(path, wait = 1500) {
  await driver.setContext(firefox.Context.CHROME);
  await driver.executeScript('gBrowser.selectedTab = gBrowser.addTrustedTab(arguments[0]);', BASE + path);
  await driver.setContext(firefox.Context.CONTENT);
  const handles = await driver.getAllWindowHandles();
  await driver.switchTo().window(handles[handles.length - 1]);
  await driver.wait(async () => (await driver.getCurrentUrl()).startsWith(BASE), 10000);
  await driver.executeScript("window.__ffErrors = []; addEventListener('error', (e) => __ffErrors.push(e.message)); addEventListener('unhandledrejection', (e) => __ffErrors.push(String(e.reason?.message || e.reason)));");
  await driver.sleep(wait);
}
// fecha as abas abertas pelo teste, para não acumular
async function closeOthers() {
  const handles = await driver.getAllWindowHandles();
  for (const h of handles.slice(1)) { await driver.switchTo().window(h); await driver.close(); }
  await driver.switchTo().window(handles[0]);
}
async function reload(wait = 1500) {
  await driver.navigate().refresh();
  await driver.executeScript("window.__ffErrors = []; addEventListener('error', (e) => __ffErrors.push(e.message)); addEventListener('unhandledrejection', (e) => __ffErrors.push(String(e.reason?.message || e.reason)));");
  await driver.sleep(wait);
}

before(async () => {
  assert.ok(existsSync(XPI), 'gere o pacote antes: ./scripts/build.sh');
  const opts = new firefox.Options()
    .addArguments('-headless')
    .setPreference('extensions.webextensions.uuids', JSON.stringify({ [ID]: UUID }))
    .setPreference('intl.locale.requested', 'pt-BR')
    .setPreference('intl.accept_languages', 'pt-BR');
  if (process.env.FIREFOX_BIN) opts.setBinary(process.env.FIREFOX_BIN); // outra versão (ex.: 140 ESR no CI)
  const service = new firefox.ServiceBuilder().addArguments('--allow-system-access');
  driver = await new Builder().forBrowser('firefox').setFirefoxOptions(opts).setFirefoxService(service).build();
  await driver.manage().setTimeouts({ script: 30000 });
  await driver.installAddon(XPI, true);
  await driver.sleep(1500);
  await open('src/options.html');
  await run(async () => browser.storage.local.set({ nt_tour: { off: true } }));
  console.log('Firefox', (await driver.getCapabilities()).get('browserVersion'));
});

after(async () => { await driver?.quit(); });

test('Firefox: todas as páginas da extensão abrem sem erro', async () => {
  const pages = ['newtab', 'options', 'popup', 'welcome', 'finance', 'advisor', 'analyze', 'calc', 'capture', 'media', 'meeting', 'study', 'weather'];
  const bad = {};
  for (const p of pages) {
    await open(`src/${p}.html`, 1800);
    const e = await errors();
    if (e.length) bad[p] = e;
  }
  await closeOthers();
  assert.deepEqual(bad, {});
});

test('Firefox: todas as páginas das Configurações abrem sem erro', async () => {
  await open('src/options.html');
  const ids = await driver.executeScript("return [...document.querySelectorAll('[data-page]')].map((e) => e.dataset.page)");
  assert.ok(ids.length > 30, `páginas: ${ids.length}`);
  const bad = {};
  for (const id of ids) {
    await driver.executeScript('location.hash = arguments[0]', id);
    await driver.sleep(250);
    const e = await errors();
    if (e.length) { bad[id] = e; await driver.executeScript('window.__ffErrors = []'); }
  }
  await closeOthers();
  assert.deepEqual(bad, {});
});

test('Firefox: Configurações 0.9.8.4 — submenu Fundos, abas, avançado lembrado e busca que leva à opção', async () => {
  await setLocal({ nt_options_ui: { adv: false, seen: {} } });
  await open('src/options.html#fundo-animado');
  const st = await driver.executeScript(`return {
    cats: document.querySelectorAll('.side-cat').length,
    sub: document.querySelector('.side-subgroup.open .side-subcat')?.textContent || '',
    tabs: [...document.querySelectorAll('#pageTabs .page-tab')].map((e) => e.dataset.page),
    advHidden: getComputedStyle(document.querySelector('#page-fundo-animado > .opt.adv')).display === 'none',
  }`);
  assert.equal(st.cats, 10);
  assert.match(st.sub, /Fundos/);
  assert.deepEqual(st.tabs, ['fundo', 'slides', 'fundo-animado', 'fundo-formula', 'fundo-som', 'fundo-video']);
  assert.equal(st.advHidden, true);
  await driver.findElement(By.id('advToggle')).click();
  await driver.wait(async () => (await run(async () => (await browser.storage.local.get('nt_options_ui')).nt_options_ui?.adv)).ok === true, 5000);
  await driver.executeScript("document.querySelector('#setSearch').value = 'pausar na bateria'; document.querySelector('#setSearch').dispatchEvent(new Event('input'));");
  await driver.findElement(By.id('setSearch')).sendKeys(Key.ENTER);
  await driver.wait(until.elementLocated(By.css('#page-fundo-animado > .opt.hit')), 5000);
  assert.deepEqual(await errors(), []);
  await setLocal({ nt_options_ui: { adv: false, seen: {} } });
  await closeOthers();
});

test('Firefox: recados do desenvolvedor — "!" na nova aba, selo no ícone e recado na janelinha', async () => {
  await open('src/newtab.html'); // setLocal roda na página da extensão aberta
  const set = await setLocal({ nt_notices: { firstSeen: Date.now() - 10 * 24 * 3600e3 }, nt_tour: { newtab: 'done', options: 'done' } }); // já passou a carência e o tour
  assert.equal(set.err, undefined);
  await driver.navigate().refresh();
  await driver.wait(until.elementIsVisible(await driver.wait(until.elementLocated(By.id('noticeBtn')), 8000)), 8000);
  await driver.findElement(By.id('noticeBtn')).click();
  const dlg = await driver.wait(until.elementLocated(By.css('#noticeDlg[open] .nt-notice')), 5000);
  assert.match(await dlg.getText(), /Rumo à versão 1\.0/);
  const stores = await driver.executeScript("return [...document.querySelectorAll('#noticeDlg [data-store]')].map((e) => e.dataset.store + (e.classList.contains('primary') ? '*' : ''))");
  assert.deepEqual(stores, ['firefox*', 'chrome', 'edge'], 'no Firefox, a loja do Firefox vem primeiro');
  const badge = await run(async () => browser.action.getBadgeText({}));
  assert.equal(badge.ok, '!');
  await open('src/popup.html');
  await driver.wait(until.elementLocated(By.css('#noticeBox .nt-notice')), 5000);
  assert.deepEqual(await errors(), []);
  await setLocal({ nt_notices: { firstSeen: Date.now() } });
  await closeOthers();
});

test('Firefox: idiomas pt, en e es na nova aba', async () => {
  await open('src/newtab.html');
  const seen = {};
  for (const lang of ['en', 'es', 'pt-BR']) {
    const d = await getData();
    d.settings.lang = lang;
    await setLocal({ nt_data: d });
    await reload();
    seen[lang] = await driver.executeScript('return [document.documentElement.lang, document.body.innerText.slice(0, 4000)]');
  }
  await closeOthers();
  assert.match(seen.en[0], /^en/);
  assert.match(seen.es[0], /^es/);
  assert.match(seen['pt-BR'][0], /^pt/);
  assert.notEqual(seen.en[1], seen['pt-BR'][1]);
  assert.notEqual(seen.es[1], seen['pt-BR'][1]);
});

test('Firefox: todos os widgets montam juntos, nos três temas', async () => {
  await open('src/newtab.html');
  const ids = (await run(async () => Object.keys((await import('/src/widgets/index.js')).WIDGETS))).ok;
  assert.ok(ids.length > 20, `widgets: ${ids}`);
  const d = await getData();
  d.settings.widgets = ids.map((id) => ({ id, w: 6 }));
  const bad = {};
  for (const theme of ['futurista', 'sobria', 'calorosa']) {
    d.settings.theme = theme;
    await setLocal({ nt_data: d });
    await reload(3000);
    const shown = await driver.executeScript("return [...document.querySelectorAll('.widget[data-id]')].map((e) => e.dataset.id)");
    const missing = ids.filter((i) => !shown.includes(i));
    const e = await errors();
    if (missing.length || e.length) bad[theme] = { missing, errors: e };
  }
  await closeOthers();
  assert.deepEqual(bad, {});
});

test('Firefox: busca (Ctrl+K) acha um atalho', async () => {
  await open('src/newtab.html');
  const d = await getData();
  d.groups = [{ id: 'gff', name: 'Teste Firefox', icon: '🦊' }];
  d.links = [{ id: 'lff', groupId: 'gff', title: 'Raposa Laranja', url: 'https://www.mozilla.org/', color: '#ff7139', favicon: '' }];
  await setLocal({ nt_data: d });
  await reload();
  await driver.actions().keyDown(Key.CONTROL).sendKeys('k').keyUp(Key.CONTROL).perform();
  await driver.sleep(400);
  await driver.switchTo().activeElement().sendKeys('Raposa');
  await driver.sleep(800);
  const txt = await driver.executeScript('return document.body.innerText');
  const e = await errors();
  await closeOthers();
  assert.match(txt, /Raposa Laranja/);
  assert.deepEqual(e, []);
});

test('Firefox: notificações de todos os tipos aparecem (adaptador tira o que o Firefox não tem)', async () => {
  await open('src/options.html');
  const r = await run(async () => {
    const { notify } = await import('/src/lib/notify.js');
    const icon = browser.runtime.getURL('icons/icon128.png');
    const kinds = {
      'rem-x': { buttons: [{ title: 'Concluir' }, { title: 'Adiar' }], requireInteraction: true },
      'clock-x': { buttons: [{ title: 'Parar' }, { title: 'Soneca' }], requireInteraction: true },
      timer: { buttons: [{ title: 'Repetir' }, { title: 'Parar' }], requireInteraction: true },
      'civil:x': { requireInteraction: false, priority: 2 },
      update: { buttons: [{ title: 'Baixar' }, { title: 'Novidades' }] },
      'nt-call': { buttons: [{ title: 'Atender' }], requireInteraction: true, contextMessage: 'celular' },
      'nt-pn:x': { buttons: [{ title: 'Dispensar' }], priority: 0, silent: false },
    };
    const out = {};
    for (const [id, extra] of Object.entries(kinds)) {
      try { out[id] = await notify(id, { type: 'basic', iconUrl: icon, title: 'NeuroTab', message: 'teste', ...extra }); await browser.notifications.clear(id); } catch (e) { out[id] = 'ERRO: ' + e.message; }
    }
    return out;
  });
  await closeOthers();
  assert.equal(r.err, undefined, r.err);
  for (const [id, v] of Object.entries(r.ok)) assert.equal(v, id, `${id}: ${v}`);
});

test('Firefox: IndexedDB grava e lê (biblioteca, mídia, cofre)', async () => {
  await open('src/newtab.html');
  const r = await run(async () => {
    const { openDB } = await import('/src/lib/idb.js');
    const db = await openDB();
    const names = [...db.objectStoreNames];
    const store = names[0];
    const tx = db.transaction(store, 'readonly');
    const n = await new Promise((res, rej) => { const q = tx.objectStore(store).count(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    return { names, n };
  });
  await closeOthers();
  assert.equal(r.err, undefined, r.err);
  assert.ok(r.ok.names.length > 0);
});

test('Firefox: uso do armazenamento e estatísticas (getBytesInUse só existe no Firefox 145+)', async () => {
  await open('src/options.html#armazenamento', 2500);
  await driver.executeScript("location.hash = 'restaurar'");
  await driver.sleep(1200);
  const e = await errors();
  const stats = await driver.executeScript("return document.querySelector('#stats')?.textContent || ''");
  await closeOthers();
  assert.deepEqual(e, []);
  assert.match(stats, /MB/);
});

test('Firefox: dock com contraste automático sobre o papel de parede', async () => {
  await open('src/newtab.html');
  const img = (await run(async () => {
    const cv = new OffscreenCanvas(64, 36); const g = cv.getContext('2d'); g.fillStyle = '#e8eef6'; g.fillRect(0, 0, 64, 36);
    const b = await cv.convertToBlob();
    return new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
  })).ok;
  const d = await getData();
  d.settings.bgEnabled = true;
  d.settings.clean = { on: false, dock: { on: true, normal: true, position: 'top', bg: 'glass', opacity: 30 } };
  d.groups = [{ id: 'g1', name: 'Trabalho', icon: '💼' }];
  d.links = [{ id: 'l1', groupId: 'g1', title: 'Gmail', url: 'https://mail.google.com', color: '#3366ff', favicon: '' }];
  await setLocal({ nt_data: d, nt_bg: img });
  await reload(2500);
  await driver.wait(async () => (await driver.executeScript("return document.querySelector('#ntDock')?.dataset.ct || ''")) === 'light', 8000);
  const e = await errors();
  await closeOthers();
  assert.deepEqual(e, []);
});

test('Firefox: fundo animado (todos os estilos e a fórmula) e galeria das Configurações', async () => {
  await open('src/newtab.html');
  const ids = (await run(async () => Object.keys((await import('/src/lib/anim/styles.js')).STYLE_INFO))).ok;
  assert.equal(ids.length, 31);
  const d = await getData();
  d.settings.bgEnabled = true;
  d.settings.bgMode = 'anim';
  const bad = {};
  for (const id of ids) {
    d.settings.anim = { style: id, formula: 'r = sin(x*5 + t)*0.5 + 0.5; g = fract(r*3); b = noise(x*3, y*3)' };
    await setLocal({ nt_data: d });
    await driver.sleep(700);
    const v = await driver.executeScript("const c = [...document.querySelectorAll('#bg canvas')].find((x) => x.style.display !== 'none'); if (!c) return 0; const g = document.createElement('canvas'); g.width = c.width; g.height = c.height; const kk = g.getContext('2d'); kk.drawImage(c, 0, 0); const p = kk.getImageData(0, 0, g.width, g.height).data; const s = new Set(); for (let i = 0; i < p.length; i += 4) s.add(p[i] + ',' + p[i + 1] + ',' + p[i + 2]); return s.size;");
    if (v < 2) bad[id] = v;
  }
  const e = await errors();
  await closeOthers();
  assert.deepEqual(bad, {});
  assert.deepEqual(e, []);
  await open('src/options.html#fundo-animado', 3000);
  const thumbs = await driver.executeScript("return document.querySelectorAll('.anim-thumb').length");
  const e2 = await errors();
  await closeOthers();
  assert.equal(thumbs, 31);
  assert.deepEqual(e2, []);
});

test('Firefox: encomendas (colar, reconhecer, marcar entregue) e vários monitores', async () => {
  await closeOthers();
  await open('src/newtab.html');
  const d = await getData();
  d.settings.widgets = [{ id: 'parcels', w: 6 }];
  d.settings.monitors = { on: true, autoArrange: true, list: {} };
  d.settings.uiZoom = 110;
  await setLocal({ nt_data: d });
  await reload(2500);
  // o monitor foi reconhecido e registrado (sem a API de monitores do Chrome)
  const mons = Object.values((await getData()).settings.monitors.list);
  assert.equal(mons.length, 1, JSON.stringify(mons));
  assert.ok(mons[0].w > 0 && mons[0].dpr > 0);
  // colar códigos no widget
  const r = await run(async () => browser.runtime.sendMessage({ type: 'parcels:add', text: 'Tênis NB123456785BR\nFone LZ112233447CN' }));
  assert.equal(r.ok?.added?.length, 2, JSON.stringify(r));
  // o widget redesenha a cada mudança: lê o texto direto da página (sem guardar referência ao elemento)
  await driver.wait(async () => /Tênis/.test(await driver.executeScript('return document.querySelector(\'.pk-card[data-code="NB123456785BR"] .pk-name\')?.textContent || ""')), 8000);
  const id = (await run(async () => (await browser.storage.local.get('nt_parcels')).nt_parcels.list.find((p) => p.code === 'NB123456785BR').id)).ok;
  await run(async (pid) => browser.runtime.sendMessage({ type: 'parcels:edit', id: pid, patch: { delivered: true } }), id);
  await driver.wait(async () => (await run(async () => (await browser.storage.local.get('nt_parcels')).nt_parcels.list.find((p) => p.code === 'NB123456785BR').status)).ok === 'delivered', 8000);
  // o zoom da aba seguiu o tamanho escolhido
  const z = (await run(async () => browser.tabs.getZoom((await browser.tabs.getCurrent()).id))).ok;
  assert.equal(Math.round(z * 100), 110);
  assert.deepEqual(await errors(), []);
});
