// Calculadora 0.9.3.8: teclado, abas (Básica, Científica, Financeira, Gráficos, Livre e Saúde) e tela cheia.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { launch } from './helpers.js';

async function calcWidget(x, p, { ai = false } = {}) {
  await p.waitForTimeout(800); // deixa o widget terminar de guardar o estado antes de trocar os dados
  const data = await x.storage(p, 'nt_data');
  data.settings.widgets = [{ id: 'calc', w: 6 }];
  if (ai) data.settings.ai = { ...data.settings.ai, provider: 'gemini', keys: { gemini: 'chave-de-teste' }, autoEnrich: false };
  await x.seed(p, { nt_data: data });
  return p.locator('.widget[data-id="calc"]');
}
const key = (w, k) => w.locator(`.calc-keys .ck[data-k="${k}"]`).first().click();

test('Calculadora: teclado da Básica, Científica (graus, complexos, matriz, memória) e Saúde fixa', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    const w = await calcWidget(x, p);
    // abas fixas, sem o botão ❤️
    assert.deepEqual(await w.locator('.calc-tab').evaluateAll((b) => b.map((e) => e.dataset.tab)), ['basica', 'cientifica', 'financeira', 'graficos', 'livre', 'saude']);
    // Básica pelo teclado: 12 × 3 + 4 = 40
    for (const k of ['1', '2', '×', '3', '+', '4']) await key(w, k);
    assert.equal(await w.locator('.calc-in').inputValue(), '12×3+4');
    await key(w, '=');
    await p.waitForTimeout(300);
    assert.match(await w.locator('.calc-out').textContent(), /40/);
    assert.equal((await x.storage(p, 'nt_calc_history'))[0].q, '12×3+4');
    await key(w, 'C');
    assert.equal(await w.locator('.calc-in').inputValue(), '');

    // Científica
    await w.locator('.calc-tab[data-tab="cientifica"]').click();
    const inp = w.locator('.calc-in');
    await inp.fill('sen(30) + 3,5');
    await inp.press('Enter');
    assert.equal((await w.locator('.calc-out').textContent()).trim(), '= 4');
    await inp.fill('');
    await key(w, 'sin');
    for (const k of ['9', '0', ')']) await key(w, k);
    await key(w, '=');
    assert.equal((await w.locator('.calc-out').textContent()).trim(), '= 1');
    await w.locator('.calc-seg button:text-is("RAD")').click();
    await inp.fill('sin(pi/2)');
    await inp.press('Enter');
    assert.equal((await w.locator('.calc-out').textContent()).trim(), '= 1');
    await inp.fill('(2+3i)*(1-i)');
    await inp.press('Enter');
    assert.equal((await w.locator('.calc-out').textContent()).trim(), '= 5 + i');
    await inp.fill('inv([1,2;3,4])');
    await inp.press('Enter');
    assert.equal(await w.locator('.calc-out table.calc-matrix td').count(), 4);
    await inp.fill('25');
    await key(w, 'M+');
    assert.match(await w.locator('.calc-mem').textContent(), /M = 25/);
    await inp.fill('');
    await key(w, 'MR');
    assert.equal(await inp.inputValue(), '25');
    await inp.fill('nCr(5,2)');
    await inp.press('Enter');
    assert.equal((await w.locator('.calc-out').textContent()).trim(), '= 10');
    // estatística e bases
    await w.locator('.calc-sub .chip:has-text("Estatística")').click();
    await w.locator('textarea.calc-ta').fill('1 2 3 4 4');
    assert.match(await w.locator('.calc-res').textContent(), /Média2,8/);
    await w.locator('.calc-sub .chip:has-text("Bases")').click();
    await w.locator('.calc-in').fill('255');
    assert.match(await w.locator('.calc-res').textContent(), /HexadecimalFF/);

    // Saúde sempre como aba
    await w.locator('.calc-tab[data-tab="saude"]').click();
    await w.locator('input[placeholder="kg"]').fill('70');
    await w.locator('input[placeholder="cm"]').fill('175');
    assert.match(await w.locator(".health-res").textContent(), /IMC.*22,9 kg/);
    await p.waitForTimeout(800);
    const st = (await x.storage(p, 'nt_data')).settings.widgets[0].calc;
    assert.equal(st.tab, 'saude');
    assert.equal(st.angle, 'rad');
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('Calculadora: Financeira (HP 12C, SAC/Price com CSV) e Livre com e sem IA', async () => {
  const plan = { explicacao: 'Parcela pela Price.', passos: [{ nome: 'parcela', rotulo: 'Parcela mensal', expr: '-pmt(1, 12, 10000)' }], resposta: 'parcela', unidade: 'R$', grafico: { series: ['y = 10000*1.01^x'], x: [0, 12] } };
  const x = await launch({ ai: (sys) => (sys.includes('Você monta contas') ? JSON.stringify(plan) : undefined) });
  try {
    const p = await x.open('src/newtab.html');
    let w = await calcWidget(x, p);
    // Livre sem IA: aviso
    await w.locator('.calc-tab[data-tab="livre"]').click();
    assert.match(await w.locator('.calc-free-off').textContent(), /IA está desligada/);

    await w.locator('.calc-tab[data-tab="financeira"]').click();
    await w.locator('[data-f="n"]').fill('12');
    await w.locator('[data-f="i"]').fill('1');
    await w.locator('[data-f="pv"]').fill('10000');
    await w.locator('[data-f="fv"]').fill('0');
    assert.match(await w.locator('.calc-fin-out').textContent(), /PMT \(parcela\)−888,49/);
    await w.locator('.calc-fin-tool').selectOption('amort');
    await w.locator('[data-f="ap"]').fill('12000');
    await w.locator('[data-f="ai"]').fill('1');
    await w.locator('[data-f="an"]').fill('12');
    await w.locator('select[data-f="asys"]').selectOption('sac');
    assert.match(await w.locator('.calc-fin-out').textContent(), /1ª parcela1\.120,00/);
    assert.match(await w.locator('.calc-fin-out').textContent(), /Total de juros780,00/);
    const [dl] = await Promise.all([p.waitForEvent('download'), w.locator('.calc-fin-out button:has-text("CSV")').click()]);
    const csv = readFileSync(await dl.path(), 'utf8');
    assert.match(csv, /^parcela;valor;juros;amortizacao;saldo\n1;1120,00;120,00;1000,00;11000,00\n/);

    // Livre com IA: a IA monta, a calculadora calcula
    w = await calcWidget(x, p, { ai: true });
    await w.locator('.calc-tab[data-tab="livre"]').click();
    await w.locator('textarea.calc-ta').fill('quanto é a parcela de 10 mil em 12x a 1% ao mês?');
    await w.locator('button:has-text("Calcular")').click();
    await w.locator('.calc-free-ans').waitFor({ timeout: 10000 });
    assert.equal((await w.locator('.calc-free-ans').textContent()).trim(), '= 888,487886783 R$');
    assert.match(await w.locator('.calc-steps').textContent(), /Parcela mensal-pmt\(1, 12, 10000\)888,487886783/);
    // 📈 abre a tela cheia já no gráfico com a série
    const [g] = await Promise.all([x.ctx.waitForEvent('page'), w.locator('button:has-text("Abrir no gráfico")').click()]);
    await g.waitForLoadState();
    await g.locator('.plot-box svg path').first().waitFor();
    assert.equal(await g.locator('.plot-in').first().inputValue(), 'y = 10000*1.01^x');
    assert.match(g.url(), /calc\.html#graficos/);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('Calculadora em tela cheia: gráficos (raízes, intersecção, polar, dados com ajuste) e exportação', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/calc.html#graficos');
    await p.locator('.plot-box svg').waitFor();
    // padrão: parábola e reta, com raízes, mínimo e intersecções
    const info = await p.locator('.plot-info').textContent();
    assert.match(info, /Raiz x = −2/);
    assert.match(info, /Raiz x = 2/);
    assert.match(info, /Mínimo \(0; −4\)/);
    assert.match(info, /Intersecção/);
    // exemplo polar e dados colados com reta de ajuste
    await p.locator('.chip:has-text("rosácea")').click();
    assert.equal(await p.locator('.plot-in').count(), 3);
    await p.locator('textarea.calc-ta').fill('1 2\n2 4\n3 6,1\n4 8');
    await p.locator('label.chk:has-text("Reta de ajuste") input').check();
    await p.waitForTimeout(600);
    assert.match(await p.locator('.plot-info').textContent(), /Reta ajustada: y = 2,0\d*·x/);
    assert.ok(await p.locator('.plot-box svg circle').count() >= 4);
    // exportar
    const [svg] = await Promise.all([p.waitForEvent('download'), p.locator('.plot-export button:has-text("SVG")').click()]);
    assert.match(readFileSync(await svg.path(), 'utf8'), /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    const [png] = await Promise.all([p.waitForEvent('download'), p.locator('.plot-export button:has-text("PNG")').click()]);
    assert.deepEqual([...readFileSync(await png.path()).subarray(1, 4)].map((c) => String.fromCharCode(c)).join(''), 'PNG');
    const [csv] = await Promise.all([p.waitForEvent('download'), p.locator('.plot-export button:has-text("CSV")').click()]);
    assert.match(readFileSync(await csv.path(), 'utf8'), /^serie;x;y\n/);
    // abas na página e endereço
    await p.locator('.calc-tab[data-tab="cientifica"]').click();
    assert.match(p.url(), /#cientifica$/);
    await p.reload();
    await p.locator('.calc-tab.sel[data-tab="cientifica"]').waitFor();
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
