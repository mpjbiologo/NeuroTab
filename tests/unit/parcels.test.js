import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findCodes, s10Check, validS10, carrierName, trackUrl, nickFrom } from '../../src/lib/parcels/detect.js';
import {
  sanitizeParcelsCfg, PARCELS_DEFAULT, serviceOrder, addParcels, addFromText, mergeResult, shouldNotify, archiveDue,
  stageOf, actionOf, listFor, editParcel, sanitizeState, parcelsText, emptyState,
} from '../../src/lib/parcels/model.js';
import { parseT17Register, parseT17Info, parseT17Quota, parseShip24, ParcelError, t17Req, s24Track } from '../../src/lib/parcels/providers.js';
import { syncParcels, testKey } from '../../src/lib/parcels/run.js';
import { mergeSettings } from '../../src/lib/store.js';

// Códigos S10 com dígito verificador certo
const s10 = (pre, n8, cc) => `${pre}${n8}${s10Check(n8)}${cc}`;
const BR1 = s10('NB', '12345678', 'BR');
const BR2 = s10('QQ', '87654321', 'BR');
const CN1 = s10('LZ', '11223344', 'CN');

test('dígito verificador S10 (padrão UPU)', () => {
  assert.equal(s10Check('47312482'), 9); // RR473124829GB, o exemplo da UPU
  assert.ok(validS10(BR1));
  assert.equal(validS10(BR1.replace(/\d(?=BR$)/, (d) => String((+d + 1) % 10))), false);
});

test('acha códigos num e-mail de loja, com apelido e transportadora', () => {
  const mail = `Olá! Seu pedido foi enviado.
Tênis de corrida — código de rastreio: ${BR1}
Fone bluetooth: ${CN1.toLowerCase()}
Capa de chuva SPXBR0123456789
Pedido AliExpress LP00123456789012
CNPJ 12345678000199 (não é rastreio)
Jadlog 12345678901234 — Cadeira
repetido ${BR1}
falso AB123456780BR`;
  const f = findCodes(mail);
  assert.deepEqual(f.map((x) => [x.code, x.carrier]), [[BR1, 'correios'], [CN1, 'upu'], ['SPXBR0123456789', 'shopee'], ['LP00123456789012', 'cainiao'], ['12345678901234', 'jadlog']]);
  assert.equal(f[0].nick, 'Tênis de corrida');
  assert.equal(f[1].nick, 'Fone bluetooth');
  assert.equal(f[2].nick, 'Capa de chuva');
  assert.equal(f[4].nick, 'Jadlog — Cadeira');
  assert.equal(carrierName('upu', CN1), 'China Post');
  assert.equal(carrierName('correios', BR1), 'Correios');
  assert.equal(nickFrom('Código de rastreio: X', 'X'), '');
});

test('um código só: aceita formato desconhecido; S10 com dígito errado vem com aviso', () => {
  assert.deepEqual(findCodes('1Z999AA10123456784', { single: true }), [{ code: '1Z999AA10123456784', carrier: 'auto', nick: '', warn: '' }]);
  assert.equal(findCodes('AB123456780BR', { single: true })[0].warn, 'check');
  assert.deepEqual(findCodes('olá', { single: true }), []);
  assert.match(trackUrl([BR1, CN1], 'en-US'), /^https:\/\/t\.17track\.net\/en#nums=NB\d+BR,LZ\d+CN$/);
});

test('preferências: padrão sensato, limpa lixo; entra nas configurações', () => {
  assert.deepEqual(sanitizeParcelsCfg(undefined), PARCELS_DEFAULT);
  assert.equal(PARCELS_DEFAULT.archiveDays, 7);
  const c = sanitizeParcelsCfg({ auto: 'sim', service: 'x', every: 99, archiveDays: 14, notify: { phone: false, what: 'key' } });
  assert.equal(c.auto, false); assert.equal(c.service, 'both'); assert.equal(c.every, 3); assert.equal(c.archiveDays, 14);
  assert.equal(c.notify.phone, false); assert.equal(c.notify.what, 'key');
  assert.deepEqual(mergeSettings({}).parcels, PARCELS_DEFAULT);
  assert.deepEqual(serviceOrder({ service: 'both', primary: 'ship24' }, { '17track': 'a', ship24: 'b' }), ['ship24', '17track']);
  assert.deepEqual(serviceOrder({ service: 'both' }, { ship24: 'b' }), ['ship24']);
  assert.deepEqual(serviceOrder({ service: '17track' }, { ship24: 'b' }), []);
});

test('acrescentar: sem repetir, volta do arquivo, limite', () => {
  let { state, added, dup } = addFromText(emptyState(), `Tênis ${BR1}\nFone ${CN1}`, 1000);
  assert.equal(added.length, 2); assert.equal(dup.length, 0);
  state.list[0].archived = true;
  ({ state, added, dup } = addParcels(state, [{ code: CN1.toLowerCase(), nick: 'outro' }, { code: BR2, carrier: 'correios' }], 2000));
  assert.equal(added.length, 1); assert.deepEqual(dup, [CN1]);
  assert.equal(state.list.find((p) => p.code === CN1).archived, false);
  assert.equal(state.list.find((p) => p.code === CN1).nick, 'Fone', 'não troca o apelido que já tinha');
  assert.equal(addFromText(emptyState(), 'XPTO1234ZZ9').added[0].carrier, 'auto');
});

test('juntar resposta: primeira consulta não avisa; andamento novo e entrega avisam', () => {
  const { state } = addFromText(emptyState(), BR1, 0);
  const p = state.list[0];
  let m = mergeResult(p, { status: 'transit', events: [{ t: 100, text: 'Objeto postado', loc: 'Itaúna' }] }, '17track', 1000);
  assert.equal(m.change.first, true);
  assert.equal(shouldNotify(m.change, m.parcel), false);
  m = mergeResult(m.parcel, { status: 'transit', events: [{ t: 100, text: 'Objeto postado', loc: 'Itaúna' }] }, '17track', 2000);
  assert.equal(m.change, null, 'nada novo');
  m = mergeResult(m.parcel, { status: 'out', events: [{ t: 300, text: 'Saiu para entrega ao destinatário' }] }, '17track', 3000);
  assert.equal(m.change.kind, 'status');
  assert.ok(shouldNotify(m.change, m.parcel, 'key'));
  assert.equal(stageOf(m.parcel.status), 2);
  assert.deepEqual(m.parcel.events.map((e) => e.t), [300, 100]);
  m = mergeResult(m.parcel, { status: 'transit', events: [{ t: 400, text: 'Aguardando pagamento de taxa' }] }, '17track', 4000);
  assert.equal(actionOf(m.parcel), 'tax'); assert.equal(m.change.kind, 'action');
  m = mergeResult(m.parcel, { status: 'delivered', events: [{ t: 500, text: 'Objeto entregue ao destinatário' }] }, '17track', 5000);
  assert.equal(m.change.kind, 'delivered'); assert.equal(m.parcel.deliveredAt, 500);
  assert.equal(shouldNotify({ kind: 'event', first: false }, m.parcel, 'key'), false);
  assert.equal(shouldNotify({ kind: 'event', first: false }, m.parcel, 'all'), true);
});

test('arquivar entregues depois de X dias, abas e edição', () => {
  const { state } = addFromText(emptyState(), `${BR1}\n${CN1}`, 0);
  const [a, b] = state.list;
  editParcel(state, a.id, { delivered: true, nick: 'Livro' }, 864e5);
  assert.equal(state.list[0].via, 'manual');
  assert.deepEqual(listFor(state, 'delivered').map((p) => p.code), [a.code]);
  assert.deepEqual(listFor(state, 'onway').map((p) => p.code), [b.code]);
  assert.equal(archiveDue(state, 7, 864e5 * 7), 0);
  assert.equal(archiveDue(state, 7, 864e5 * 9), 1);
  assert.deepEqual(listFor(state, 'archived').map((p) => p.code), [a.code]);
  assert.equal(archiveDue(state, 0, 864e5 * 99), 0, '0 = nunca');
  assert.match(parcelsText(state), new RegExp(b.code));
  assert.equal(sanitizeState({ list: [{ code: '<script>' }, { code: BR1 }, { code: BR1 }] }).list.length, 1);
});

// ---------- respostas gravadas ----------
const T17_INFO = {
  code: 0,
  data: {
    accepted: [{
      number: BR1, carrier: 2151,
      track_info: {
        latest_status: { status: 'InTransit', sub_status: 'InTransit_Other' },
        time_metrics: { estimated_delivery_date: { from: '2026-12-15T00:00:00Z', to: '2026-12-18T00:00:00Z' } },
        tracking: { providers: [{ provider: { name: 'Brazil Correios' }, events: [
          { time_iso: '2026-12-08T10:00:00-03:00', time_utc: '2026-12-08T13:00:00Z', description: 'Objeto em trânsito - por favor aguarde', location: 'CURITIBA - PR' },
          { time_iso: '2026-12-07T09:00:00-03:00', time_utc: '2026-12-07T12:00:00Z', description: 'Objeto postado', location: '', address: { city: 'Itaúna', state: 'MG' } },
        ] }] },
      },
    }],
    rejected: [{ number: BR2, error: { code: -18019902, message: 'not registered' } }],
  },
};

test('17TRACK: leitura das respostas', () => {
  const r = parseT17Info(T17_INFO);
  const x = r.results[BR1];
  assert.equal(x.status, 'transit'); assert.equal(x.carrier, 'Brazil Correios');
  assert.equal(x.events.length, 2); assert.equal(x.events[1].loc, 'Itaúna, MG');
  assert.equal(x.eta, Date.parse('2026-12-18T00:00:00Z'));
  assert.deepEqual(r.unregistered, [BR2]);
  const reg = parseT17Register({ code: 0, data: { accepted: [{ number: BR1 }], rejected: [
    { number: BR2, error: { code: -18019901 } }, { number: CN1, error: { code: -18019908 } }, { number: 'X1', error: { code: -18019903 } }] } });
  assert.deepEqual(reg, { ok: [BR1, BR2], quota: [CN1], unsupported: ['X1'], other: {} });
  assert.deepEqual(parseT17Quota({ code: 0, data: { quota_total: 100, quota_used: 3, quota_remain: 97 } }), { total: 100, used: 3, remain: 97 });
  assert.throws(() => parseT17Info({}, 401), (e) => e instanceof ParcelError && e.code === 'key');
  assert.throws(() => parseT17Info({}, 429), (e) => e.code === 'rate');
  const req = t17Req('register', [{ number: BR1 }], 'k');
  assert.equal(req.init.headers['17token'], 'k'); assert.match(req.url, /v2\.2\/register$/);
});

const S24 = (milestone = 'in_transit') => ({ data: { trackings: [{
  tracker: { trackerId: 'trk-0001-abcd', trackingNumber: CN1 },
  shipment: { statusMilestone: milestone, delivery: { estimatedDeliveryDate: null } },
  events: [{ status: 'Arrived at sorting center', occurrenceDatetime: '2026-12-08T10:00:00', datetime: '2026-12-08T02:00:00.000Z', location: 'Shenzhen', statusMilestone: milestone, courierCode: 'china-post' }],
}] } });

test('Ship24: leitura das respostas e erros', () => {
  const r = parseShip24(S24());
  assert.equal(r.trackerId, 'trk-0001-abcd');
  assert.equal(r.result.status, 'transit'); assert.equal(r.result.events[0].t, Date.parse('2026-12-08T02:00:00.000Z'));
  assert.equal(parseShip24(S24('available_for_pickup')).result.status, 'pickup');
  assert.throws(() => parseShip24({}, 401), (e) => e.code === 'key');
  assert.throws(() => parseShip24({ errors: [{ code: 'quota_limit_reached', message: 'Quota' }] }, 400), (e) => e.code === 'quota');
  assert.equal(s24Track(CN1, 'k').init.headers.Authorization, 'Bearer k');
});

// fetch falso: responde conforme a URL
function fakeFetch(routes) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, body: init?.body ? JSON.parse(init.body) : null });
    for (const [re, resp] of routes) if (re.test(url)) { const r = typeof resp === 'function' ? resp(url, init) : resp; return { status: r.status || 200, json: async () => r.body }; }
    return { status: 404, json: async () => ({}) };
  };
  fn.calls = calls;
  return fn;
}

test('rodada: 17TRACK registra e consulta; cota esgotada cai para o Ship24', async () => {
  const { state } = addFromText(emptyState(), `${BR1}\n${CN1}`, 0);
  const f = fakeFetch([
    [/register$/, { body: { code: 0, data: { accepted: [{ number: BR1 }], rejected: [{ number: CN1, error: { code: -18019908 } }] } } }],
    [/gettrackinfo$/, { body: { code: 0, data: { accepted: [T17_INFO.data.accepted[0]], rejected: [] } } }],
    [/getquota$/, { body: { code: 0, data: { quota_total: 100, quota_used: 100, quota_remain: 0 } } }],
    [/trackers\/track$/, { body: S24() }],
  ]);
  const cfg = { auto: true, service: 'both' };
  const r = await syncParcels({ state, cfg, keys: { '17track': 'a', ship24: 'b' }, now: 10e9, fetchFn: f, pause: 0 });
  assert.equal(r.ran, true);
  const br = r.state.list.find((p) => p.code === BR1);
  const cn = r.state.list.find((p) => p.code === CN1);
  assert.equal(br.via, '17track'); assert.equal(br.status, 'transit'); assert.equal(br.ext.t17, true);
  assert.equal(cn.via, 'ship24'); assert.equal(cn.ext.s24, 'trk-0001-abcd');
  assert.equal(r.state.usage.ship24.n, 1);
  assert.equal(r.state.usage['17track'].remain, 0);
  assert.equal(r.errors['17track'], 'quota');
  assert.equal(r.changes.length, 2); assert.ok(r.changes.every((c) => c.change.first));
  // a próxima rodada respeita o intervalo; forçando, o Ship24 consulta pelo trackerId (não gasta envio)
  const r2 = await syncParcels({ state: r.state, cfg, keys: { '17track': 'a', ship24: 'b' }, now: 10e9 + 60e3, fetchFn: f, pause: 0 });
  assert.equal(r2.ran, false);
  const f2 = fakeFetch([[/trackers\/trk-0001-abcd\/results$/, { body: S24('out_for_delivery') }], [/gettrackinfo$/, { body: T17_INFO }]]);
  const r3 = await syncParcels({ state: r.state, cfg, keys: { '17track': 'a', ship24: 'b' }, now: 10e9 + 4 * 3600e3, fetchFn: f2, pause: 0 });
  assert.equal(r3.state.usage.ship24.n, 1, 'atualizar não conta envio novo');
  assert.equal(r3.state.list.find((p) => p.code === CN1).status, 'out');
  assert.ok(r3.changes.some((c) => c.parcel.code === CN1 && !c.change.first));
});

test('rodada: desligada, sem chave ou sem permissão não consulta nada; chave recusada fica registrada', async () => {
  const { state } = addFromText(emptyState(), BR1, 0);
  const f = fakeFetch([]);
  assert.equal((await syncParcels({ state, cfg: { auto: false }, keys: { '17track': 'a' }, fetchFn: f })).ran, false);
  assert.equal((await syncParcels({ state, cfg: { auto: true }, keys: {}, fetchFn: f })).ran, false);
  const np = await syncParcels({ state, cfg: { auto: true }, keys: { '17track': 'a' }, fetchFn: f, allowed: () => false });
  assert.equal(np.ran, false); assert.equal(np.state.err['17track'], 'permission');
  assert.equal(f.calls.length, 0);
  const bad = fakeFetch([[/register$/, { status: 401, body: {} }]]);
  const r = await syncParcels({ state, cfg: { auto: true, service: '17track' }, keys: { '17track': 'x' }, fetchFn: bad, pause: 0 });
  assert.equal(r.state.err['17track'], 'key');
  assert.match(r.state.list[0].err, /cota|serviço/);
  await assert.rejects(testKey('17track', ''), /chave/i);
  assert.deepEqual(await testKey('17track', 'k', fakeFetch([[/getquota$/, { body: { code: 0, data: { quota_total: 5, quota_used: 1, quota_remain: 4 } } }]])), { quota: { total: 5, used: 1, remain: 4 } });
});
