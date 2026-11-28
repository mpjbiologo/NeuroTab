// Área de transferência no celular (0.7.7.2; só rede local desde a 0.9.3.3): regras, formato, entrega à Ponte,
// a senha opcional e a saída dos caminhos pela internet (nuvem, ntfy, Telegram) para quem já usava.
import { test } from 'node:test';
import assert from 'node:assert/strict';

// dois "aparelhos": cada um com seu armazenamento; troca qual está ativo
const stores = { A: {}, B: {} };
let cur = 'A';
const use = (k) => { cur = k; };
globalThis.chrome = { storage: { local: {
  get: async (keys) => { const db = stores[cur]; return Object.fromEntries([].concat(keys).filter((k) => k in db).map((k) => [k, structuredClone(db[k])])); },
  set: async (o) => { Object.assign(stores[cur], structuredClone(o)); },
  remove: async (keys) => { for (const k of [].concat(keys)) delete stores[cur][k]; },
} }, permissions: { remove: async (p) => { removedPerms.push(...p.origins); return true; } }, notifications: { create: (...a) => notes.push(a) }, runtime: { getURL: (p) => 'chrome-extension://x/' + p } };
const removedPerms = [];
const notes = [];

const S = await import('../../src/lib/clipboard-share.js');
const C = await import('../../src/lib/clipboard.js');
const Sync = await import('../../src/lib/clipboard-sync.js');

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
const item = (over = {}) => ({ id: 'i1', kind: 'text', text: 'oi', origin: 'local', pinned: false, updatedAt: 1, ...over });
const lanOn = (over = {}) => S.shareConfig({ share: { enabled: true, lan: { on: true, token: 't' }, ...over } });

test('regras: o que, imagens, sentido; nunca reenvia o que veio de fora', () => {
  const base = lanOn();
  assert.equal(S.shouldShare(item(), base), false, 'padrão: só o que eu mandar');
  assert.equal(S.shouldShare(item({ shareRequested: true }), base), true);
  assert.equal(S.shouldShare(item(), { ...base, what: 'all' }), true);
  assert.equal(S.shouldShare(item(), { ...base, what: 'pinned' }), false);
  assert.equal(S.shouldShare(item({ pinned: true }), { ...base, what: 'pinned' }), true);
  assert.equal(S.shouldShare(item({ origin: 'remote', shareRequested: true }), base), false, 'eco');
  assert.equal(S.shouldShare(item({ shareRequested: true, sharedAt: 5 }), base), false, 'já foi');
  assert.equal(S.shouldShare(item({ shareRequested: true }), { ...base, direction: 'receive' }), false);
  const img = (size) => item({ kind: 'image', shareRequested: true, image: { size } });
  assert.equal(S.shouldShare(img(100e3), base), true);
  assert.equal(S.shouldShare(img(900e3), base), false, 'só pequenas');
  assert.equal(S.shouldShare(img(900e3), { ...base, images: 'all' }), true);
  assert.equal(S.shouldShare(img(1), { ...base, images: 'no' }), false);
  assert.equal(S.shouldShare(item({ shareRequested: true }), S.shareConfig({ share: { enabled: true } })), false, 'página do celular desligada');
  assert.equal(S.canReceive({ ...base, direction: 'send' }), false);
});

test('configuração: só rede local; caminhos antigos ignorados; senha só com sal e chave', () => {
  const sh = S.shareConfig({ share: { enabled: true, cloud: { on: true }, ntfy: { on: true, key: 'k' }, telegram: { on: true, token: 'x' }, lan: { on: true, pass: { on: true, salt: '', key: '' }, mode: 'qualquer' } } });
  assert.deepEqual(Object.keys(sh).sort(), ['direction', 'enabled', 'images', 'lan', 'name', 'what']);
  assert.equal(sh.lan.pass.on, false, 'sem sal e chave, a senha não liga');
  assert.equal(sh.lan.mode, 'auto');
  assert.equal(sh.lan.media, true, 'mídias ligadas por padrão');
  assert.deepEqual(S.TRANSPORTS, ['lan']);
  const a = lanOn();
  assert.equal(S.ponteSig(a), S.ponteSig(lanOn({ name: 'outro nome' })), 'nome não reabre a Ponte');
  assert.notEqual(S.ponteSig(a), S.ponteSig(S.shareConfig({ share: { enabled: true, lan: { on: true, token: 'novo' } } })), 'código novo reabre');
  assert.notEqual(S.ponteSig(a), S.ponteSig(S.shareConfig({ share: { enabled: true, lan: { on: true, token: 't', pass: { on: true, salt: 's'.repeat(32), key: 'k'.repeat(64) } } } })), 'senha reabre');
  assert.equal(S.ponteSig(a), S.ponteSig(S.shareConfig({ share: { enabled: true, lan: { on: true, token: 't', mode: 'auto', bind: '10.0.0.5' } } })), 'endereço só vale no manual');
});

test('formato: payload limpo e imagem validada', () => {
  const p = S.toPayload(item({ text: 'texto', updatedAt: 9 }), { id: 'pc', name: 'Notebook' });
  assert.deepEqual([p.v, p.id, p.at, p.from.name, p.text, p.image], [1, 'i1', 9, 'Notebook', 'texto', null]);
  assert.equal(S.cleanPayload({ text: '  ' }), null);
  assert.equal(S.cleanPayload({ image: { data: 'javascript:alert(1)' } }), null, 'imagem estranha não entra');
  assert.ok(S.cleanPayload({ id: 'x', image: { data: 'data:image/png;base64,AAAA', w: 1, h: 1 } }).image.sig);
});

test('entrega à Ponte: espera o botão, marca o item; sem Ponte, espera; falha registrada', async () => {
  use('A');
  stores.A = {};
  stores.A[C.CLIP_CFG_KEY] = { ...C.DEFAULT_CFG, share: { enabled: true, what: 'manual', lan: { on: true, token: 't' } } };
  const sent = [];
  const lan = { send: async (p) => { sent.push(p); return {}; } };
  const r = await C.addClip({ text: 'manual', via: 'manual' });
  assert.equal((await Sync.dispatchShares({ lan })).length, 0, 'manual: espera o botão');
  await C.updateClip(r.item.id, { shareRequested: true });
  assert.equal((await Sync.dispatchShares({ lan: null })).length, 0, 'sem Ponte: fica esperando');
  const out = await Sync.dispatchShares({ lan });
  assert.deepEqual(out[0].via, ['lan']);
  assert.equal(sent[0].text, 'manual');
  const it = (await C.loadClips())[0];
  assert.ok(it.sharedAt && !it.shareRequested && !it.shareError);
  const r2 = await C.addClip({ text: 'outro', via: 'manual' });
  await C.updateClip(r2.item.id, { shareRequested: true });
  const bad = await Sync.dispatchShares({ lan: { send: async () => { throw new Error('caiu'); } } });
  assert.match(bad[0].errors[0], /lan: caiu/);
  assert.ok((await C.loadClips()).find((x) => x.id === r2.item.id).shareError);
});

test('recebe do celular: entra no histórico com o nome do aparelho; eco ignorado', async () => {
  use('A');
  const myId = await C.deviceId();
  assert.equal(await Sync.receivePayload({ id: 'e', text: 'eco', from: { id: myId } }, 'Rede local'), null);
  const it = await Sync.receivePayload({ id: 'x', text: 'do celular', from: { id: 'cel', name: 'Pixel' } }, 'Rede local');
  assert.equal(it.origin, 'remote');
  assert.equal(it.from.name, 'Pixel');
});

test('senha: chave igual à da Ponte e da página do celular; a senha nunca é guardada', async () => {
  const { makePass, derivePassKey, PASS_ITER } = await import('../../src/lib/phone-pass.js');
  const { pbkdf2Sync } = await import('node:crypto');
  const pv = await makePass('minha senha ✓');
  assert.equal(pv.on, true);
  assert.match(pv.salt, /^[0-9a-f]{32}$/);
  assert.match(pv.key, /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(pv).includes('minha'), 'só sal e chave');
  assert.equal(pv.key, pbkdf2Sync('minha senha ✓', Buffer.from(pv.salt, 'hex'), PASS_ITER, 32, 'sha256').toString('hex'));
  assert.equal(await derivePassKey('minha senha ✓', pv.salt), pv.key);
  assert.notEqual((await makePass('minha senha ✓')).salt, pv.salt, 'sal novo a cada senha');
  await assert.rejects(makePass('123'), /pelo menos/);
  // mesmo número de voltas que a Ponte (ponte/auth.go) e a página do celular
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync(new URL('../../ponte/auth.go', import.meta.url), 'utf8'), new RegExp(`passIter\\s+= ${PASS_ITER}\\b`));
});

test('página do celular: SHA-256, HMAC e PBKDF2 em JavaScript puro batem com os do Node', async () => {
  const { readFileSync } = await import('node:fs');
  const { createHash, createHmac, pbkdf2Sync } = await import('node:crypto');
  const html = readFileSync(new URL('../../ponte/web/index.html', import.meta.url), 'utf8');
  const js = html.slice(html.indexOf('var K = []'), html.indexOf('\n', html.indexOf('window.ntPonteCrypto')));
  const w = {};
  new Function('window', js)(w);
  const P = w.ntPonteCrypto;
  for (const txt of ['', 'abc', 'x'.repeat(55), 'x'.repeat(64), 'ação 😀'.repeat(20)]) {
    assert.equal(P.hex(P.sha256(P.utf8(txt))), createHash('sha256').update(txt).digest('hex'), `sha256 de ${txt.length}`);
  }
  assert.equal(P.hex(P.hmac(P.utf8('k'.repeat(100)), P.utf8('msg'))), createHmac('sha256', 'k'.repeat(100)).update('msg').digest('hex'));
  assert.equal(P.hex(P.pbkdf2(P.utf8('senha'), P.unhex('a1b2c3d4e5f60718a1b2c3d4e5f60718'), 1000)), pbkdf2Sync('senha', Buffer.from('a1b2c3d4e5f60718a1b2c3d4e5f60718', 'hex'), 1000, 32, 'sha256').toString('hex'));
});

test('saída da nuvem, ntfy e Telegram: desliga, apaga segredos e arquivos do Drive, avisa uma vez', async () => {
  use('B');
  stores.B = {};
  stores.B[C.CLIP_CFG_KEY] = { ...C.DEFAULT_CFG, share: { enabled: true, name: 'PC', cloud: { on: true }, ntfy: { on: true, server: 'https://meu-ntfy.test', topic: 't', key: 'segredo' }, telegram: { on: false, token: '123:tok' }, lan: { on: true, token: 'lan' }, media: { cloudMaxMB: 25 } } };
  stores.B[S.SHARE_STATE_KEY] = { cloud: { error: 'x' }, ntfy: { sent: ['a'] }, lan: { status: 'on' } };
  stores.B.nt_media_inbox = [{ id: 'a', path: '/d/x.jpg' }, { id: 'b', drive: '1abcdefghijk', enc: true }];
  stores.B.nt_sync = { enabled: true, accountId: 'google:1' };
  stores.B.nt_accounts = { accounts: [{ id: 'google:1', provider: 'google', email: 'ana@gmail.com', scopes: ['https://www.googleapis.com/auth/drive.appdata'] }] };
  stores.B.nt_account_tokens = { 'google:1': { accessToken: 'tok', expiresAt: Date.now() + 3600e3, scopes: ['https://www.googleapis.com/auth/drive.appdata'] } };
  const deleted = [];
  let online = false;
  const fetchFn = async (url, opts = {}) => {
    if (!online) throw new Error('sem internet');
    if (opts.method === 'DELETE') { deleted.push(String(url).match(/files\/([^?]+)/)[1]); return new Response(null, { status: 204 }); }
    return json({ files: [{ id: 'c1', name: 'nt-clipboard.json' }, { id: 'm1', name: 'nt-media-abc' }, { id: 's1', name: 'nt-sync-notes.json' }] });
  };
  const M = await import('../../src/lib/share-migrate.js');
  let mark = await M.migrateShareLanOnly({ fetchFn });
  const share = stores.B[C.CLIP_CFG_KEY].share;
  assert.ok(!('cloud' in share) && !('ntfy' in share) && !('telegram' in share) && !('media' in share), JSON.stringify(share));
  assert.ok(!JSON.stringify(stores.B[C.CLIP_CFG_KEY]).includes('segredo') && !JSON.stringify(stores.B[C.CLIP_CFG_KEY]).includes('123:tok'), 'tokens e chaves apagados');
  assert.equal(share.lan.token, 'lan', 'a rede local continua como estava');
  assert.deepEqual(Object.keys(stores.B[S.SHARE_STATE_KEY]), ['lan']);
  assert.deepEqual(stores.B.nt_media_inbox, [{ id: 'a', path: '/d/x.jpg' }], 'o que só existia na nuvem sai da lista');
  assert.ok(removedPerms.includes('https://ntfy.sh/*') && removedPerms.includes('https://api.telegram.org/*') && removedPerms.includes('https://meu-ntfy.test/*'));
  assert.equal(notes.length, 1, 'avisa uma vez');
  assert.equal(mark.drive, 'pending', 'sem internet: tenta depois');
  online = true;
  mark = await M.migrateShareLanOnly({ fetchFn });
  assert.equal(mark.drive, 'done');
  assert.deepEqual(deleted.sort(), ['c1', 'm1'], 'só os arquivos do compartilhamento; a sincronização fica');
  await M.migrateShareLanOnly({ fetchFn });
  assert.equal(notes.length, 1, 'não avisa de novo');
  assert.equal(deleted.length, 2, 'não apaga de novo');
  // quem só usava a rede local: nada a apagar, nenhum aviso
  stores.B = { [C.CLIP_CFG_KEY]: { ...C.DEFAULT_CFG, share: { enabled: true, lan: { on: true, token: 'x' } } } };
  const quiet = await M.migrateShareLanOnly({ fetchFn });
  assert.deepEqual([quiet.hadInternet, quiet.drive, quiet.seen, notes.length], [false, 'done', true, 1]);
});

test('rede local: o QR usa o Wi-Fi, não a VPN nem o adaptador virtual (0.9.2.2)', async () => {
  const { lanTargets } = await import('../../src/lib/clipboard-share.js');
  // Ponte antiga: só urls, na ordem das placas de rede
  const old = lanTargets({ urls: ['http://172.16.0.2:41414', 'http://192.168.1.2:41414'] }, 'abc');
  assert.equal(old[0].url, 'http://192.168.1.2:41414/#t=abc');
  assert.equal(old[0].best, true);
  assert.equal(old[1].virtual, true);
  // Ponte nova: endereços já ordenados, com o nome da placa e o perfil da rede
  const now = lanTargets({ addrs: [{ url: 'http://192.168.1.2:41414', ip: '192.168.1.2', iface: 'Wi-Fi', publicNet: true }, { url: 'http://172.16.0.2:41414', ip: '172.16.0.2', iface: 'CloudflareWARP', virtual: true }] }, 'a b');
  assert.deepEqual(now.map((a) => a.iface), ['Wi-Fi', 'CloudflareWARP']);
  assert.equal(now[0].url, 'http://192.168.1.2:41414/#t=a%20b');
  assert.equal(now[0].publicNet, true);
  assert.deepEqual(lanTargets({}, 'x'), []);
});

test('rede local: o celular vê a área de transferência do computador (0.9.2.4)', async () => {
  const { lanMirrorItems, shareConfig } = await import('../../src/lib/clipboard-share.js');
  const share = shareConfig({ share: { enabled: true, lan: { on: true, token: 't' } } });
  assert.equal(share.lan.mirror, true, 'ligado por padrão');
  assert.equal(share.what, 'manual', 'mesmo com "só o que eu mandar" nos outros caminhos');
  const clips = [
    { id: 'a', kind: 'text', text: 'antigo', updatedAt: 1 },
    { id: 'b', kind: 'text', text: 'novo', updatedAt: 3 },
    { id: 'c', kind: 'text', text: 'do celular', origin: 'remote', updatedAt: 4 },
    { id: 'd', kind: 'image', image: { data: 'data:image/png;base64,AA', size: 900_000 }, updatedAt: 2 },
    { id: 'e', kind: 'image', image: { data: 'data:image/png;base64,AA', size: 1000 }, updatedAt: 5 },
  ];
  assert.deepEqual(lanMirrorItems(clips, share).map((x) => x.id), ['a', 'b', 'e'], 'mais antigo primeiro, sem os de outros aparelhos, imagem grande fora');
  assert.deepEqual(lanMirrorItems(clips, share, 2).map((x) => x.id), ['b', 'e']);
  assert.deepEqual(lanMirrorItems(clips, { ...share, lan: { ...share.lan, mirror: false } }), []);
  assert.deepEqual(lanMirrorItems(clips, { ...share, direction: 'receive' }), []);
  assert.deepEqual(lanMirrorItems(clips, { ...share, enabled: false }), []);
});
