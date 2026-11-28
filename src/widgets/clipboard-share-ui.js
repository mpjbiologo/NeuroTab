// NeuroTab — celular pela rede local: QR da página do celular, QR de um item e a Ponte (0.7.7.2; só rede local
// desde a 0.9.3.3). As configurações ficam em Configurações → Celular (src/options-phone.js).
import { h } from '../lib/ui.js';
import { t } from '../lib/i18n.js';
import { qrSvg } from '../lib/pix.js';
import { clipConfig } from '../lib/clipboard.js';
import { shareConfig, lanTargets, SHARE_STATE_KEY } from '../lib/clipboard-share.js';

const RELEASES = 'https://github.com/mpjbiologo/NeuroTab/releases/latest/download/';
export const QR_MAX = 1500; // caracteres que cabem com folga num QR lido pela câmera do celular

/** Programa da Ponte certo para este computador. */
export function ponteDownloads() {
  const p = `${navigator.userAgentData?.platform || ''} ${navigator.platform || ''} ${navigator.userAgent}`.toLowerCase();
  const arm = /arm|aarch64/.test(p);
  const all = {
    windows: { label: 'Windows', file: 'neurotab-ponte-windows-amd64.exe' },
    'macos-arm64': { label: 'macOS (Apple M1/M2/M3…)', file: 'neurotab-ponte-macos-arm64' },
    'macos-amd64': { label: 'macOS (Intel)', file: 'neurotab-ponte-macos-amd64' },
    'linux-amd64': { label: 'Linux', file: 'neurotab-ponte-linux-amd64' },
    'linux-arm64': { label: 'Linux (ARM)', file: 'neurotab-ponte-linux-arm64' },
  };
  const mine = /win/.test(p) ? 'windows' : /mac/.test(p) ? 'macos-arm64' : arm ? 'linux-arm64' : 'linux-amd64';
  return { mine, all, url: (k) => RELEASES + all[k].file };
}

/** Aviso curto ao lado do botão de baixar a Ponte: antivírus e SmartScreen podem reclamar; leva às instruções. */
export function ponteSafetyNote() {
  return h('p', { class: 'muted ponte-safe' }, '🛡️ ', t('Se o Windows ou o antivírus avisar ao baixar ou abrir, é normal em programa novo e é seguro.'), ' ',
    h('a', { href: chrome.runtime.getURL('src/options.html#apps'), target: '_blank' }, t('Veja como seguir')));
}

export function qrDialog(title, text, note = '') {
  const dlg = h('dialog', { class: 'dlg clip-qr' }, h('form', { method: 'dialog' },
    h('h2', {}, title),
    h('div', { class: 'clip-qr-img', html: qrSvg(text, { size: 260, margin: 2 }) }),
    note ? h('p', { class: 'muted' }, note) : null,
    h('div', { class: 'actions' }, h('button', { class: 'btn primary', value: 'ok' }, 'Fechar'))));
  document.body.append(dlg);
  dlg.addEventListener('close', () => dlg.remove());
  dlg.showModal();
}

/**
 * QR da rede local (0.9.2.2): um endereço só no QR (o melhor), os outros para escolher
 * se não abrir, e o que conferir quando o celular não alcança o computador.
 */
export function lanQrDialog(targets) {
  let cur = targets[0];
  const img = h('div', { class: 'clip-qr-img' });
  const link = h('code', { class: 'lan-link' });
  const warn = h('p', { class: 'lan-warn', hidden: true });
  const copy = h('button', { class: 'btn', type: 'button', onclick: async () => {
    try { await navigator.clipboard.writeText(cur.url); copy.textContent = `✓ ${t('Copiado')}`; } catch { /* sem permissão */ }
  } }, `📋 ${t('Copiar link')}`);
  const label = (a) => `${a.iface || a.ip}${a.iface ? ` · ${a.ip}` : ''}${a.best ? ` — ${t('recomendado')}` : a.virtual ? ` — ${t('VPN ou adaptador virtual')}` : ''}`;
  const pick = h('div', { class: 'lan-pick', role: 'radiogroup', 'aria-label': t('Endereço') });
  const paint = () => {
    img.innerHTML = qrSvg(cur.url, { size: 260, margin: 2 });
    link.textContent = cur.url.replace(/#.*/, '');
    warn.hidden = !(cur.virtual || cur.publicNet);
    warn.textContent = cur.publicNet
      ? `⚠️ ${t('O Windows marcou esta rede como Pública e o firewall bloqueia o celular. Mude o Wi-Fi para Rede privada (Configurações → Rede e Internet → Wi-Fi → Propriedades).')}`
      : `⚠️ ${t('Este endereço é de uma VPN ou de um adaptador virtual: o celular provavelmente não alcança. Prefira o do Wi-Fi ou da Ethernet.')}`;
    pick.querySelectorAll('button').forEach((b, i) => b.classList.toggle('sel', targets[i] === cur));
  };
  targets.forEach((a) => pick.append(h('button', { type: 'button', class: 'btn lan-opt', onclick: () => { cur = a; paint(); } }, label(a))));
  const dlg = h('dialog', { class: 'dlg clip-qr lan-qr' }, h('form', { method: 'dialog' },
    h('h2', {}, t('Abrir no celular')),
    img,
    h('p', { class: 'muted' }, t('Aponte a câmera do celular. Ele precisa estar no mesmo Wi-Fi deste computador.')),
    h('div', { class: 'share-row' }, link, copy),
    warn,
    targets.length > 1 ? h('details', {}, h('summary', {}, t('Não abriu? Escolha outro endereço')), pick) : null,
    h('details', {}, h('summary', {}, t('Ainda não abre? Confira')),
      h('ul', { class: 'lan-tips' },
        h('li', {}, t('Celular e computador no mesmo Wi-Fi (não na rede de convidados) e com os dados móveis desligados no teste.')),
        h('li', {}, t('Windows: abra de novo o programa da Ponte e responda Sim para liberar no firewall; o Wi-Fi precisa estar como Rede privada.')),
        h('li', {}, t('VPN no computador (Cloudflare WARP, empresa…): permita o acesso à rede local ou desligue enquanto usa.')),
        h('li', {}, t('Alguns roteadores isolam os aparelhos (isolamento de AP / clientes): desligue essa opção no roteador.')))),
    h('div', { class: 'actions' }, h('button', { class: 'btn primary', value: 'ok' }, t('Fechar')))));
  document.body.append(dlg);
  dlg.addEventListener('close', () => dlg.remove());
  paint();
  dlg.showModal();
}

/** Botão 📤 do widget: com a Ponte ligada, mostra o QR; senão (ou com settings), abre Configurações → Celular. */
export async function openPhone({ settings = false } = {}) {
  const sh = shareConfig(await clipConfig());
  const st = ((await chrome.storage.local.get(SHARE_STATE_KEY))[SHARE_STATE_KEY] || {}).lan || {};
  const list = lanTargets(st, sh.lan.token);
  if (!settings && sh.enabled && sh.lan.on && st.status === 'on' && list.length) return lanQrDialog(list);
  const url = chrome.runtime.getURL('src/options.html#celular');
  try { await chrome.tabs.create({ url }); } catch { location.href = url; }
}
