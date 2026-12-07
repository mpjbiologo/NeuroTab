// Configurações → Sistema → Apps externos → Ponte na bandeja (0.9.7.9, fase 1, Windows).
// Cada pedido abre a Ponte, recebe a resposta e ela fecha (como o widget Rede).
import { h } from './lib/ui.js';
import { t } from './lib/i18n.js';
import { NATIVE_HOST } from './lib/clipboard-share.js';
import { sendTrayNote } from './lib/tray-notify.js';
import { loadData } from './lib/store.js';

const $ = (s) => document.querySelector(s);

export async function trayCall(op, on = false) {
  if (!chrome.runtime.sendNativeMessage) throw new Error(t('Este navegador não fala com programas do computador.'));
  const has = await chrome.permissions.contains({ permissions: ['nativeMessaging'] }).catch(() => false);
  if (!has) throw new Error(t('Falta permitir a NeuroTab Ponte (Celular → Automático, ou Widget Rede).'));
  const r = await chrome.runtime.sendNativeMessage(NATIVE_HOST, { type: 'tray', op, on });
  if (r?.type !== 'tray') throw new Error(r?.message || t('Esta versão da Ponte não tem a bandeja: atualize a Ponte.'));
  return r.payload || {};
}

async function paint(msg = '') {
  const box = $('#ponteTray');
  if (!box) return;
  let st;
  try { st = await trayCall('status'); } catch (e) { box.replaceChildren(h('p', { class: 'hint' }, String(e.message || e))); return; }
  if (!st.supported) { box.replaceChildren(h('p', { class: 'hint' }, t('A bandeja ainda é só do Windows. Neste sistema, a Ponte continua abrindo e fechando com o navegador.'))); return; }
  const s = st.status || {};
  const line = !st.running ? t('Fechada: a Ponte só funciona com o navegador aberto.')
    : s.paused ? t('Na bandeja, pausada.')
      : s.lan ? `${t('Na bandeja: a página do celular fica ligada mesmo com o navegador fechado')} (${t('porta')} ${s.port}).`
        : t('Na bandeja, com a página do celular desligada.');
  const act = async (op, on) => {
    try { const r = await trayCall(op, on); paint(r.error || ''); } catch (e) { paint(String(e.message || e)); }
  };
  box.replaceChildren(
    h('p', { class: 'app-status', role: 'status' }, `${st.running ? '🟢' : '⚪'} ${line}`),
    h('div', { class: 'toolbar' },
      st.running
        ? h('button', { type: 'button', class: 'btn', id: 'trayStop', onclick: () => act('stop') }, t('Fechar a bandeja'))
        : h('button', { type: 'button', class: 'btn primary', id: 'trayStart', onclick: () => act('start') }, t('Deixar a Ponte na bandeja')),
      st.running && st.config ? h('a', { class: 'btn', id: 'trayConfig', href: st.config, target: '_blank', rel: 'noopener' }, t('⚙ Configurações da Ponte')) : null,
      h('label', { class: 'chk' }, h('input', { type: 'checkbox', id: 'trayAuto', checked: !!st.autostart, onchange: (e) => act('autostart', e.target.checked) }), ' ', t('Iniciar com o Windows'))),
    msg ? h('p', { class: 'hint warn' }, msg) : null);
}

const REASONS = {
  off: 'Ligue "Mostrar avisos no ícone da Ponte" primeiro.',
  permission: 'Falta permitir a NeuroTab Ponte (Celular → Automático, ou Widget Rede).',
};

async function testNote() {
  if (!$('#trayTestMsg')) $('#trayTest').after(h('span', { class: 'hint', id: 'trayTestMsg', role: 'status' }));
  const out = $('#trayTestMsg');
  const { settings } = await loadData();
  const cfg = { ...settings.trayNotify, updates: true };
  const r = await sendTrayNote(cfg, 'updates', { title: 'NeuroTab', text: t('Os avisos no ícone da bandeja estão funcionando ✓') });
  out.textContent = r.shown ? ' ✓ ' + t('Aviso enviado à bandeja.') : ' ' + t(REASONS[r.reason] || r.reason || 'A Ponte não está na bandeja.');
}

export function setupTray() {
  $('#trayTest')?.addEventListener('click', () => testNote().catch(() => {}));
  if (!$('#ponteTray')) return;
  addEventListener('nt-page', (e) => { if (e.detail === 'apps') paint(); });
  if (location.hash === '#apps') paint();
}
