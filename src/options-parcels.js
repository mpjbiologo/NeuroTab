// NeuroTab — Configurações → Nova aba → Encomendas (0.9.8.1): atualização automática, serviço, chaves, avisos.
// A permissão de cada serviço é pedida no clique (ligar a atualização ou "Testar").
import { h } from './lib/ui.js';
import { t, LOCALE } from './lib/i18n.js';
import { getKeys } from './lib/datahub/keys.js';
import { hasFeature, requestAccess, FEATURES } from './lib/permissions.js';
import { SERVICE_INFO } from './lib/parcels/providers.js';
import { PARCELS_KEY, sanitizeState, sanitizeParcelsCfg, serviceOrder, monthKey } from './lib/parcels/model.js';
import { FEATURE_OF } from './lib/parcels/service.js';

const $ = (s) => document.querySelector(s);
const send = (msg) => chrome.runtime.sendMessage(msg).catch((e) => ({ ok: false, error: e.message }));
const ERR = {
  key: 'Chave recusada. Confira e cole de novo.', quota: 'A cota acabou.', rate: 'Muitas consultas agora; tenta de novo mais tarde.',
  permission: 'Falta a permissão do site do serviço.', net: 'Sem resposta do serviço.', http: 'O serviço respondeu com erro.',
};
const fmt = (n) => Number(n || 0).toLocaleString(LOCALE);

export function setupParcels({ getData, toast }) {
  const box = $('#parcelKeys');
  if (!box) return { paint() {} };
  const cfg = () => sanitizeParcelsCfg(getData().settings.parcels);
  const lastMsg = {};

  /** Serviços que a escolha atual usa (com ou sem chave). */
  const wanted = () => (cfg().service === 'both' ? ['17track', 'ship24'] : [cfg().service]);
  async function askAccess(svcs) {
    const origins = svcs.flatMap((s) => FEATURES[FEATURE_OF[s]].origins);
    if (!origins.length) return true;
    return requestAccess({ origins });
  }

  async function paint() {
    const keys = await getKeys();
    const st = sanitizeState((await chrome.storage.local.get(PARCELS_KEY))[PARCELS_KEY]);
    $('#parcelPrimaryRow').hidden = cfg().service !== 'both';
    const cards = [];
    for (const svc of ['17track', 'ship24']) {
      const info = SERVICE_INFO[svc];
      const granted = await hasFeature(FEATURE_OF[svc]);
      const inp = h('input', { type: 'password', class: 'txt dh-key', 'data-parcel-key': svc, value: keys[svc] || '', placeholder: t('Cole a sua chave'), autocomplete: 'off', spellcheck: 'false' });
      const msg = h('span', { class: 'small', role: 'status' }, lastMsg[svc] || '');
      const show = h('button', { class: 'btn sm', type: 'button', title: t('Mostrar'), onclick: () => { inp.type = inp.type === 'password' ? 'text' : 'password'; } }, '👁');
      const store = async () => { await send({ type: 'parcels:key', svc, key: inp.value.trim() }); msg.textContent = lastMsg[svc] = t(inp.value.trim() ? 'Chave guardada neste computador.' : 'Chave removida.'); };
      inp.addEventListener('change', store);
      const test = h('button', { class: 'btn sm', type: 'button', 'data-parcel-test': svc, onclick: async () => {
        if (!inp.value.trim()) { msg.textContent = t('Cole a chave primeiro.'); return; }
        if (!granted && !(await askAccess([svc]))) { msg.textContent = t('Sem permissão para acessar o site do serviço.'); return; }
        await store();
        msg.textContent = t('Testando…');
        const r = await send({ type: 'parcels:test', svc, key: inp.value.trim() });
        const q = r.quota;
        msg.textContent = lastMsg[svc] = r.ok
          ? `✅ ${t('Chave funcionando.')}${q ? ` ${t('Cota')}: ${fmt(q.remain ?? q.total - q.used)} / ${fmt(q.total)}` : ''}`
          : `❌ ${t(ERR[r.code] || r.error || 'Não deu certo.')}`;
        paint();
      } }, t('Testar'));
      const u = st.usage[svc];
      const use = svc === '17track'
        ? (u.at ? `${t('Cota restante')}: ${fmt(u.remain ?? u.total - u.used)} / ${fmt(u.total)}` : '')
        : `${t('Envios novos neste mês')}: ${fmt(u.month === monthKey() ? u.n : 0)}`;
      const err = st.err[svc];
      cards.push(h('div', { class: 'dh-card', 'data-parcel-svc': svc },
        h('div', { class: 'opt' }, h('div', {}, h('b', {}, info.name), h('small', {}, t(info.free)))),
        h('div', { class: 'row dh-keyrow' }, inp, show, test), msg,
        h('details', { class: 'small dh-how' }, h('summary', {}, t('Como conseguir a chave grátis')),
          h('ol', {}, ...info.how.map((x) => h('li', {}, t(x)))),
          h('p', {}, h('a', { href: info.keyUrl, target: '_blank', rel: 'noopener' }, `${t('Abrir')} ${info.keyUrl.replace('https://', '')} ↗`))),
        keys[svc] && use ? h('div', { class: 'dh-uses' }, use) : null,
        keys[svc] && cfg().auto && wanted().includes(svc) && !granted ? h('p', { class: 'small warn' }, t('Falta a permissão do site: clique em Testar para pedir.')) : null,
        err && err !== 'permission' ? h('p', { class: 'small warn' }, t(ERR[err] || err)) : null));
    }
    box.replaceChildren(...cards);
    const usable = serviceOrder(cfg(), keys);
    const status = $('#parcelStatus');
    const n = st.list.filter((p) => !p.archived).length;
    status.textContent = `${n} ${t(n === 1 ? 'encomenda' : 'encomendas')}` + (cfg().auto ? (usable.length ? ` · ${t('atualizando por')} ${usable.map((s) => SERVICE_INFO[s].name).join(' → ')}` : ` · ${t('ligue com uma chave de serviço')}`) : ` · ${t('atualização automática desligada')}`)
      + (st.lastRun ? ` · ${t('última consulta')} ${new Date(st.lastRun).toLocaleString(LOCALE, { dateStyle: 'short', timeStyle: 'short' })}` : '');
  }

  // ligar a atualização (ou trocar de serviço) pede o acesso aos sites no mesmo clique
  $('#parcelAuto').addEventListener('change', async (e) => {
    if (!e.target.checked) return setTimeout(paint, 100);
    const keys = await getKeys();
    const svcs = wanted().filter((s) => keys[s]);
    if (!svcs.length) toast(t('Cole a chave de um serviço abaixo para a atualização funcionar.'));
    else if (!(await askAccess(svcs))) toast(t('Sem a permissão, a atualização automática não consegue consultar.'));
    setTimeout(paint, 100);
  });
  $('#parcelService').addEventListener('change', async () => {
    if (cfg().auto) { const keys = await getKeys(); const svcs = wanted().filter((s) => keys[s]); if (svcs.length) await askAccess(svcs); }
    setTimeout(paint, 100);
  });
  $('#parcelRefresh').addEventListener('click', async () => {
    $('#parcelStatus').textContent = t('Consultando…');
    const r = await send({ type: 'parcels:refresh' });
    if (r?.ran) toast(r.changes ? `📦 ${r.changes} ${t('atualização(ões)')}` : t('📦 Nada novo.'));
    else toast(t(cfg().auto ? 'Nada para consultar (nenhuma encomenda a caminho, ou falta a chave).' : 'Ligue a atualização automática primeiro.'));
    paint();
  });
  chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c[PARCELS_KEY]) paint(); });
  paint();
  return { paint };
}
