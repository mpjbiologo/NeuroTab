// NeuroTab — 0.9.3.3: o compartilhamento com o celular passa a ser só pela rede local.
// Para quem usava nuvem, ntfy ou Telegram: desliga esses caminhos, apaga do computador os tokens e chaves,
// devolve as permissões de site que eles pediam e apaga os arquivos que a NeuroTab deixou na pasta oculta
// do Google Drive (nt-clipboard.json e as mídias nt-media-*). Avisa uma vez.
import { clipConfig, setClipConfig } from './clipboard.js';
import { shareConfig, SHARE_STATE_KEY } from './clipboard-share.js';
import { INBOX_KEY } from './media-share.js';
import { syncConfig, driveStore } from './sync.js';

export const MIGRATE_KEY = 'nt_share_lan_only'; // { at, hadInternet, drive: 'pending'|'done', seen }
const OLD_FILES = (name) => name === 'nt-clipboard.json' || String(name).startsWith('nt-media-');

const area = () => chrome.storage.local;

/** Origens de site que só os caminhos antigos usavam. */
function oldOrigins(old) {
  const out = ['https://ntfy.sh/*', 'https://api.telegram.org/*'];
  try { if (old?.ntfy?.server) out.push(new URL(old.ntfy.server).origin + '/*'); } catch { /* endereço ruim: ignora */ }
  return [...new Set(out)];
}

/** Roda na atualização e a cada início, até apagar os arquivos do Drive. Nunca quebra o início. */
export async function migrateShareLanOnly({ fetchFn = fetch } = {}) {
  let mark = (await area().get(MIGRATE_KEY))[MIGRATE_KEY];
  if (!mark) {
    const cfg = await clipConfig();
    const old = cfg.share || {};
    const hadInternet = !!(old.cloud?.on || old.ntfy?.on || old.telegram?.on);
    const hadAny = !!(old.cloud || old.ntfy || old.telegram || old.media);
    await setClipConfig({ share: shareConfig(cfg) }); // sem cloud, ntfy, telegram e media
    const st = (await area().get(SHARE_STATE_KEY))[SHARE_STATE_KEY] || {};
    await area().set({ [SHARE_STATE_KEY]: st.lan ? { lan: st.lan } : {} });
    const inbox = (await area().get(INBOX_KEY))[INBOX_KEY];
    if (Array.isArray(inbox)) await area().set({ [INBOX_KEY]: inbox.filter((x) => x.path).map(({ drive, ntfy, enc, ...x }) => x) });
    if (hadAny) {
      try { await chrome.permissions.remove({ origins: oldOrigins(old) }); } catch { /* não tinha */ }
    }
    mark = { at: Date.now(), hadInternet, drive: hadAny ? 'pending' : 'done', seen: !hadInternet };
    await area().set({ [MIGRATE_KEY]: mark });
    if (hadInternet) {
      try {
        chrome.notifications?.create('nt-share-lan-only', {
          type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'), title: 'NeuroTab · celular só pela rede local',
          message: 'Nuvem, ntfy e Telegram saíram do compartilhamento: nada mais passa por servidores de terceiros. O celular continua pela rede local (Configurações → Celular).',
        });
      } catch { /* sem notificações */ }
    }
  }
  if (mark.drive === 'pending') {
    const sync = await syncConfig().catch(() => ({}));
    if (!sync.accountId) return { ...mark, drive: 'pending' };
    try {
      const drive = driveStore(sync.accountId, { fetchFn });
      const files = (await drive.list()).filter((f) => OLD_FILES(f.name));
      for (const f of files) await drive.remove(f.id);
      mark = { ...mark, drive: 'done', removed: files.length };
      await area().set({ [MIGRATE_KEY]: mark });
    } catch { /* sem internet ou sem login: tenta no próximo início */ }
  }
  return mark;
}
