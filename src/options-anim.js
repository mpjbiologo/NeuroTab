// NeuroTab — Configurações do fundo animado, da fórmula, do som e do vídeo de fundo (0.9.8.0).
import { renderPlan, planLabel } from './lib/anim/quality.js';
import { h } from './lib/ui.js';
import { t } from './lib/i18n.js';
import { DATA_KEY } from './lib/store.js';
import { STYLES, STYLE_INFO } from './lib/anim/styles.js';
import { createAnim, renderStill } from './lib/anim/engine.js';
import { parseFormula, EXAMPLES } from './lib/anim/formula.js';
import { sanitizeAnim, paletteFor, exportFormulas, importFormulas } from './lib/anim/settings.js';
import { createAudioInput } from './lib/anim/audio.js';
import { saveVideo, loadVideo, removeVideo, hasVideoStore } from './lib/anim/video-store.js';
import { themeOf } from './lib/theme.js';

const $ = (s) => document.querySelector(s);
const isChromium = () => !/^moz-extension:/.test(chrome.runtime.getURL(''));

function cssHex(css) {
  try {
    const g = new OffscreenCanvas(1, 1).getContext('2d');
    g.fillStyle = '#000'; g.fillStyle = css; g.fillRect(0, 0, 1, 1);
    const d = g.getImageData(0, 0, 1, 1).data;
    return '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
  } catch { return '#7b5cff'; }
}

export function setupAnim({ getData, save, toast, refill }) {
  if (!$('#animGallery')) return;
  const S = () => getData().settings;
  const anim = () => sanitizeAnim(S().anim);
  const colors = () => paletteFor(anim(), themeOf(S()), cssHex(getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()));
  let preview = null; let prevAudio = null; let prevAudioKey = '';

  // ---------- prévia ----------
  const box = $('#animPreview');
  const clock = box.querySelector('.anim-clock');
  const tick = () => { const d = new Date(); clock.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  tick(); setInterval(tick, 30e3);
  // Fora da tela (outra página das Configurações, rolada para longe): a prévia para de vez (0.9.9.0).
  // Antes ela seguia rodando escondida e, sem placa de vídeo, ocupava o processador da página inteira.
  new IntersectionObserver(([e]) => {
    box.dataset.vis = e.isIntersecting ? '1' : '';
    if (e.isIntersecting) refreshPreview();
    else { preview?.destroy(); preview = null; }
  }).observe(box);
  function refreshPreview() {
    if (box.dataset.vis !== '1') return; // fora da tela: nem desenha
    if (!preview) preview = createAnim(box, { audio: () => prevAudio?.levels(), onError: (m) => showErr(m) });
    const a = anim();
    preview.set({ ...a, colors: colors(), audioOn: a.audio.source !== 'off' && a.audio.react });
  }

  // ---------- qualidade (0.9.8.1): o que cada opção dá neste monitor ----------
  const qInfo = $('#animQualityInfo');
  const paintQuality = () => {
    if (!qInfo) return;
    const q = anim().quality;
    const dpr = globalThis.devicePixelRatio || 1;
    const p = renderPlan({ cssW: screen.width, cssH: screen.height, dpr, quality: q });
    const mon = `${p.physW}×${p.physH}${dpr !== 1 ? ` (${t('escala')} ${Math.round(dpr * 100)}%)` : ''}`;
    qInfo.textContent = `${t('Este monitor')}: ${mon}. ${q === 'auto' ? `${t('A Automática começa em')} ${planLabel(p)} ${t('e baixa sozinha se precisar.')}` : `${t('O desenho fica em')} ${planLabel(p)}.`}${p.capped ? ` ${t('Seu monitor não chega a essa resolução: fica na dele.')}` : ''}`;
  };
  $('#animQuality')?.addEventListener('change', () => setTimeout(paintQuality, 50));
  paintQuality();

  // ---------- galeria ----------
  const gal = $('#animGallery');
  const thumbs = [];
  for (const [cat, list] of STYLES) {
    const grid = h('div', { class: 'anim-grid' });
    for (const [id, name] of list) {
      const cv = h('canvas', { width: 128, height: 72, 'aria-hidden': 'true' });
      const b = h('button', { type: 'button', class: 'anim-thumb', 'data-style': id, title: t(name), onclick: () => choose(id) }, cv, h('span', {}, t(name)));
      grid.append(b);
      thumbs.push([cv, id]);
    }
    gal.append(h('h4', { class: 'anim-cat' }, `${t(cat)} · ${list.length}`), grid);
  }
  let thumbsKey = '';
  function drawThumbs() {
    const key = `${colors().join()}|${anim().formula}`;
    if (key === thumbsKey) return;
    thumbsKey = key;
    let i = 0;
    const step = () => { // aos poucos, para a página não travar
      const end = Math.min(thumbs.length, i + 4);
      for (; i < end; i++) { const [cv, id] = thumbs[i]; try { renderStill(cv, id, { colors: colors(), formula: anim().formula }); } catch { /* fica em branco */ } }
      if (i < thumbs.length) requestAnimationFrame(step);
    };
    step();
  }
  function markChosen() {
    const cur = S().bgEnabled && S().bgMode === 'anim' ? anim().style : '';
    for (const b of gal.querySelectorAll('.anim-thumb')) b.setAttribute('aria-pressed', String(b.dataset.style === cur));
  }
  async function choose(id) {
    const s = S();
    s.anim = { ...anim(), style: id };
    s.bgMode = 'anim';
    s.bgEnabled = true;
    await save();
    refill();
    toast(t(`Fundo animado: ${t(STYLE_INFO[id].name)}`));
  }

  // ---------- cores próprias só com "Minhas cores" ----------
  const paintColors = () => { const el = $('#animColors'); el.hidden = anim().palette !== 'custom'; el.style.display = el.hidden ? 'none' : ''; };

  // ---------- fórmula ----------
  const fx = $('#animFx'); const err = $('#animFxErr');
  function showErr(m) { err.textContent = m ? t(m) : ''; err.classList.toggle('bad', !!m); }
  fx.value = anim().formula;
  // prévia da fórmula enquanto digita (só desenha; salvar é no Aplicar)
  const fxBox = $('#animFxPreview');
  let fxAnim = null; let fxTimer = 0;
  function fxPreview(src = fx.value) {
    if (!fxBox) return;
    try { parseFormula(src); } catch (e) { showErr(e.message); return; }
    showErr('');
    if (!fxAnim) fxAnim = createAnim(fxBox, { audio: () => prevAudio?.levels(), onError: (m) => showErr(m) });
    const a = anim();
    fxAnim.set({ ...a, style: 'formula', formula: src, colors: colors(), audioOn: a.audio.source !== 'off' && a.audio.react });
  }
  fx.addEventListener('input', () => { clearTimeout(fxTimer); fxTimer = setTimeout(() => fxPreview(), 400); });
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) fxPreview();
    else { fxAnim?.destroy(); fxAnim = null; } // fora da tela: para (0.9.9.0)
  }).observe(fxBox);
  async function applyFormula(src = fx.value) {
    try { parseFormula(src); } catch (e) { showErr(e.message); return false; }
    const s = S();
    s.anim = { ...anim(), formula: src.trim(), style: 'formula' };
    s.bgMode = 'anim'; s.bgEnabled = true;
    await save();
    refill();
    showErr('');
    toast(t('Fórmula aplicada ✓'));
    return true;
  }
  $('#animFxApply').addEventListener('click', () => applyFormula());
  for (const [name, src] of EXAMPLES) {
    $('#animFxEx').append(h('button', { type: 'button', class: 'btn small', onclick: () => { fx.value = src; applyFormula(src); } }, t(name)));
  }
  function paintSaved() {
    const list = anim().formulas;
    $('#animFxList').replaceChildren(...list.map((f) => h('span', { class: 'btn small anim-saved' },
      h('button', { type: 'button', class: 'linkish', title: f.src, onclick: () => { fx.value = f.src; applyFormula(f.src); } }, f.name),
      h('button', { type: 'button', class: 'linkish', 'aria-label': t(`Apagar ${f.name}`), title: t('Apagar'), onclick: async () => { const s = S(); s.anim = { ...anim(), formulas: anim().formulas.filter((x) => x.name !== f.name) }; await save(); paintSaved(); } }, '✕'))));
  }
  $('#animFxSave').addEventListener('click', async () => {
    const name = $('#animFxName').value.trim();
    if (!name) { showErr('Dê um nome para salvar.'); $('#animFxName').focus(); return; }
    try { parseFormula(fx.value); } catch (e) { showErr(e.message); return; }
    const s = S();
    const others = anim().formulas.filter((x) => x.name !== name);
    if (others.length >= 30) { showErr('Já são 30 fórmulas salvas; apague alguma.'); return; }
    s.anim = { ...anim(), formulas: [...others, { name, src: fx.value.trim() }] };
    await save();
    $('#animFxName').value = '';
    paintSaved();
    toast(t('Fórmula salva ✓'));
  });
  $('#animFxExport').addEventListener('click', () => {
    const list = anim().formulas.length ? anim().formulas : [{ name: t('Minha fórmula'), src: anim().formula }];
    const a = h('a', { href: URL.createObjectURL(new Blob([exportFormulas(list)], { type: 'application/json' })), download: 'neurotab-formulas.json' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  $('#animFxImport').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f || f.size > 200_000) { showErr('Arquivo grande demais.'); return; }
    const got = importFormulas(await f.text());
    if (!got.length) { showErr('Nenhuma fórmula válida no arquivo.'); return; }
    const s = S();
    const names = new Set(got.map((x) => x.name));
    s.anim = { ...anim(), formulas: [...anim().formulas.filter((x) => !names.has(x.name)), ...got].slice(-30) };
    await save();
    paintSaved();
    toast(t(`${got.length} fórmula(s) importada(s)`));
  });

  // ---------- som ----------
  const HELP = {
    off: 'O fundo não ouve nada.',
    mic: 'O que o microfone capta (música no ambiente, sua voz). O navegador pede permissão na primeira vez.',
    tab: 'Toque algo numa aba (YouTube, Spotify Web…), clique no ícone da NeuroTab nela e em "Animar o fundo com o som desta aba". Chrome e Edge.',
    ponte: 'Tudo o que o computador toca (Spotify, jogos, vídeos), sem cliques. Windows, com a NeuroTab Ponte instalada.',
  };
  const meter = [...$('#auMeter').children];
  function paintSound() {
    const src = anim().audio.source;
    $('#auHelp').textContent = t(HELP[src]);
    const tabOpt = $('#auSource option[value="tab"]');
    if (tabOpt) tabOpt.disabled = !isChromium();
    $('#auAllow').hidden = !['mic', 'ponte', 'tab'].includes(src);
    $('#auAllow').textContent = src === 'mic' ? t('Permitir o microfone') : src === 'ponte' ? t('Permitir a NeuroTab Ponte') : t('Permitir ouvir abas');
    const key = document.hidden ? '' : src;
    if (key !== prevAudioKey) {
      prevAudio?.stop(); prevAudio = null; prevAudioKey = key;
      $('#auStatus').textContent = '';
      if (key && key !== 'off') prevAudio = createAudioInput({ source: key, sens: anim().audio.sens, onState: (st) => { $('#auStatus').textContent = st.status === 'error' ? t(st.message) : st.status === 'waiting' ? t('Esperando: clique no ícone da NeuroTab na aba que está tocando.') : st.status === 'on' ? t('Ouvindo ✓') : ''; } });
    }
    prevAudio?.setSens(anim().audio.sens);
  }
  (function meterLoop() {
    const l = prevAudio?.levels();
    const v = l ? [l.level, l.bass, l.mid, l.treble] : [0, 0, 0, 0];
    meter.forEach((m, i) => { m.style.setProperty('--v', v[i].toFixed(3)); });
    setTimeout(() => requestAnimationFrame(meterLoop), 50);
  })();
  $('#auAllow').addEventListener('click', async () => {
    const src = anim().audio.source;
    try {
      if (src === 'mic') { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); st.getTracks().forEach((x) => x.stop()); prevAudioKey = ''; paintSound(); toast(t('Microfone permitido ✓')); }
      if (src === 'ponte') { const ok = await chrome.permissions.request({ permissions: ['nativeMessaging'] }); toast(ok ? t('NeuroTab Ponte permitida ✓') : t('Sem a permissão, o fundo não ouve o computador.')); prevAudioKey = ''; paintSound(); }
      if (src === 'tab') { const ok = await chrome.permissions.request({ permissions: ['tabCapture'] }); toast(ok ? t('Agora clique no ícone da NeuroTab na aba que está tocando.') : t('Sem a permissão, o fundo não ouve as abas.')); }
    } catch (e) { toast(e.message); }
  });
  document.addEventListener('visibilitychange', paintSound);

  // ---------- vídeo ----------
  const vp = $('#videoPreview');
  let vurl = '';
  async function paintVideo() {
    const v = S().video;
    if (!hasVideoStore()) { $('#videoInfo').textContent = t('Este navegador não guarda vídeos para o fundo.'); return; }
    const f = await loadVideo();
    if (vurl) { URL.revokeObjectURL(vurl); vurl = ''; }
    vp.hidden = !f;
    $('#videoRemove').hidden = !f;
    if (f) { vurl = URL.createObjectURL(f); vp.src = vurl; vp.play().catch(() => {}); }
    $('#videoInfo').textContent = f ? `${v.name || t('vídeo')} · ${(f.size / 1048576).toFixed(1)} MB` : t('Nenhum vídeo.');
  }
  $('#videoFile').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      $('#videoInfo').textContent = t('Guardando…');
      const meta = await saveVideo(f);
      const s = S();
      s.video = { ...s.video, ...meta };
      s.bgMode = 'video'; s.bgEnabled = true;
      await save();
      refill();
      await paintVideo();
      toast(t('Vídeo de fundo pronto ✓'));
    } catch (err2) { $('#videoInfo').textContent = t(err2.message); }
  });
  $('#videoRemove').addEventListener('click', async () => {
    await removeVideo();
    const s = S();
    s.video = { ...s.video, name: '', size: 0 };
    if (s.bgMode === 'video') s.bgMode = 'image';
    await save();
    refill();
    await paintVideo();
  });

  // ---------- tudo junto ----------
  function refreshAll() {
    paintColors(); markChosen(); drawThumbs(); refreshPreview(); paintSaved(); paintSound();
  }
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch[DATA_KEY]) setTimeout(refreshAll, 0); });
  refreshAll();
  paintVideo();
}
