// NeuroTab — motor do fundo animado (0.9.8.0). Usado na nova aba e na prévia das Configurações.
//
// Cuidados para não pesar: a resolução segue a opção "Qualidade" (0.9.8.1; ver quality.js), limita os quadros por
// segundo, para quando a aba não está visível (requestAnimationFrame já para), respeita "reduzir movimento" (um
// quadro parado), pode pausar na bateria e tem um freio automático: na Automática, se o computador sofrer, reduz a
// resolução, depois os quadros e, no limite, fica parado com um quadro novo a cada poucos segundos. Nas opções
// fixas, a resolução fica como a pessoa pediu: o freio reduz os quadros e avisa (onHeavy).
import { STYLE_INFO, GLSL_LIB, initState, hexRgb, palAt } from './styles.js';
import { parseFormula, toJS, toGLSL } from './formula.js';
import { renderPlan, AUTO_FLOOR } from './quality.js';

const SILENT = Object.freeze({ level: 0, bass: 0, mid: 0, treble: 0 });
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- placa de vídeo ----------
const VS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
function fragFor(styleBody) {
  return `precision highp float;
uniform vec2 u_res; uniform float u_t, u_i, u_som, u_graves, u_medios, u_agudos; uniform vec3 u_c0, u_c1, u_c2, u_c3;
${GLSL_LIB}
${styleBody}
void main(){ vec2 p = vec2((gl_FragCoord.x / u_res.x * 2.0 - 1.0) * (u_res.x / u_res.y), gl_FragCoord.y / u_res.y * 2.0 - 1.0);
  gl_FragColor = vec4(clamp(nt_style(p), 0.0, 1.0), 1.0); }`;
}
/** Corpo GLSL da fórmula da pessoa (gerado só a partir da árvore validada em formula.js). */
export function formulaGLSL(prog) {
  return `vec3 nt_style(vec2 p){ float u_x = p.x; float u_y = p.y; float u_r = length(p); float u_a = atan(p.y, p.x);
  float nt_v = 0.0; vec3 nt_rgb = vec3(0.0);
  ${toGLSL(prog)}
  return ${prog.rgb ? 'clamp(nt_rgb, 0.0, 1.0)' : 'nt_pal(nt_v)'}; }`;
}

function makeGL(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  if (!gl) return null;
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  let prog = null; let key = ''; const loc = {};
  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { const e = gl.getShaderInfoLog(sh); gl.deleteShader(sh); throw new Error(e || 'shader'); }
    return sh;
  };
  return {
    use(k, body) {
      if (k === key && prog) return true;
      const p = gl.createProgram();
      gl.attachShader(p, compile(gl.VERTEX_SHADER, VS));
      gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fragFor(body)));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
      if (prog) gl.deleteProgram(prog);
      prog = p; key = k;
      gl.useProgram(p);
      const a = gl.getAttribLocation(p, 'p');
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      for (const n of ['u_res', 'u_t', 'u_i', 'u_som', 'u_graves', 'u_medios', 'u_agudos', 'u_c0', 'u_c1', 'u_c2', 'u_c3']) loc[n] = gl.getUniformLocation(p, n);
      return true;
    },
    draw(t, i, au, pc) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(loc.u_res, canvas.width, canvas.height);
      gl.uniform1f(loc.u_t, t); gl.uniform1f(loc.u_i, i);
      gl.uniform1f(loc.u_som, au.level); gl.uniform1f(loc.u_graves, au.bass); gl.uniform1f(loc.u_medios, au.mid); gl.uniform1f(loc.u_agudos, au.treble);
      pc.forEach((c, k) => gl.uniform3f(loc[`u_c${k}`], c[0] / 255, c[1] / 255, c[2] / 255));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    lost: () => gl.isContextLost(),
  };
}

// ---------- processador (reserva para os estilos de ponto e as miniaturas) ----------
function cpuPixels(g, W, H, fn, k) {
  const w = Math.max(32, Math.min(200, Math.round(W / 4)));
  const h = Math.max(18, Math.round((w * H) / W));
  if (!k.buf || k.buf.width !== w || k.buf.height !== h) {
    k.buf = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
    k.bg = k.buf.getContext('2d');
    k.img = k.bg.createImageData(w, h);
  }
  const d = k.img.data; const asp = w / h;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = fn(((i + 0.5) / w * 2 - 1) * asp, 1 - ((j + 0.5) / h) * 2);
    const o = (j * w + i) * 4;
    d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
  }
  k.bg.putImageData(k.img, 0, 0);
  g.imageSmoothingEnabled = true;
  g.drawImage(k.buf, 0, 0, W, H);
}
function formulaCPU(prog) {
  const run = toJS(prog);
  const env = { x: 0, y: 0, r: 0, a: 0, t: 0, pi: Math.PI, som: 0, graves: 0, medios: 0, agudos: 0 };
  const to255 = (v) => Math.max(0, Math.min(255, (Number.isFinite(v) ? v : 0) * 255));
  return (x, y, k) => {
    env.x = x; env.y = y; env.r = Math.hypot(x, y); env.a = Math.atan2(y, x); env.t = k.t;
    env.som = k.au.level; env.graves = k.au.bass; env.medios = k.au.mid; env.agudos = k.au.treble;
    const o = run(env);
    return prog.rgb ? [to255(o.red), to255(o.green), to255(o.blue)] : palAt(k.pc, o.v);
  };
}

/** Um quadro de um estilo num canvas qualquer (miniaturas da galeria). */
export function renderStill(canvas, id, { colors, formula = '', t = 6, frames = 24 } = {}) {
  const info = STYLE_INFO[id];
  const g = canvas.getContext('2d');
  const W = canvas.width; const H = canvas.height;
  const c = colors; const pc = c.map(hexRgb);
  const s = initState(W, H);
  if (info.kind === 'pixel') {
    let fn = info.pix?.cpu;
    if (id === 'formula') { try { const f = formulaCPU(parseFormula(formula)); fn = f; } catch { fn = () => pc[0]; } }
    const k = { t, i: 0.8, au: SILENT, pc };
    cpuPixels(g, W, H, (x, y) => fn(x, y, k), k);
    return;
  }
  for (let f = 0; f < frames; f++) {
    if (!info.trail || f === 0) { g.globalCompositeOperation = 'source-over'; g.fillStyle = c[0]; g.fillRect(0, 0, W, H); }
    g.save();
    info.draw({ g, W, H, t: t + f * 0.05, c, i: 0.8, sp: 0.5, au: SILENT, mx: -1, my: -1, s });
    g.restore();
  }
}

/**
 * Cria o fundo animado dentro de `host`. cfg: { style, colors: [4 hex], speed, intensity, fps, battery, mouse,
 * formula }. `audio()` devolve { level, bass, mid, treble } (0–1) a cada quadro. onError(msg) para avisar a
 * pessoa (ex.: fórmula que a placa de vídeo recusou — cai para o processador).
 */
export function createAnim(host, { audio = () => SILENT, onError = () => {}, onHeavy = () => {} } = {}) {
  const mk = (cls) => Object.assign(document.createElement('canvas'), { className: cls });
  const c2 = mk('anim-2d'); const cg = mk('anim-gl');
  for (const cv of [c2, cg]) Object.assign(cv.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'none' });
  host.prepend(c2, cg);
  const g = c2.getContext('2d');
  let gl; let glTried = false;
  let cfg = null; let info = null; let state = null; let pix = null; let formulaFn = null;
  let t = 6; let last = 0; let acc = 0; let raf = 0; let running = false;
  let autoRatio = null; let plan = null; let heavyTold = false; let fps = 30; let staticMode = false; let staticTimer = 0;
  const perf = { n: 0, sum: 0, steps: 0 };
  let batteryPaused = false; let battery = null;
  let mx = -1; let my = -1;
  let destroyed = false;

  const visible = () => (info?.kind === 'pixel' && pix === 'gl' ? cg : c2);
  /** Ajusta os canvas ao plano e devolve o tamanho LÓGICO [LW, LH] (o 2D desenha nele, com transformação). */
  function size() {
    const r = host.getBoundingClientRect();
    plan = renderPlan({
      cssW: r.width || innerWidth, cssH: r.height || innerHeight, dpr: globalThis.devicePixelRatio || 1,
      quality: cfg?.quality || 'auto', autoRatio, cpuPixel: info?.kind === 'pixel' && pix !== 'gl',
    });
    const { W, H } = plan;
    for (const cv of [c2, cg]) if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    g.setTransform(plan.k, 0, 0, plan.ky, 0, 0);
    return [plan.LW, plan.LH];
  }
  function onMove(e) {
    if (!cfg?.mouse || !info?.mouse) { mx = my = -1; return; }
    const r = host.getBoundingClientRect();
    mx = (e.clientX - r.left) * ((plan?.LW || c2.width) / Math.max(1, r.width));
    my = (e.clientY - r.top) * ((plan?.LH || c2.height) / Math.max(1, r.height));
  }
  const onLeave = () => { mx = my = -1; };
  addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerleave', onLeave);
  const onResize = () => { if (!cfg) return; const [W, H] = size(); state = initState(W, H); frame(0); };
  addEventListener('resize', onResize);
  const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const onMq = () => restart();
  mq?.addEventListener?.('change', onMq);

  function setupPixel() {
    pix = null; formulaFn = null;
    let body = info.pix?.glsl; let key = cfg.style;
    let prog = null;
    if (cfg.style === 'formula') {
      try { prog = parseFormula(cfg.formula); } catch (e) { onError(e.message); prog = parseFormula('0.5'); }
      body = formulaGLSL(prog); key = `formula:${cfg.formula}`;
      formulaFn = formulaCPU(prog);
    }
    if (!glTried) { glTried = true; try { gl = makeGL(cg); } catch { gl = null; } }
    if (gl) {
      try { gl.use(key, body); pix = 'gl'; return; } catch (e) { onError(`A placa de vídeo recusou este desenho; usando o processador. (${String(e.message).slice(0, 120)})`); }
    }
    pix = 'cpu';
  }

  function frame(dt) {
    if (!cfg || !info) return;
    const au = cfg.audioOn ? audio() || SILENT : SILENT;
    const react = cfg.audioOn ? 1 : 0;
    t += dt * (0.25 + (cfg.speed / 100) * 2) * (1 + au.level * 0.8 * react);
    const i = Math.min(1.25, (cfg.intensity / 100) * (1 + au.level * 0.5 * react));
    const [W, H] = size();
    const pc = cfg.colors.map(hexRgb);
    const t0 = performance.now();
    if (info.kind === 'pixel') {
      if (pix === 'gl') { gl.draw(t, i, au, pc); } else {
        const k = state.pk || (state.pk = {});
        k.t = t; k.i = i; k.au = au; k.pc = pc;
        const fn = cfg.style === 'formula' ? formulaFn : info.pix.cpu;
        cpuPixels(g, W, H, (x, y) => fn(x, y, k), k);
      }
    } else {
      if (!info.trail) { g.globalCompositeOperation = 'source-over'; g.fillStyle = cfg.colors[0]; g.fillRect(0, 0, W, H); }
      g.save();
      try { info.draw({ g, W, H, t, c: cfg.colors, i, sp: (0.2 + cfg.speed / 100) * (1 + au.level * react), au, mx, my, s: state }); } catch (e) { console.warn(e); }
      g.restore();
    }
    return performance.now() - t0;
  }

  // freio automático: mede o tempo de desenho; se passar do orçamento, alivia em etapas
  function govern(ms) {
    perf.n++; perf.sum += ms;
    if (perf.n < 45) return;
    const avg = perf.sum / perf.n;
    perf.n = 0; perf.sum = 0;
    const budget = 1000 / fps;
    if (avg <= budget * 0.6) return;
    perf.steps++;
    const auto = !cfg?.quality || cfg.quality === 'auto';
    if (auto && plan && plan.ratio > AUTO_FLOOR + 0.01) { autoRatio = Math.max(AUTO_FLOOR, plan.ratio * 0.75); state = initState(...size()); }
    else if (fps > 30) fps = 30;
    else if (fps > 20) fps = 20;
    else if (avg > 40) { staticMode = true; }
    if (!auto && !heavyTold && (fps <= 20 || staticMode)) { heavyTold = true; onHeavy({ quality: cfg.quality, avg }); }
  }

  function loop(now) {
    raf = 0;
    if (!running || destroyed) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    acc += dt;
    if (acc >= 1 / fps - 0.002) {
      const ms = frame(acc);
      acc = 0;
      if (ms != null) govern(ms);
    }
    if (staticMode) { stopLoop(); staticTimer = setInterval(() => frame(0.4), 5000); return; } // quase parado
    raf = requestAnimationFrame(loop);
  }
  function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; clearInterval(staticTimer); staticTimer = 0; }

  async function watchBattery() {
    if (battery || typeof navigator.getBattery !== 'function') return;
    try {
      battery = await navigator.getBattery();
      const upd = () => { const was = batteryPaused; batteryPaused = !!(cfg?.battery && !battery.charging); if (was !== batteryPaused) restart(); };
      battery.addEventListener('chargingchange', upd);
      upd();
    } catch { battery = null; }
  }

  function restart() {
    stopLoop();
    if (!cfg || destroyed) return;
    info = STYLE_INFO[cfg.style] || STYLE_INFO.aurora;
    if (info.kind === 'pixel') setupPixel(); else pix = null;
    c2.style.display = visible() === c2 ? 'block' : 'none';
    cg.style.display = visible() === cg ? 'block' : 'none';
    const [W, H] = size();
    state = initState(W, H);
    g.globalCompositeOperation = 'source-over'; g.fillStyle = cfg.colors[0]; g.fillRect(0, 0, W, H);
    frame(0);
    if (reducedMotion() || batteryPaused) { running = false; return; } // um quadro parado
    running = true; last = 0; acc = 0;
    raf = requestAnimationFrame(loop);
  }

  return {
    /** Liga ou atualiza (estilo, cores, velocidade…). */
    set(next) {
      const prevKey = cfg && `${cfg.style}|${cfg.formula}|${cfg.colors.join()}|${cfg.quality}`;
      const prevQuality = cfg?.quality;
      cfg = { ...next };
      fps = cfg.fps === 60 ? 60 : 30;
      if (prevQuality !== cfg.quality) { autoRatio = null; perf.steps = 0; heavyTold = false; } // qualidade nova: começa do zero
      staticMode = false;
      if (cfg.battery) watchBattery(); else batteryPaused = false;
      if (prevKey !== `${cfg.style}|${cfg.formula}|${cfg.colors.join()}|${cfg.quality}` || !running) restart();
      else { c2.style.display = visible() === c2 ? 'block' : 'none'; }
    },
    /** O canvas que está à mostra (para o contraste automático medir as cores). */
    snapshot: () => visible(),
    get running() { return running; },
    get mode() { return { pix, fps, staticMode, batteryPaused, quality: cfg?.quality || 'auto', ratio: plan?.ratio, W: plan?.W, H: plan?.H, capped: !!plan?.capped, physH: plan?.physH }; },
    destroy() {
      destroyed = true; running = false; stopLoop();
      removeEventListener('pointermove', onMove); removeEventListener('resize', onResize);
      document.removeEventListener('pointerleave', onLeave);
      mq?.removeEventListener?.('change', onMq);
      c2.remove(); cg.remove();
    },
  };
}
