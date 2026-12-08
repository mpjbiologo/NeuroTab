// NeuroTab — notificações do navegador com adaptador para o Firefox (0.9.7.13, #13).
//
// O Firefox recusa a notificação inteira (erro "Unexpected property" / "unsupported by Firefox") quando ela traz
// opções que ele não tem: botões, "ficar na tela até fechar" (requireInteraction) e "sem som" (silent).
// Lá essas opções saem e o clique na notificação faz a ação principal (os ouvintes de onClicked já tratam cada
// tipo); a mensagem ganha a dica do que o clique faz. No Chrome e no Edge nada muda.
import { t } from './i18n.js';

const FF_UNSUPPORTED = ['buttons', 'requireInteraction', 'silent'];

/** É o Firefox? (moz-extension:// é só dele). */
export function isFirefoxExt() {
  try { return /^moz-extension:/.test(globalThis.chrome?.runtime?.getURL?.('') || ''); } catch { return false; }
}

/** O que o clique faz, para notificações que no Chrome teriam botões. */
export function clickHint(id) {
  const s = String(id || '');
  if (s.startsWith('clock-') || s === 'timer' || s === 'pomo') return t('Clique para parar o som.');
  if (s === 'update') return t('Clique para ver as novidades.');
  return t('Clique para abrir.');
}

/** Opções aceitas pelo navegador (puro, para testar). */
export function notifOptions(id, opts, firefox = isFirefoxExt()) {
  if (!firefox) return opts;
  const out = { ...opts };
  const hadButtons = Array.isArray(out.buttons) && out.buttons.length > 0;
  for (const k of FF_UNSUPPORTED) delete out[k];
  if (hadButtons) {
    const hint = clickHint(id);
    const msg = String(out.message || '');
    out.message = msg ? `${msg}\n${hint}` : hint;
  }
  return out;
}

/** Cria a notificação (mesma assinatura de chrome.notifications.create com id). */
export function notify(id, opts) {
  return chrome.notifications.create(id, notifOptions(id, opts));
}
