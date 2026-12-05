// Modo Estudante (0.9.5, #11): projeto, tópico, fontes, cards e revisão, questionário, simulado,
// glossário, mapa, cronograma, IA (simulada), widget, NeuroPilot e backup.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './helpers.js';

test('Modo Estudante sem IA: do projeto à revisão, questões, glossário, mapa e cronograma', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/study.html');
    await x.seed(p, { nt_brain: [{ id: 'n1', type: 'note', title: 'Apostila de enzimas', text: 'Km é a concentração de substrato na metade da Vmax.', tags: [], createdAt: Date.now(), updatedAt: Date.now() }] });
    const dlgFill = async (vals) => { for (const [i, v] of vals.entries()) await p.locator('#dlg input, #dlg textarea').nth(i).fill(v); await p.locator('#dlg button[type=submit]').click(); };
    // projeto e tópico
    await p.locator('#view button', { hasText: 'Criar projeto' }).click();
    await dlgFill(['Bioquímica', '🧪', '']);
    await p.locator('#dlg input').first().waitFor();
    await dlgFill(['Enzimas']);
    await p.waitForFunction(() => location.hash.startsWith('#t='));
    // resumo vira cards
    await p.locator('#view textarea').fill('Km :: metade da Vmax\nEnzima :: catalisador biológico');
    await p.locator('#view button', { hasText: 'Criar cards das linhas' }).click();
    await p.waitForFunction(async () => (await chrome.storage.local.get('nt_study')).nt_study?.cards.length === 2);
    // fontes
    await p.locator('nav.tabs button', { hasText: 'Fontes' }).click();
    await p.locator('#view button', { hasText: 'Ligar do cérebro' }).click();
    await p.locator('#dlg .pick input[value=n1]').check();
    await p.locator('#dlg button', { hasText: 'Ligar' }).click();
    await p.locator('#view .li', { hasText: 'Apostila de enzimas' }).waitFor();
    // revisão: 2 cards, um errado volta para o fim
    await p.locator('#goReview').click();
    await p.locator('.rv-card').waitFor();
    await p.keyboard.press('Space');
    await p.locator('.rv-grades').waitFor();
    await p.keyboard.press('1'); // errei
    await p.keyboard.press('Space');
    await p.keyboard.press('3'); // bom
    await p.keyboard.press('Space');
    await p.keyboard.press('4'); // fácil (o que errou)
    await p.locator('.rv h2', { hasText: 'Revisão concluída' }).waitFor();
    let st = await x.storage(p, 'nt_study');
    assert.equal(st.reviews.length, 3);
    // data local, como o app (perto da meia-noite UTC a data em UTC já virou)
    const hoje = new Date(Date.now() - new Date().getTimezoneOffset() * 60e3).toISOString().slice(0, 10);
    assert.ok(st.cards.every((c) => c.due > hoje), 'nada mais para hoje');
    // questionário
    const tid = st.topics[0].id;
    await p.evaluate((id) => { location.hash = `t=${id}/questoes`; }, tid);
    await p.locator('#view h3', { hasText: 'Questionários' }).waitFor({ timeout: 5000 }).catch(() => { throw new Error(`view: ${JSON.stringify(x.errors)}`); });
    await p.locator('#view button', { hasText: /Questionário$/ }).click();
    await dlgFill(['Enzimas básico']);
    await p.locator('#view summary', { hasText: 'Ver e editar' }).click();
    await p.locator('#view button', { hasText: /Questão$/ }).click();
    await p.locator('#dlg select').selectOption('mc');
    await p.locator('#dlg textarea').nth(0).fill('Km indica…');
    await p.locator('#dlg textarea').nth(1).fill('cor\n*afinidade\ntamanho');
    await p.locator('#dlg button[type=submit]').click();
    await p.locator('#view button', { hasText: /Fazer$/ }).click();
    await p.locator('.qz label.opt', { hasText: 'afinidade' }).click();
    await p.locator('.qz button', { hasText: 'Corrigir' }).click();
    await p.locator('h2', { hasText: 'Resultado: 100%' }).waitFor();
    // simulado com cards (aberta: a pessoa marca)
    await p.locator('#goSim').click();
    await p.locator('#view button', { hasText: 'Começar' }).click();
    await p.locator('.qz-q').first().waitFor();
    assert.equal(await p.locator('.qz-q').count(), 3);
    await p.locator('.qz button', { hasText: 'Corrigir' }).click();
    await p.locator('h2', { hasText: 'Resultado' }).waitFor();
    st = await x.storage(p, 'nt_study');
    assert.equal(st.attempts.length, 2);
    // glossário e mapa
    await p.evaluate((id) => { location.hash = `t=${id}/glossario`; }, tid);
    await p.locator('#view input[placeholder="Termo"]').fill('Vmax');
    await p.locator('#view input[placeholder="Definição"]').fill('velocidade máxima');
    await p.keyboard.press('Enter');
    await p.locator('#view .li', { hasText: 'Vmax' }).waitFor();
    await p.evaluate((id) => { location.hash = `t=${id}/mapa`; }, tid);
    await p.locator('#view textarea').fill('Enzimas\n- Cinética\n  - Km\n- Inibição');
    await p.locator('svg.mm g').nth(3).waitFor();
    // cronograma até a prova
    st = await x.storage(p, 'nt_study');
    st.projects[0].examDate = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
    await x.seed(p, { nt_study: st });
    await p.evaluate(() => { location.hash = 'progresso'; });
    await p.locator('#view button', { hasText: 'Montar cronograma até a prova' }).click();
    await p.waitForFunction(async () => (await chrome.storage.local.get('nt_study')).nt_study.schedule.length >= 2);
    // widget na nova aba e sugestão do NeuroPilot
    st = await x.storage(p, 'nt_study');
    st.cards[0].due = '2020-01-01';
    const d = await x.storage(p, 'nt_data');
    d.settings.widgets = [{ id: 'study', w: 6 }, { id: 'pilot', w: 6 }];
    delete d.settings.pages;
    await x.seed(p, { nt_study: st, nt_data: d });
    const n = await x.open('src/newtab.html');
    await n.locator('.study-kpis').waitFor();
    assert.match(await n.locator('.study-w').textContent(), /1\s*para revisar/);
    await n.locator('.pilot-item', { hasText: 'cards para revisar' }).waitFor();
    // backup inclui os estudos
    const o = await x.open('src/options.html#exportar');
    const [dl] = await Promise.all([o.waitForEvent('download'), o.locator('#exportBtn').click()]);
    const json = JSON.parse(await (await import('node:fs/promises')).readFile(await dl.path(), 'utf8'));
    assert.equal(json.study.cards.length, 2);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('Modo Estudante com IA: gerar cards e questões com a fonte e praticar com o tutor', async () => {
  const x = await launch({ ai: (sys) => {
    if (sys.includes('material de estudo')) return JSON.stringify({ cards: [{ frente: 'O que é Km?', verso: 'Metade da Vmax', fonte: 1 }, { frente: 'Chute', verso: '?', fonte: 1, incerto: true }], questoes: [{ tipo: 'tf', pergunta: 'Km mede afinidade', resposta: true, explicacao: 'Sim', fonte: 1 }] });
    if (sys.includes('tutor socrático')) return JSON.stringify({ pergunta: 'Explique o Km', fonte: 1 });
    if (sys.includes('Corrija a resposta')) return JSON.stringify({ correto: 'parcial', explicacao: 'Faltou citar a Vmax.', incerto: false });
    return undefined;
  } });
  try {
    const p = await x.open('src/study.html');
    const d = await x.storage(p, 'nt_data');
    d.settings.ai = { ...d.settings.ai, provider: 'gemini', keys: { gemini: 'k' } };
    await x.seed(p, {
      nt_data: d,
      nt_brain: [{ id: 'n1', type: 'note', title: 'Apostila', text: 'Km...', tags: [], createdAt: 1, updatedAt: 1 }],
      nt_study: { projects: [{ id: 'p1', name: 'Bio' }], topics: [{ id: 't1', projectId: 'p1', name: 'Enzimas', refs: ['n1'] }] },
    });
    await p.evaluate(() => { location.hash = 't=t1/cards'; });
    await p.locator('#view button', { hasText: 'Gerar com IA' }).click();
    await p.locator('#view .badge.unsure').waitFor();
    const st = await x.storage(p, 'nt_study');
    assert.deepEqual(st.cards.map((c) => [c.ai, c.src?.itemId, c.unsure]), [[true, 'n1', false], [true, 'n1', true]]);
    await p.locator('#view .src-link').first().click();
    await p.locator('#dlg h2', { hasText: 'Apostila' }).waitFor();
    await p.locator('#dlg button', { hasText: 'Fechar' }).click();
    // tutor
    await p.evaluate(() => { location.hash = 't=t1/praticar'; });
    await p.locator('#view button', { hasText: 'Começar' }).click();
    await p.locator('.bubble', { hasText: 'Explique o Km' }).waitFor();
    await p.locator('.tutor textarea').fill('É a afinidade');
    await p.locator('#view button', { hasText: 'Enviar resposta' }).click();
    await p.locator('.bubble', { hasText: 'Faltou citar a Vmax.' }).waitFor();
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
