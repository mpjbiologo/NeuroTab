// NeuroTab — encomendas (0.9.8.1): conversa com os serviços de rastreio, com a chave da própria pessoa.
// Só o código de rastreio é enviado (o apelido fica aqui). As funções de leitura (parse*) são puras e testadas
// com respostas gravadas; quem faz a requisição é run.js.
//
// 17TRACK (API v2.2): registrar o código gasta 1 da cota; depois o 17TRACK acompanha sozinho e consultar não gasta.
// Ship24: criar o "tracker" conta 1 envio do mês; depois consultar os resultados pelo trackerId não conta.

export class ParcelError extends Error {
  // code: key (chave inválida) | quota (cota acabou) | rate (muitas consultas) | net | http | permission
  constructor(code, message) { super(message); this.code = code; }
}

export const ORIGINS = { '17track': 'https://api.17track.net/*', ship24: 'https://api.ship24.com/*' };
export const SERVICE_INFO = {
  '17track': {
    name: '17TRACK', site: 'https://www.17track.net/en/api', keyUrl: 'https://admin.17track.net',
    free: 'Teste grátis com uma cota pequena de códigos; depois, planos pagos por cota anual. Cada código novo gasta 1 da cota; acompanhar o mesmo código não gasta mais.',
    how: ['Crie uma conta de desenvolvedor no 17TRACK API.', 'No painel, abra Settings → Security → Access Key.', 'Copie a chave, cole aqui e clique em Testar.'],
  },
  ship24: {
    name: 'Ship24', site: 'https://www.ship24.com/tracking-api', keyUrl: 'https://dashboard.ship24.com',
    free: 'Plano grátis: 10 envios por mês, mais 100 de bônus no primeiro mês. Cada código novo conta 1; atualizar o mesmo código não conta.',
    how: ['Crie uma conta grátis no Ship24.', 'No painel, abra Tracking API Keys e crie uma chave.', 'Copie a chave, cole aqui e clique em Testar.'],
  },
};

// ---------- 17TRACK ----------
const T17 = 'https://api.17track.net/track/v2.2/';
export function t17Req(path, body, key) {
  return { url: T17 + path, init: { method: 'POST', headers: { '17token': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) } };
}
const T17_STATUS = {
  NotFound: 'notfound', InfoReceived: 'info', InTransit: 'transit', Expired: 'expired', AvailableForPickup: 'pickup',
  OutForDelivery: 'out', DeliveryFailure: 'failed', Delivered: 'delivered', Exception: 'exception',
};
const T17_QUOTA = new Set([-18019908, -18019907]);
const T17_UNSUPPORTED = new Set([-18019903, -18019911, -18010012]);
const T17_ALREADY = -18019901;
const T17_NOT_REGISTERED = -18019902;

function t17Fail(json, status) {
  if (status === 401 || status === 403) throw new ParcelError('key', 'Chave do 17TRACK recusada.');
  if (status === 429) throw new ParcelError('rate', 'Muitas consultas ao 17TRACK; tentando mais tarde.');
  if (status >= 400) throw new ParcelError('http', `17TRACK: erro ${status}`);
  if (json && json.code !== 0 && json.code != null) {
    const msg = String(json.data?.errors?.[0]?.message || json.message || '');
    if (/token|key|auth/i.test(msg)) throw new ParcelError('key', msg || 'Chave do 17TRACK recusada.');
    if (/quota/i.test(msg)) throw new ParcelError('quota', msg);
    throw new ParcelError('http', msg || `17TRACK: código ${json.code}`);
  }
}

/** Resposta do register: { ok: [códigos registrados ou que já estavam], quota: [...], unsupported: [...], other: {código: mensagem} } */
export function parseT17Register(json, status = 200) {
  t17Fail(json, status);
  const out = { ok: [], quota: [], unsupported: [], other: {} };
  for (const a of json?.data?.accepted || []) out.ok.push(String(a.number).toUpperCase());
  for (const r of json?.data?.rejected || []) {
    const n = String(r.number).toUpperCase();
    const c = Number(r.error?.code);
    if (c === T17_ALREADY) out.ok.push(n);
    else if (T17_QUOTA.has(c)) out.quota.push(n);
    else if (T17_UNSUPPORTED.has(c)) out.unsupported.push(n);
    else out.other[n] = String(r.error?.message || c).slice(0, 160);
  }
  return out;
}

const time = (...xs) => { for (const x of xs) { const t = Date.parse(x); if (Number.isFinite(t)) return t; } return 0; };

/** Resposta do gettrackinfo: { results: {código: resultado}, unregistered: [...], other: {código: mensagem} } */
export function parseT17Info(json, status = 200) {
  t17Fail(json, status);
  const results = {}; const unregistered = []; const other = {};
  for (const a of json?.data?.accepted || []) {
    const ti = a.track_info || {};
    const provs = ti.tracking?.providers || [];
    const events = provs.flatMap((pv) => (pv.events || []).map((e) => ({
      t: time(e.time_utc, e.time_iso, e.time_raw?.date && `${e.time_raw.date}T${e.time_raw.time || '00:00'}`),
      text: e.description_translation?.description || e.description || '',
      loc: e.location || [e.address?.city, e.address?.state, e.address?.country].filter(Boolean).join(', '),
    })));
    const eta = ti.time_metrics?.estimated_delivery_date;
    results[String(a.number).toUpperCase()] = {
      status: T17_STATUS[ti.latest_status?.status] || 'notfound',
      events,
      eta: time(eta?.to, eta?.from),
      carrier: provs[0]?.provider?.name || '',
    };
  }
  for (const r of json?.data?.rejected || []) {
    const n = String(r.number).toUpperCase();
    if (Number(r.error?.code) === T17_NOT_REGISTERED) unregistered.push(n);
    else other[n] = String(r.error?.message || r.error?.code).slice(0, 160);
  }
  return { results, unregistered, other };
}

export function parseT17Quota(json, status = 200) {
  t17Fail(json, status);
  const d = json?.data || {};
  return { total: Number(d.quota_total) || 0, used: Number(d.quota_used) || 0, remain: Number.isFinite(+d.quota_remain) ? +d.quota_remain : null };
}

// ---------- Ship24 ----------
const S24 = 'https://api.ship24.com/public/v1/';
export function s24Req(path, key, body) {
  const init = { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' } };
  if (body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
  return { url: S24 + path, init };
}
export const s24Track = (code, key) => s24Req('trackers/track', key, { trackingNumber: code });
export const s24Results = (trackerId, key) => s24Req(`trackers/${encodeURIComponent(trackerId)}/results`, key);
export const s24Test = (key) => s24Req('trackers?page=1&limit=1', key);

const S24_STATUS = {
  pending: 'notfound', info_received: 'info', in_transit: 'transit', out_for_delivery: 'out', failed_attempt: 'failed',
  available_for_pickup: 'pickup', delivered: 'delivered', exception: 'exception',
};

function s24Fail(json, status) {
  const e = json?.errors?.[0] || {};
  const msg = String(e.message || json?.message || '');
  if (status === 401 || status === 403 || /api.?key|unauthori[sz]ed|forbidden/i.test(e.code || '')) throw new ParcelError('key', msg || 'Chave do Ship24 recusada.');
  if (/quota|limit_reached|subscription|plan/i.test(`${e.code || ''} ${msg}`) || status === 402) throw new ParcelError('quota', msg || 'Os envios do mês no Ship24 acabaram.');
  if (status === 429) throw new ParcelError('rate', msg || 'Muitas consultas ao Ship24; tentando mais tarde.');
  if (status === 404) throw new ParcelError('notfound', msg || 'Ship24: não encontrado.');
  if (status >= 400) throw new ParcelError('http', msg || `Ship24: erro ${status}`);
}

/** Resposta de trackers/track ou trackers/{id}/results: { trackerId, result } */
export function parseShip24(json, status = 200) {
  s24Fail(json, status);
  const tr = json?.data?.trackings?.[0];
  if (!tr) throw new ParcelError('http', 'Ship24: resposta sem rastreio.');
  const sh = tr.shipment || {};
  const events = (tr.events || []).map((e) => ({ t: time(e.datetime, e.occurrenceDatetime), text: e.status || '', loc: e.location || '' }));
  const ms = sh.statusMilestone || tr.events?.[0]?.statusMilestone;
  return {
    trackerId: String(tr.tracker?.trackerId || ''),
    result: {
      status: S24_STATUS[ms] || (events.length ? 'transit' : 'notfound'),
      events,
      eta: time(sh.delivery?.estimatedDeliveryDate),
      carrier: tr.events?.[0]?.courierCode || '',
    },
  };
}
