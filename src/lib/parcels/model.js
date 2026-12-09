// NeuroTab — encomendas (0.9.8.1): o que é guardado de cada encomenda, as preferências e as regras
// (etapas, o que pede ação, juntar uma atualização, arquivar). Puro, para os testes.
import { CARRIER_IDS, findCodes } from './detect.js';

export const PARCELS_KEY = 'nt_parcels'; // { list, usage, lastRun } — só neste computador
export const MAX_PARCELS = 200;
export const MAX_EVENTS = 60;

export const PARCELS_DEFAULT = {
  auto: false, // atualização automática (precisa da chave de um serviço)
  service: 'both', // 17track | ship24 | both
  primary: '17track', // com os dois: qual tentar primeiro
  every: 3, // horas entre as consultas
  archiveDays: 7, // entregues vão para o arquivo depois de X dias (0 = nunca)
  notify: { browser: true, tray: true, phone: true, what: 'all' }, // what: all (cada andamento) | key (só os importantes)
};
const EVERY = [2, 3, 4, 6, 12];
const ARCHIVE = [0, 3, 7, 14, 30];
export const SERVICES = ['17track', 'ship24'];

export function sanitizeParcelsCfg(x) {
  const o = x && typeof x === 'object' ? x : {};
  const n = o.notify && typeof o.notify === 'object' ? o.notify : {};
  const D = PARCELS_DEFAULT;
  return {
    auto: o.auto === true,
    service: ['17track', 'ship24', 'both'].includes(o.service) ? o.service : D.service,
    primary: SERVICES.includes(o.primary) ? o.primary : D.primary,
    every: EVERY.includes(+o.every) ? +o.every : D.every,
    archiveDays: ARCHIVE.includes(+o.archiveDays) ? +o.archiveDays : D.archiveDays,
    notify: {
      browser: typeof n.browser === 'boolean' ? n.browser : D.notify.browser,
      tray: typeof n.tray === 'boolean' ? n.tray : D.notify.tray,
      phone: typeof n.phone === 'boolean' ? n.phone : D.notify.phone,
      what: n.what === 'key' ? 'key' : 'all',
    },
  };
}

/** Os serviços a usar, na ordem, conforme a escolha e as chaves que existem. keys = { '17track': '…', ship24: '…' } */
export function serviceOrder(cfg, keys = {}) {
  const c = sanitizeParcelsCfg(cfg);
  const want = c.service === 'both' ? (c.primary === 'ship24' ? ['ship24', '17track'] : ['17track', 'ship24']) : [c.service];
  return want.filter((s) => String(keys[s] || '').trim());
}

// ---------- situação ----------
// unknown: ainda não consultado (ou modo manual) · notfound: o serviço ainda não tem informação
export const STATUSES = ['unknown', 'notfound', 'info', 'transit', 'pickup', 'out', 'failed', 'delivered', 'exception', 'expired'];
export const STATUS_LABEL = {
  unknown: 'Sem atualização automática',
  notfound: 'Aguardando informações',
  info: 'Postado',
  transit: 'Em trânsito',
  pickup: 'Aguardando retirada',
  out: 'Saiu para entrega',
  failed: 'Tentativa de entrega sem sucesso',
  delivered: 'Entregue',
  exception: 'Problema na entrega',
  expired: 'Sem novidades há muito tempo',
};
export const STATUS_ICON = { unknown: '⏳', notfound: '⏳', info: '🏷', transit: '🚚', pickup: '🏪', out: '🛵', failed: '⚠️', delivered: '✅', exception: '⚠️', expired: '💤' };
/** As 4 etapas da barra: postado → em trânsito → saiu para entrega → entregue. */
export const STAGES = ['Postado', 'Em trânsito', 'Saiu para entrega', 'Entregue'];
export function stageOf(status) {
  return { info: 0, transit: 1, exception: 1, expired: 1, pickup: 2, out: 2, failed: 2, delivered: 3 }[status] ?? -1;
}

const TAX = /\btaxa|tribut|imposto|aguardando pagamento|pagamento pendente|pague\b|customs (fee|charge)|duties|import (tax|fee)|impuesto|arancel/i;
/** O que pede alguma ação da pessoa: tax (taxa a pagar) | pickup (retirar) | failed (não conseguiram entregar) | problem. */
export function actionOf(p) {
  if (!p || p.status === 'delivered') return '';
  if (TAX.test(p.last?.text || '')) return 'tax';
  if (p.status === 'pickup') return 'pickup';
  if (p.status === 'failed') return 'failed';
  if (p.status === 'exception') return 'problem';
  return '';
}
export const ACTION_LABEL = { tax: 'Taxa a pagar', pickup: 'Retirar no local', failed: 'Não conseguiram entregar', problem: 'Verifique o problema' };

export const isActive = (p) => !!p && !p.archived && !['delivered', 'expired'].includes(p.status);

// ---------- registros ----------
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const rid = () => 'pk' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function cleanEvent(e) {
  const t = Number(e?.t);
  const text = clip(e?.text, 300);
  if (!Number.isFinite(t) || t <= 0 || !text) return null;
  return { t, text, loc: clip(e?.loc, 120) };
}

export function sanitizeParcel(x) {
  if (!x || typeof x !== 'object') return null;
  const code = clip(x.code, 40).toUpperCase().replace(/\s+/g, '');
  if (!/^[A-Z0-9-]{6,40}$/.test(code)) return null;
  const events = (Array.isArray(x.events) ? x.events : []).map(cleanEvent).filter(Boolean).sort((a, b) => b.t - a.t).slice(0, MAX_EVENTS);
  const ext = x.ext && typeof x.ext === 'object' ? x.ext : {};
  return {
    id: typeof x.id === 'string' && /^[a-z0-9]{4,40}$/i.test(x.id) ? x.id : rid(),
    code,
    carrier: CARRIER_IDS.includes(x.carrier) ? x.carrier : 'auto',
    nick: clip(x.nick, 40),
    added: Number(x.added) || Date.now(),
    status: STATUSES.includes(x.status) ? x.status : 'unknown',
    events,
    last: events[0] || null,
    via: ['17track', 'ship24', 'manual'].includes(x.via) ? x.via : '',
    svcCarrier: clip(x.svcCarrier, 60),
    eta: Number(x.eta) || 0,
    checked: Number(x.checked) || 0,
    changed: Number(x.changed) || 0,
    deliveredAt: Number(x.deliveredAt) || 0,
    archived: x.archived === true,
    err: clip(x.err, 160),
    ext: {
      t17: ext.t17 === true, // registrado no 17TRACK (cada registro gasta 1 da cota)
      s24: /^[\w-]{6,80}$/.test(ext.s24 || '') ? ext.s24 : '', // trackerId do Ship24
      skip: (Array.isArray(ext.skip) ? ext.skip : []).filter((s) => SERVICES.includes(s)), // serviços que não reconheceram o código
    },
  };
}

export function emptyState() {
  return { list: [], usage: { ship24: { month: '', n: 0 }, '17track': { total: 0, used: 0, remain: null, at: 0 } }, err: { '17track': '', ship24: '' }, lastRun: 0 };
}
export function sanitizeState(x) {
  const o = x && typeof x === 'object' ? x : {};
  const e = emptyState();
  const u = o.usage && typeof o.usage === 'object' ? o.usage : {};
  const seen = new Set();
  const list = (Array.isArray(o.list) ? o.list : []).map(sanitizeParcel).filter((p) => p && !seen.has(p.code) && seen.add(p.code)).slice(0, MAX_PARCELS);
  return {
    list,
    usage: {
      ship24: { month: /^\d{4}-\d{2}$/.test(u.ship24?.month) ? u.ship24.month : '', n: Math.max(0, Number(u.ship24?.n) || 0) },
      '17track': { total: Number(u['17track']?.total) || 0, used: Number(u['17track']?.used) || 0, remain: Number.isFinite(u['17track']?.remain) ? u['17track'].remain : null, at: Number(u['17track']?.at) || 0 },
    },
    err: { '17track': clip(o.err?.['17track'], 40) || e.err['17track'], ship24: clip(o.err?.ship24, 40) || e.err.ship24 },
    lastRun: Number(o.lastRun) || 0,
  };
}

/**
 * Acrescenta códigos (de findCodes ou digitados). Os que já existem só ganham o apelido, se não tinham,
 * e voltam do arquivo. Devolve { state, added: [parcel], dup: [code] }.
 */
export function addParcels(state0, found, now = Date.now()) {
  const state = sanitizeState(state0);
  const added = []; const dup = [];
  for (const f of Array.isArray(found) ? found : []) {
    const code = String(f?.code || '').toUpperCase().replace(/\s+/g, '');
    const cur = state.list.find((p) => p.code === code);
    if (cur) {
      if (!cur.nick && f.nick) cur.nick = clip(f.nick, 40);
      if (cur.archived) cur.archived = false;
      dup.push(code);
      continue;
    }
    if (state.list.length >= MAX_PARCELS) break;
    const p = sanitizeParcel({ code, carrier: f.carrier, nick: f.nick, added: now });
    if (!p) continue;
    state.list.unshift(p);
    added.push(p);
  }
  return { state, added, dup };
}

/** Acrescenta a partir de um texto livre (lista, e-mail, voz). */
export function addFromText(state, text, now) {
  const single = !/\n/.test(String(text).trim()) && String(text).trim().split(/\s+/).length === 1;
  return addParcels(state, findCodes(text, { single }), now);
}

/**
 * Junta uma resposta do serviço. r = { status, events: [{ t, text, loc }], eta, carrier }.
 * Devolve { parcel, change } — change: null | { kind: 'event'|'status'|'delivered'|'action', first } (first = primeira consulta: não avisa).
 */
export function mergeResult(p0, r, via, now = Date.now()) {
  const p = sanitizeParcel(p0);
  const first = !p.checked || p.status === 'unknown';
  const before = { status: p.status, key: p.last ? `${p.last.t}|${p.last.text}` : '', action: actionOf(p) };
  const evs = new Map();
  for (const e of [...(r.events || []).map(cleanEvent), ...p.events].filter(Boolean)) evs.set(`${e.t}|${e.text}`, e);
  p.events = [...evs.values()].sort((a, b) => b.t - a.t).slice(0, MAX_EVENTS);
  p.last = p.events[0] || null;
  if (STATUSES.includes(r.status) && r.status !== 'unknown') p.status = r.status;
  if (r.eta) p.eta = Number(r.eta) || 0;
  if (r.carrier) p.svcCarrier = clip(r.carrier, 60);
  p.via = via; p.checked = now; p.err = '';
  if (p.status === 'delivered' && !p.deliveredAt) p.deliveredAt = (before.status !== 'delivered' && p.last?.t) || now;
  const key = p.last ? `${p.last.t}|${p.last.text}` : '';
  let change = null;
  if (p.status !== before.status || key !== before.key) {
    p.changed = now;
    const act = actionOf(p);
    const kind = p.status === 'delivered' ? 'delivered' : act && act !== before.action ? 'action' : p.status !== before.status ? 'status' : 'event';
    change = { kind, first };
  }
  return { parcel: p, change };
}

/** Avisar? 'all' = todo andamento novo; 'key' = saiu para entrega, entregue e o que pede ação. */
export function shouldNotify(change, parcel, what = 'all') {
  if (!change || change.first) return false;
  if (what === 'all') return true;
  return change.kind === 'delivered' || change.kind === 'action' || (change.kind === 'status' && ['out', 'pickup', 'failed', 'exception'].includes(parcel.status));
}

/** Entregues há mais de X dias vão para o arquivo. Devolve quantas foram. */
export function archiveDue(state, days, now = Date.now()) {
  if (!days) return 0;
  let n = 0;
  for (const p of state.list) {
    if (!p.archived && p.status === 'delivered' && p.deliveredAt && now - p.deliveredAt > days * 864e5) { p.archived = true; n++; }
  }
  return n;
}

/** Abas do widget. */
export function tabOf(p) { return p.archived ? 'archived' : p.status === 'delivered' ? 'delivered' : 'onway'; }
export function listFor(state, tab) {
  const order = (a, b) => (b.changed || b.added) - (a.changed || a.added);
  const L = sanitizeState(state).list;
  if (tab === 'all') return L.filter((p) => !p.archived).sort(order);
  return L.filter((p) => tabOf(p) === tab).sort(order);
}

/** Edição feita pela pessoa: apelido, transportadora, marcar como entregue (modo manual), arquivar. */
export function editParcel(state, id, patch = {}, now = Date.now()) {
  const p = state.list.find((x) => x.id === id);
  if (!p) return false;
  if (typeof patch.nick === 'string') p.nick = clip(patch.nick, 40);
  if (CARRIER_IDS.includes(patch.carrier) && patch.carrier !== p.carrier) { p.carrier = patch.carrier; p.ext = { t17: false, s24: '', skip: [] }; }
  if (patch.delivered === true && p.status !== 'delivered') { p.status = 'delivered'; p.deliveredAt = now; p.changed = now; if (!p.via) p.via = 'manual'; }
  if (patch.delivered === false && p.status === 'delivered') { p.status = p.events.length ? 'transit' : 'unknown'; p.deliveredAt = 0; p.changed = now; }
  if (typeof patch.archived === 'boolean') p.archived = patch.archived;
  return true;
}

export const monthKey = (now = Date.now()) => new Date(now).toISOString().slice(0, 7);

/** Resumo em texto (voz e cérebro). */
export function parcelsText(state, tr = (s) => s) {
  const L = sanitizeState(state).list.filter((p) => !p.archived);
  if (!L.length) return tr('Você não tem encomendas sendo acompanhadas.');
  const name = (p) => p.nick || p.code;
  const lines = L.slice(0, 12).map((p) => {
    const a = actionOf(p);
    return `${name(p)}: ${tr(STATUS_LABEL[p.status])}${a ? ` (${tr(ACTION_LABEL[a])})` : ''}${p.last?.loc ? ` · ${p.last.loc}` : ''}`;
  });
  return lines.join('\n');
}
