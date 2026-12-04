// NeuroTab — notificações e ligações do celular na NeuroTab (0.9.7.2, #93), pelo app NeuroTab Connect e a Ponte.
// O celular conta o que chegou (só dos apps que a pessoa escolheu no app; códigos e senhas nunca saem de lá) e a
// NeuroTab mostra no widget 📱 Celular, de onde dá para responder, dispensar, atender e recusar ligações.
// O conteúdo fica só na sessão do navegador (chrome.storage.session): some ao fechar o navegador.
// Puro (sem chrome.*), para os testes.

export const PHONE_NOTIF_KEY = 'nt_phone_notifs';
export const MAX_NOTIFS = 60;
const ACTIONS = new Set(['reply', 'dismiss', 'answer', 'decline', 'hangup', 'sync']);

const str = (v, n) => String(v ?? '').slice(0, n);
const icon = (v) => (typeof v === 'string' && /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < 40_000 ? v : '');

export function emptyPhone() {
  return { list: [], call: null, device: null, result: null, at: 0 };
}

export function cleanNotif(n, device) {
  if (!n || !n.key) return null;
  const text = str(n.text, 2000).trim();
  const title = str(n.title, 200).trim();
  if (!text && !title) return null;
  return {
    key: str(n.key, 400), pkg: str(n.pkg, 120), app: str(n.app, 60) || str(n.pkg, 60), icon: icon(n.icon),
    title, text, convo: str(n.convo, 120), at: Number(n.at) || Date.now(), canReply: n.canReply === true,
    device: str(device?.id, 80),
  };
}

/** Uma mensagem do celular (pela Ponte) muda o estado. Devolve { state, effect } — o efeito diz o que avisar. */
export function applyPhone(state0, msg, now = Date.now()) {
  const state = { ...emptyPhone(), ...(state0 || {}) };
  state.list = Array.isArray(state.list) ? [...state.list] : [];
  let effect = null;
  if (!msg || typeof msg !== 'object') return { state, effect };
  const device = msg.from && typeof msg.from === 'object' ? { id: str(msg.from.id, 80), name: str(msg.from.name, 60) || 'Celular' } : state.device;
  if (device) state.device = { ...device, seen: now };
  switch (msg.kind) {
    case 'notif': {
      const n = cleanNotif(msg, device);
      if (!n) break;
      const old = state.list.find((x) => x.key === n.key);
      state.list = [n, ...state.list.filter((x) => x.key !== n.key)].slice(0, MAX_NOTIFS);
      // só avisa no computador quando é novidade (o app de mensagens atualiza a mesma notificação o tempo todo)
      if (!old || old.text !== n.text || old.title !== n.title) effect = { type: 'notif', notif: n };
      break;
    }
    case 'removed':
      state.list = state.list.filter((x) => x.key !== str(msg.key, 400));
      effect = { type: 'removed', key: str(msg.key, 400) };
      break;
    case 'state': // o celular manda tudo o que está aberto (ao ligar e quando a NeuroTab pede)
      state.list = (Array.isArray(msg.notifs) ? msg.notifs : []).map((n) => cleanNotif(n, device)).filter(Boolean)
        .sort((a, b) => b.at - a.at).slice(0, MAX_NOTIFS);
      if (msg.call === null || (msg.call && msg.call.state !== 'ringing' && msg.call.state !== 'active')) state.call = null;
      break;
    case 'call': {
      const st = ['ringing', 'active', 'ended'].includes(msg.state) ? msg.state : 'ended';
      const prev = state.call;
      if (st === 'ended') state.call = null;
      else state.call = { state: st, name: str(msg.name, 120) || 'Número desconhecido', key: str(msg.key, 400), app: str(msg.app, 60), at: Number(msg.at) || now, canAnswer: msg.canAnswer !== false, device: str(device?.id, 80) };
      if (st === 'ringing' && prev?.state !== 'ringing') effect = { type: 'ring', call: state.call };
      else if (st !== 'ringing' && prev?.state === 'ringing') effect = { type: 'unring' };
      else if (st === 'ended' && prev) effect = { type: 'unring' };
      break;
    }
    case 'result':
      state.result = { cmd: str(msg.cmd, 80), action: str(msg.action, 20), ok: msg.ok === true, error: str(msg.error, 300), at: now };
      effect = msg.ok === true ? null : { type: 'error', error: state.result.error };
      break;
    default:
      break;
  }
  state.at = now;
  return { state, effect };
}

/** Comando para o celular (vai pela Ponte). null = inválido. */
export function phoneCmd(action, { key = '', text = '', to = '' } = {}, now = Date.now()) {
  if (!ACTIONS.has(action)) return null;
  if (action === 'reply' && !String(text).trim()) return null;
  if (['reply', 'dismiss'].includes(action) && !key) return null;
  return { id: `cmd-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`, action, key: str(key, 400), text: str(text, 4000), to: str(to, 80) };
}

/** O celular está "ligado" (contou algo há pouco)? O app manda um sinal a cada poucos minutos. */
export const phoneOnline = (state, now = Date.now()) => !!state?.device?.seen && now - state.device.seen < 12 * 60e3;
