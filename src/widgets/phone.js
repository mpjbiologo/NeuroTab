// Widget: 📱 Celular (0.9.7.2, #93) — notificações e ligações do Android, pelo app NeuroTab Connect.
// Responder (quando o app deixa), dispensar no celular, copiar, mandar ao Meu cérebro; ligação com Atender e Recusar.
// A voz da ligação fica no celular. O conteúdo fica só na sessão do navegador (some ao fechar).
import { h } from '../lib/ui.js';
import { t } from '../lib/i18n.js';
import { relTime } from '../lib/brain.js';
import { PHONE_NOTIF_KEY, emptyPhone, phoneOnline } from '../lib/phone-notifs.js';
import { loadData, saveData } from '../lib/store.js';

const cmd = (action, extra = {}) => chrome.runtime.sendMessage({ type: 'phone:cmd', action, ...extra }).catch((e) => ({ ok: false, error: e.message }));

export default {
  id: 'phone',
  title: 'Celular',
  icon: '📱',
  description: 'As notificações do seu Android (dos apps que você escolher) e as ligações, com Responder, Dispensar, Atender e Recusar. Pelo app NeuroTab Connect, só na rede local.',
  defaultW: 5,
  mount(el, ctx) {
    let state = emptyPhone();
    let open = ''; // notificação com a resposta aberta
    let draft = ''; // o que está sendo digitado (o widget se redesenha quando chega notificação)
    let lastResult = -1; // -1 = ainda não carregou (o resultado antigo não vira aviso)
    el.classList.add('pn-w');
    const callBox = h('div', { class: 'pn-call', hidden: true, role: 'alert' });
    const list = h('ul', { class: 'pn-list', 'aria-label': t('Notificações do celular') });
    const foot = h('small', { class: 'muted pn-foot' });
    ctx.actions.append(
      h('button', { title: 'Buscar de novo no celular', onclick: () => sync(true) }, '↻'),
      h('button', { title: 'Configurar', onclick: () => settings() }, '⚙️'),
    );
    el.append(callBox, list, foot);

    async function sync(say) {
      const r = await cmd('sync');
      if (say) ctx.toast(r?.ok ? 'Pedido ao celular ✓' : r?.error || 'Sem a Ponte');
    }

    async function run(action, extra, okMsg) {
      const r = await cmd(action, extra);
      if (!r?.ok) ctx.toast(r?.error || 'Não deu para falar com o celular');
      else if (okMsg) ctx.toast(okMsg);
      return r?.ok;
    }

    function renderCall() {
      const c = state.call;
      callBox.hidden = !c;
      if (!c) return callBox.replaceChildren();
      const ringing = c.state === 'ringing';
      callBox.className = 'pn-call' + (ringing ? ' ring' : '');
      callBox.replaceChildren(
        h('span', { class: 'pn-call-ico', 'aria-hidden': 'true' }, '📞'),
        h('span', { class: 'pn-call-txt' },
          h('b', {}, c.name),
          h('small', { class: 'muted' }, ringing ? t('ligando · a voz fica no celular') : t('em ligação no celular'))),
        ringing && c.canAnswer ? h('button', { class: 'btn primary pn-answer', type: 'button', onclick: () => run('answer', {}, 'Atendendo no celular…') }, t('Atender')) : null,
        ringing ? h('button', { class: 'btn danger pn-decline', type: 'button', onclick: () => run('decline', {}, 'Recusada') }, t('Recusar'))
          : h('button', { class: 'btn danger pn-hangup', type: 'button', onclick: () => run('hangup', {}, 'Encerrando…') }, t('Encerrar')));
    }

    function item(n) {
      const replying = open === n.key;
      const input = h('input', { class: 'pn-input', type: 'text', placeholder: t('Responder…'), 'aria-label': t('Resposta'), maxlength: 2000, value: replying ? draft : '', oninput: (e) => { draft = e.target.value; } });
      const send = async () => {
        const text = input.value.trim();
        if (!text) return;
        input.disabled = true;
        if (await run('reply', { key: n.key, text }, 'Resposta enviada pelo celular ✓')) { open = ''; draft = ''; render(); } else input.disabled = false;
      };
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } if (e.key === 'Escape') { open = ''; render(); } });
      const li = h('li', { class: 'pn-item', 'data-key': n.key },
        n.icon ? h('img', { class: 'pn-ico', src: n.icon, alt: '', width: 28, height: 28 }) : h('span', { class: 'pn-ico pn-ico-empty', 'aria-hidden': 'true' }, '📱'),
        h('div', { class: 'pn-txt' },
          h('div', { class: 'pn-top' }, h('small', { class: 'pn-app muted' }, n.app + (n.convo && n.convo !== n.title ? ` · ${n.convo}` : '')), h('small', { class: 'muted' }, relTime(n.at))),
          n.title ? h('b', { class: 'pn-title' }, n.title) : null,
          n.text ? h('span', { class: 'pn-text' }, n.text) : null,
          replying ? h('div', { class: 'pn-reply' }, input, h('button', { class: 'btn primary', type: 'button', onclick: send }, t('Enviar'))) : null),
        h('div', { class: 'pn-acts' },
          n.canReply ? h('button', { class: 'chip pn-r', type: 'button', title: t('Responder'), onclick: () => { open = replying ? '' : n.key; draft = ''; render(); } }, '↩️') : null,
          h('button', { class: 'chip', type: 'button', title: t('Copiar'), onclick: async () => {
            await navigator.clipboard.writeText([n.title, n.text].filter(Boolean).join('\n')).catch(() => {});
            ctx.toast('Copiado');
          } }, '📋'),
          h('button', { class: 'chip', type: 'button', title: t('Guardar no Meu cérebro'), onclick: async () => {
            await ctx.capture({ type: 'note', text: `${n.app} · ${n.title}\n${n.text}`.trim(), source: 'phone' });
            ctx.toast('Guardado no cérebro 🧠');
          } }, '🧠'),
          h('button', { class: 'chip pn-x', type: 'button', title: t('Dispensar no celular'), onclick: async () => {
            if (await run('dismiss', { key: n.key })) { state.list = state.list.filter((x) => x.key !== n.key); render(); }
          } }, '✕')));
      if (replying) queueMicrotask(() => { input.focus(); input.setSelectionRange(input.value.length, input.value.length); });
      return li;
    }

    function render() {
      renderCall();
      const online = phoneOnline(state);
      if (!state.device) {
        list.replaceChildren(h('li', { class: 'pn-empty' },
          h('p', {}, t('Veja aqui as notificações do seu Android e atenda ligações pelo computador.')),
          h('p', { class: 'muted' }, t('No celular, abra o app NeuroTab Connect → Notificações no computador, e escolha os apps. Precisa da página do celular ligada (Configurações → Celular) e do mesmo Wi-Fi.')),
          h('a', { class: 'btn', href: chrome.runtime.getURL('src/options.html#celular-app'), target: '_blank' }, t('📲 Como instalar o app'))));
        foot.textContent = '';
        return;
      }
      list.replaceChildren(...state.list.map(item));
      if (!state.list.length) list.append(h('li', { class: 'pn-empty muted' }, t('Nenhuma notificação no celular 🎉')));
      foot.textContent = `${online ? '🟢' : '⚪'} ${state.device.name}${online ? '' : ` · ${t('visto')} ${relTime(state.device.seen)}`}`;
      if (state.result && state.result.at > lastResult) {
        lastResult = state.result.at;
        if (!state.result.ok) ctx.toast(state.result.error || 'O celular não conseguiu');
      }
    }

    async function settings() {
      const d = await loadData();
      const desk = h('input', { type: 'checkbox', checked: d.settings.phoneApp?.desk !== false });
      const dlg = h('dialog', { class: 'dlg' }, h('form', { method: 'dialog' },
        h('h2', {}, '📱 ', t('Celular')),
        h('label', { class: 'clip-opt' }, desk, h('span', {}, t('Avisar neste computador quando chegar uma notificação do celular'))),
        h('p', { class: 'muted' }, t('As ligações sempre avisam, com Atender e Recusar. Quais apps aparecem você escolhe no próprio celular: NeuroTab Connect → Notificações no computador.')),
        h('p', { class: 'muted' }, t('O conteúdo das notificações fica só na sessão deste navegador e some ao fechá-lo. Códigos e senhas não saem do celular.')),
        h('div', { class: 'actions' },
          h('button', { class: 'btn', value: 'cancel' }, t('Cancelar')),
          h('button', { class: 'btn primary', value: 'ok', onclick: async (e) => {
            e.preventDefault();
            const cur = await loadData();
            cur.settings.phoneApp = { ...cur.settings.phoneApp, desk: desk.checked };
            await saveData(cur);
            dlg.close();
            ctx.toast('Salvo');
          } }, t('Salvar')))));
      document.body.append(dlg);
      dlg.addEventListener('close', () => dlg.remove());
      dlg.showModal();
    }

    async function reload() {
      state = (await chrome.storage.session.get(PHONE_NOTIF_KEY))[PHONE_NOTIF_KEY] || emptyPhone();
      if (lastResult < 0) lastResult = state.result?.at || 0;
      render();
    }
    const onStore = (ch, area) => { if (area === 'session' && ch[PHONE_NOTIF_KEY]) reload(); };
    chrome.storage.onChanged.addListener(onStore);
    ctx.onCleanup(() => chrome.storage.onChanged.removeListener(onStore));
    ctx.every(60_000, render);
    reload();
    return {};
  },
};
