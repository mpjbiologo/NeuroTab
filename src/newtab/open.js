// NeuroTab — Abrir endereços a partir da nova aba (#70): pesquisas na web em nova aba (opção, ligada por padrão);
// atalhos seguem "Abrir atalhos em nova aba".
import { S } from './state.js';

// Pesquisa na internet sempre pelo buscador padrão do navegador (API chrome.search), respeitando a escolha da
// pessoa nas configurações do navegador — exigência da Chrome Web Store para novas abas com pesquisa.
export function webSearch(text, newTab = S.data.settings.searchNewTab !== false) {
  const q = String(text || '').trim();
  if (!q) return;
  return chrome.search.query({ text: q, disposition: newTab ? 'NEW_TAB' : 'CURRENT_TAB' });
}

export function openUrl(url, { search = false } = {}) {
  const s = S.data.settings;
  const newTab = search ? s.searchNewTab !== false : !!s.openInNewTab;
  if (!newTab) { location.href = url; return; }
  if (globalThis.chrome?.tabs?.create) chrome.tabs.create({ url, active: true });
  else window.open(url, '_blank', 'noopener');
}
