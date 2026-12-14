// NeuroPilot (0.9.4, #8): widget Sugestões, ações, selo no 🧩, configurações e aviso do urgente.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch, waitFor } from './helpers.js';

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
    await waitFor(o, async () => Object.keys((await chrome.storage.local.get('nt_pilot')).nt_pilot.muted).length === 0);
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

async function until(page, key, check, ms = 12000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await page.evaluate(async (k) => (await chrome.storage.local.get(k))[k], key);
    if (check(v)) return v;
    if (Date.now() > end) throw new Error(`tempo esgotado esperando ${key}: ${JSON.stringify(v)?.slice(0, 300)}`);
    await page.waitForTimeout(150);
  }
}

test('NeuroPilot 0.9.8.3: agenda, encomendas e hábitos; Feito, Amanhã e Recebi com desfazer; o que aprendeu', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    await p.locator('.widget').first().waitFor();
    const now = Date.now();
    const ymd = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const hm = (ms) => { const d = new Date(ms); return `${ymd(ms)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    const d = await x.storage(p, 'nt_data');
    d.settings.widgets = [{ id: 'pilot', w: 6 }, { id: 'parcels', w: 6 }];
    d.settings.pilot = { habitHour: 17, habitStreak: 1 };
    delete d.settings.pages;
    const log = { [ymd(now - D)]: { agua: 8 } };
    const hist = Array.from({ length: 9 }, (_, i) => ({ rule: 'noTime', act: 'dismiss', at: now - i * 3600e3 }));
    await x.seed(p, {
      nt_data: d,
      nt_brain: [{ id: 't1', type: 'task', title: 'Pagar o IPVA', text: '', tags: [], done: false, remindAt: now - 3600e3, createdAt: now - 3 * D, updatedAt: now - 3 * D },
        { id: 't2', type: 'task', title: 'Trocar o filtro', text: '', tags: [], done: false, remindAt: null, createdAt: now - 5 * D, updatedAt: now - 5 * D }],
      nt_calendar: { calendars: [{ id: 'local', type: 'local', name: 'Minha agenda', visible: true }], events: [{ id: 'e1', cal: 'local', title: 'Dentista', start: hm(now + 20 * 60e3), end: hm(now + 80 * 60e3) }] },
      nt_parcels: { list: [{ id: 'pk001', code: 'NB123456785BR', nick: 'Fone', status: 'out', events: [{ t: now - 3600e3, text: 'Objeto saiu para entrega ao destinatário' }], addedAt: now - D }] },
      nt_habits: { habits: [{ id: 'agua', name: 'Água', icon: '💧', target: 8 }], log },
      nt_pilot: { history: hist },
    });
    const w = p.locator('.pilot-list');
    const row = (t) => w.locator('.pilot-item', { hasText: t });
    await row('Dentista').waitFor();
    assert.match(await row('Dentista').getAttribute('class'), /lvl-urgente/);
    await row('Fone').waitFor();
    if (new Date(now).getHours() >= 17) await row('Água').waitFor();
    // regra muito dispensada desce de nível (e avisa)
    assert.match(await row('Trocar o filtro').textContent(), /menos urgente/);

    // ✅ Feito com desfazer
    await row('Pagar o IPVA').locator('[data-direct=done]').click();
    await until(p, 'nt_brain', (b) => b.find((i) => i.id === 't1')?.done === true);
    await p.locator('.toast button', { hasText: 'Desfazer' }).click();
    await until(p, 'nt_brain', (b) => b.find((i) => i.id === 't1')?.done === false);
    // ⏭ Amanhã
    await row('Pagar o IPVA').locator('[data-direct=tomorrow]').click();
    const b = await until(p, 'nt_brain', (v) => v.find((i) => i.id === 't1')?.remindAt > now);
    const moved = new Date(b.find((i) => i.id === 't1').remindAt);
    const tomorrow = new Date(now + D);
    assert.equal(moved.toDateString(), tomorrow.toDateString(), 'vai para o dia seguinte (do calendário)');
    assert.equal(moved.getHours(), new Date(now - 3600e3).getHours(), 'na mesma hora do lembrete');
    await w.locator('.pilot-item[data-rule=overdue]', { hasText: 'Pagar o IPVA' }).waitFor({ state: 'detached' }); // não está mais atrasado
    // 📦 Recebi
    await row('Fone').locator('[data-direct=received]').click();
    await until(p, 'nt_parcels', (v) => v.list[0].status === 'delivered');
    if (new Date(now).getHours() >= 17) {
      await row('Água').locator('[data-direct=done]').click();
      await until(p, 'nt_habits', (v) => v.log[ymd(now)]?.agua === 8);
    }
    // o histórico é gravado logo depois da ação: espera chegar (antes lia na hora e às vezes vinha cedo demais)
    await until(p, 'nt_pilot', (v) => v?.history?.some((h) => h.act === 'received') && v.history.some((h) => h.act === 'tomorrow'));

    // configurações: o que aprendeu, desligar a regra
    const o = await x.open('src/options.html#neuropilot');
    const lr = o.locator('#pilotLearned [data-learn=pilot-rule]');
    await lr.waitFor();
    assert.match(await lr.textContent(), /Tarefas sem data: você dispensou 100% \(9 de 9\)/);
    await lr.locator('button', { hasText: 'Desligar a regra' }).click();
    await until(o, 'nt_data', (v) => v.settings.pilot.rules.noTime === false);
    await row('Trocar o filtro').waitFor({ state: 'detached' });
    await lr.locator('button', { hasText: 'Esquecer' }).click();
    await o.locator('#pilotLearned [data-learn=pilot-rule]').waitFor({ state: 'detached' });
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
