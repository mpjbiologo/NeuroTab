// Avisos no ícone da NeuroTab Ponte na bandeja do Windows (0.9.7.10). Opcional e desligado por padrão.
// A extensão manda só título, texto curto e (às vezes) um link; a Ponte mostra o balão perto do relógio.
// Nada sai do computador: a conversa é com a Ponte local (native messaging).
import { NATIVE_HOST } from './clipboard-share.js';

export const TRAY_KINDS = ['weather', 'updates', 'reminders', 'finance', 'prices', 'parcels', 'summary'];
export const TRAY_NOTIFY_DEFAULT = { on: false, weather: true, updates: true, reminders: true, finance: true, prices: false, parcels: true, summary: true };

export function sanitizeTrayNotify(x) {
  const o = x && typeof x === 'object' ? x : {};
  const out = { on: o.on === true };
  for (const k of TRAY_KINDS) out[k] = typeof o[k] === 'boolean' ? o[k] : TRAY_NOTIFY_DEFAULT[k];
  return out;
}

/** Monta o aviso que vai à Ponte (ou null se a pessoa não quer este tipo). */
export function trayNote(cfg, kind, { title = '', text = '', url = '' } = {}) {
  const c = sanitizeTrayNotify(cfg);
  if (!c.on || !TRAY_KINDS.includes(kind) || !c[kind]) return null;
  const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  const note = { type: 'notify', kind, title: clip(title, 60), text: clip(text, 200) };
  if (!note.title && !note.text) return null;
  if (/^https:\/\//i.test(url) && url.length <= 2000) note.url = url;
  return note;
}

/** Manda o aviso à bandeja. Nunca lança: sem Ponte, sem permissão ou bandeja fechada = não mostra. */
export async function sendTrayNote(cfg, kind, content) {
  const note = trayNote(cfg, kind, content);
  if (!note || !globalThis.chrome?.runtime?.sendNativeMessage) return { shown: false, reason: 'off' };
  try {
    const has = await chrome.permissions.contains({ permissions: ['nativeMessaging'] }).catch(() => false);
    if (!has) return { shown: false, reason: 'permission' };
    const { kind: k, title, text, url } = note;
    const r = await chrome.runtime.sendNativeMessage(NATIVE_HOST, { type: 'notify', payload: { kind: k, title, text, url } });
    return r?.type === 'notify' ? (r.payload || { shown: false }) : { shown: false, reason: r?.message || 'old' };
  } catch (e) {
    return { shown: false, reason: String(e?.message || e) };
  }
}
