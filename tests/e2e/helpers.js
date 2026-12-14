// Ajudantes dos testes de ponta a ponta: abre um Chromium com a extensão carregada da pasta do projeto,
// simula a rede (nenhum teste depende de internet) e, se pedido, simula microfone e voz.
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

export const EXT = fileURLToPath(new URL('../../', import.meta.url));
export const fixture = (name) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));
export const fixtureJSON = (name) => JSON.parse(readFileSync(fixture(name), 'utf8'));

// PNG mínimo e válido (cor sólida), para testar imagens sem arquivos binários no repositório.
export function png(w = 4, h = 4) {
  const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let x = 0xffffffff; for (const v of b) x = table[(x ^ v) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set([124, 92, 255], y * (w * 3 + 1) + 1 + x * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const CORS = { 'access-control-allow-origin': '*' };

// Clima falso: os 5 primeiros dias são os de sempre (os testes antigos contam com eles); 14 dias e 48 h desde a 0.9.3.9.
const weather = (lat) => {
  const days = Array.from({ length: 14 }, (_, i) => new Date(Date.UTC(2026, 10, 5 + i)).toISOString().slice(0, 10));
  const cyc = (a, i) => a[i % a.length];
  const hours = Array.from({ length: 48 }, (_, i) => new Date(Date.UTC(2026, 10, 5, 12 + i)).toISOString().slice(0, 16));
  return {
    timezone: lat > 30 ? 'Europe/Lisbon' : 'America/Sao_Paulo',
    current: { temperature_2m: 24, apparent_temperature: 25, weather_code: 1, relative_humidity_2m: 55, wind_speed_10m: 8, wind_direction_10m: 90, wind_gusts_10m: 20, pressure_msl: 1013, cloud_cover: 20, visibility: 24000, uv_index: 7.2, precipitation: 0, dew_point_2m: 14, is_day: 1 },
    hourly: { time: hours, temperature_2m: hours.map((_, i) => 20 + Math.round(6 * Math.sin(i / 4))), precipitation_probability: hours.map((_, i) => (i % 12) * 8), precipitation: hours.map((_, i) => (i % 12 > 8 ? 1.2 : 0)), weather_code: hours.map((_, i) => (i % 12 > 8 ? 61 : 1)), is_day: hours.map((_, i) => ((12 + i) % 24 >= 6 && (12 + i) % 24 < 19 ? 1 : 0)) },
    daily: {
      time: days, weather_code: days.map((_, i) => cyc([1, 61, 80, 3, 0], i)), temperature_2m_max: days.map((_, i) => cyc([29, 26, 25, 28, 31], i)), temperature_2m_min: days.map((_, i) => cyc([18, 17, 17, 18, 19], i)),
      precipitation_probability_max: days.map((_, i) => cyc([10, 80, 70, 30, 5], i)), precipitation_sum: days.map((_, i) => cyc([0, 12.4, 8, 1, 0], i)), wind_speed_10m_max: days.map(() => 15), wind_direction_10m_dominant: days.map(() => 120),
      sunrise: days.map((d) => `${d}T05:12`), sunset: days.map((d) => `${d}T18:41`), daylight_duration: days.map(() => 48540), uv_index_max: days.map(() => 9.1),
    },
  };
};

// Embeddings falsos mas com "significado": palavras do mesmo grupo caem na mesma dimensão.
const CONCEPTS = [['sono', 'dormi', 'dormir', 'sleep', 'insonia', 'cansado'], ['dinheiro', 'conta', 'pagar', 'boleto', 'banco'], ['receita', 'bolo', 'cozinhar']];
export function fakeVector(text) {
  const v = new Array(768).fill(0);
  for (const w of text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z]+/).filter(Boolean)) {
    const c = CONCEPTS.findIndex((g) => g.some((x) => w.startsWith(x)));
    if (c >= 0) v[c] += 3;
    else { let h = 7; for (const ch of w) h = (h * 31 + ch.charCodeAt(0)) % 700; v[50 + h] += 1; }
  }
  return v;
}

/**
 * Respostas padrão da "internet". `ai(systemPrompt, body)` decide o texto devolvido pelo Gemini.
 * Registra as chamadas em `calls` para os testes conferirem.
 */
async function mockNetwork(ctx, { ai } = {}) {
  const calls = { embed: 0, ai: [] };
  await ctx.route('https://geocoding-api.open-meteo.com/**', (r) => r.fulfill({ json: { results: [{ id: 2267057, name: 'Lisboa', admin1: 'Lisboa', country_code: 'PT', country: 'Portugal', latitude: 38.72, longitude: -9.13, timezone: 'Europe/Lisbon' }] }, headers: CORS }));
  await ctx.route('https://air-quality-api.open-meteo.com/**', (r) => r.fulfill({ json: { current: { european_aqi: 28, us_aqi: 41, pm10: 18.2, pm2_5: 9.4, ozone: 60, nitrogen_dioxide: 12, grass_pollen: null, birch_pollen: null } }, headers: CORS }));
  await ctx.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: weather(+new URL(r.request().url()).searchParams.get('latitude')), headers: CORS }));
  await ctx.route('https://generativelanguage.googleapis.com/**', (r) => {
    const url = r.request().url();
    const body = JSON.parse(r.request().postData() || '{}');
    if (url.includes(':batchEmbedContents')) {
      calls.embed++;
      return r.fulfill({ json: { embeddings: body.requests.map((q) => ({ values: fakeVector(q.content.parts[0].text) })) }, headers: CORS });
    }
    const sys = body.systemInstruction?.parts?.[0]?.text || '';
    calls.ai.push(sys);
    const text = ai?.(sys, body) ?? (sys.includes('Formato:') ? JSON.stringify({ titulo: '', tags: [], tipo: 'nota', lembrete: null }) : 'OK');
    return r.fulfill({ json: { candidates: [{ content: { parts: [{ text }] } }] }, headers: CORS });
  });
  // Pacotes de idioma do leitor de texto: servidos da cópia em node_modules (devDependencies).
  // (o mesmo arquivo do repositório naptha/tessdata no GitHub, de onde a extensão baixa desde a 0.9.3.6)
  await ctx.route(/raw\.githubusercontent\.com\/naptha\/tessdata\/gh-pages\/4\.0\.0_best_int\//, (r) => {
    const m = r.request().url().match(/4\.0\.0_best_int\/(\w+)\.(traineddata(?:\.gz)?)$/);
    const file = m && join(EXT, 'node_modules/@tesseract.js-data', m[1], '4.0.0_best_int', `${m[1]}.${m[2]}`);
    if (!file || !existsSync(file)) return r.fulfill({ status: 404, headers: CORS, body: '' });
    return r.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/octet-stream' }, body: readFileSync(file) });
  });
  // Qualquer outro endereço externo responde vazio (sem internet nos testes).
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (r) => {
    const u = r.request().url();
    if (/generativelanguage|open-meteo|naptha\/tessdata/.test(u)) return r.fallback();
    return r.fulfill({ json: {}, headers: CORS });
  });
  return calls;
}

// Microfone e voz simulados: window.__lastSR.say("frase") entrega um resultado final.
const FAKE_VOICE = () => {
  class FakeSR {
    constructor() { this.lang = ''; this.continuous = false; this.interimResults = false; window.__lastSR = this; }
    start() { this.started = true; setTimeout(() => this.onstart?.(), 0); }
    stop() { this.started = false; setTimeout(() => this.onend?.(), 0); }
    abort() { this.stop(); }
    say(text) { const r = [{ transcript: text }]; r.isFinal = true; this.onresult?.({ resultIndex: 0, results: [r] }); }
  }
  window.webkitSpeechRecognition = FakeSR;
  window.SpeechRecognition = FakeSR;
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { cancel() {}, speak(u) { window.__spoken = (window.__spoken || []).concat(u.text); setTimeout(() => u.onend?.(), 0); }, getVoices: () => [] } });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, writable: true, value: class { constructor(t) { this.text = t; } } });
  if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => ({ getTracks: () => [] });
};

/** WAV que o Chrome usa como microfone falso: `pattern` = [[segundos, volume]…] de um tom de 300 Hz (repete). */
export function fakeMicWav(pattern = [[1.2, 0.4], [2.5, 0]], rate = 16000) {
  const n = Math.round(pattern.reduce((a, [sec]) => a + sec, 0) * rate);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  let i = 0;
  for (const [sec, vol] of pattern) {
    for (let k = 0; k < Math.round(sec * rate); k++, i++) buf.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 300 * i) / rate) * vol * 32767), 44 + i * 2);
  }
  const file = join(mkdtempSync(join(tmpdir(), 'neurotab-mic-')), 'mic.wav');
  writeFileSync(file, buf);
  return file;
}

export async function launch({ locale = 'pt-BR', viewport = { width: 1366, height: 850 }, voice = false, ai, fakeMic = null, args = [], ext = EXT, env = null, welcome = false, tour = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'neurotab-e2e-'));
  const ctx = await chromium.launchPersistentContext(dir, {
    headless: true,
    // NT_CHROME=/caminho/do/chrome roda a suíte noutra versão do Chromium (ex.: a mínima, 116) — matriz da #13
    ...(process.env.NT_CHROME ? { executablePath: process.env.NT_CHROME } : { channel: 'chromium' }),
    locale,
    viewport,
    acceptDownloads: true,
    ...(env ? { env: { ...process.env, ...env } } : {}),
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, `--lang=${locale}`,
      ...args,
      ...(fakeMic ? ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${fakeMic}`, '--autoplay-policy=no-user-gesture-required'] : [])],
  });
  // as boas-vindas abrem sozinhas na instalação (0.9.4.3); fecha, a menos que o teste queira vê-las
  if (!welcome) ctx.on('page', (pg) => { pg.waitForURL(/welcome\.html/, { timeout: 4000 }).then(() => pg.close()).catch(() => {}); });
  for (const pg of ctx.pages()) if (!welcome && /welcome\.html/.test(pg.url())) await pg.close();
  if (voice) await ctx.addInitScript(FAKE_VOICE);
  const calls = await mockNetwork(ctx, { ai });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  // o tour (0.9.7.9) cobriria a tela nos outros testes: fica desligado, a não ser que o teste peça
  if (!tour) {
    await sw.evaluate(async () => { // espera o onInstalled gravar o estado do tour e então desliga
      for (let k = 0; k < 40 && !(await chrome.storage.local.get('nt_tour')).nt_tour; k++) await new Promise((r) => setTimeout(r, 50));
      await chrome.storage.local.set({ nt_tour: { off: true } });
    }).catch(() => {});
  }
  const errors = [];

  /** Abre uma página da extensão (ex.: 'src/newtab.html'). Erros de JavaScript vão para `errors`. */
  async function open(path, { wait = 800 } = {}) {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${path}: ${e.message}`));
    page.on('dialog', (d) => d.accept());
    await page.goto(`chrome-extension://${id}/${path}`);
    if (wait) await page.waitForTimeout(wait);
    return page;
  }

  /** Grava no chrome.storage.local (pela página dada) e opcionalmente recarrega. */
  async function seed(page, values, { reload = true, clear = false } = {}) {
    await page.evaluate(async ([v, c]) => { if (c) await chrome.storage.local.clear(); await chrome.storage.local.set(v); }, [values, clear]);
    if (reload) { await page.reload(); await page.waitForTimeout(900); }
  }

  /** Ajusta configurações (nt_data.settings) e recarrega. */
  async function settings(page, patch, opts) {
    const data = await page.evaluate(async () => (await chrome.storage.local.get('nt_data')).nt_data);
    data.settings = { ...data.settings, ...patch, ai: { ...data.settings.ai, ...(patch.ai || {}) } };
    await seed(page, { nt_data: data }, opts);
  }

  const storage = (page, key) => page.evaluate(async (k) => (await chrome.storage.local.get(k))[k], key);

  async function close() {
    await ctx.close();
    rmSync(dir, { recursive: true, force: true });
  }

  return { ctx, id, dir, open, seed, settings, storage, errors, calls, close };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Cópia temporária da extensão com o manifest alterado (ex.: permissões opcionais já concedidas no teste). */
export function extWith(changeManifest) {
  const dir = mkdtempSync(join(tmpdir(), 'neurotab-ext-'));
  for (const f of ['src', 'icons', '_locales']) cpSync(join(EXT, f), join(dir, f), { recursive: true });
  const m = JSON.parse(readFileSync(join(EXT, 'manifest.json'), 'utf8'));
  changeManifest(m);
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(m));
  return dir;
}

/** Compila a Ponte para os testes (só a biblioteca padrão do Go: sem dependências para baixar). */
export function buildPonte(out) {
  execFileSync('go', ['build', '-o', out, '.'], { cwd: join(EXT, 'ponte'), stdio: 'pipe', env: { ...process.env, GOTOOLCHAIN: 'local' } });
}

/** Configurações com as opções avançadas à mostra (0.9.8.4), para testes que mexem nelas. */
export async function showAdv(o) {
  await o.evaluate(() => chrome.storage.local.set({ nt_options_ui: { adv: true, seen: {} } }));
  await o.reload();
  await o.waitForFunction(() => document.body.classList.contains('show-adv'));
}

/**
 * Espera de verdade até a condição valer (0.9.9.0). Use no lugar de waitForFunction com função async:
 * o Playwright não espera Promises nessa função (a Promise é um objeto, sempre "verdadeira"),
 * então essas esperas passavam na hora e o teste seguia antes do estado chegar.
 * Erro dentro da condição (ex.: a chave ainda não existe) conta como "ainda não".
 */
export async function waitFor(page, fn, arg, { timeout = 10000, polling = 100 } = {}) {
  const end = Date.now() + timeout;
  let last;
  for (;;) {
    try {
      const v = await page.evaluate(fn, arg);
      if (v) return v;
      last = v;
    } catch (e) {
      last = e?.message?.split('\n')[0];
      if (/Target (page, context or browser )?(has been )?closed/i.test(String(e?.message))) throw e;
    }
    if (Date.now() > end) throw new Error(`waitFor: tempo esgotado (${timeout} ms) esperando ${String(fn).slice(0, 140)} — último valor: ${JSON.stringify(last)}`);
    await new Promise((r) => setTimeout(r, polling));
  }
}
