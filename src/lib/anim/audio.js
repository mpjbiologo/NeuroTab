// NeuroTab — o fundo animado reagindo ao som (0.9.8.0).
//
// Três fontes, escolhidas pela pessoa (tudo desligado por padrão):
//   mic   — microfone (com permissão), analisado aqui mesmo na página;
//   tab   — o que toca numa aba do navegador (Chrome/Edge): a pessoa clica no ícone da NeuroTab na aba, o
//           documento invisível (offscreen) captura o som dela e manda só os níveis por um BroadcastChannel;
//   ponte — o som do computador (Windows), medido pela NeuroTab Ponte; também chegam só os níveis.
// Em nenhum caso o som é gravado, guardado ou enviado: só quatro números (volume, graves, médios, agudos).

export const CHANNEL = 'nt-audio';
export const SILENT = Object.freeze({ level: 0, bass: 0, mid: 0, treble: 0 });

/** Volume e faixas (0–1, sem normalizar) a partir do espectro do AnalyserNode (bytes 0–255). */
export function bandsFrom(freq, sampleRate, fftSize) {
  const hz = sampleRate / fftSize;
  const avg = (a, b) => {
    const i0 = Math.max(1, Math.floor(a / hz)); const i1 = Math.min(freq.length - 1, Math.ceil(b / hz));
    let s = 0; let n = 0;
    for (let i = i0; i <= i1; i++) { s += freq[i]; n++; }
    return n ? s / n / 255 : 0;
  };
  const bass = avg(20, 250); const mid = avg(250, 2000); const treble = avg(2000, 8000);
  return { level: bass * 0.45 + mid * 0.35 + treble * 0.2, bass, mid, treble };
}

/**
 * Suaviza e ajusta o ganho sozinho: sobe rápido, desce devagar; o pico recente vira o "100%", então
 * música baixa também mexe o fundo. sens (10–100) é a sensibilidade escolhida pela pessoa.
 */
export function createLeveler(sens = 60) {
  const cur = { level: 0, bass: 0, mid: 0, treble: 0 };
  const peak = { level: 0.05, bass: 0.05, mid: 0.05, treble: 0.05 };
  return {
    push(raw, dt = 1 / 30) {
      const gain = 0.5 + (sens / 100) * 1.5;
      for (const k of Object.keys(cur)) {
        const v = Math.max(0, Number(raw?.[k]) || 0);
        peak[k] = Math.max(v, peak[k] * Math.exp(-dt / 6), 0.04);
        const norm = Math.min(1, (v / peak[k]) * gain * (v > 0.01 ? 1 : 0));
        const a = norm > cur[k] ? 1 - Math.exp(-dt / 0.04) : 1 - Math.exp(-dt / 0.35);
        cur[k] += (norm - cur[k]) * a;
      }
      return { ...cur };
    },
    get: () => ({ ...cur }),
    setSens(s) { sens = s; },
  };
}

/**
 * Entrada de som para a página. levels() a cada quadro. Fontes tab/ponte chegam pelo BroadcastChannel; a da
 * Ponte também precisa de um "estou ouvindo" periódico para o fundo da extensão manter a Ponte medindo.
 * onState({ source, status, message }) informa a interface (ex.: "toque algo numa aba e clique no ícone").
 */
export function createAudioInput({ source = 'off', sens = 60, onState = () => {} } = {}) {
  const lev = createLeveler(sens);
  let raw = SILENT; let lastAt = 0;
  let ctx = null; let stream = null; let analyser = null; let freq = null;
  let ch = null; let keep = 0; let stopped = false;

  async function startMic() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
      ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 1024; analyser.smoothingTimeConstant = 0.6;
      src.connect(analyser); // não liga na saída: nada é tocado de volta
      freq = new Uint8Array(analyser.frequencyBinCount);
      onState({ source, status: 'on' });
    } catch (e) {
      onState({ source, status: 'error', message: e?.name === 'NotAllowedError' ? 'O microfone não foi permitido.' : 'Não deu para usar o microfone.' });
    }
  }
  function startChannel() {
    ch = new BroadcastChannel(CHANNEL);
    ch.onmessage = (e) => {
      const m = e.data;
      if (!m || m.src !== source || !Array.isArray(m.b)) return;
      raw = { level: +m.b[0] || 0, bass: +m.b[1] || 0, mid: +m.b[2] || 0, treble: +m.b[3] || 0 };
      lastAt = performance.now();
      if (m.state) onState({ source, status: m.state, message: m.message });
    };
    if (source === 'ponte') {
      const ping = () => chrome.runtime.sendMessage({ type: 'au:ponte', on: true }).then((r) => { if (r && !r.ok) onState({ source, status: 'error', message: r.error }); }).catch(() => {});
      ping();
      keep = setInterval(ping, 5000);
    } else {
      chrome.runtime.sendMessage({ type: 'au:tab-status' }).then((r) => onState({ source, status: r?.on ? 'on' : 'waiting', message: r?.title || '' })).catch(() => {});
    }
  }

  if (source === 'mic') startMic();
  else if (source === 'tab' || source === 'ponte') startChannel();

  let prev = performance.now();
  return {
    levels() {
      const now = performance.now();
      const dt = Math.min(0.1, (now - prev) / 1000); prev = now;
      if (analyser) { analyser.getByteFrequencyData(freq); raw = bandsFrom(freq, ctx.sampleRate, analyser.fftSize); lastAt = now; }
      const fresh = now - lastAt < 600 ? raw : SILENT;
      return lev.push(fresh, dt || 1 / 30);
    },
    setSens: (s) => lev.setSens(s),
    stop() {
      stopped = true;
      clearInterval(keep);
      ch?.close();
      stream?.getTracks().forEach((t) => t.stop());
      ctx?.close().catch(() => {});
    },
  };
}
