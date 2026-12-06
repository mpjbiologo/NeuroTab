// 0.9.7.9: senha do cofre vinda do app — selo com a chave do QR, limite de erros e os dois modos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resetStorage, memory } from './setup.js';
import { sealVaultPass, openVaultPass, vaultGate, vaultTry, VAULT_MAX_FAILS } from '../../src/lib/vault-seal.js';

const TOKEN = '0123456789abcdef0123';
export const VECTOR = 'AAAAAAAAAAAAAAAAFTTiicqIG+QlBYLVtXXOvTK6omLPx6tOLA==';

test('selo: abre com o mesmo código, falha com outro; vetor igual ao do app', async () => {
  const s = await sealVaultPass(TOKEN, 'sénha123', new Uint8Array(12));
  assert.equal(s, VECTOR, 'mesmo vetor do teste Kotlin (ConnectTest)');
  assert.equal(await openVaultPass(TOKEN, s), 'sénha123');
  assert.equal(await openVaultPass('outro-codigo-outro-x', s), null);
  assert.equal(await openVaultPass(TOKEN, 'lixo'), null);
});

test('limite: 5 erros seguidos → espera 15 min; acerto zera', async () => {
  resetStorage();
  const now = 1_000_000;
  for (let i = 1; i < VAULT_MAX_FAILS; i++) assert.equal(await vaultTry(false, now), VAULT_MAX_FAILS - i);
  assert.equal((await vaultGate(now)).wait, 0);
  assert.equal(await vaultTry(false, now), 0);
  assert.ok((await vaultGate(now)).wait > 14 * 60e3);
  assert.equal((await vaultGate(now + 16 * 60e3)).wait, 0);
  await vaultTry(true, now);
  assert.equal((await vaultGate(now)).fails, 0);
});

test('answerAsk: cofre bloqueado + senha do app — só guardar, desbloquear, errada e recusada', async () => {
  resetStorage();
  const { CLIP_CFG_KEY } = await import('../../src/lib/clipboard.js');
  const { enableVault, lockFinance, loadFinance, unlockFinance } = await import('../../src/lib/finance/store.js');
  const { answerAsk } = await import('../../src/lib/connect-run.js');
  memory[CLIP_CFG_KEY] = { share: { enabled: true, lan: { on: true, token: TOKEN } } };
  await enableVault('certa123', 15);
  await lockFinance();
  let n = 10;
  const item = (id) => ({ id, pkg: 'com.nu.production', app: 'Nubank', title: 'Compra aprovada', text: `Compra de R$ ${n++},00 em PADARIA`, at: Date.now() });
  const seal = (p) => sealVaultPass(TOKEN, p);

  let r = await answerAsk({ kind: 'fin', items: [item('a')] });
  assert.equal(r.locked, true, 'sem senha: espera como antes');

  r = await answerAsk({ kind: 'fin', items: [item('b')], vault: { mode: 'store', seal: await seal('certa123') } });
  assert.deepEqual(r.done, ['b']);
  assert.equal((await loadFinance()).state, 'locked', 'só guardar: continua bloqueado');

  r = await answerAsk({ kind: 'fin', items: [item('c')], vault: { mode: 'store', seal: await seal('errada') } });
  assert.equal(r.wrong, true);
  assert.equal(r.left, 4);

  r = await answerAsk({ kind: 'fin', items: [item('d')], vault: { mode: 'unlock', seal: await seal('certa123') } });
  assert.deepEqual(r.done, ['d']);
  assert.equal((await loadFinance()).state, 'open', 'desbloquear: fica aberto');
  await lockFinance();
  await unlockFinance('certa123');
  assert.equal((await loadFinance()).fin.tx.length, 2);
  await lockFinance();

  { const { loadData, saveData } = await import('../../src/lib/store.js'); const d = await loadData(); d.settings.phoneFin.vaultPass = false; await saveData(d); }
  r = await answerAsk({ kind: 'fin', items: [item('e')], vault: { mode: 'store', seal: await seal('certa123') } });
  assert.equal(r.refused, true, 'desligado na extensão: recusa');
  resetStorage();
});
