// NeuroTab — os 30 estilos do fundo animado (0.9.8.0) + "Minha fórmula".
//
// Dois tipos:
//   '2d'    — desenhado com o canvas comum, em resolução reduzida (o motor amplia);
//   'pixel' — uma conta por ponto da tela: roda na placa de vídeo (GLSL) e, sem WebGL, no processador (cpu).
// trail: true = não apaga a tela a cada quadro (o desenho vai se acumulando, como a samambaia).
//
// ctx do desenho 2d: { g, W, H, t, c: [fundo, cor1, cor2, cor3], i (intensidade 0–1, já com o som),
//   sp (velocidade), au: { level, bass, mid, treble } (0–1), mx, my (mouse; −1 = fora), s (estado do estilo) }.

const R = Math.random;
export const hexRgb = (h) => { const n = parseInt(String(h).slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export const rgba = (h, a) => { const [r, g, b] = hexRgb(h); return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a))})`; };
function blob(g, x, y, r, c, a) {
  const rr = Math.max(1, r);
  const gr = g.createRadialGradient(x, y, 0, x, y, rr);
  gr.addColorStop(0, rgba(c, a));
  gr.addColorStop(1, rgba(c, 0));
  g.fillStyle = gr;
  g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
}
/** Estado inicial de um estilo (pontos, colunas…) para uma tela W×H. */
export function initState(W, H) {
  return {
    W, H,
    ps: Array.from({ length: 70 }, () => ({ x: R() * W, y: R() * H, vx: R() - 0.5, vy: R() - 0.5, z: R(), r: R() })),
    cols: Array.from({ length: Math.ceil(W / 10) }, () => R() * H),
    rip: [],
  };
}

const D2 = {
  aurora({ g, W, H, t, c, i, au }) {
    g.globalCompositeOperation = 'lighter';
    const amp = 1 + au.bass * 0.8;
    for (let k = 0; k < 3; k++) for (let x = 0; x <= W; x += 8) {
      const y = H * (0.3 + k * 0.12) + Math.sin(x * 0.012 + t * (0.6 + k * 0.25) + k) * H * 0.09 * amp + Math.sin(x * 0.004 - t * 0.3) * H * 0.06;
      blob(g, x, y, H * 0.22, c[1 + k], 0.05 * i);
    }
  },
  malha({ g, W, H, t, c, i }) {
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 4; k++) blob(g, W * (0.5 + 0.38 * Math.sin(t * 0.35 + k * 1.7)), H * (0.5 + 0.38 * Math.cos(t * 0.27 + k * 2.3)), W * 0.55, c[1 + (k % 3)], 0.42 * i);
  },
  lava({ g, W, H, t, c, i, au }) {
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 6; k++) blob(g, W * (0.5 + 0.35 * Math.sin(t * 0.22 * (1 + k * 0.13) + k)), H * (0.55 + 0.4 * Math.sin(t * 0.31 * (1 + k * 0.07) + k * 1.9)), H * (0.35 + 0.08 * Math.sin(t + k) + au.bass * 0.15), c[1 + (k % 3)], 0.5 * i);
  },
  nebulosa({ g, W, H, t, c, i, s }) {
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 9; k++) blob(g, W * ((((k * 0.37 + Math.sin(t * 0.05 + k) * 0.3) % 1) + 1) % 1), H * (0.2 + 0.6 * ((k * 0.61) % 1)) + Math.sin(t * 0.2 + k) * 10, H * 0.4, c[1 + (k % 3)], 0.13 * i);
    g.globalCompositeOperation = 'source-over';
    for (const p of s.ps) { g.fillStyle = `rgba(255,255,255,${p.z * 0.8 * i})`; g.fillRect(p.x, p.y, 1, 1); }
  },
  ceu({ g, W, H, t, i }) {
    const now = new Date();
    const h = now.getHours() + now.getMinutes() / 60;
    const day = Math.max(0, Math.sin(((h - 6) / 12) * Math.PI));
    const dusk = day > 0 && day < 0.35;
    const top = day >= 0.35 ? '#3d7cc9' : dusk ? '#c46a5a' : '#0b1530';
    const bot = day >= 0.35 ? '#bfe0ff' : dusk ? '#ffc38a' : '#25305a';
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, top); gr.addColorStop(1, bot);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    if (day < 0.1) for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(255,255,255,${0.5 * (0.5 + 0.5 * Math.sin(t * 2 + k))})`; g.fillRect((k * 97) % W, (k * 53) % (H * 0.6), 1, 1); }
    for (let k = 0; k < 5; k++) {
      const x = ((k * W * 0.3 + t * 8 * (1 + k * 0.2)) % (W + 160)) - 80;
      const y = H * (0.18 + k * 0.12);
      g.fillStyle = `rgba(255,255,255,${(day < 0.1 ? 0.12 : 0.35) * i})`;
      for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(x + j * 14, y + Math.sin(j) * 4, 14 + (j % 2) * 6, 0, 7); g.fill(); }
    }
  },
  fitas({ g, W, H, t, c, i, au }) {
    g.lineCap = 'round';
    for (let k = 0; k < 5; k++) {
      g.strokeStyle = rgba(c[1 + (k % 3)], 0.35 * i);
      g.lineWidth = H * 0.06 * (1 + au.mid * 0.6);
      g.beginPath();
      for (let x = -20; x <= W + 20; x += 10) {
        const y = H * (0.3 + k * 0.1) + Math.sin(x * 0.008 + t * 0.7 + k) * H * 0.15 * Math.sin(t * 0.2 + k);
        if (x < 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
  },
  raios({ g, W, H, t, c, i, au }) {
    g.globalCompositeOperation = 'lighter';
    const cx = W * 0.5; const cy = -H * 0.2;
    for (let k = 0; k < 12; k++) {
      const a = Math.PI * 0.25 + k * 0.045 + Math.sin(t * 0.3 + k) * 0.04;
      g.fillStyle = rgba(c[1 + (k % 3)], 0.07 * i * (1 + au.level));
      g.beginPath(); g.moveTo(cx, cy);
      g.lineTo(cx + Math.cos(a) * W * 2, cy + Math.sin(a) * W * 2);
      g.lineTo(cx + Math.cos(a + 0.03) * W * 2, cy + Math.sin(a + 0.03) * W * 2);
      g.fill();
    }
    blob(g, cx, 0, H * 0.6, c[3], 0.3 * i);
  },
  ondas({ g, W, H, t, c, i, au, mx }) {
    for (let k = 0; k < 4; k++) {
      g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W; x += 4) {
        const push = mx >= 0 ? Math.exp(-(((x - mx) / (W * 0.12)) ** 2)) * H * 0.05 : 0;
        g.lineTo(x, H * (0.45 + k * 0.12) + Math.sin(x * 0.01 + t * (0.8 + k * 0.3) + k * 2) * H * 0.06 * (1 + au.bass) - push);
      }
      g.lineTo(W, H);
      g.fillStyle = rgba(c[1 + (k % 3)], 0.18 + 0.12 * i);
      g.fill();
    }
  },
  chuva({ g, W, H, c, i, s, sp }) {
    g.strokeStyle = rgba(c[2], 0.5 * i); g.lineWidth = 1;
    for (const p of s.ps) {
      p.y += (4 + p.z * 6) * sp; p.x -= sp;
      if (p.y > H) { p.y = -10; p.x = R() * W * 1.2; }
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - 2, p.y + 8 + p.z * 8); g.stroke();
    }
  },
  neve({ g, W, H, t, i, s, sp }) {
    for (const p of s.ps) {
      p.y += (0.4 + p.z) * sp * 1.5; p.x += Math.sin(t + p.r * 9) * 0.4;
      if (p.y > H) { p.y = -4; p.x = R() * W; }
      g.fillStyle = `rgba(255,255,255,${(0.4 + 0.6 * p.z) * i})`;
      g.beginPath(); g.arc(p.x, p.y, 1 + p.z * 2, 0, 7); g.fill();
    }
  },
  bolhas({ g, W, H, t, c, i, s, sp, au }) {
    g.lineWidth = 1;
    for (const p of s.ps) {
      p.y -= (0.3 + p.z) * sp * 1.5; p.x += Math.sin(t * 2 + p.r * 9) * 0.3;
      if (p.y < -10) { p.y = H + 10; p.x = R() * W; }
      g.strokeStyle = rgba(c[2], 0.5 * i);
      g.beginPath(); g.arc(p.x, p.y, (2 + p.z * 7) * (1 + au.treble * 0.5), 0, 7); g.stroke();
    }
  },
  vagalumes({ g, t, c, i, s, sp, au }) {
    g.globalCompositeOperation = 'lighter';
    for (const p of s.ps) {
      p.x += Math.sin(t * 0.7 + p.r * 20) * 0.5 * sp; p.y += Math.cos(t * 0.5 + p.r * 30) * 0.4 * sp;
      const a = Math.max(0, Math.sin(t * 2 + p.r * 40));
      blob(g, p.x, p.y, 8 * (1 + au.level), c[3], 0.8 * a * i);
    }
  },
  estrelas({ g, W, H, t, c, i, s, sp }) {
    blob(g, W * 0.7, H * 0.3, W * 0.5, c[1], 0.18 * i);
    for (const p of s.ps) {
      p.x -= (0.2 + p.z) * sp; if (p.x < 0) p.x = W;
      const tw = 0.5 + 0.5 * Math.sin(t * 3 + p.z * 40);
      g.fillStyle = `rgba(255,255,255,${(0.3 + 0.7 * p.z) * tw * i})`;
      g.fillRect(p.x, p.y, 1 + p.z * 1.4, 1 + p.z * 1.4);
    }
  },
  hex({ g, W, H, t, c, i, au }) {
    const r = 14; g.lineWidth = 1;
    for (let y = 0, row = 0; y < H + r; y += r * 1.5, row++) for (let x = (row % 2) * r * 0.87; x < W + r; x += r * 1.73) {
      const a = 0.5 + 0.5 * Math.sin(t * 1.5 - (x + y) * 0.02);
      g.strokeStyle = rgba(c[1 + (row % 3)], (0.08 + 0.4 * a) * i * (1 + au.level * 0.6));
      g.beginPath();
      for (let k = 0; k < 6; k++) { const an = (Math.PI / 3) * k + Math.PI / 6; g.lineTo(x + r * Math.cos(an) * 0.9, y + r * Math.sin(an) * 0.9); }
      g.closePath(); g.stroke();
    }
  },
  synth({ g, W, H, t, c, i, au }) {
    const hz = H * 0.5;
    blob(g, W / 2, hz, H * 0.3 * (1 + au.bass * 0.4), c[3], 0.7 * i);
    g.strokeStyle = rgba(c[1], 0.6 * i); g.lineWidth = 1;
    for (let k = -12; k <= 12; k++) { g.beginPath(); g.moveTo(W / 2 + k * 8, hz); g.lineTo(W / 2 + k * W * 0.18, H); g.stroke(); }
    for (let k = 0; k < 10; k++) {
      const p = (k / 10 + t * 0.12) % 1; const y = hz + (H - hz) * p * p;
      g.globalAlpha = p; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
    }
    g.globalAlpha = 1;
  },
  tunel({ g, W, H, t, c, i }) {
    for (let k = 0; k < 14; k++) {
      const p = (k / 14 + t * 0.08) % 1; const r = p * p * W * 0.9;
      g.strokeStyle = rgba(c[1 + (k % 3)], p * 0.8 * i); g.lineWidth = 1 + p * 3;
      g.beginPath(); g.ellipse(W / 2 + Math.sin(t * 0.5) * 10 * (1 - p), H / 2, r, r * 0.6, 0, 0, 7); g.stroke();
    }
  },
  ripples({ g, W, H, t, c, i, s, mx, my, au }) {
    if (!s.rip.length) for (let k = 0; k < 4; k++) s.rip.push({ x: R() * W, y: R() * H, a: t - k * 0.9 }); // já começa com algumas
    if (R() < 0.03 + au.bass * 0.1) s.rip.push({ x: R() * W, y: R() * H, a: t });
    if (mx >= 0 && (!s.lastM || t - s.lastM > 0.6)) { s.rip.push({ x: mx, y: my, a: t }); s.lastM = t; }
    s.rip = s.rip.filter((r) => t - r.a < 4).slice(-30);
    for (const r of s.rip) for (let k = 0; k < 3; k++) {
      const rr = (t - r.a) * 30 - k * 10;
      if (rr > 0) { g.lineWidth = 1.6; g.strokeStyle = rgba(c[2], (1 - (t - r.a) / 4) * 0.7 * i); g.beginPath(); g.ellipse(r.x, r.y, rr, rr * 0.5, 0, 0, 7); g.stroke(); }
    }
  },
  pontos({ g, W, H, t, c, i, au }) {
    for (let y = 8; y < H; y += 14) for (let x = 8; x < W; x += 14) {
      const d = Math.hypot(x - W / 2, y - H / 2); const a = 0.5 + 0.5 * Math.sin(d * 0.05 - t * 2);
      g.fillStyle = rgba(c[1 + (((x + y) / 14) | 0) % 3], (0.15 + 0.7 * a) * i);
      g.beginPath(); g.arc(x, y, 0.8 + a * 2 * (1 + au.level), 0, 7); g.fill();
    }
  },
  geo({ g, W, t, c, i, s }) {
    s.ps.slice(0, 18).forEach((p, k) => {
      const x = ((p.x + t * 10 * (p.z + 0.2)) % (W + 40)) - 20; const y = p.y + Math.sin(t + p.r * 9) * 10;
      g.save(); g.translate(x, y); g.rotate(t * (p.r - 0.5));
      g.strokeStyle = rgba(c[1 + (k % 3)], 0.6 * i); g.lineWidth = 1.5;
      g.beginPath();
      const n = 3 + (k % 3); const r = 6 + p.z * 12;
      for (let j = 0; j <= n; j++) g.lineTo(r * Math.cos((j / n) * 6.283), r * Math.sin((j / n) * 6.283));
      g.stroke(); g.restore();
    });
  },
  galaxia({ g, W, H, t, c, i }) {
    g.globalCompositeOperation = 'lighter';
    const n = 900; const k0 = 30 / Math.max(W, 200); // espiral com braços mais cheios, do tamanho da tela
    for (let k = 0; k < n; k++) {
      const arm = k % 3; const f = k / n; const d = f * W * 0.48;
      const a = d * k0 * 1.2 + arm * 2.09 + t * 0.2 + Math.sin(k * 12.9898) * 0.25;
      const sz = 1 + (1 - f) * 1.6;
      g.fillStyle = rgba(c[1 + arm], (0.35 + 0.45 * (1 - f)) * i);
      g.fillRect(W / 2 + Math.cos(a) * d, H / 2 + Math.sin(a) * d * 0.55, sz, sz);
    }
    blob(g, W / 2, H / 2, H * 0.25, c[3], 0.6 * i);
  },
  particulas({ g, W, H, c, i, s, sp, mx, my, au }) {
    const ps = s.ps.slice(0, 55);
    const v = sp * 2 * (1 + au.level * 2);
    for (const p of ps) {
      p.x += p.vx * v; p.y += p.vy * v;
      if (p.x < 0 || p.x > W) p.vx *= -1;
      if (p.y < 0 || p.y > H) p.vy *= -1;
      if (mx >= 0) { const dx = p.x - mx; const dy = p.y - my; const d = Math.hypot(dx, dy) || 1; if (d < 60) { p.x += dx / d; p.y += dy / d; } }
    }
    g.lineWidth = 1;
    for (let a = 0; a < ps.length; a++) for (let b = a + 1; b < ps.length; b++) {
      const d = Math.hypot(ps[a].x - ps[b].x, ps[a].y - ps[b].y);
      if (d < 70) { g.strokeStyle = rgba(c[2], (1 - d / 70) * 0.55 * i); g.beginPath(); g.moveTo(ps[a].x, ps[a].y); g.lineTo(ps[b].x, ps[b].y); g.stroke(); }
    }
    for (const p of ps) { g.fillStyle = rgba(c[1], 0.9); g.beginPath(); g.arc(p.x, p.y, 1.8, 0, 7); g.fill(); }
  },
  matriz({ g, H, t, c, i, s, sp }) {
    g.font = '10px monospace';
    s.cols.forEach((y, k) => {
      for (let j = 0; j < 8; j++) {
        g.fillStyle = rgba(j ? c[2] : '#ffffff', (1 - j / 8) * 0.8 * i);
        g.fillText(String.fromCharCode(0x30a0 + ((k * 7 + j + ((t * 10) | 0)) % 90)), k * 10, y - j * 11);
      }
      s.cols[k] = y > H + 90 ? -R() * 60 : y + (1.5 + (k % 5) * 0.4) * sp * 2;
    });
  },
  fluxo({ g, W, H, t, c, i, s, sp }) {
    g.fillStyle = rgba(c[0], 0.06); g.fillRect(0, 0, W, H); // rastro que some devagar
    g.lineWidth = 1.4;
    s.ps.forEach((p, k) => {
      const a = Math.sin(p.x * 0.02 + t * 0.3) * 2 + Math.cos(p.y * 0.025 - t * 0.2) * 2;
      const nx = p.x + Math.cos(a) * 2 * sp; const ny = p.y + Math.sin(a) * 2 * sp;
      g.strokeStyle = rgba(c[1 + (k % 3)], 0.8 * i);
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(nx, ny); g.stroke();
      p.x = nx; p.y = ny;
      if (p.x < 0 || p.x > W || p.y < 0 || p.y > H || R() < 0.005) { p.x = R() * W; p.y = R() * H; }
    });
  },
  circuito({ g, W, H, t, c, i, s, au }) {
    const st = 16;
    g.strokeStyle = rgba(c[1], 0.18 * i); g.lineWidth = 1;
    for (let x = 0; x < W; x += st) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (let y = 0; y < H; y += st) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.globalCompositeOperation = 'lighter';
    s.ps.slice(0, 24).forEach((p, k) => {
      const L = W + H; const q = (t * 40 * (0.5 + p.z) * (1 + au.level) + p.r * L) % L;
      const row = Math.round(p.y / st) * st; const col = Math.round(p.x / st) * st;
      blob(g, k % 2 ? q % W : col, k % 2 ? row : q % H, 8, c[2 + (k % 2)], 0.9 * i);
    });
  },
  arvore({ g, W, H, t, c }) {
    g.lineCap = 'round';
    const br = (x, y, len, ang, dp) => {
      if (dp > 10) return;
      const x2 = x + Math.cos(ang) * len; const y2 = y + Math.sin(ang) * len;
      g.strokeStyle = c[1 + Math.min(2, (dp / 4) | 0)];
      g.lineWidth = Math.max(0.6, (10 - dp) * 0.9);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
      const sw = Math.sin(t * 0.8 + dp * 0.4) * 0.12;
      br(x2, y2, len * 0.74, ang - 0.42 + sw, dp + 1);
      br(x2, y2, len * 0.72, ang + 0.38 + sw, dp + 1);
    };
    br(W / 2, H, H * 0.24, -Math.PI / 2 + Math.sin(t * 0.5) * 0.05, 0);
  },
  samambaia({ g, W, H, c, s }) {
    if (s.n == null || s.n > 400000) { g.fillStyle = c[0]; g.fillRect(0, 0, W, H); s.n = 0; s.fx = 0; s.fy = 0; }
    for (let k = 0; k < 2500; k++) {
      const r = R(); const x = s.fx; const y = s.fy; let nx; let ny;
      if (r < 0.01) { nx = 0; ny = 0.16 * y; } else if (r < 0.86) { nx = 0.85 * x + 0.04 * y; ny = -0.04 * x + 0.85 * y + 1.6; } else if (r < 0.93) { nx = 0.2 * x - 0.26 * y; ny = 0.23 * x + 0.22 * y + 1.6; } else { nx = -0.15 * x + 0.28 * y; ny = 0.26 * x + 0.24 * y + 0.44; }
      s.fx = nx; s.fy = ny;
      g.fillStyle = c[1 + (ny > 6 ? 2 : ny > 3 ? 1 : 0)];
      g.fillRect(W / 2 + nx * H * 0.09, H - ny * H * 0.095, 1, 1);
    }
    s.n += 2500;
  },
  sierp({ g, W, H, t, c, s }) {
    g.fillStyle = rgba(c[0], 0.14); g.fillRect(0, 0, W, H);
    const Rr = H * 0.48;
    const vs = [0, 1, 2].map((k) => [W / 2 + Rr * Math.cos(t * 0.2 + k * 2.094), H / 2 + Rr * Math.sin(t * 0.2 + k * 2.094)]);
    let p = s.p || [W / 2, H / 2];
    for (let k = 0; k < 3000; k++) {
      const j = (R() * 3) | 0;
      p = [(p[0] + vs[j][0]) / 2, (p[1] + vs[j][1]) / 2];
      g.fillStyle = c[1 + j]; g.fillRect(p[0], p[1], 1, 1);
    }
    s.p = p;
  },
};

// ---------- estilos de "um cálculo por ponto" (placa de vídeo, ou processador como reserva) ----------
const MCX = -0.743643887037151; const MCY = 0.13182590420533;
export const GLSL_LIB = `
float nt_div(float a, float b){ return abs(b) < 1e-9 ? 0.0 : a / b; }
float nt_mod(float a, float b){ return abs(b) < 1e-9 ? 0.0 : a - b * floor(a / b); }
float nt_smooth(float a, float b, float x){ float k = clamp(abs(b - a) < 1e-9 ? step(a, x) : (x - a) / (b - a), 0.0, 1.0); return k * k * (3.0 - 2.0 * k); }
float nt_hash(vec2 p){ return fract(sin(p.x * 127.1 + p.y * 311.7) * 43758.5453); }
float nt_noise(float x, float y){ vec2 i = floor(vec2(x, y)); vec2 f = fract(vec2(x, y)); vec2 u = f * f * (3.0 - 2.0 * f);
  float a = nt_hash(i), b = nt_hash(i + vec2(1.0, 0.0)), c = nt_hash(i + vec2(0.0, 1.0)), d = nt_hash(i + vec2(1.0, 1.0));
  return a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y; }
vec3 nt_pal(float v){ v = clamp(v, 0.0, 1.0) * 3.0; if (v < 1.0) return mix(u_c0, u_c1, v); if (v < 2.0) return mix(u_c1, u_c2, v - 1.0); return mix(u_c2, u_c3, v - 2.0); }
`;

/** Paleta em 0–1 (CPU), igual a nt_pal. pc = [[r,g,b] × 4]. */
export function palAt(pc, v) {
  const x = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0)) * 3;
  const k = Math.min(2, x | 0); const f = x - k;
  const a = pc[k]; const b = pc[k + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

const mandelZoom = (t) => { const z = (t * 0.35) % 11; return { sc: 1.6 * Math.exp(-z), it: Math.min(300, 60 + ((z * 18) | 0)) }; };

const PIX = {
  mandel: {
    glsl: `vec3 nt_style(vec2 p){ float z = mod(u_t * 0.35, 11.0); float sc = 1.6 * exp(-z); int it = int(min(300.0, 60.0 + z * 18.0));
      vec2 c = vec2(${MCX}, ${MCY}) + p * sc; vec2 q = vec2(0.0); int n = 0;
      for (int k = 0; k < 300; k++){ if (k >= it || dot(q, q) > 4.0) break; q = vec2(q.x*q.x - q.y*q.y, 2.0*q.x*q.y) + c; n = k; }
      if (n >= it - 1) return u_c0;
      float sm = float(n) + 1.0 - log(log(max(length(q), 1.0001))) / 0.6931;
      return nt_pal(0.15 + 0.85 * fract(sm * 0.03 + u_t * 0.05) * u_i); }`,
    cpu(x, y, k) {
      const { sc, it } = mandelZoom(k.t);
      const cx = MCX + x * sc; const cy = MCY + y * sc;
      let a = 0; let b = 0; let n = 0;
      for (; n < it && a * a + b * b < 4; n++) { const ta = a * a - b * b + cx; b = 2 * a * b + cy; a = ta; }
      if (n >= it) return k.pc[0];
      const sm = n + 1 - Math.log(Math.log(Math.max(1.0001, Math.sqrt(a * a + b * b)))) / Math.LN2;
      return palAt(k.pc, 0.15 + 0.85 * ((sm * 0.03 + k.t * 0.05) % 1) * k.i);
    },
  },
  julia: {
    glsl: `vec3 nt_style(vec2 p){ vec2 c = 0.7885 * vec2(cos(u_t * 0.25), sin(u_t * 0.25)) * (1.0 + u_graves * 0.04); vec2 q = p * 0.8; int n = 0;
      for (int k = 0; k < 90; k++){ if (dot(q, q) > 4.0) break; q = vec2(q.x*q.x - q.y*q.y, 2.0*q.x*q.y) + c; n = k; }
      return n >= 89 ? u_c0 : nt_pal(float(n) / 90.0 * 1.6 * u_i); }`,
    cpu(x, y, k) {
      const cr = 0.7885 * Math.cos(k.t * 0.25) * (1 + k.au.bass * 0.04); const ci = 0.7885 * Math.sin(k.t * 0.25) * (1 + k.au.bass * 0.04);
      let a = x * 0.8; let b = y * 0.8; let n = 0;
      for (; n < 70 && a * a + b * b < 4; n++) { const ta = a * a - b * b + cr; b = 2 * a * b + ci; a = ta; }
      return n >= 70 ? k.pc[0] : palAt(k.pc, (n / 70) * 1.6 * k.i);
    },
  },
  plasma: {
    glsl: `vec3 nt_style(vec2 p){ vec2 q = p * 3.0; float v = (sin(q.x * 1.6 + u_t) + sin(q.y * 2.0 - u_t * 0.7) + sin((q.x + q.y) * 1.2 + u_t * 0.5) + sin(length(q) * 2.4 - u_t)) / 4.0 + 0.5;
      return nt_pal(v) * (0.55 + 0.45 * u_i) * (1.0 + u_som * 0.3); }`,
    cpu(x, y, k) {
      const qx = x * 3; const qy = y * 3;
      const v = (Math.sin(qx * 1.6 + k.t) + Math.sin(qy * 2 - k.t * 0.7) + Math.sin((qx + qy) * 1.2 + k.t * 0.5) + Math.sin(Math.hypot(qx, qy) * 2.4 - k.t)) / 4 + 0.5;
      const c = palAt(k.pc, v); const m = (0.55 + 0.45 * k.i) * (1 + k.au.level * 0.3);
      return [c[0] * m, c[1] * m, c[2] * m];
    },
  },
};

/** Catálogo, na ordem da galeria. */
export const STYLES = [
  ['Suaves', [['aurora', 'Aurora'], ['malha', 'Malha de cores'], ['lava', 'Lava suave'], ['nebulosa', 'Nebulosa'], ['ceu', 'Céu do dia'], ['fitas', 'Fitas de seda'], ['raios', 'Raios de luz']]],
  ['Natureza', [['ondas', 'Ondas', { mouse: true }], ['chuva', 'Chuva'], ['neve', 'Neve'], ['bolhas', 'Bolhas'], ['vagalumes', 'Vaga-lumes'], ['estrelas', 'Estrelas']]],
  ['Geométricos', [['hex', 'Hexágonos'], ['synth', 'Grade retrô'], ['tunel', 'Túnel'], ['ripples', 'Gotas na água', { mouse: true }], ['pontos', 'Pontos em onda'], ['geo', 'Formas flutuantes'], ['galaxia', 'Galáxia']]],
  ['Tecnologia', [['particulas', 'Partículas', { mouse: true }], ['matriz', 'Chuva de código'], ['fluxo', 'Linhas de fluxo', { trail: true }], ['plasma', 'Plasma'], ['circuito', 'Circuito']]],
  ['Fractais', [['mandel', 'Mandelbrot'], ['julia', 'Julia'], ['arvore', 'Árvore fractal'], ['samambaia', 'Samambaia de Barnsley', { trail: true }], ['sierp', 'Triângulo de Sierpinski', { trail: true }]]],
  ['Sua', [['formula', 'Minha fórmula']]],
];

export const STYLE_INFO = {};
for (const [cat, list] of STYLES) for (const [id, name, extra = {}] of list) {
  STYLE_INFO[id] = { id, name, cat, kind: PIX[id] || id === 'formula' ? 'pixel' : '2d', draw: D2[id], pix: PIX[id], mouse: !!extra.mouse, trail: !!extra.trail };
}
export const STYLE_IDS = Object.keys(STYLE_INFO);
