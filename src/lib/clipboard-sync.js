// NeuroTab — coordena a área de transferência com o celular: entrega à Ponte (rede local) o que deve sair
// e recebe o que o celular mandou. Roda no fundo (background.js). Só rede local desde a 0.9.3.3.
import { loadClips, clipConfig, addClip, updateClip, deviceId } from './clipboard.js';
import { shareConfig, shouldShare, toPayload, SHARE_STATE_KEY } from './clipboard-share.js';

const area = () => chrome.storage.local;
export async function shareState() { return (await area().get(SHARE_STATE_KEY))[SHARE_STATE_KEY] || {}; }
export async function patchState(t, patch) {
  const s = await shareState();
  s[t] = { ...(s[t] || {}), ...patch };
  await area().set({ [SHARE_STATE_KEY]: s });
  return s[t];
}

export async function me(share) {
  return { id: await deviceId(), name: share.name || 'Computador' };
}

let sending = null;
/** Entrega à Ponte os itens que devem sair (e marca cada um). Sem Ponte ligada, espera. */
export function dispatchShares(opts = {}) {
  if (!sending) sending = doDispatch(opts).finally(() => { sending = null; });
  return sending;
}
async function doDispatch({ lan = null } = {}) {
  const share = shareConfig(await clipConfig());
  if (!share.lan.on || !lan) return [];
  const pending = (await loadClips()).filter((it) => shouldShare(it, share));
  if (!pending.length) return [];
  const who = await me(share);
  const done = [];
  for (const it of pending.reverse()) { // do mais antigo para o mais novo
    let via = [];
    let error = '';
    try { await lan.send(toPayload(it, who)); via = ['lan']; await patchState('lan', { lastOk: Date.now() }); } catch (e) { error = `lan: ${e.message}`; }
    await updateClip(it.id, { sharedAt: Date.now(), sharedVia: via, shareRequested: false, shareError: error });
    done.push({ id: it.id, via, errors: error ? [error] : [] });
  }
  return done;
}

let mediaReceiver = null;
/** Quem cuida das mídias que chegam (0.9.3.2): o background liga (media-share-run.js). */
export function setMediaReceiver(fn) { mediaReceiver = fn; }

/** Recebe um item do celular. */
export async function receivePayload(p, viaName) {
  if (!p) return null;
  const myId = await deviceId();
  if (p.from?.id && p.from.id === myId) return null; // eco do que eu mesmo mandei
  if (p.kind === 'media') {
    if (mediaReceiver) return mediaReceiver(p, viaName);
    if (!p.text) return null;
  }
  const r = await addClip({ text: p.text, image: p.image, via: 'remote', from: p.from, source: { url: '', title: `${p.from?.name || viaName}` } });
  return r.item || null;
}
