// 0.9.7.9: a senha do cofre das Finanças vinda do app NeuroTab Connect.
// Viaja cifrada com uma chave tirada do código do QR (nem quem estiver na mesma rede, nem a Ponte guardam nada):
//   chave = HMAC-SHA256(código do QR, "neurotab-vault-v1"); selo = nonce(12) + AES-256-GCM(senha), AAD "V".
// O mesmo do app (Crypto.vaultSeal em Kotlin; vetor conferido nos dois testes).
const enc = new TextEncoder();
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const VAULT_TRIES_KEY = 'nt_vault_tries'; // na sessão: erros seguidos e até quando recusar
export const VAULT_MAX_FAILS = 5;
export const VAULT_WAIT_MS = 15 * 60e3;

async function aesKey(token) {
  const h = await crypto.subtle.importKey('raw', enc.encode(String(token)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const raw = await crypto.subtle.sign('HMAC', h, enc.encode('neurotab-vault-v1'));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function sealVaultPass(token, password, nonce = crypto.getRandomValues(new Uint8Array(12))) {
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, additionalData: enc.encode('V') }, await aesKey(token), enc.encode(password)));
  const out = new Uint8Array(12 + ct.length); out.set(nonce); out.set(ct, 12);
  return b64(out);
}

/** Senha aberta, ou null (outro código do QR, selo mexido ou inválido). */
export async function openVaultPass(token, seal) {
  try {
    const u = unb64(String(seal || ''));
    if (u.length < 29 || u.length > 600) return null;
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12), additionalData: enc.encode('V') }, await aesKey(token), u.slice(12));
    return new TextDecoder().decode(pt);
  } catch { return null; }
}

/** Limite de tentativas: { wait } em ms se ainda estiver recusando. */
export async function vaultGate(now = Date.now()) {
  const t = (await chrome.storage.session.get(VAULT_TRIES_KEY))[VAULT_TRIES_KEY] || {};
  return { wait: t.until && t.until > now ? t.until - now : 0, fails: t.fails || 0 };
}

/** Conta um erro (ou zera, com ok=true). Devolve quantas tentativas sobram. */
export async function vaultTry(ok, now = Date.now()) {
  if (ok) { await chrome.storage.session.remove(VAULT_TRIES_KEY); return VAULT_MAX_FAILS; }
  const g = await vaultGate(now);
  const fails = g.wait ? g.fails : (g.fails || 0) + 1;
  const until = fails >= VAULT_MAX_FAILS ? now + VAULT_WAIT_MS : 0;
  await chrome.storage.session.set({ [VAULT_TRIES_KEY]: { fails: until ? 0 : fails, until } });
  return until ? 0 : VAULT_MAX_FAILS - fails;
}
