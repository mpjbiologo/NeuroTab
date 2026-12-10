// 0.9.8.3 (#137): a NeuroTab aprende com as correções — "Não era isso" na voz, correções ao organizar
// e a página Configurações → IA → O que a NeuroTab aprendeu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './helpers.js';

async function until(page, key, check, ms = 12000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await page.evaluate(async (k) => (await chrome.storage.local.get(k))[k], key);
    if (check(v)) return v;
    if (Date.now() > end) throw new Error(`tempo esgotado esperando ${key}: ${JSON.stringify(v)?.slice(0, 300)}`);
    await page.waitForTimeout(150);
  }
}
const PHRASE = 'relatório do Rafael para sexta';

test('voz: "Não era isso" faz a ação escolhida e, na segunda vez, a frase nem passa pela IA', async () => {
  const sys = [];
  const x = await launch({
    voice: true,
    ai: (s, body) => {
      if (!s.includes('comandos de voz')) return undefined;
      sys.push(s);
      return JSON.stringify({ action: 'note', text: body.contents.at(-1).parts[0].text });
    },
  });
  try {
    const p = await x.open('src/newtab.html');
    await x.settings(p, { ai: { keys: { gemini: 'K' } }, widgets: [{ id: 'brain', w: 6 }] });
    const say = async (t) => {
      await p.click('#voiceFab');
      await p.waitForTimeout(150);
      await p.evaluate((txt) => { window.__lastSR.say(txt); window.__lastSR.stop(); }, t);
    };
    await say(PHRASE);
    await until(p, 'nt_brain', (b) => (b || []).some((i) => i.type === 'note' && /Rafael/.test(i.text)));
    assert.equal(sys.length, 1);
    // a IA errou: era uma tarefa
    await p.locator('#voiceWrong').click();
    assert.equal(await p.inputValue('#voiceFixText'), PHRASE);
    await p.selectOption('#voiceFixAct', 'task');
    await p.fill('#voiceFixText', 'Entregar relatório do Rafael');
    await p.click('#voiceFixForm button[type=submit]');
    await until(p, 'nt_brain', (b) => (b || []).some((i) => i.type === 'task' && /Entregar relatório/.test(i.text)));
    const st = await until(p, 'nt_learned', (v) => v?.voice?.length === 1);
    assert.deepEqual(st.voice[0].intent, { action: 'task', text: 'Entregar relatório do Rafael' });
    await p.waitForSelector('#voice', { state: 'hidden', timeout: 10000 });
    // de novo, com pontuação diferente: resolve aqui, sem chamar a IA
    await say('Relatório do Rafael, para sexta!');
    await until(p, 'nt_brain', (b) => (b || []).filter((i) => i.type === 'task' && /Entregar relatório/.test(i.text)).length === 2);
    assert.equal(sys.length, 1, 'não chamou a IA');
    // na página de configurações: aparece, dá para esquecer
    const o = await x.open('src/options.html#ia-aprendeu');
    const row = o.locator('#learnVoice .learn-row');
    await row.waitFor();
    assert.match(await row.textContent(), /relatório do Rafael para sexta.*Tarefa: Entregar relatório do Rafael/i);
    await row.locator('button').click();
    await until(o, 'nt_learned', (v) => v?.voice?.length === 0);
    // desligar "aprender os comandos de voz" esconde o botão
    await o.locator('label.sw:has([data-k="learn.voice"])').click();
    await until(o, 'nt_data', (d) => d?.settings?.learn?.voice === false);
    await p.reload();
    await say('outra coisa qualquer');
    await until(p, 'nt_brain', (b) => (b || []).some((i) => /outra coisa/.test(i.text)));
    assert.equal(await p.isVisible('#voiceWrong'), false);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('organizar: corrigir título e tags da IA vira exemplo; na internet só vai título, tags e tipo', async () => {
  const sys = [];
  const x = await launch({
    ai: (s) => {
      if (!/organiz/i.test(s) || s.includes('comandos de voz')) return undefined;
      sys.push(s);
      return JSON.stringify({ titulo: 'Consulta', tags: ['saúde'], tipo: 'nota' });
    },
  });
  try {
    const p = await x.open('src/newtab.html');
    await x.settings(p, { ai: { keys: { gemini: 'K' }, autoEnrich: true }, widgets: [{ id: 'brain', w: 6 }, { id: 'capture', w: 6 }] });
    await x.seed(p, { nt_brain: [{ id: 'n1', type: 'note', title: '', text: 'Paciente com dieta low carb, retorno em 30 dias', tags: [], created: Date.now(), updated: Date.now() }] });
    await p.reload();
    // a pessoa abre a nota, pede para a IA organizar e muda o que ela sugeriu
    const dlg = p.locator('#itemDlg[open]');
    const title = dlg.locator('input[name=title]');
    await p.locator('.widget[data-id=brain] .item .tt').first().click();
    await dlg.locator('#itemAi').click();
    await p.waitForFunction(() => document.querySelector('#itemDlg input[name=title]')?.value === 'Consulta');
    await title.fill('Atendimento low carb');
    await dlg.locator('input[name=tags]').fill('nutrição, pacientes');
    await dlg.locator('button[value="ok"]').click();
    const st = await until(p, 'nt_learned', (v) => v?.organize?.length === 1);
    assert.equal(st.organize[0].user.title, 'Atendimento low carb');
    assert.deepEqual(st.organize[0].ai.tags, ['saúde']);
    // próxima organização: o exemplo vai junto, sem o texto da nota (IA na internet, padrão "meta")
    await x.seed(p, { nt_brain: [...(await x.storage(p, 'nt_brain')), { id: 'n2', type: 'note', title: '', text: 'Outro paciente low carb na consulta', tags: [], created: Date.now(), updated: Date.now() }] });
    await p.reload();
    await p.locator('.widget[data-id=brain] .item', { hasText: 'Outro paciente' }).locator('.tt').click();
    await dlg.locator('#itemAi').click();
    await p.waitForFunction(() => document.querySelector('#itemDlg input[name=title]')?.value === 'Consulta');
    const last = sys.at(-1);
    assert.match(last, /Atendimento low carb/);
    assert.doesNotMatch(last, /retorno em 30 dias/);
    assert.match(last, /nutrição, pacientes|pacientes, nutrição/);
    // página: tendência e "apagar tudo"
    const o = await x.open('src/options.html#ia-aprendeu');
    await o.locator('#learnOrganize .learn-row').waitFor();
    assert.match(await o.textContent('#learnTrend'), /→ 1 neste mês/);
    await o.click('#learnClear');
    await until(o, 'nt_learned', (v) => v === undefined);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
