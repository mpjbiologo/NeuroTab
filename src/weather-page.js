// Clima em tela cheia (0.9.3.9): as mesmas partes do widget, com 48 h, 14 dias, todas as fases da Lua
// e os alertas oficiais com as opções. #alertas leva direto aos alertas (clique na notificação).
import { h, toast } from './lib/ui.js';
import { loadData, saveData } from './lib/store.js';
import { initI18n, t } from './lib/i18n.js';
import { startIconizer } from './lib/icons.js';
import { getWeather } from './lib/weather.js';
import { renderWeather } from './widgets/weather-views.js';

let data;
const body = document.getElementById('wxBody');
const env = {
  compact: false,
  state: {},
  getSettings: () => data.settings,
  async saveSettings(p) { Object.assign(data.settings, p); await saveData(data); },
  toast,
  repaint: () => paint(),
};

async function paint() {
  data = await loadData();
  const place = data.settings.places?.[0];
  document.getElementById('wxTitle').textContent = place ? `${t('Clima')} · ${place.name}` : t('Clima');
  if (!place) {
    body.replaceChildren(h('p', {}, t('Defina a sua cidade no widget Clima ou no relógio da nova aba.')));
    return;
  }
  await renderWeather(body, env);
  if (location.hash === '#alertas') body.querySelector('.wx-alerts')?.scrollIntoView({ block: 'start' });
}

(async () => {
  data = await loadData();
  initI18n(data.settings.lang);
  startIconizer();
  document.title = `NeuroTab — ${t('Clima')}`;
  document.getElementById('wxRefresh').addEventListener('click', async () => {
    const place = data.settings.places?.[0];
    if (place) await getWeather(place, { force: true });
    paint();
  });
  await paint();
  setInterval(paint, 30 * 60e3);
})();
