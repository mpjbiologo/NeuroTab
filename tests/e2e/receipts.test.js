// Comprovantes nas imagens (0.9.6.3): a imagem é lida no computador, o cérebro percebe que é um comprovante,
// pergunta se lança, e as Finanças abrem o formulário já preenchido (valor, data, de quem, para quem).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './helpers.js';

// Comprovante de Pix desenhado na página (como um print do app do banco) e salvo na biblioteca.
const saveReceipt = (p, lines) => p.evaluate(async (lines) => {
  const c = new OffscreenCanvas(1300, 90 + lines.length * 62);
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#111';
  lines.forEach((l, i) => { g.font = `${i === 0 ? 'bold ' : ''}40px sans-serif`; g.fillText(l, 40, 70 + i * 62); });
  const blob = await c.convertToBlob({ type: 'image/png' });
  const { saveCapture } = await import('/src/lib/captures.js');
  return (await saveCapture({ blob, fileName: 'comprovante.png', source: 'phone' })).id;
}, lines);

async function until(fn, ms = 90000) {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t0 > ms) throw new Error('tempo esgotado');
    await new Promise((r) => setTimeout(r, 300));
  }
}

test('imagem de comprovante → pergunta → formulário preenchido → lançado nas Finanças (e aprende o nome)', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    const data = await x.storage(p, 'nt_data');
    data.settings.widgets = [{ id: 'image-library', w: 12 }, { id: 'pilot', w: 6 }];
    delete data.settings.pages;
    await x.seed(p, { nt_data: data, nt_finance: { accounts: [{ id: 'acc-main', name: 'Conta principal', kind: 'corrente' }] } });
    const id = await saveReceipt(p, ['Comprovante de transferência', 'Valor R$ 150,00', 'Data 03/12/2026', 'Pix', 'Para: Maria Souza', 'De: Marcos Paula', 'ID da transação E12345678202612031722abcdef']);
    const entry = await until(async () => ((await x.storage(p, 'nt_receipts')) || []).find((r) => r.captureId === id));
    assert.equal(entry.amount, 15000);
    assert.equal(entry.status, 'pending');
    assert.equal(entry.unsure, true, 'sem saber o nome, pergunta se pagou ou recebeu');
    // o item do cérebro ganha a etiqueta
    const item = await until(async () => ((await x.storage(p, 'nt_brain')) || []).find((i) => i.captureId === id));
    assert.ok(item.tags.includes('comprovante'));
    // a pergunta na nova aba (o NeuroPilot também lembra)
    await p.locator('#toast', { hasText: 'Parece um comprovante' }).waitFor();
    const [fp] = await Promise.all([x.ctx.waitForEvent('page'), p.locator('#toast button', { hasText: 'Lançar' }).click()]);
    await fp.locator('#rAmount').waitFor();
    assert.equal(await fp.locator('#rAmount').inputValue(), '150,00');
    assert.equal(await fp.locator('#rDate').inputValue(), '2026-12-03');
    assert.match(await fp.locator('#rPayee').inputValue(), /Maria Souza/);
    assert.match(await fp.locator('#rPayer').inputValue(), /Marcos Paula/);
    assert.match(await fp.locator('#rDesc').inputValue(), /Maria Souza/);
    await fp.locator('.receipt-form').getByText('Não deu para saber').waitFor();
    await fp.locator('.receipt-form button', { hasText: 'Paguei' }).click();
    await fp.locator('#rSave').click();
    await fp.locator('#toast', { hasText: 'Gasto lançado' }).waitFor();
    const fin = await x.storage(fp, 'nt_finance');
    const tx = fin.tx.find((t) => t.source === 'comprovante');
    assert.equal(tx.amount, 15000);
    assert.equal(tx.kind, 'saida');
    assert.equal(tx.date, '2026-12-03');
    assert.equal(tx.account, 'acc-main');
    assert.match(tx.note, /Pix enviado · de Marcos Paula · para Maria Souza · ID E12345678202612031722abcdef/);
    assert.equal(tx.fitid, 'rcpt:E12345678202612031722abcdef');
    assert.equal(((await x.storage(fp, 'nt_receipts')) || []).find((r) => r.captureId === id).status, 'done');
    assert.match((await x.storage(fp, 'nt_data')).settings.finance.myNames, /Marcos Paula/, 'aprendeu o nome');

    // a mesma imagem de novo no formulário: avisa que já está lançado
    await fp.evaluate((id) => { location.hash = 'recibo=' + id; }, id);
    await fp.locator('.receipt-form .notice', { hasText: 'já está lançado' }).waitFor();
    await fp.locator('#rNot').click();
    assert.equal(((await x.storage(fp, 'nt_receipts')) || []).find((r) => r.captureId === id).status, 'dismissed');
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('comprovante que outra pessoa mandou: com o nome aprendido, já sabe que é recebimento; janela Analisar oferece lançar', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    const data = await x.storage(p, 'nt_data');
    data.settings.widgets = [{ id: 'image-library', w: 12 }];
    data.settings.finance = { ...data.settings.finance, myNames: 'Marcos Paula' };
    delete data.settings.pages;
    await x.seed(p, { nt_data: data, nt_finance: { accounts: [{ id: 'acc-main', name: 'Conta principal', kind: 'corrente' }] } });
    const id = await saveReceipt(p, ['Comprovante Pix', 'Valor R$ 220,00', 'Data 02/12/2026', 'Pagador: Ana Ribeiro', 'Recebedor: Marcos Paula']);
    const entry = await until(async () => ((await x.storage(p, 'nt_receipts')) || []).find((r) => r.captureId === id));
    assert.deepEqual([entry.kind, entry.unsure, entry.amount], ['entrada', false, 22000]);
    assert.match(entry.desc, /Ana Ribeiro/);
    // NeuroPilot lembra
    const { currentSuggestions } = await p.evaluate(() => import('/src/lib/pilot-run.js').then(async (m) => ({ currentSuggestions: (await m.currentSuggestions()).all.map((s) => s.key) })));
    assert.ok(currentSuggestions.includes(`receipts:${id}`));
    // janela Analisar
    const a = await x.open(`src/analyze.html?id=${encodeURIComponent(id)}`);
    await a.locator('#receiptBox:not([hidden])').waitFor();
    assert.match(await a.locator('#receiptSum').textContent(), /Pix recebido · R\$\s?220,00/);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
