// NeuroTab — Configurações → Layout → Montar meu layout (0.9.4.3).
import { t } from './lib/i18n.js';
import { reapplyLayout, undoLayout, hasLayoutUndo } from './lib/layout-apply.js';
import { applyLook } from './lib/theme.js';

export function setupLayoutQuiz({ data, reload, toast }) {
  const info = document.getElementById('layoutPrefsInfo');
  const reBtn = document.getElementById('layoutReapply');
  const undoBtn = document.getElementById('layoutUndo');
  const paint = async () => {
    const p = data().settings.layoutPrefs;
    if (reBtn) reBtn.disabled = !p;
    if (info) info.textContent = p ? `${t('Preferências guardadas em')} ${new Date(p.at).toLocaleDateString()}.` : t('Ainda sem preferências: responda o questionário primeiro.');
    if (undoBtn) undoBtn.hidden = !(await hasLayoutUndo());
  };
  reBtn?.addEventListener('click', async () => {
    if (!confirm(t('Refazer o layout com as suas preferências guardadas? Tema, fundo, widgets e atalhos podem mudar (dá para desfazer).'))) return;
    const r = await reapplyLayout();
    if (!r) return;
    await reload();
    applyLook(r.settings);
    toast(t('Layout atualizado com as suas preferências.'));
    paint();
  });
  undoBtn?.addEventListener('click', async () => {
    if (await undoLayout()) { await reload(); applyLook(data().settings); toast(t('Voltou ao layout de antes.')); }
    paint();
  });
  addEventListener('nt-page', (e) => { if (e.detail === 'layout') paint(); });
  paint();
  return { paint };
}
