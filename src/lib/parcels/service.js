// NeuroTab — encomendas (0.9.8.1): o lado do service worker. Toda mudança na lista passa por aqui, numa fila
// (a nova aba, o popup, o botão direito e a rodada automática podem mexer ao mesmo tempo). A nova aba só lê
// nt_parcels e acompanha as mudanças.
import { PARCELS_KEY, sanitizeState, sanitizeParcelsCfg, addParcels, addFromText, editParcel, shouldNotify, STATUS_LABEL, STATUS_ICON, ACTION_LABEL, actionOf, archiveDue } from './model.js';
import { findCodes, trackUrl } from './detect.js';
import { syncParcels, testKey } from './run.js';
import { getKeys, setKey } from '../datahub/keys.js';
import { hasFeature } from '../permissions.js';

export const FEATURE_OF = { '17track': 'parcels17', ship24: 'parcelsShip24' };

let queue = Promise.resolve();
const serial = (fn) => { const p = queue.then(fn, fn); queue = p.catch(() => {}); return p; };

export async function loadParcels() {
  return sanitizeState((await chrome.storage.local.get(PARCELS_KEY))[PARCELS_KEY]);
}
const save = (state) => chrome.storage.local.set({ [PARCELS_KEY]: state });

async function parcelKeys() {
  const k = await getKeys();
  return { '17track': k['17track'] || '', ship24: k.ship24 || '' };
}

/**
 * hooks = { settings: () => settings, notify(id, opts), tray(kind, content), phone({ title, text, url }), t(s), lang }
 * Devolve as funções que o service worker usa.
 */
export function parcelService(hooks) {
  const t = hooks.t || ((s) => s);

  async function announce(changes, cfg) {
    const lang = hooks.lang?.() || 'pt';
    for (const { parcel: p, change } of changes) {
      if (!shouldNotify(change, p, cfg.notify.what)) continue;
      const a = actionOf(p);
      const title = `${STATUS_ICON[p.status] || '📦'} ${p.nick || p.code}`;
      const text = `${t(STATUS_LABEL[p.status])}${a ? ` · ${t(ACTION_LABEL[a])}` : ''}${p.last?.text ? ` — ${p.last.text}` : ''}`;
      const url = trackUrl(p.code, lang);
      if (cfg.notify.browser) await hooks.notify?.(`nt-parcel:${p.id}`, { title, message: text.slice(0, 250), contextMessage: [p.last?.loc, p.nick ? p.code : ''].filter(Boolean).join(' · ') });
      if (cfg.notify.tray) await hooks.tray?.('parcels', { title, text, url });
      if (cfg.notify.phone) await hooks.phone?.({ title, text, url });
    }
  }

  async function run({ force = false, ids = null } = {}) {
    return serial(async () => {
      const settings = await hooks.settings();
      const cfg = sanitizeParcelsCfg(settings.parcels);
      const keys = await parcelKeys();
      const granted = {};
      for (const s of Object.keys(FEATURE_OF)) granted[s] = await hasFeature(FEATURE_OF[s]);
      const r = await syncParcels({ state: await loadParcels(), cfg, keys, force, ids, allowed: (s) => granted[s] });
      await save(r.state);
      if (r.changes.length) await announce(r.changes, cfg);
      return { ran: r.ran, errors: r.errors, changes: r.changes.length };
    });
  }

  return {
    run,
    /** Texto livre ou lista de { code, carrier, nick }. Depois de acrescentar, já consulta as novas (se a atualização estiver ligada). */
    async add({ text = '', items = null } = {}) {
      const res = await serial(async () => {
        const st = await loadParcels();
        const r = items ? addParcels(st, items) : addFromText(st, text);
        await save(r.state);
        return { added: r.added.map((p) => ({ id: p.id, code: p.code, nick: p.nick, carrier: p.carrier })), dup: r.dup };
      });
      if (res.added.length) run({ ids: res.added.map((p) => p.id) }).catch((e) => console.warn('NeuroTab: encomendas', e));
      return res;
    },
    async edit(id, patch) {
      return serial(async () => {
        const st = await loadParcels();
        const ok = editParcel(st, id, patch);
        archiveDue(st, sanitizeParcelsCfg((await hooks.settings()).parcels).archiveDays);
        await save(st);
        return { ok };
      });
    },
    async remove(id) {
      return serial(async () => {
        const st = await loadParcels();
        st.list = st.list.filter((p) => p.id !== id);
        await save(st);
        return { ok: true };
      });
    },
    async setKey(svc, key) { if (FEATURE_OF[svc]) await setKey(svc, key); return { ok: true }; },
    async test(svc, key) {
      try { return { ok: true, ...(await testKey(svc, key || (await parcelKeys())[svc])) }; } catch (e) { return { ok: false, code: e.code || 'net', error: e.message }; }
    },
    findCodes,
  };
}
