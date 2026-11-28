// NeuroTab — senha opcional da página do celular (0.9.3.3).
// A senha nunca é guardada nem viaja: guardamos só um sal aleatório e a chave derivada (PBKDF2-SHA256,
// 20.000 voltas), que vai para a Ponte. O celular deriva a mesma chave e prova que sabe (ponte/auth.go).
export const PASS_ITER = 20000; // igual ao passIter da Ponte e ao da página do celular
export const PASS_MIN = 4;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s) => Uint8Array.from(s.match(/../g) || [], (x) => parseInt(x, 16));

export async function derivePassKey(password, saltHex) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(saltHex), iterations: PASS_ITER }, base, 256));
}

/** Senha nova → { on, salt, key } para guardar. */
export async function makePass(password) {
  if (typeof password !== 'string' || password.length < PASS_MIN) throw new Error('A senha precisa ter pelo menos 4 caracteres.');
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return { on: true, salt, key: await derivePassKey(password, salt) };
}
