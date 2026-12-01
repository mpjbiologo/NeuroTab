// Seleção múltipla, ações em lote, lixeiras e "Analisar com o cérebro" (0.9.3.4, #86), de ponta a ponta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './helpers.js';

const now = Date.now();
const note = (id, title, over = {}) => ({ id, type: 'note', title, text: `Texto de ${title}`, tags: [], pinned: false, done: false, remindAt: null, createdAt: now - 1000 * +id.replace(/\D/g, ''), updatedAt: now, ...over });

async function widgets(x, p, list) {
  const data = await x.storage(p, 'nt_data');
  data.settings.widgets = list.map((id) => ({ id, w: 6 }));
  data.settings.ai = { ...data.settings.ai, provider: 'gemini', keys: { gemini: 'chave-de-teste' }, autoEnrich: false };
  await x.seed(p, { nt_data: data }, { reload: false });
}

test('Meu cérebro e lembretes: selecionar (Shift), visíveis com filtro, analisar, excluir e desfazer', async () => {
  const x = await launch({ ai: (sys) => (sys.includes('ITENS SELECIONADOS') ? '## Resumo\n- Pão e bolo [1] [2]' : undefined) });
  try {
    const p = await x.open('src/newtab.html');
    await widgets(x, p, ['brain', 'reminders']);
    await x.seed(p, { nt_brain: [note('n1', 'Receita de pão'), note('n2', 'Receita de bolo'), note('n3', 'Lista de compras'), note('n4', 'Ideia de post', { type: 'idea' }),
      note('t5', 'Pagar a luz', { type: 'task', remindAt: now + 3600e3 }), note('t6', 'Ligar para a clínica', { type: 'task', remindAt: now - 3600e3 })] });
    const brain = p.locator('.widget[data-id="brain"]');
    await brain.locator('.item').first().waitFor();
    // 0.9.3.7: caixinhas sempre à esquerda; a barra só aparece com algo marcado
    const bar = brain.locator('.bulk-bar');
    const boxes = brain.locator('.items .item .bulk-pick');
    assert.equal(await boxes.count(), 6);
    assert.equal(await bar.isVisible(), false);
    assert.equal(await brain.locator('button[title="Selecionar vários"]').count(), 0, 'sem o botão ☑');
    // sem nada marcado, clicar na linha abre o item
    await brain.locator('.item:has-text("Lista de compras") .tt').click();
    await p.locator('dialog[open]').waitFor();
    await p.keyboard.press('Escape');
    await p.locator('dialog[open]').waitFor({ state: 'detached' }).catch(() => {});
    // Shift marca o intervalo
    await boxes.nth(0).click();
    await bar.waitFor();
    await boxes.nth(2).click({ modifiers: ['Shift'] });
    assert.match(await bar.locator('.bulk-count').textContent(), /^3 selecionados$/);
    // filtro: "visíveis" só pega o que aparece
    await brain.locator('input[type=search]').fill('Receita');
    await p.waitForTimeout(200);
    assert.match(await bar.locator('.bulk-count').textContent(), /^2 selecionados$/, 'o que o filtro escondeu saiu da seleção');
    await bar.locator('button:has-text("Desmarcar todos")').click();
    assert.equal(await bar.isVisible(), false, 'sem nada marcado, a barra some');
    await boxes.nth(0).click();
    await bar.locator('button:has-text("Selecionar os 2 visíveis")').click();
    // 🧠 Analisar
    await bar.locator('button:has-text("Analisar")').click();
    const dlg = p.locator('dialog.bulk-dlg[open]');
    await dlg.waitFor();
    assert.match(await dlg.textContent(), /2 itens selecionados/);
    await dlg.locator('button:has-text("Temas e ligações")').click();
    await dlg.locator('button.primary:has-text("Analisar")').click();
    await dlg.locator('.bulk-out:has-text("Pão e bolo")').waitFor();
    const sent = x.calls.ai.find((s) => s.includes('ITENS SELECIONADOS'));
    assert.ok(sent.includes('Receita de pão') && sent.includes('Receita de bolo') && !sent.includes('Lista de compras'), 'só os selecionados vão para a IA');
    await dlg.locator('button:has-text("Salvar como nota")').click();
    await p.waitForFunction(async () => (await chrome.storage.local.get('nt_brain')).nt_brain.some((i) => i.title.startsWith('Análise de 2')));
    // 🗑 Excluir → lixeira, com desfazer
    await bar.locator('button:has-text("Excluir")').click(); // o confirm é aceito pelo ajudante
    await p.locator('#toast:has-text("2 na lixeira")').waitFor();
    let brainNow = await x.storage(p, 'nt_brain');
    assert.ok(!brainNow.some((i) => i.id === 'n1' || i.id === 'n2'));
    assert.equal((await x.storage(p, 'nt_trash')).length, 2);
    await p.locator('#toast button:has-text("Desfazer")').click();
    await p.waitForFunction(async () => (await chrome.storage.local.get('nt_brain')).nt_brain.some((i) => i.id === 'n1'));
    // com algo marcado, o clique na linha marca em vez de abrir; Esc desmarca tudo
    await boxes.nth(0).click();
    await brain.locator('.items .item').nth(1).locator('.tt').click();
    assert.match(await bar.locator('.bulk-count').textContent(), /^2 selecionados$/);
    assert.equal(await p.locator('dialog[open]').count(), 0);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(150);
    assert.equal(await brain.locator('.bulk-pick:checked').count(), 0);
    assert.equal(await bar.isVisible(), false);

    // Lembretes: selecionar, Para amanhã, concluir
    const rem = p.locator('.widget[data-id="reminders"]');
    // a caixinha de seleção fica à esquerda da de concluir
    assert.equal(await rem.locator('.item').first().locator('input[type=checkbox]').count(), 2);
    await rem.locator('.item .bulk-pick').first().click();
    await rem.locator('.bulk-bar button:has-text("visíveis")').click();
    assert.match(await rem.locator('.bulk-count').textContent(), /^2 selecionados$/);
    await rem.locator('.bulk-bar button:has-text("Para amanhã")').click();
    await p.locator('#toast:has-text("adiado")').waitFor();
    brainNow = await x.storage(p, 'nt_brain');
    assert.ok(brainNow.find((i) => i.id === 't6').remindAt > now + 20 * 3600e3, 'o atrasado foi para amanhã');
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('Área de transferência e Biblioteca de mídias: lixeira de verdade (imagens também), restaurar e apagar de vez', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    await widgets(x, p, ['clipboard']);
    await p.reload();
    const card = p.locator('.widget[data-id="clipboard"]');
    for (const t of ['um texto', 'outro texto', 'terceiro']) {
      await card.locator('.clip-drop').evaluate((el, v) => { const dt = new DataTransfer(); dt.setData('text/plain', v); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, t);
      await p.waitForTimeout(120);
    }
    await card.locator('.clip-item').nth(2).waitFor();
    await card.locator('.clip-item .bulk-pick').first().click();
    await card.locator('.bulk-bar button:has-text("visíveis")').click();
    await card.locator('.bulk-bar button:has-text("Excluir")').click();
    await p.locator('#toast:has-text("3 na lixeira")').waitFor();
    assert.equal((await x.storage(p, 'nt_clipboard_trash')).length, 3);
    await card.locator('select.clip-filter').selectOption('trash');
    await card.locator('.clip-trash-bar').waitFor();
    await card.locator('.clip-item .bulk-pick').first().click();
    await card.locator('.clip-trash-bar button:has-text("Restaurar")').click();
    await p.waitForFunction(async () => (await chrome.storage.local.get('nt_clipboard')).nt_clipboard.items.length === 1);

    // Biblioteca de mídias: imagem e post para a lixeira; aba 🗑 Lixeira; restaurar; apagar de vez
    const m = await x.open('src/media.html');
    await x.seed(m, { nt_brain: [{ id: 'p1', type: 'media', title: 'Bolo no Instagram', url: 'https://www.instagram.com/p/abc/', summary: 'Receita de bolo', tags: [], createdAt: now, updatedAt: now, media: { platform: 'instagram', category: 'Receitas' } }] }, { reload: false });
    const imgId = await m.evaluate(async () => {
      const c = new OffscreenCanvas(40, 40); c.getContext('2d').fillRect(0, 0, 40, 40);
      const { saveCapture } = await import('/src/lib/captures.js');
      return (await saveCapture({ blob: await c.convertToBlob({ type: 'image/png' }), fileName: 'quadrado', pageUrl: 'https://site.test/' })).id;
    });
    await m.reload();
    await m.locator('.card').nth(1).waitFor();
    await m.locator('.card .bulk-pick').first().click();
    await m.locator('.bulk-bar:visible button:has-text("visíveis")').click();
    assert.match(await m.locator('.bulk-bar:visible .bulk-count').textContent(), /^2 selecionados$/);
    await m.locator('.bulk-bar:visible button:has-text("Excluir")').click();
    await m.locator('#toast:has-text("2 na lixeira")').waitFor();
    await m.locator('.empty').waitFor();
    await m.click('#tabs button[data-tab="lixeira"]');
    await m.locator('.card.trashed').nth(1).waitFor();
    assert.match(await m.locator('#grid').textContent(), /sai em 30 dias/);
    await m.locator('.card.trashed:has-text("quadrado") button:has-text("Restaurar")').click();
    await m.click('#tabs button[data-tab="imagens"]');
    await m.locator('.card:has-text("quadrado")').waitFor();
    await m.click('#tabs button[data-tab="lixeira"]');
    await m.locator('.bulk-bar:visible button:has-text("visíveis")').click();
    await m.locator('.bulk-bar:visible button:has-text("Apagar de vez")').click();
    await m.locator('.empty').waitFor();
    assert.equal((await x.storage(m, 'nt_trash')).filter((i) => i.type === 'media').length, 0, 'o post saiu de vez');
    assert.ok(imgId);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('Configurações: Lixeira de todos os módulos e gerenciar atalhos (mover e excluir); Finanças com lixeira no cofre', async () => {
  const x = await launch();
  try {
    const o = await x.open('src/options.html#atalhos');
    const data = await x.storage(o, 'nt_data');
    data.groups = [{ id: 'g1', name: 'Principal', icon: '🏠' }, { id: 'g2', name: 'Trabalho', icon: '💼' }];
    data.links = [1, 2, 3].map((i) => ({ id: 'l' + i, groupId: 'g1', title: 'Site ' + i, url: `https://site${i}.test/`, color: '#7c6cf0' }));
    await x.seed(o, { nt_data: data, nt_calendar: { calendars: [{ id: 'local', type: 'local', name: 'Minha agenda', color: '#7c6cf0', visible: true }], events: [] },
      nt_calendar_trash: [{ item: { id: 'e1', title: 'Consulta antiga', start: '2026-11-01T10:00' }, deletedAt: now }] });
    const man = o.locator('#linksManage');
    await man.locator('.trash-row').nth(2).waitFor();
    await man.locator('.trash-row .bulk-pick').nth(0).click();
    await man.locator('.trash-row .bulk-pick').nth(1).click({ modifiers: ['Shift'] });
    await man.locator('.bulk-bar button:has-text("Mover para")').click();
    await o.locator('dialog.bulk-dlg[open] select').selectOption('g2');
    await o.locator('dialog.bulk-dlg[open] button[value="ok"]').click();
    await o.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data.links.filter((l) => l.groupId === 'g2').length === 2);
    await man.locator('.trash-row .bulk-pick').nth(2).click();
    await man.locator('.bulk-bar button:has-text("Excluir")').click();
    await o.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data.links.length === 2);
    // Lixeira geral
    await o.goto(o.url().replace(/#.*/, '#lixeira'));
    const links = o.locator('#trashAll details[data-src="links"]');
    await links.locator('summary:has-text("(1)")').waitFor();
    await links.locator('summary').click();
    await links.locator('.trash-row .bulk-pick').click();
    await links.locator('.bulk-bar button:has-text("Restaurar")').click();
    await o.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data.links.length === 3);
    const agenda = o.locator('#trashAll details[data-src="agenda"]');
    await agenda.locator('summary').click();
    await agenda.locator('.trash-row:has-text("Consulta antiga")').waitFor();
    await agenda.locator('button:has-text("Esvaziar")').click();
    await agenda.locator('summary:has-text("vazia")').waitFor();

    // Finanças: lixeira dentro do cofre
    const f = await x.open('src/finance.html#lancamentos');
    await x.seed(f, { nt_finance: { v: 1, accounts: [{ id: 'acc-main', name: 'Conta', kind: 'corrente', initial: 0 }], tx: [
      { id: 't1', date: new Date().toISOString().slice(0, 10), amount: 1000, desc: 'Mercado', kind: 'saida', account: 'acc-main' },
      { id: 't2', date: new Date().toISOString().slice(0, 10), amount: 2500, desc: 'Farmácia', kind: 'saida', account: 'acc-main' }] } });
    await f.locator('#txTable tbody tr').nth(1).waitFor();
    await f.locator('#txTable tbody tr input[type=checkbox]').first().click();
    await f.locator('.bulk-bar button:has-text("visíveis")').click();
    assert.match(await f.locator('.bulk-bar b').textContent(), /2 selecionado/);
    await f.locator('.bulk-bar button:has-text("Excluir")').click();
    await f.locator('#toast:has-text("na lixeira")').waitFor();
    await f.click('#tabs button[data-tab="lixeira"]');
    await f.locator('table.tx tbody tr').nth(1).waitFor();
    await f.locator('.bulk-bar button:has-text("Selecionar os 2")').click();
    await f.locator('.bulk-bar button:has-text("Restaurar")').click();
    await f.locator('p.muted:has-text("A lixeira está vazia")').waitFor();
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('Agenda: só a agenda própria entra na seleção; excluir manda para a lixeira', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    await widgets(x, p, ['agenda']);
    const day = (k) => { const d = new Date(Date.now() + k * 864e5); return d.toISOString().slice(0, 10); };
    const ev = (id, title, k) => ({ id, calendarId: 'local', title, start: `${day(k)}T10:00`, end: `${day(k)}T11:00`, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, allDay: false });
    await x.seed(p, { nt_calendar: { calendars: [{ id: 'local', type: 'local', name: 'Minha agenda', color: '#7c6cf0', visible: true }], events: [ev('e1', 'Consulta Ana', 1), ev('e2', 'Consulta Bia', 2), ev('e3', 'Dentista', 3)] } });
    const ag = p.locator('.widget[data-id="agenda"]');
    await ag.locator('.ag-ev:has-text("Dentista")').waitFor();
    await ag.locator('.ag-pickrow .bulk-pick').first().waitFor();
    await ag.locator('.ag-pickrow .bulk-pick').nth(0).click();
    await ag.locator('.ag-pickrow .bulk-pick').nth(1).click();
    assert.match(await ag.locator('.bulk-count').textContent(), /^2 selecionados$/);
    await ag.locator('.bulk-bar button:has-text("Excluir")').click();
    await p.locator('#toast:has-text("2 na lixeira")').waitFor();
    const cal = await x.storage(p, 'nt_calendar');
    assert.deepEqual(cal.events.map((e) => e.title), ['Dentista']);
    assert.equal((await x.storage(p, 'nt_calendar_trash')).length, 2);
    await p.locator('#toast button:has-text("Desfazer")').click();
    await p.waitForFunction(async () => (await chrome.storage.local.get('nt_calendar')).nt_calendar.events.length === 3);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
