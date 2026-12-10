// NeuroTab — configurações do NeuroPilot (0.9.4, #8): voltar a sugerir o que foi silenciado e apagar o histórico.
// As regras e prazos são campos comuns (data-k="pilot.*"); aqui só os botões do estado (nt_pilot).
import { PILOT_KEY, emptyState, sanitizeState, unmute, learnedSummary, RULES } from './lib/pilot.js';
import { t } from './lib/i18n.js';
import { h } from './lib/ui.js';

async function paint() {
  const st = sanitizeState((await chrome.storage.local.get(PILOT_KEY))[PILOT_KEY]);
  const muted = Object.keys(st.muted).length;
  const info = document.getElementById('pilotStateInfo');
  if (info) info.textContent = `${t('Silenciadas')}: ${muted} · ${t('Ações no histórico')}: ${st.history.length}. ${t('O histórico guarda só a regra, a ação e quando, nunca o conteúdo.')}`;
  const b = document.getElementById('pilotUnmute');
  if (b) b.disabled = !muted;
  paintLearned(st);
}

// 0.9.8.3 (#138): o que o NeuroPilot aprendeu, com "Esquecer"
function paintLearned(st) {
  const box = document.getElementById('pilotLearned');
  if (!box) return;
  const L = learnedSummary(st);
  const rows = [];
  for (const [rule, r] of Object.entries(L.ignored)) {
    rows.push(h('div', { class: 'learn-row', 'data-learn': 'pilot-rule' },
      h('span', { 'aria-hidden': 'true' }, RULES[rule].icon),
      h('span', {}, `${t(RULES[rule].label)}: ${t('você dispensou')} ${r.pct}% (${r.ignored} ${t('de')} ${r.n}) ${t('nos últimos 30 dias. Ficou menos urgente.')}`),
      h('span', { class: 'row-inline' },
        h('button', { class: 'btn sm', type: 'button', onclick: () => setRule(rule, false) }, t('Desligar a regra')),
        h('button', { class: 'btn sm', type: 'button', onclick: () => forget(rule) }, t('Esquecer')))));
  }
  if (L.hour != null) {
    rows.push(h('div', { class: 'learn-row', 'data-learn': 'pilot-hour' },
      h('span', { 'aria-hidden': 'true' }, '🕘'),
      h('span', {}, `${t('Você costuma resolver as sugestões por volta das')} ${L.hour}h. ${t('O aviso do urgente vai nessa hora.')}`),
      h('button', { class: 'btn sm', type: 'button', onclick: () => forget(null) }, t('Esquecer'))));
  }
  box.replaceChildren(...(rows.length ? rows : [h('p', { class: 'muted small' }, t('Nada ainda. Depois de algumas semanas usando as sugestões, aparece aqui o que mudou.'))]));
}

async function forget(rule) {
  const st = sanitizeState((await chrome.storage.local.get(PILOT_KEY))[PILOT_KEY]);
  st.history = rule ? st.history.filter((x) => x.rule !== rule) : st.history.filter((x) => !['accept', 'done', 'paid', 'received', 'tomorrow'].includes(x.act));
  await chrome.storage.local.set({ [PILOT_KEY]: st });
}
let setRule = async () => {};

export function setupPilotOptions({ toast, setRuleOff }) {
  if (setRuleOff) setRule = async (rule) => { await setRuleOff(rule); toast(t('Regra desligada.')); };
  const st = async () => sanitizeState((await chrome.storage.local.get(PILOT_KEY))[PILOT_KEY]);
  document.getElementById('pilotUnmute')?.addEventListener('click', async () => {
    await chrome.storage.local.set({ [PILOT_KEY]: unmute(await st()) });
    toast(t('O NeuroPilot volta a sugerir tudo.'));
  });
  document.getElementById('pilotClear')?.addEventListener('click', async () => {
    await chrome.storage.local.set({ [PILOT_KEY]: { ...emptyState(), muted: (await st()).muted } });
    toast(t('Histórico apagado.'));
  });
  chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c[PILOT_KEY]) paint(); });
  addEventListener('nt-page', (e) => { if (e.detail === 'neuropilot') paint(); });
  paint();
}
