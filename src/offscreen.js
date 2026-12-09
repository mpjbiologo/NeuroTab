// Documento invisível: toca o som de despertadores e timers e, se a pessoa ligar, acompanha a área de
// transferência (nível 3, Chrome/Edge): lê a cada 1,5 s e avisa o fundo quando muda.
import { createPlayer } from './lib/sounds.js';

const player = createPlayer();
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.target !== 'offscreen') return;
  if (msg.type === 'play') player.play(msg.kind, msg.opts || {});
  if (msg.type === 'stop') player.stop();
});

// ---------- Área de transferência ----------
import { imageSig, shrinkImage } from './lib/clipboard.js';

let clipTimer = null;
let primed = false; // a primeira leitura só marca o ponto de partida: o que já estava copiado ao ligar não conta
let lastText = '';
let lastSig = '';
const box = document.createElement('div');
box.contentEditable = 'true';
document.body.append(box);

function readOnce() {
  return new Promise((resolve) => {
    const onPaste = (e) => {
      e.preventDefault();
      const text = e.clipboardData?.getData('text/plain') || '';
      const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith('image/'));
      resolve({ text, file });
    };
    box.addEventListener('paste', onPaste, { once: true });
    box.focus();
    if (!document.execCommand('paste')) { box.removeEventListener('paste', onPaste); resolve(null); }
    setTimeout(() => { box.removeEventListener('paste', onPaste); resolve(null); }, 1000);
  });
}

let busy = false;
async function tick() {
  if (busy) return;
  busy = true;
  try {
    const r = await readOnce();
    if (!r) return;
    const sig = r.file && !r.text ? await imageSig(r.file) : '';
    if (!primed) { primed = true; lastText = r.text; lastSig = sig; return; }
    if (r.text) {
      if (r.text === lastText) return;
      lastText = r.text;
      lastSig = '';
      chrome.runtime.sendMessage({ type: 'clip:monitor', text: r.text }).catch(() => {});
    } else if (sig && sig !== lastSig) {
      lastSig = sig;
      lastText = '';
      const img = await shrinkImage(r.file).catch(() => null);
      if (img) chrome.runtime.sendMessage({ type: 'clip:monitor', image: img }).catch(() => {});
    }
  } finally {
    busy = false;
  }
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.target !== 'offscreen') return;
  if (msg.type === 'clip-start' && !clipTimer) {
    primed = false;
    clipTimer = new Worker(new URL('./clip-ticker.js', import.meta.url));
    clipTimer.onmessage = () => tick().catch(() => {});
    clipTimer.postMessage({ every: 1500 });
    tick().catch(() => {});
  }
  if (msg.type === 'clip-stop' && clipTimer) { clipTimer.terminate(); clipTimer = null; }
  if (msg.type === 'clip-write' && typeof msg.text === 'string') {
    // 0.9.7.1: o que o celular mandou vai para a área de transferência do computador (permissão clipboardWrite)
    const ta = document.createElement('textarea');
    ta.value = msg.text;
    document.body.append(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    lastText = msg.text; // o acompanhamento não conta de novo o que acabou de entrar
  }
});

// ---------- Fundo animado: ouvir uma aba (0.9.8.0) ----------
// O popup consegue o id do fluxo com o clique da pessoa; aqui o som da aba continua tocando normalmente
// (vai para a saída) e só os níveis (volume, graves, médios, agudos) saem pelo BroadcastChannel.
import { bandsFrom, CHANNEL } from './lib/anim/audio.js';

let au = null;
const bus = new BroadcastChannel(CHANNEL);
function auStop(notify = true) {
  if (!au) return;
  clearInterval(au.timer);
  au.stream.getTracks().forEach((tr) => tr.stop());
  au.ctx.close().catch(() => {});
  au = null;
  bus.postMessage({ src: 'tab', b: [0, 0, 0, 0], state: 'waiting' });
  if (notify) chrome.runtime.sendMessage({ type: 'au:tab-ended' }).catch(() => {});
}
async function auStart(id) {
  auStop(false);
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: id } }, video: false });
  const ctx = new AudioContext();
  const src = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.6;
  src.connect(analyser);
  src.connect(ctx.destination); // capturar silencia a aba; isto devolve o som para a pessoa continuar ouvindo
  const freq = new Uint8Array(analyser.frequencyBinCount);
  const timer = setInterval(() => {
    analyser.getByteFrequencyData(freq);
    const b = bandsFrom(freq, ctx.sampleRate, analyser.fftSize);
    bus.postMessage({ src: 'tab', b: [b.level, b.bass, b.mid, b.treble] });
  }, 33);
  stream.getAudioTracks()[0]?.addEventListener('ended', () => auStop(true));
  au = { stream, ctx, timer };
  bus.postMessage({ src: 'tab', b: [0, 0, 0, 0], state: 'on' });
}
chrome.runtime.onMessage.addListener((msg, _s, reply) => {
  if (msg?.target !== 'offscreen') return false;
  if (msg.type === 'au-tab') { auStart(msg.id).then(() => reply({ ok: true }), (e) => reply({ ok: false, error: e?.message || String(e) })); return true; }
  if (msg.type === 'au-tab-stop') { auStop(false); reply({ ok: true }); return false; }
  return false;
});
