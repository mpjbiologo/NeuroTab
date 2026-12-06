// NeuroTab — Configurações → 📱 Celular → Bluetooth (0.9.7.7): ligar o Bluetooth do computador com o app
// NeuroTab Connect, com o que falta para funcionar conferido ao vivo (ligação, Ponte, sistema, adaptador, app).
// O Bluetooth é feito pela Ponte (ponte/ble_central.go, desde a 0.9.7.3); aqui só a chave e o diagnóstico.
import { h } from './lib/ui.js';
import { t } from './lib/i18n.js';
import { clipConfig, setClipConfig, CLIP_CFG_KEY } from './lib/clipboard.js';
import { shareConfig, SHARE_STATE_KEY } from './lib/clipboard-share.js';
import { cmpVersion } from './lib/update.js';

export const BLE_MIN_PONTE = '0.9.7.3';

/**
 * Diagnóstico puro (testável): o que falta para o Bluetooth funcionar.
 * Devolve { steps: [{ id, ok: true|false|null, text, hint, page }], status: { icon, text } }.
 * ok: true = pronto · false = falta isto · null = ainda não dá para saber.
 */
export function bleDiagnosis({ share, state = {}, os = '' }) {
  const lan = share?.lan || {};
  const linkOn = !!(share?.enabled && lan.on);
  const ponteOn = state.status === 'on';
  const notInstalled = /não está instalada/i.test(state.error || '');
  const ver = state.version || '';
  const ponteNew = ponteOn && (!ver || ver === 'dev' || cmpVersion(ver, BLE_MIN_PONTE) >= 0);
  const osOk = os ? ['win', 'linux'].includes(os) : null;
  const b = state.ble || null;
  const steps = [
    { id: 'link', ok: linkOn, text: 'Ligação com o celular ligada', hint: linkOn ? '' : 'O Bluetooth vai pela mesma ligação do Wi-Fi: ligue-a em Celular → Automático.', page: linkOn ? '' : 'celular' },
    {
      id: 'ponte', ok: !linkOn ? null : notInstalled ? false : ponteOn ? ponteNew : null,
      text: ponteOn && ver ? `NeuroTab Ponte instalada (versão ${ver})` : 'NeuroTab Ponte instalada e aberta',
      hint: notInstalled ? 'Instale a Ponte em Sistema → Apps externos.' : ponteOn && !ponteNew ? `Esta versão da Ponte não tem Bluetooth: atualize para a ${BLE_MIN_PONTE} ou mais nova em Sistema → Apps externos.` : '',
      page: notInstalled || (ponteOn && !ponteNew) ? 'apps' : '',
    },
    { id: 'os', ok: osOk, text: 'Sistema com Bluetooth na Ponte (Windows ou Linux)', hint: osOk === false ? 'No macOS e no ChromeOS o Bluetooth da Ponte ainda não funciona: use o Wi-Fi.' : '' },
    {
      id: 'adapter', ok: !lan.ble || !ponteOn || !ponteNew ? null : b ? (b.status === 'off' ? false : true) : null,
      text: 'Bluetooth do computador ligado',
      hint: b?.status === 'off' && b.name ? b.name : '',
    },
    {
      id: 'app', ok: b?.status === 'on' ? true : /outro código/.test(b?.error || '') ? false : null,
      text: 'App no celular com o Bluetooth ligado',
      hint: b?.status === 'on' ? '' : 'No app NeuroTab Connect, cartão Computador → ligue "Bluetooth (em teste)". O celular precisa estar a uns 10 metros.',
    },
  ];
  let status;
  if (!lan.ble) status = { icon: '⚪', text: 'Desligado' };
  else if (!linkOn) status = { icon: '⚠️', text: 'Ligue a ligação com o celular' };
  else if (notInstalled) status = { icon: '⚠️', text: 'Falta instalar a Ponte' };
  else if (!ponteOn) status = { icon: '⏳', text: 'Abrindo a Ponte…' };
  else if (!ponteNew) status = { icon: '⚠️', text: 'Atualize a Ponte' };
  else if (!b) status = { icon: '⏳', text: 'Ligando o Bluetooth…' };
  else if (b.status === 'on') status = { icon: '🟢', text: `Ligado ao celular ${b.name || ''}`.trim() };
  else if (b.status === 'scan') status = { icon: '🔎', text: 'Procurando o celular…' };
  else if (b.status === 'connect') status = { icon: '🔗', text: 'Conectando ao celular…' };
  else if (b.status === 'discover') status = { icon: '📖', text: 'Lendo o serviço da NeuroTab no celular…' };
  else if (b.status === 'notify') status = { icon: '🔔', text: 'Ligando os avisos do celular…' };
  else status = { icon: '🔴', text: b.name || 'Bluetooth indisponível' };
  // 0.9.7.8: o último erro da Ponte, em português, enquanto não liga
  const lastError = lan.ble && b?.status !== 'on' && b?.status !== 'off' ? (b?.error || '') : '';
  return { steps, status, lastError };
}

const $ = (s) => document.querySelector(s);
let os = '';

async function paint() {
  const box = $('#phoneBle');
  if (!box) return;
  const share = shareConfig(await clipConfig());
  const state = ((await chrome.storage.local.get(SHARE_STATE_KEY))[SHARE_STATE_KEY] || {}).lan || {};
  const { steps, status, lastError } = bleDiagnosis({ share, state, os });
  const sw = h('input', {
    type: 'checkbox', id: 'bleOn', checked: !!share.lan.ble,
    onchange: async (e) => {
      const cur = shareConfig(await clipConfig());
      await setClipConfig({ share: { ...cur, lan: { ...cur.lan, ble: e.target.checked } } });
      await chrome.runtime.sendMessage({ type: 'clipshare:sync' }).catch(() => {}); // a Ponte reabre com (ou sem) o Bluetooth
    },
  });
  const mark = (ok) => (ok === true ? '✅' : ok === false ? '❌' : '⏳');
  box.replaceChildren(
    h('div', { class: 'opt' },
      h('div', {}, h('b', {}, t('Usar o Bluetooth do computador com o app')),
        h('small', {}, t('Quando o celular não alcança o computador pelo Wi-Fi, as mensagens, as notificações e os comandos vão pelo Bluetooth. Fotos e arquivos esperam o Wi-Fi.'))),
      h('label', { class: 'sw' }, sw, h('span', {}))),
    h('p', { class: 'ble-status', id: 'bleStatus', role: 'status' }, `${status.icon} `, h('b', {}, status.text)),
    lastError ? h('p', { class: 'ble-err', id: 'bleErr' }, h('span', {}, t('Última tentativa:')), ' ', lastError) : null,
    share.lan.ble ? h('h3', { class: 'sub' }, t('Para funcionar')) : null,
    share.lan.ble ? h('ul', { class: 'ble-steps' }, ...steps.map((s) => h('li', { 'data-step': s.id, 'data-ok': String(s.ok) },
      `${mark(s.ok)} `, h('span', {}, s.text),
      s.hint ? h('small', { class: 'muted' }, ` — ${s.hint}`) : null,
      s.page ? h('a', { class: 'btn sm', href: '#' + s.page }, t('Abrir')) : null))) : null,
    h('details', { class: 'ble-how' },
      h('summary', {}, t('Como funciona e segurança')),
      h('ul', {},
        h('li', {}, t('A Ponte usa o Bluetooth do computador para procurar o app e se conectar a ele. Não precisa parear nas configurações do Windows.')),
        h('li', {}, t('Tudo vai cifrado (AES-256-GCM) com uma chave tirada do código do QR: um celular sem esse código não entende nada.')),
        h('li', {}, t('É mais lento que o Wi-Fi e alcança uns 10 metros. Fotos, vídeos e arquivos continuam só pelo Wi-Fi.')),
        h('li', {}, t('Ainda está em teste. Se algo falhar, desligue aqui e tudo volta a ir só pelo Wi-Fi.')))));
}

export function setupBle() {
  if (!$('#phoneBle')) return;
  chrome.runtime.getPlatformInfo?.().then((p) => { os = p.os; paint(); }).catch(() => paint());
  paint();
  addEventListener('nt-page', (e) => { if (e.detail === 'celular-bluetooth') paint(); });
  chrome.storage.onChanged.addListener((c, area) => {
    if (area === 'local' && (c[SHARE_STATE_KEY] || c[CLIP_CFG_KEY])) paint();
  });
}
