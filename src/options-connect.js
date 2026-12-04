// NeuroTab — Configurações → 📱 Celular → App Android (0.9.6, #93): baixar e ligar o NeuroTab Connect,
// gastos e recebimentos dos bancos nas Finanças (para qual conta ou cartão vai cada banco) e o que chegou nesta sessão.
// "Lançar nas Finanças" e "Avisar" são campos comuns (data-k="phoneFin.*"); aqui o mapeamento e o registro.
import { h } from './lib/ui.js';
import { t } from './lib/i18n.js';
import { qrSvg } from './lib/pix.js';
import { loadData, saveData } from './lib/store.js';
import { loadFinance } from './lib/finance/store.js';
import { BANKS } from './lib/finance/bank-notif.js';
import { CONNECT_LOG } from './lib/connect-run.js';
import { SHARE_STATE_KEY } from './lib/clipboard-share.js';
import { CLIP_CFG_KEY } from './lib/clipboard.js';

export const APK_URL = 'https://github.com/mpjbiologo/NeuroTab/releases/latest/download/neurotab-connect.apk';
const COMMON = ['nubank', 'itau', 'bradesco', 'bb', 'caixa', 'santander', 'inter', 'c6', 'mercadopago', 'picpay'];

async function paint() {
  const box = document.getElementById('connectApp');
  if (!box) return;
  const { settings } = await loadData();
  const cfg = settings.phoneFin;
  const fin = await loadFinance();
  const log = (await chrome.storage.session.get(CONNECT_LOG))[CONNECT_LOG] || [];
  const fmt = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: settings.finance?.currency || 'BRL' });

  const download = h('div', { class: 'phone-qr' },
    h('div', { class: 'phone-qr-img', html: qrSvg(APK_URL, { size: 200, margin: 2 }) }),
    h('div', { class: 'phone-qr-side' },
      h('b', {}, t('1. Instale o app no Android')),
      h('small', {}, t('Leia o QR com a câmera do celular, baixe o arquivo e toque nele para instalar. O Android pede para permitir a instalação desse navegador (é só desta vez). O app vem do GitHub da NeuroTab, não da Play Store.')),
      h('a', { class: 'btn sm', href: APK_URL, target: '_blank', rel: 'noopener' }, `⬇ ${t('Baixar o APK')}`),
      h('details', { class: 'connect-protect' },
        h('summary', {}, t('"O app foi bloqueado para proteger seu dispositivo"? Veja como instalar')),
        h('small', {}, t('No Brasil, o Play Protect bloqueia apps baixados fora da Play Store que pedem acesso às notificações, como este (ele lê as notificações dos bancos que você escolher). Para instalar:')),
        h('ol', {},
          h('li', {}, t('Abra a Play Store, toque na sua foto → Play Protect → ⚙ e desligue "Verificar apps com o Play Protect".')),
          h('li', {}, t('Instale o APK baixado.')),
          h('li', {}, t('Volte ao Play Protect e ligue a verificação de novo.')),
          h('li', {}, t('Se o Android disser "Configuração restrita" ao permitir as notificações: Configurações → Apps → NeuroTab Connect → ⋮ (canto de cima) → "Permitir configurações restritas", e tente de novo.'))),
        h('small', {}, t('O código do app é aberto e está no GitHub da NeuroTab. A versão na Play Store fica para depois.'))),
      h('b', {}, t('2. Ligue o app a este computador')),
      h('small', {}, t('Ligue a página do celular (Automático). No app, toque em "Escanear o QR do computador" e aponte a câmera para o QR dela. Se tiver senha, o app pede uma vez.')),
      h('b', {}, t('3. Escolha os bancos no app')),
      h('small', {}, t('No app, toque em "Permitir ler as notificações" e depois em "Escolher os apps de banco". Só as notificações desses apps, e só as que têm um valor em reais, vêm para cá.'))));

  let map;
  if (fin.state !== 'open') {
    map = h('p', { class: 'hint' }, `🔒 ${t('Desbloqueie o cofre das Finanças para escolher as contas. Com o cofre bloqueado, o celular guarda os lançamentos e manda depois.')}`);
  } else {
    const seen = new Set(log.map((l) => l.bank).filter(Boolean));
    const banks = BANKS.filter((b) => b.id !== 'outro' && (COMMON.includes(b.id) || cfg.map[b.id] || seen.has(b.name)));
    const accounts = fin.fin.accounts.filter((a) => !a.archived);
    const cards = fin.fin.cards.filter((c) => !c.archived);
    const setMap = async (bank, patch) => {
      const d = await loadData();
      const m = { ...d.settings.phoneFin.map, [bank]: { ...(d.settings.phoneFin.map[bank] || {}), ...patch } };
      d.settings.phoneFin = { ...d.settings.phoneFin, map: m };
      await saveData(d);
    };
    const sel = (bank, k, list, value) => h('select', { 'aria-label': `${bank.name}: ${t(k === 'card' ? 'Cartão' : 'Conta')}`, onchange: (e) => setMap(bank.id, { [k]: e.target.value }) },
      h('option', { value: '' }, t('Automático')), ...list.map((x) => h('option', { value: x.id, selected: value === x.id }, x.name)));
    map = h('table', { class: 'connect-map' },
      h('thead', {}, h('tr', {}, h('th', {}, t('Banco')), h('th', {}, t('Pix, transferências e débito')), h('th', {}, t('Compras no cartão de crédito')))),
      h('tbody', {}, ...banks.map((b) => h('tr', {}, h('td', {}, b.name),
        h('td', {}, sel(b, 'account', accounts, cfg.map[b.id]?.account)),
        h('td', {}, cards.length ? sel(b, 'card', cards, cfg.map[b.id]?.card) : h('small', { class: 'muted' }, t('Sem cartões')))))));
  }

  const statusTxt = { lancado: '✅', repetido: '♻️', ignorado: '—', bloqueado: '🔒' };
  const logList = log.length
    ? h('ul', { class: 'connect-log' }, ...log.slice(0, 20).map((l) => h('li', {},
      `${statusTxt[l.status] || ''} ${new Date(l.at).toLocaleTimeString()} · `,
      l.status === 'bloqueado' ? t('Cofre bloqueado: o celular manda de novo depois.')
        : l.status === 'ignorado' ? `${l.bank || ''} ${t('(não era gasto nem recebimento)')}`
          : `${l.kind === 'entrada' ? '+' : '−'}${fmt(l.amount)} · ${l.desc}${l.bank ? ` · ${l.bank}` : ''}${l.status === 'repetido' ? ` (${t('já estava lançado')})` : ''}`)))
    : h('p', { class: 'muted' }, t('Nada chegou do celular desde que o navegador abriu.'));

  // Do computador para o celular e a área de transferência (0.9.7.1)
  const app = settings.phoneApp || {};
  const autoCopy = h('input', { type: 'checkbox', id: 'phoneAutoCopy', checked: !!app.autoCopy, onchange: async (e) => {
    const on = e.target.checked;
    // o pedido de permissão precisa sair direto do clique
    const granted = on ? await chrome.permissions.request({ permissions: ['clipboardWrite'] }).catch(() => false) : true;
    const d = await loadData();
    d.settings.phoneApp = { ...d.settings.phoneApp, autoCopy: on && granted };
    await saveData(d);
    e.target.checked = on && granted;
  } });
  const both = h('div', { class: 'connect-both' },
    h('h3', {}, t('Celular e computador, nos dois sentidos')),
    h('ul', { class: 'connect-feats' },
      h('li', {}, `📱 ${t('Botão direito numa página, num link ou num texto → NeuroTab → Mais → "Enviar … para o celular". Chega no app com uma notificação.')}`),
      h('li', {}, `📋 ${t('O app mostra a área de transferência deste computador: toque para copiar no celular. E o botão "Enviar o que copiei" manda para cá o que você copiou no celular.')}`),
      h('li', {}, `📝 ${t('Nota, ditado por voz e foto direto para o Meu cérebro, pelo app, pelo atalho do painel rápido ou pelo widget da tela inicial. Fotos de comprovantes são reconhecidas nas Finanças.')}`),
      h('li', {}, `📞 ${t('Widget 📱 Celular: as notificações dos apps que você escolher no app, com Responder e Dispensar, e as ligações com Atender e Recusar (a voz fica no celular).')}`),
      h('li', {}, `🔄 ${t('O app avisa quando sai uma versão nova e se atualiza com um toque.')}`)),
    h('label', { class: 'chk' }, autoCopy, ` 📋 ${t('Colar direto: o que eu mandar do celular para a área de transferência entra também na área de transferência deste computador (pede a permissão de escrever nela)')}`));

  // Bluetooth LE com o app (em teste): a Ponte se conecta ao celular quando o Wi-Fi não alcança
  const clipCfg = (await chrome.storage.local.get(CLIP_CFG_KEY))[CLIP_CFG_KEY] || {};
  const bleState = ((await chrome.storage.local.get(SHARE_STATE_KEY))[SHARE_STATE_KEY] || {}).lan?.ble;
  const bleSay = { on: `🟢 ${t('ligado ao celular')} ${bleState?.name || ''}`.trim(), scan: `🔎 ${t('procurando o celular…')}`, off: `⚪ ${bleState?.name || t('desligado')}` };
  const ble = h('input', { type: 'checkbox', id: 'phoneBle', checked: !!clipCfg.share?.lan?.ble, onchange: async (e) => {
    const c = (await chrome.storage.local.get(CLIP_CFG_KEY))[CLIP_CFG_KEY] || {};
    c.share = { ...c.share, lan: { ...c.share?.lan, ble: e.target.checked } };
    await chrome.storage.local.set({ [CLIP_CFG_KEY]: c }); // a Ponte reabre com o Bluetooth
  } });
  const bleBox = h('div', { class: 'connect-ble' },
    h('label', { class: 'chk' }, ble, ` 📶 ${t('Bluetooth com o app (em teste): quando o celular não alcança o computador pelo Wi-Fi, as mensagens, as notificações e os comandos vão pelo Bluetooth. Fotos e arquivos esperam o Wi-Fi. Por enquanto, no Windows e no Linux.')}`),
    clipCfg.share?.lan?.ble ? h('small', { class: 'muted', id: 'phoneBleState' }, bleState ? bleSay[bleState.status] || bleState.status : t('Abrindo a Ponte…')) : null,
    clipCfg.share?.lan?.ble ? h('small', { class: 'muted' }, ` · ${t('No app, ligue Bluetooth (em teste) no cartão Computador.')}`) : null);

  box.replaceChildren(download, both, bleBox,
    h('h3', {}, t('Para onde vai cada banco')),
    h('p', { class: 'hint' }, t('Em "Automático", a NeuroTab procura uma conta ou um cartão com o nome do banco (ou o final do cartão) e, se não achar, usa a primeira conta.')),
    map,
    h('h3', {}, t('Chegou do celular')), logList);
}

export function setupConnect() {
  addEventListener('nt-page', (e) => { if (e.detail === 'celular-app') paint(); });
  chrome.storage.onChanged.addListener((c, area) => { if ((area === 'session' && c[CONNECT_LOG]) || (area === 'local' && c.nt_finance)) paint(); });
  paint();
}
