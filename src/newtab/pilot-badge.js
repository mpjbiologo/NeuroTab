// NeuroTab — selo do NeuroPilot no 🧩 (0.9.4, #8): quantas sugestões pedem atenção.
// Não abre nada sozinho; o título do botão diz quantas são e onde vê-las (widget Sugestões).
import { S, bus } from './state.js';
import { $ } from '../lib/ui.js';
import { t } from '../lib/i18n.js';
import { PILOT_KEY } from '../lib/pilot.js';
import { FIN_KEY } from '../lib/finance/model.js';
import { currentSuggestions } from '../lib/pilot-run.js';

let timer = 0;

export async function paintPilotBadge() {
  const btn = $('#editLayout');
  if (!btn || !S.data) return;
  const { list, prefs } = await currentSuggestions({ data: S.data, items: S.items });
  const n = prefs.on && prefs.badge ? list.length : 0;
  const urgent = list.some((s) => s.urgency >= 3);
  if (n) {
    btn.dataset.pilot = n > 9 ? '9+' : String(n);
    btn.classList.toggle('pilot-urgent', urgent);
    const hasWidget = (S.data.settings.widgets || []).some((w) => w.id === 'pilot');
    btn.title = `${t('Organizar widgets')} · 🧭 ${n} ${t(n === 1 ? 'sugestão do NeuroPilot' : 'sugestões do NeuroPilot')}${hasWidget ? '' : ` (${t('adicione o widget Sugestões para ver')})`}`;
  } else {
    delete btn.dataset.pilot;
    btn.classList.remove('pilot-urgent');
    btn.title = t('Organizar widgets');
  }
}

const soon = () => { clearTimeout(timer); timer = setTimeout(() => paintPilotBadge().catch(() => {}), 300); };

export function setupPilotBadge() {
  soon();
  bus.on('brain.changed', soon);
  bus.on('data.changed', soon);
  chrome.storage.onChanged.addListener((c, area) => { if ((area === 'local' && (c[PILOT_KEY] || c[FIN_KEY])) || area === 'session') soon(); });
  setInterval(soon, 5 * 60e3);
}
