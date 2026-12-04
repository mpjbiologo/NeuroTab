// NeuroTab — a área de transferência no celular, pela rede local (0.7.7.2; só rede local desde a 0.9.3.3).
//
// O celular abre, pelo QR code, uma página servida pela NeuroTab Ponte (programinha neste computador) no mesmo
// Wi-Fi. Nada passa por servidores de terceiros. Proteção: o código de acesso do QR e, se a pessoa quiser,
// uma senha (que nunca viaja pela rede: veja ponte/auth.go e lib/phone-pass.js).
//
// Regras: o que mandar (só o que eu mandar / os fixados / tudo), imagens (não / pequenas / todas),
// sentido (enviar e receber / só enviar / só receber) e o nome deste aparelho.

export const SHARE_DEFAULT = {
  enabled: false,
  what: 'manual', // 'manual' | 'pinned' | 'all'
  images: 'small', // 'no' | 'small' | 'all'
  direction: 'both', // 'both' | 'send' | 'receive'
  name: '',
  // mirror: o celular vê a área de transferência (0.9.2.4); media: e as mídias recentes (0.9.3.2)
  // mode 'auto' escolhe sozinho o endereço; 'manual' usa `bind` (um endereço deste computador) e a porta
  // pass: senha opcional (0.9.3.3) — só o sal e a chave derivada (PBKDF2), nunca a senha
  lan: { on: false, port: 41414, token: '', mirror: true, media: true, mode: 'auto', bind: '', ble: false, pass: { on: false, salt: '', key: '' } }, // ble: Bluetooth LE com o app (em teste)
};
export const SMALL_IMAGE = 300 * 1024; // bytes
export const TRANSPORTS = ['lan'];
export const SHARE_STATE_KEY = 'nt_clipshare_state'; // estado da Ponte (só neste aparelho)
export const NATIVE_HOST = 'com.neurotab.ponte';

/** Configuração completa (com os padrões). Caminhos antigos (nuvem, ntfy, Telegram) são ignorados. */
export function shareConfig(cfg) {
  const s = cfg?.share || {};
  const lan = { ...SHARE_DEFAULT.lan, ...(s.lan || {}) };
  lan.pass = { ...SHARE_DEFAULT.lan.pass, ...(s.lan?.pass || {}) };
  if (!lan.pass.salt || !lan.pass.key) lan.pass.on = false;
  if (lan.mode !== 'manual') lan.mode = 'auto';
  const out = { enabled: !!s.enabled, what: s.what || 'manual', images: s.images || 'small', direction: s.direction || 'both', name: s.name || '', lan };
  if (Array.isArray(s.targets)) out.targets = s.targets;
  return out;
}
export const anyTransport = (share) => !!share.lan?.on;

/** Este item deve sair agora? (nunca devolve o que veio de outro aparelho) */
export function shouldShare(item, share) {
  if (!share.enabled || share.direction === 'receive' || !anyTransport(share)) return false;
  if (!item || item.origin === 'remote' || item.sharedAt) return false;
  if (item.kind === 'image') {
    if (share.images === 'no') return false;
    if (share.images === 'small' && (item.image?.size || 0) > SMALL_IMAGE) return false;
  }
  if (item.shareRequested) return true;
  if (share.what === 'all') return true;
  if (share.what === 'pinned') return !!item.pinned;
  return false;
}

/**
 * Rede local (0.9.2.4): o celular vê a área de transferência deste computador, não só o que foi
 * marcado para compartilhar. Devolve os itens mais recentes (do mais antigo para o mais novo),
 * sem os que vieram de outros aparelhos e respeitando a regra de imagens e o "só receber".
 */
export const LAN_MIRROR = 30;
export function lanMirrorItems(clips, share, limit = LAN_MIRROR) {
  if (!share.enabled || !share.lan.on || share.lan.mirror === false || share.direction === 'receive') return [];
  const ok = (it) => {
    if (!it || it.origin === 'remote') return false;
    if (it.kind === 'image') {
      if (!it.image?.data || share.images === 'no') return false;
      if (share.images === 'small' && (it.image.size || 0) > SMALL_IMAGE) return false;
      return true;
    }
    return typeof it.text === 'string' && it.text.trim() !== '';
  };
  return [...clips].filter(ok).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, limit).reverse();
}
export const canReceive = (share) => share.enabled && share.direction !== 'send' && anyTransport(share);

/** Item → formato que viaja entre aparelhos. */
export function toPayload(item, me) {
  return {
    v: 1, id: item.id, at: item.updatedAt || Date.now(), from: { id: me.id, name: me.name || 'Computador' },
    kind: item.kind, text: item.kind === 'image' ? '' : item.text,
    image: item.kind === 'image' ? { data: item.image.data, w: item.image.w, h: item.image.h, type: item.image.type } : null,
  };
}
/** Valida um payload recebido (nunca confia no formato). */
export function cleanPayload(p) {
  if (!p || typeof p !== 'object') return null;
  const text = typeof p.text === 'string' ? p.text.slice(0, 100_000) : '';
  const img = p.image && typeof p.image.data === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,/.test(p.image.data) && p.image.data.length < 8_000_000
    ? { data: p.image.data, w: +p.image.w || 0, h: +p.image.h || 0, type: String(p.image.type || 'image/webp'), size: Math.round(p.image.data.length * 0.75), sig: 'r-' + String(p.id || p.image.data.length) }
    : null;
  if (!text.trim() && !img) return null;
  return { id: String(p.id || crypto.randomUUID()).slice(0, 80), at: +p.at || Date.now(), from: { id: String(p.from?.id || '').slice(0, 80), name: String(p.from?.name || '').slice(0, 60) }, text, image: img };
}

const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const newToken = () => b64url(crypto.getRandomValues(new Uint8Array(24)));

/** Assinatura do que exige reabrir a Ponte (código, porta, endereço, senha). */
export const ponteSig = (share) => JSON.stringify([share.lan.token, share.lan.port, share.lan.mode === 'manual' ? share.lan.bind : '', share.lan.pass.on ? share.lan.pass.key : '', !!share.lan.ble]);

// ---------- Registro de alvos extras (para quem quiser acrescentar caminhos sem mexer no widget) ----------
const targets = new Map();
export function registerShareTarget(t) {
  if (!t?.id || typeof t.send !== 'function') throw new Error('alvo inválido');
  targets.set(t.id, t);
  return () => targets.delete(t.id);
}
export const shareTargets = () => [...targets.values()];

/** Envia um item para os alvos extras ligados. Nunca envia o que veio de outro aparelho de volta. */
export async function shareItem(item, cfg) {
  if (!cfg?.share?.enabled || item.origin === 'remote') return [];
  const on = new Set(cfg.share.targets || []);
  const out = [];
  for (const t of shareTargets()) if (on.has(t.id)) out.push(await t.send(item).then(() => t.id, () => null));
  return out.filter(Boolean);
}

/**
 * Endereços da Ponte para o celular (0.9.2.2), o melhor primeiro. A Ponte nova manda `addrs` já
 * ordenados (Wi-Fi/Ethernet antes de VPN e adaptadores virtuais); a antiga só `urls`, então
 * ordenamos pelo IP: 192.168.x, depois 10.x, por último 172.16–31 (Docker, WSL, Cloudflare WARP…).
 * Devolve [{ url, ip, iface, virtual, publicNet, best }] com o token no `#`.
 */
export function lanTargets(st = {}, token = '') {
  const withTok = (u) => `${String(u).replace(/\/+$/, '')}/#t=${encodeURIComponent(token)}`;
  const ipOf = (u) => { try { return new URL(u).hostname; } catch { return ''; } };
  let list = Array.isArray(st.addrs) && st.addrs.length
    ? st.addrs.filter((a) => a && a.url).map((a) => ({ url: a.url, ip: a.ip || ipOf(a.url), iface: a.iface || '', virtual: !!a.virtual, publicNet: !!a.publicNet }))
    : (st.urls || []).map((u) => ({ url: u, ip: ipOf(u), iface: '', virtual: /^172\.(1[6-9]|2\d|3[01])\./.test(ipOf(u)), publicNet: false }));
  if (!(Array.isArray(st.addrs) && st.addrs.length)) {
    const rank = (ip) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : 2);
    list = list.map((x, i) => ({ x, i })).sort((a, b) => rank(a.x.ip) - rank(b.x.ip) || a.i - b.i).map((o) => o.x);
  }
  return list.map((a, i) => ({ ...a, url: withTok(a.url), best: i === 0 }));
}
