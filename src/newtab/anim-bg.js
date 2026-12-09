// NeuroTab — fundo animado e vídeo de fundo na nova aba (0.9.8.0).
import { createAnim } from '../lib/anim/engine.js';
import { createAudioInput } from '../lib/anim/audio.js';
import { paletteFor, sanitizeAnim } from '../lib/anim/settings.js';
import { QUALITY_LABEL } from '../lib/anim/quality.js';
import { loadVideo } from '../lib/anim/video-store.js';
import { setLiveWall } from './wall-contrast.js';
import { themeOf } from '../lib/theme.js';
import { toast } from '../lib/ui.js';
import { t } from '../lib/i18n.js';
import { S } from './state.js';

let anim = null; let audio = null; let audioKey = ''; let lastErr = '';
let video = null; let videoUrl = ''; let videoKey = '';
let liveTimer = 0;
let lastKey = ''; let kickTimer = 0;

/** Qualquer cor CSS (oklch, rgb…) como #rrggbb. */
function cssHex(css) {
  try {
    const g = new OffscreenCanvas(1, 1).getContext('2d');
    g.fillStyle = '#000'; g.fillStyle = css; g.fillRect(0, 0, 1, 1);
    const [r, gg, b] = g.getImageData(0, 0, 1, 1).data;
    return '#' + [r, gg, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  } catch { return '#7b5cff'; }
}

function stopAudio() { audio?.stop(); audio = null; audioKey = ''; }
function syncAudio(a) {
  const want = !document.hidden && a.audio.source !== 'off' ? `${a.audio.source}` : '';
  if (want === audioKey) { audio?.setSens(a.audio.sens); return; }
  stopAudio();
  if (!want) return;
  audioKey = want;
  audio = createAudioInput({
    source: a.audio.source,
    sens: a.audio.sens,
    onState: (st) => { if (st.status === 'error' && st.message && st.message !== lastErr) { lastErr = st.message; toast(t(st.message)); } },
  });
}

function startLive(getCanvas) {
  setLiveWall(getCanvas);
  clearInterval(liveTimer);
  liveTimer = setInterval(() => { if (!document.hidden) setLiveWall(getCanvas, true); }, 8000);
}
function stopLive() { clearInterval(liveTimer); liveTimer = 0; setLiveWall(null); }

function destroyAnim() { anim?.destroy(); anim = null; stopAudio(); }
async function destroyVideo() {
  if (video) { video.pause(); video.remove(); video = null; }
  if (videoUrl) { URL.revokeObjectURL(videoUrl); videoUrl = ''; }
  videoKey = '';
}

async function ensureVideo(s) {
  const key = `${s.video.name}|${s.video.size}`;
  if (video && key === videoKey) { video.playbackRate = s.video.rate; syncPlay(s); return; }
  await destroyVideo();
  videoKey = key;
  const f = await loadVideo();
  if (!f || videoKey !== key) return;
  videoUrl = URL.createObjectURL(f);
  video = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, autoplay: true, src: videoUrl });
  video.className = 'bg-video';
  video.setAttribute('aria-hidden', 'true');
  video.playbackRate = s.video.rate;
  document.getElementById('bg').prepend(video);
  video.addEventListener('loadeddata', () => startLive(() => video), { once: true });
  syncPlay(s);
}
function syncPlay(s) {
  if (!video) return;
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (document.hidden || reduce) video.pause(); else video.play().catch(() => {});
  void s;
}

/** Chamado por applyBackground a cada mudança das configurações. */
export function applyLiveBackground(s) {
  const mode = s.bgEnabled ? s.bgMode : 'off';
  document.body.classList.toggle('bg-live', mode === 'anim' || mode === 'video');
  if (mode !== 'anim') destroyAnim();
  if (mode !== 'video') destroyVideo();
  if (mode !== 'anim' && mode !== 'video') { stopLive(); return; }
  if (mode === 'video') { ensureVideo(s); return; }
  const a = sanitizeAnim(s.anim);
  const accent = cssHex(getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#7b5cff');
  const cfg = { ...a, colors: paletteFor(a, themeOf(s), accent), audioOn: a.audio.source !== 'off' && a.audio.react };
  if (!anim) {
    anim = createAnim(document.getElementById('bg'), {
      audio: () => audio?.levels(),
      onError: (m) => { if (m !== lastErr) { lastErr = m; toast(t(m)); } },
      // opção fixa pesada demais neste computador: avisa uma vez e sugere uma menor (a resolução fica como pedida)
      onHeavy: ({ quality }) => toast(`${t(QUALITY_LABEL[quality] || quality)}: ${t('está pesado neste computador. Sugestão: HD ou Automática.')}`),
    });
    startLive(() => anim?.snapshot());
  }
  anim.set(cfg);
  syncAudio(a);
  // estilo ou cores novos: o contraste olha de novo logo (e mais uma vez quando o desenho já andou)
  const key = `${cfg.style}|${cfg.colors.join()}|${cfg.formula}`;
  if (key !== lastKey) { lastKey = key; clearTimeout(kickTimer); setTimeout(() => setLiveWall(() => anim?.snapshot(), true), 300); kickTimer = setTimeout(() => setLiveWall(() => anim?.snapshot(), true), 1500); }
}

document.addEventListener('visibilitychange', () => {
  const s = S.data?.settings;
  if (!s) return;
  if (s.bgEnabled && s.bgMode === 'anim') syncAudio(sanitizeAnim(s.anim));
  if (s.bgEnabled && s.bgMode === 'video') syncPlay(s);
});

/** Para os testes de ponta a ponta. */
globalThis.__ntAnim = { get engine() { return anim; }, get video() { return video; }, get audio() { return audio; } };
