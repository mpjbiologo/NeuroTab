// NeuroTab — configurações do NeuroPilot (0.9.4, #8): voltar a sugerir o que foi silenciado e apagar o histórico.
// As regras e prazos são campos comuns (data-k="pilot.*"); aqui só os botões do estado (nt_pilot).
import { PILOT_KEY, emptyState, sanitizeState, unmute } from './lib/pilot.js';
import { t } from './lib/i18n.js';

async function paint() {
  const st = sanitizeState((await chrome.storage.local.get(PILOT_KEY))[PILOT_KEY]);
  const muted = Object.keys(st.muted).length;
  const info = document.getElementById('pilotStateInfo');
  if (info) info.textContent = `${t('Silenciadas')}: ${muted} · ${t('Ações no histórico')}: ${st.history.length}. ${t('O histórico guarda só a regra, a ação e quando, nunca o conteúdo.')}`;
  const b = document.getElementById('pilotUnmute');
  if (b) b.disabled = !muted;
}

export function setupPilotOptions({ toast }) {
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
