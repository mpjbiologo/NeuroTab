// NeuroTab — "🧠 Resumir página com o cérebro" (0.9.8.3): janela própria, aberta minimizada (ou na frente),
// que resume a página com a IA configurada e chama a atenção quando o resumo fica pronto:
// a janela pisca na barra de tarefas, o título muda para "✅ Resumo pronto" e, com a Ponte, aparece um aviso na bandeja.
// Botões: 🔊 Ouvir · 🧠 Salvar no cérebro (aba "Resumos" do widget Meu cérebro) · 📋 Copiar.
import { h, miniMarkdown, speak } from './lib/ui.js';
import { setHTML } from './lib/safe-html.js';
import { loadData, saveData, hostOf } from './lib/store.js';
import { initI18n, t, LOCALE } from './lib/i18n.js';
import * as Brain from './lib/brain.js';
import { complete, isConfigured, aiConfig } from './lib/ai.js';
import { aiPrompt } from './lib/menu-actions.js';

const $ = (s) => document.querySelector(s);
const KEY = location.hash.slice(1);
let data;
let P; // { text, url, pageTitle }
let answer = '';
let saved = false;

const msg = (text, cls = '') => { const m = $('#msg'); m.className = 'small ' + cls; m.textContent = text; };

/** Chama a atenção para a janela: pisca na barra de tarefas (o ícone é o do navegador). */
async function attention(title) {
  document.title = title;
  try {
    const w = await chrome.windows.getCurrent();
    if (w.state === 'minimized' || !document.hasFocus()) await chrome.windows.update(w.id, { drawAttention: true });
  } catch { /* sem janela (teste) */ }
}

async function run() {
  const s = data.settings;
  $('#body').replaceChildren(h('p', { class: 'sum-wait', id: 'wait' }, '⏳ ', t('Resumindo…')));
  document.title = '⏳ ' + t('Resumindo…');
  try {
    answer = await complete(s, { task: 'chat', system: aiPrompt('page', LOCALE), messages: [{ role: 'user', content: String(P.text).slice(0, 24000) }], maxTokens: 1200 });
  } catch (e) {
    $('#body').replaceChildren(h('p', { class: 'warn' }, '✕ ', t(e.message || 'Não deu certo.')), h('button', { class: 'btn', type: 'button', onclick: run }, '↻ ', t('Tentar de novo')));
    await attention('⚠ ' + t('Resumo não saiu'));
    return;
  }
  $('#body').replaceChildren();
  setHTML($('#result'), miniMarkdown(answer));
  $('#result').hidden = false;
  $('#actions').hidden = false;
  await attention('✅ ' + t('Resumo pronto'));
  // aviso na bandeja (Ponte), se a pessoa usa; nunca atrapalha
  chrome.runtime.sendMessage({ type: 'summary:ready', title: P.pageTitle || hostOf(P.url) || '', text: answer.replace(/[#*_>`-]/g, ' ').slice(0, 180) }).catch(() => {});
}

function bind() {
  $('#copy').onclick = async () => { await navigator.clipboard.writeText(answer).catch(() => {}); msg('✓ ' + t('Copiado'), 'ok'); };
  $('#listen').onclick = () => {
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); $('#listen').textContent = '🔊 ' + t('Ouvir'); return; }
    $('#listen').textContent = '⏹ ' + t('Parar');
    speak(answer.replace(/[#*_>`]/g, ''), data.settings).finally(() => { $('#listen').textContent = '🔊 ' + t('Ouvir'); });
  };
  $('#save').onclick = async () => {
    if (saved) return;
    saved = true;
    $('#save').disabled = true;
    await Brain.addItem({
      type: 'page', title: `${t('Resumo')}: ${(P.pageTitle || hostOf(P.url) || '').trim()}`.slice(0, 120), text: answer, summary: answer.slice(0, 300),
      url: P.url || '', pageTitle: P.pageTitle || '', tags: [t('resumo')], source: 'summary', enriched: true,
    });
    msg('✓ ' + t('Salvo no cérebro, na aba Resumos do widget Meu cérebro.'), 'ok');
  };
}

async function init() {
  data = await loadData();
  initI18n(data.settings.lang);
  P = KEY ? (await chrome.storage.session.get(KEY))[KEY] : null;
  if (!P) { $('#title').textContent = t('Nada para resumir.'); document.title = 'NeuroTab'; return; }
  chrome.storage.session.remove(KEY).catch(() => {});
  $('#src').textContent = [P.pageTitle, hostOf(P.url || '')].filter(Boolean).join(' · ');
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.close(); });
  bind();
  const s = data.settings;
  if (!isConfigured(s, 'chat')) {
    $('#body').replaceChildren(h('p', { class: 'warn' }, t('Configure uma IA para usar esta ação.')), h('a', { class: 'btn', href: 'options.html#ia', target: '_blank' }, t('Abrir Configurações → IA')));
    await attention('⚠ ' + t('Configure uma IA'));
    return;
  }
  const cfg = aiConfig(s, 'chat');
  const cloud = cfg.where === 'cloud';
  const where = h('p', { class: 'where' }, cloud ? `☁ ${cfg.name || cfg.p?.name || ''}${cfg.model ? ' · ' + cfg.model : ''} — ${t('o texto vai para esse serviço, com a sua chave.')}` : `🔒 ${cfg.name || ''}${cfg.model ? ' · ' + cfg.model : ''} — ${t('processado no seu computador ou na sua rede.')}`);
  $('#src').after(where);
  // Primeira ida à nuvem pelo botão direito: pergunta antes (como nas outras ações de IA).
  if (cloud && !(s.menuCloudOk || []).includes(cfg.server || cfg.type)) {
    const remember = h('label', { class: 'small' }, h('input', { type: 'checkbox', id: 'remember' }), ' ', t('Não perguntar de novo para este serviço'));
    const go = h('button', { class: 'btn primary', id: 'go', type: 'button', onclick: async () => {
      if ($('#remember').checked) {
        data = await loadData();
        data.settings.menuCloudOk = [...new Set([...(data.settings.menuCloudOk || []), cfg.server || cfg.type])];
        await saveData(data);
      }
      run();
    } }, t('Enviar e resumir'));
    $('#body').replaceChildren(remember, h('div', { class: 'sum-actions' }, go));
    await attention('❓ ' + t('Confirmar o envio'));
    return;
  }
  run();
}

init();
