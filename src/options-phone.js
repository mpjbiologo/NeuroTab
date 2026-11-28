// NeuroTab — Configurações → 📱 Celular (0.9.3.3): a página do celular pela rede local.
// Três sub-abas: Automático (ligar, QR e o que o celular vê), Manual (endereço, porta, trocar o código)
// e Senha (opcional, desligada por padrão; nunca guardada nem enviada pela rede).
import { h } from './lib/ui.js';
import { t } from './lib/i18n.js';
import { qrSvg } from './lib/pix.js';
import { clipConfig, setClipConfig } from './lib/clipboard.js';
import { shareConfig, newToken, lanTargets, SHARE_STATE_KEY } from './lib/clipboard-share.js';
import { makePass, PASS_MIN } from './lib/phone-pass.js';
import { MIGRATE_KEY } from './lib/share-migrate.js';
import { ponteDownloads, ponteSafetyNote } from './widgets/clipboard-share-ui.js';

const $ = (s) => document.querySelector(s);
const opt = (title, help, control) => h('div', { class: 'opt' }, h('div', {}, h('b', {}, t(title)), help ? h('small', {}, t(help)) : null), control);
const sw = (checked, onchange) => { const i = h('input', { type: 'checkbox', checked, onchange }); return { input: i, el: h('label', { class: 'sw' }, i, h('span')) }; };
const select = (value, options, onchange) => h('select', { onchange }, ...options.map(([v, l]) => h('option', { value: v, selected: value === v }, t(l))));

export function setupPhone({ toast = () => {} } = {}) {
  const auto = $('#phoneAuto');
  const manual = $('#phoneManual');
  const pass = $('#phonePass');
  if (!auto || !manual || !pass) return;
  let sh;
  let st;
  let mark;
  let pick = 0;

  async function load() {
    sh = shareConfig(await clipConfig());
    const r = await chrome.storage.local.get([SHARE_STATE_KEY, MIGRATE_KEY]);
    st = r[SHARE_STATE_KEY]?.lan || {};
    mark = r[MIGRATE_KEY] || null;
    paint();
  }
  async function save(patch, msg = '') {
    const lan = { ...sh.lan, ...(patch.lan || {}) };
    await setClipConfig({ share: { ...sh, ...patch, lan } });
    await chrome.runtime.sendMessage({ type: 'clipshare:sync' }).catch(() => {});
    if (msg) toast(t(msg));
    await load();
  }

  async function turnOn(on) {
    if (on && !(await chrome.permissions.request({ permissions: ['nativeMessaging'] }).catch(() => false))) {
      toast(t('Sem a permissão de falar com programas do computador, a página do celular não funciona.'));
      return load();
    }
    await save({ enabled: on, lan: { on, token: sh.lan.token || newToken() } }, on ? 'Página do celular ligada 📱' : 'Página do celular desligada');
  }

  // ---------- Automático ----------
  function paintAuto() {
    const on = sh.enabled && sh.lan.on;
    const list = lanTargets(st, sh.lan.token);
    if (pick >= list.length) pick = 0;
    const cur = list[pick];
    const dl = ponteDownloads();
    const status = !on ? t('Desligada: nada sai deste computador.')
      : st.status === 'on' ? `✓ ${t('Ponte ligada')}${st.version ? ` · v${st.version}` : ''}${st.auth ? ` · 🔑 ${t('com senha')}` : ''}`
        : st.error ? `⚠️ ${t(st.error)}` : t('Ligando a Ponte…');
    const notice = mark?.hadInternet && !mark.seen
      ? h('div', { class: 'hint phone-notice' },
        h('b', {}, '🔒 ', t('Agora o celular é só pela rede local.')), ' ',
        t('Nuvem, ntfy e Telegram saíram do compartilhamento: nada mais passa por servidores de terceiros. Os tokens e chaves foram apagados deste computador e os arquivos que a NeuroTab deixou no seu Google Drive são apagados na próxima vez que a conta estiver conectada.'), ' ',
        h('button', { class: 'btn sm', type: 'button', onclick: async () => { await chrome.storage.local.set({ [MIGRATE_KEY]: { ...mark, seen: true } }); load(); } }, t('Entendi')))
      : null;
    const onSw = sw(on, (e) => turnOn(e.target.checked));
    const qr = on && st.status === 'on' && cur
      ? h('div', { class: 'phone-qr' },
        h('div', { class: 'phone-qr-img', html: qrSvg(cur.url, { size: 240, margin: 2 }) }),
        h('div', { class: 'phone-qr-side' },
          h('b', {}, t('Aponte a câmera do celular')),
          h('small', {}, t('Ele precisa estar no mesmo Wi-Fi deste computador. Salve a página na tela inicial para abrir como um app.')),
          h('code', { class: 'phone-link' }, cur.url.replace(/#.*/, '')),
          h('button', { class: 'btn sm', type: 'button', onclick: async (e) => { try { await navigator.clipboard.writeText(cur.url); e.target.textContent = `✓ ${t('Copiado')}`; } catch { /* sem permissão */ } } }, `📋 ${t('Copiar link')}`),
          cur.publicNet ? h('small', { class: 'warn' }, `⚠️ ${t('O Windows marcou esta rede como Pública e o firewall bloqueia o celular. Mude o Wi-Fi para Rede privada (Configurações → Rede e Internet → Wi-Fi → Propriedades).')}`)
            : cur.virtual ? h('small', { class: 'warn' }, `⚠️ ${t('Este endereço é de uma VPN ou de um adaptador virtual: o celular provavelmente não alcança. Prefira o do Wi-Fi ou da Ethernet.')}`) : null,
          list.length > 1 ? h('details', {}, h('summary', {}, t('Não abriu? Escolha outro endereço')),
            ...list.map((a, i) => h('button', { class: 'btn sm' + (i === pick ? ' sel' : ''), type: 'button', onclick: () => { pick = i; paint(); } },
              `${a.iface || a.ip}${a.iface ? ` · ${a.ip}` : ''}${a.best ? ` — ${t('recomendado')}` : ''}`))) : null,
          h('details', {}, h('summary', {}, t('Ainda não abre? Confira')),
            h('ul', { class: 'phone-tips' },
              h('li', {}, t('Celular e computador no mesmo Wi-Fi (não na rede de convidados) e com os dados móveis desligados no teste.')),
              h('li', {}, t('Windows: abra de novo o programa da Ponte e responda Sim para liberar no firewall; o Wi-Fi precisa estar como Rede privada.')),
              h('li', {}, t('VPN no computador (Cloudflare WARP, empresa…): permita o acesso à rede local ou desligue enquanto usa.')),
              h('li', {}, t('Alguns roteadores isolam os aparelhos (isolamento de AP / clientes): desligue essa opção no roteador.'))))))
      : null;
    const ponte = h('details', { class: 'phone-ponte', open: on && /instalada/.test(st.error || '') },
      h('summary', {}, `⬇️ ${t('Instalar a NeuroTab Ponte')}`),
      h('p', {}, t('Um programinha neste computador abre a página para o celular. Sem internet, sem conta e sem servidor de terceiros.')),
      h('div', { class: 'row' },
        h('a', { class: 'btn', href: dl.url(dl.mine), rel: 'noopener' }, `⬇️ ${t('Baixar para')} ${dl.all[dl.mine].label}`),
        ...Object.keys(dl.all).filter((k) => k !== dl.mine).map((k) => h('a', { class: 'btn sm', href: dl.url(k), rel: 'noopener' }, dl.all[k].label))),
      ponteSafetyNote(),
      h('p', {}, h('b', {}, 'Windows: '), t('abra o arquivo baixado. Se aparecer "O Windows protegeu o computador", clique em "Mais informações" → "Executar assim mesmo". No fim, responda Sim para liberar a Ponte no firewall (redes privadas): sem isso o celular não abre a página.')),
      h('p', {}, h('b', {}, 'macOS: '), h('code', {}, 'chmod +x ~/Downloads/neurotab-ponte-macos-* && xattr -d com.apple.quarantine ~/Downloads/neurotab-ponte-macos-*; ~/Downloads/neurotab-ponte-macos-*')),
      h('p', {}, h('b', {}, 'Linux: '), h('code', {}, 'chmod +x neurotab-ponte-linux-* && ./neurotab-ponte-linux-*')));
    auto.replaceChildren(...[
      notice,
      opt('Ligar a página do celular', 'O celular no mesmo Wi-Fi abre, pelo QR code, uma página servida por este computador. Nada passa por servidores de terceiros.', onSw.el),
      h('p', { class: 'hint', role: 'status' }, status),
      qr,
      ponte,
      opt('Nome deste computador', 'Aparece no celular.', h('input', { type: 'text', value: sh.name, maxlength: 40, placeholder: t('Ex.: Notebook do trabalho'), onchange: (e) => save({ name: e.target.value.trim() }) })),
      opt('O celular vê a área de transferência', 'Os 30 itens mais recentes. O que parece senha, código ou cartão nunca é guardado.', sw(sh.lan.mirror !== false, (e) => save({ lan: { mirror: e.target.checked } })).el),
      opt('O celular vê as mídias', 'As 20 mais recentes da Biblioteca de mídias, mais as que você manda com 📤. O vídeo toca sem baixar tudo.', sw(sh.lan.media !== false, (e) => save({ lan: { media: e.target.checked } })).el),
      opt('O que mais enviar', 'Além do que o celular já vê.', select(sh.what, [['manual', 'Só o que eu mandar (botão 📤)'], ['pinned', 'Os fixados (★)'], ['all', 'Tudo o que for copiado']], (e) => save({ what: e.target.value }))),
      opt('Imagens', '', select(sh.images, [['no', 'Não'], ['small', 'Só as pequenas (até 300 KB)'], ['all', 'Todas']], (e) => save({ images: e.target.value }))),
      opt('Sentido', 'O que o celular manda vai para a área de transferência; fotos e vídeos, para Downloads/NeuroTab/Do celular.', select(sh.direction, [['both', 'Enviar e receber'], ['send', 'Só enviar'], ['receive', 'Só receber']], (e) => save({ direction: e.target.value }))),
    ].filter(Boolean));
  }

  // ---------- Manual ----------
  function paintManual() {
    const addrs = (st.addrs || []).filter((a) => a?.ip);
    const isManual = sh.lan.mode === 'manual';
    const ipSel = h('select', { disabled: !isManual },
      ...addrs.map((a) => h('option', { value: a.ip, selected: a.ip === sh.lan.bind }, `${a.ip}${a.iface ? ` · ${a.iface}` : ''}${a.virtual ? ` — ${t('VPN ou adaptador virtual')}` : ''}`)),
      h('option', { value: '', selected: isManual && sh.lan.bind && !addrs.some((a) => a.ip === sh.lan.bind) }, t('Outro (digite abaixo)')));
    const ipTxt = h('input', { type: 'text', inputmode: 'decimal', placeholder: '192.168.0.10', disabled: !isManual, value: addrs.some((a) => a.ip === sh.lan.bind) ? '' : sh.lan.bind });
    const port = h('input', { type: 'number', min: 1024, max: 65535, value: sh.lan.port, style: 'width:110px' });
    manual.replaceChildren(...[
      opt('Escolher o endereço', 'Automático: a Ponte escolhe o melhor endereço do Wi-Fi ou da Ethernet e ignora VPN e placas virtuais. Manual: a página só atende no endereço escolhido.',
        select(sh.lan.mode, [['auto', 'Automático'], ['manual', 'Manual']], (e) => save({ lan: { mode: e.target.value, bind: e.target.value === 'manual' ? sh.lan.bind || addrs[0]?.ip || '' : sh.lan.bind } }))),
      opt('Endereço deste computador', addrs.length ? '' : 'Ligue a página do celular para a Ponte mostrar os endereços deste computador.', h('div', { class: 'row' }, ipSel, ipTxt)),
      opt('Porta', 'Padrão: 41414. Mude se outro programa já usa essa porta.', port),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: async () => {
        const ip = (ipTxt.value.trim() || ipSel.value).trim();
        if (isManual && !/^(\d{1,3}\.){3}\d{1,3}$|^[0-9a-f:]+$/i.test(ip)) return toast(t('Endereço inválido.'));
        await save({ lan: { port: Math.min(65535, Math.max(1024, +port.value || 41414)), bind: isManual ? ip : sh.lan.bind } }, 'Salvo. A Ponte reabre com o endereço novo.');
      } }, t('Salvar'))),
      opt('Trocar o código de acesso', 'O código vai no QR. Trocar desconecta na hora todos os celulares que já leram o QR antigo; leia o QR novo nos que devem continuar.',
        h('button', { class: 'btn', type: 'button', onclick: async () => {
          if (!confirm(t('Trocar o código? Todos os celulares que já leram o QR perdem o acesso.'))) return;
          await save({ lan: { token: newToken() } }, 'Código trocado: leia o QR novo no celular.');
        } }, `🔄 ${t('Trocar o código')}`)),
    ].filter(Boolean));
  }

  // ---------- Senha ----------
  function paintPass() {
    const on = sh.lan.pass.on;
    const p1 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: t('Senha nova'), minlength: PASS_MIN });
    const p2 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: t('Repita a senha') });
    pass.replaceChildren(...[
      h('p', { class: 'hint' }, on ? `🔑 ${t('Senha ligada: o celular pede a senha uma vez (e pode lembrar).')}` : t('Sem senha: basta ler o QR code, que já leva um código longo e secreto.')),
      h('p', {}, t('A senha protege quando alguém fotografa o QR ou recebe o link. Ela nunca é guardada nem passa pela rede: este computador guarda só uma chave tirada dela, e o celular prova que sabe a senha sem enviá-la. Depois de 5 tentativas erradas, o celular espera 5 minutos.')),
      opt(on ? 'Trocar a senha' : 'Ligar a senha', `${t('Pelo menos')} ${PASS_MIN} ${t('caracteres. Os celulares vão precisar digitar a senha nova.')}`, h('div', { class: 'row' }, p1, p2,
        h('button', { class: 'btn primary', type: 'button', onclick: async () => {
          if (p1.value !== p2.value) return toast(t('As senhas não são iguais.'));
          try {
            const pv = await makePass(p1.value);
            p1.value = ''; p2.value = '';
            await save({ lan: { pass: pv } }, on ? 'Senha trocada 🔑' : 'Senha ligada 🔑');
          } catch (e) { toast(t(e.message)); }
        } }, on ? t('Trocar') : t('Ligar')))),
      on ? opt('Tirar a senha', 'Volta a bastar o QR code.', h('button', { class: 'btn danger', type: 'button', onclick: async () => {
        await save({ lan: { pass: { on: false, salt: '', key: '' } } }, 'Senha removida');
      } }, t('Tirar a senha'))) : null,
      on && st.status !== 'on' && /senha/.test(st.error || '') ? h('p', { class: 'warn' }, `⚠️ ${t(st.error)}`) : null,
    ].filter(Boolean));
  }

  // não repinta a parte em que a pessoa está digitando (a senha sumiria no meio)
  const busy = (el) => el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && /^(text|password|number)$/.test(document.activeElement.type);
  function paint() { if (!busy(auto)) paintAuto(); if (!busy(manual)) paintManual(); if (!busy(pass)) paintPass(); }
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && (ch[SHARE_STATE_KEY] || ch.nt_clipboard_cfg || ch[MIGRATE_KEY])) load(); });
  load();
}
