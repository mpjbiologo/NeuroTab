// Recuo progressivo quando o Google responde "ocupado" (429, ou 403 por cota) — 0.9.3.9, #92.
// A cota das APIs do Workspace é por projeto, somada entre todas as pessoas que usam a NeuroTab: quando ela
// aperta, cada aparelho espera cada vez mais (10 → 20 → 40 min… até 4 h) e volta ao normal no primeiro sucesso.
const KEY = 'nt_google_backoff';
const BASE = { calendar: 10, drive: 5 }; // minutos (o intervalo normal de cada um)
const CAP_MIN = 240;
const mem = {}; // nível atual por API, para não gravar a cada sucesso

/** Resposta de excesso de uso? (429, ou 403 com motivo de cota/limite) */
export function isRateLimited(status, reason = '') {
  return status === 429 || (status === 403 && /rate ?limit|quota|userRateLimit|dailyLimit/i.test(String(reason)));
}

async function read() {
  try { return (await chrome.storage.local.get(KEY))[KEY] || {}; } catch { return {}; }
}

/** Espera atual em minutos para o nível n. */
export const waitFor = (api, level) => Math.min(CAP_MIN, (BASE[api] || 10) * 2 ** Math.max(0, level));

/** Ainda esperando? */
export async function backoffActive(api, now = Date.now()) {
  const s = (await read())[api];
  return !!s && now < s.until;
}

/** Registra mais um "ocupado": dobra a espera. */
export async function noteBusy(api, now = Date.now()) {
  const all = await read();
  const level = (all[api]?.level ?? -1) + 1;
  all[api] = { level, until: now + waitFor(api, level) * 60e3, at: now };
  mem[api] = level;
  try { await chrome.storage.local.set({ [KEY]: all }); } catch { /* sem armazenamento: só não recua */ }
  return all[api];
}

/** Deu certo: volta ao ritmo normal (só grava se havia recuo). */
export async function noteOk(api) {
  if (mem[api] === undefined) {
    const s = (await read())[api];
    mem[api] = s ? s.level : -1;
  }
  if (mem[api] < 0) return;
  const all = await read();
  delete all[api];
  mem[api] = -1;
  try { await chrome.storage.local.set({ [KEY]: all }); } catch { /* idem */ }
}
