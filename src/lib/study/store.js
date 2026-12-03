// NeuroTab — Modo Estudante (0.9.5): leitura e gravação (chrome.storage.local, só neste computador).
import { STUDY_KEY, sanitizeStudy, emptyStudy } from './model.js';

export async function loadStudy() {
  const raw = (await chrome.storage.local.get(STUDY_KEY))[STUDY_KEY];
  return raw ? sanitizeStudy(raw) : emptyStudy();
}

export async function saveStudy(st) {
  await chrome.storage.local.set({ [STUDY_KEY]: sanitizeStudy(st) });
}
