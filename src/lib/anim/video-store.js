// NeuroTab — vídeo de fundo (0.9.8.0). Fica guardado só neste computador, no armazenamento privado da
// extensão (OPFS), fora do backup (pode ser grande). Um vídeo só: escolher outro substitui.
export const VIDEO_MAX = 300 * 1024 * 1024; // 300 MB
const FILE = 'wallpaper-video';

export const hasVideoStore = () => typeof navigator !== 'undefined' && typeof navigator.storage?.getDirectory === 'function';

async function dir() {
  if (!hasVideoStore()) throw new Error('Este navegador não guarda vídeos para o fundo.');
  return navigator.storage.getDirectory();
}

/** Guarda o arquivo escolhido. Devolve { name, size }. */
export async function saveVideo(file) {
  if (!file || !/^video\//.test(file.type || '')) throw new Error('Escolha um arquivo de vídeo (MP4, WebM…).');
  if (file.size > VIDEO_MAX) throw new Error('Vídeo grande demais (máximo 300 MB).');
  const d = await dir();
  const fh = await d.getFileHandle(FILE, { create: true });
  const w = await fh.createWritable();
  await w.write(file);
  await w.close();
  return { name: String(file.name || 'vídeo').slice(0, 120), size: file.size };
}

/** O vídeo guardado como File (ou null). */
export async function loadVideo() {
  try {
    const d = await dir();
    const fh = await d.getFileHandle(FILE);
    const f = await fh.getFile();
    return f.size ? f : null;
  } catch {
    return null;
  }
}

export async function removeVideo() {
  try { const d = await dir(); await d.removeEntry(FILE); } catch { /* já não existia */ }
}
