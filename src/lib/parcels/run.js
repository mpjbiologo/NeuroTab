// NeuroTab — encomendas (0.9.8.1): a consulta automática. Recebe a busca de rede injetada (fetchFn), então os
// testes rodam com respostas gravadas. Quem chama (o service worker) guarda o estado e avisa as mudanças.
//
// Regras para gastar pouco: só encomendas a caminho; no máximo uma consulta a cada X horas por encomenda;
// 17TRACK em lotes de 40; Ship24 um por vez. Com os dois serviços: se o principal não reconhecer o código ou
// a cota acabar, a encomenda vai para o outro. Sem cota em nenhum, volta ao modo manual até a próxima rodada.
import { sanitizeState, sanitizeParcelsCfg, serviceOrder, isActive, mergeResult, archiveDue, monthKey } from './model.js';
import { ParcelError, t17Req, parseT17Register, parseT17Info, parseT17Quota, s24Track, s24Results, s24Test, parseShip24 } from './providers.js';

const chunks = (xs, n) => { const out = []; for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n)); return out; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(fetchFn, { url, init }, parse) {
  let res;
  try { res = await fetchFn(url, init); } catch (e) { throw new ParcelError('net', String(e?.message || e)); }
  let json = null;
  try { json = await res.json(); } catch { json = null; }
  return parse(json, res.status);
}

/**
 * Uma rodada. opts: { state, cfg, keys, now, fetchFn, force, ids, allowed: (svc) => bool (permissão), pause }
 * Devolve { state, changes: [{ parcel, change }], ran: bool, errors: {svc: código} }.
 */
export async function syncParcels({ state: s0, cfg: c0, keys = {}, now = Date.now(), fetchFn = fetch, force = false, ids = null, allowed = () => true, pause = 350 }) {
  const state = sanitizeState(s0);
  const cfg = sanitizeParcelsCfg(c0);
  const changes = []; const errors = {};
  archiveDue(state, cfg.archiveDays, now);
  let order = cfg.auto ? serviceOrder(cfg, keys) : [];
  order = order.filter((s) => { if (allowed(s)) return true; errors[s] = 'permission'; return false; });
  const wait = cfg.every * 3600e3 - 5 * 60e3;
  const due = state.list.filter((p) => isActive(p) && (ids ? ids.includes(p.id) : force || now - (p.checked || 0) >= wait));
  if (!order.length || !due.length) {
    for (const s of Object.keys(errors)) state.err[s] = errors[s];
    return { state, changes, ran: false, errors };
  }
  const out = new Set(); // serviços fora desta rodada (chave recusada, cota)
  const done = new Set();
  const apply = (p, r, svc) => {
    const i = state.list.findIndex((x) => x.id === p.id);
    const { parcel, change } = mergeResult(state.list[i], r, svc, now);
    state.list[i] = parcel;
    done.add(parcel.id);
    if (change) changes.push({ parcel, change });
  };
  const pick = (p) => {
    const prefer = p.via && order.includes(p.via) && !out.has(p.via) && !p.ext.skip.includes(p.via) ? [p.via] : [];
    return [...prefer, ...order].find((s) => !out.has(s) && !p.ext.skip.includes(s));
  };
  const fail = (svc, e) => {
    const code = e instanceof ParcelError ? e.code : 'net';
    errors[svc] = code;
    if (['key', 'quota', 'rate', 'net'].includes(code)) out.add(svc);
    return code;
  };

  for (let round = 0; round < 2; round++) { // a segunda volta pega as que caíram para o outro serviço
    const todo = due.filter((p) => !done.has(p.id));
    const groups = { '17track': [], ship24: [] };
    for (const p of todo) { const s = pick(p); if (s) groups[s].push(state.list.find((x) => x.id === p.id)); }

    // ---- 17TRACK ----
    const key17 = keys['17track'];
    if (groups['17track'].length && !out.has('17track')) {
      try {
        const reg = groups['17track'].filter((p) => !p.ext.t17);
        for (const part of chunks(reg, 40)) {
          const r = await call(fetchFn, t17Req('register', part.map((p) => ({ number: p.code })), key17), parseT17Register);
          for (const p of part) {
            if (r.ok.includes(p.code)) p.ext.t17 = true;
            else if (r.unsupported.includes(p.code)) p.ext.skip.push('17track');
            else if (r.quota.includes(p.code)) { out.add('17track'); errors['17track'] = 'quota'; }
            else if (r.other[p.code]) p.err = r.other[p.code];
          }
        }
        const ready = groups['17track'].filter((p) => p.ext.t17);
        for (const part of chunks(ready, 40)) {
          const r = await call(fetchFn, t17Req('gettrackinfo', part.map((p) => ({ number: p.code })), key17), parseT17Info);
          for (const p of part) {
            if (r.results[p.code]) apply(p, r.results[p.code], '17track');
            else if (r.unregistered.includes(p.code)) p.ext.t17 = false; // registra de novo na próxima
            else if (r.other[p.code]) p.err = r.other[p.code];
          }
        }
        if (now - (state.usage['17track'].at || 0) > 6 * 3600e3) {
          const q = await call(fetchFn, t17Req('getquota', {}, key17), parseT17Quota).catch(() => null);
          if (q) state.usage['17track'] = { ...q, at: now };
        }
      } catch (e) { fail('17track', e); }
    }

    // ---- Ship24 ----
    const key24 = keys.ship24;
    for (const p of groups.ship24) {
      if (out.has('ship24')) break;
      try {
        let r;
        if (p.ext.s24) {
          try { r = await call(fetchFn, s24Results(p.ext.s24, key24), parseShip24); } catch (e) {
            if (e.code !== 'notfound') throw e;
            p.ext.s24 = '';
          }
        }
        if (!r) {
          r = await call(fetchFn, s24Track(p.code, key24), parseShip24);
          const m = monthKey(now);
          const u = state.usage.ship24;
          state.usage.ship24 = { month: m, n: (u.month === m ? u.n : 0) + 1 };
        }
        if (r.trackerId) p.ext.s24 = r.trackerId;
        apply(p, r.result, 'ship24');
      } catch (e) {
        const code = fail('ship24', e);
        if (code === 'notfound') p.ext.skip.push('ship24');
      }
      if (pause) await sleep(pause);
    }
    if (!out.size && due.every((p) => done.has(p.id) || !pick(state.list.find((x) => x.id === p.id) || p))) break;
  }

  // o que nenhum serviço conseguiu agora: espera a próxima rodada
  for (const p of due) {
    if (done.has(p.id)) continue;
    const cur = state.list.find((x) => x.id === p.id);
    if (!cur) continue;
    cur.checked = now;
    if (!cur.err) cur.err = cur.ext.skip.length >= order.length ? 'Nenhum serviço reconheceu este código.' : 'Sem cota nos serviços agora; tente mais tarde.';
  }
  state.err = { '17track': errors['17track'] || '', ship24: errors.ship24 || '' };
  state.lastRun = now;
  archiveDue(state, cfg.archiveDays, now);
  return { state, changes, ran: true, errors };
}

/** Testa a chave: 17TRACK devolve a cota; Ship24, se a chave vale. */
export async function testKey(svc, key, fetchFn = fetch) {
  if (!String(key || '').trim()) throw new ParcelError('key', 'Cole a chave primeiro.');
  if (svc === '17track') return { quota: await call(fetchFn, t17Req('getquota', {}, key), parseT17Quota) };
  await call(fetchFn, s24Test(key), (json, status) => {
    if (status === 401 || status === 403) throw new ParcelError('key', 'Chave do Ship24 recusada.');
    if (status >= 400) throw new ParcelError('http', `Ship24: erro ${status}`);
    return json;
  });
  return { ok: true };
}
