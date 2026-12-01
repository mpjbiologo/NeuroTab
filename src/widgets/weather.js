// Widget: clima detalhado da cidade principal (a mesma do relógio).
import { h } from '../lib/ui.js';
import { requestFeature } from '../lib/permissions.js';
import { getWeather, searchCities } from '../lib/weather.js';
import { renderWeather } from './weather-views.js';
import { ALERTS_KEY } from '../lib/civil-alerts.js';
import { uid } from '../lib/store.js';
import { getHgWeather, cityFromIp } from '../lib/datahub/hub.js';
import { MOON } from '../lib/datahub/sources.js';
import { getKeys } from '../lib/datahub/keys.js';
import { hasFeature } from '../lib/permissions.js';

function hgExtra(hg) {
  if (!hg) return null;
  const today = hg.days?.[0] || {};
  const parts = [today.rainProb != null ? `🌧️ Chuva hoje ${today.rainProb}%` : '', hg.sunrise ? `🌅 ${hg.sunrise}` : '', hg.sunset ? `🌇 ${hg.sunset}` : '', MOON[hg.moon] || ''].filter(Boolean);
  parts.push(`HG Brasil${hg.stale ? ' · desatualizado' : ''}`);
  return { parts, title: 'Dados extras da HG Brasil (com a sua chave)' };
}

export default {
  id: 'weather',
  title: 'Clima',
  icon: '🌤️',
  description: 'Clima completo da cidade principal: agora, 48 horas, 14 dias, Sol, fases da Lua, qualidade do ar e alertas da Defesa Civil.',
  defaultW: 4,
  mount(el, ctx) {
    const body = h('div');
    const env = {
      compact: true,
      state: {},
      getSettings: () => ctx.settings,
      saveSettings: (p) => ctx.saveSettings(p),
      toast: ctx.toast,
      repaint: () => load(),
    };
    ctx.actions.append(
      h('button', { title: 'Abrir em tela cheia', 'aria-label': 'Abrir em tela cheia', onclick: () => chrome.tabs.create({ url: chrome.runtime.getURL('src/weather.html') }) }, '⤢'),
      h('button', { title: 'Trocar cidade', onclick: () => askCity() }, '📍'));
    el.append(body);

    function askCity(msg) {
      const input = h('input', { type: 'text', placeholder: 'Sua cidade (ex.: Itaúna)', value: ctx.settings.places?.[0]?.name || '' });
      const list = h('div', { class: 'items' });
      const go = async () => {
        const q = input.value.trim();
    // Firefox: pede o consentimento de localização aqui, no clique (no Chrome/Edge não aparece nada).
    const allowed = q ? await requestFeature('weather') : false;
        if (!q) return;
    if (!allowed) { list.replaceChildren(h('p', { class: 'muted' }, 'Sem permissão para enviar a localização ao serviço de clima.')); return; }
        list.replaceChildren(h('p', { class: 'muted' }, 'Buscando…'));
        try {
          const res = await searchCities(q);
          list.replaceChildren(...res.map((c) => h('div', { class: 'item', onclick: async () => {
            const places = [...(ctx.settings.places || [])];
            places[0] = { ...c, id: places[0]?.id || uid() };
            await ctx.saveSettings({ places });
            load();
          } }, h('span', { class: 'ic' }, '📍'), h('div', { class: 'body' }, h('div', { class: 'tt' }, c.name), h('div', { class: 'tx' }, [c.region, c.country].filter(Boolean).join(' · '))))));
          if (!res.length) list.replaceChildren(h('p', { class: 'muted' }, 'Cidade não encontrada.'));
        } catch {
          list.replaceChildren(h('p', { class: 'muted' }, 'Sem conexão.'));
        }
      };
      input.addEventListener('keydown', (e) => e.key === 'Enter' && go());
      // 📍 Sugerir pela localização do IP (HG Brasil, com a chave da pessoa): só no clique, gasta 1 das 100 consultas do mês.
      const ipBtn = h('button', { class: 'btn sm', id: 'wxIp', hidden: true, title: 'Usa a sua chave da HG Brasil: 1 das 100 consultas grátis do mês.', onclick: async () => {
        ipBtn.disabled = true;
        list.replaceChildren(h('p', { class: 'muted' }, 'Procurando pela localização da sua internet…'));
        try {
          const c = await cityFromIp(ctx.settings);
          list.replaceChildren(h('p', { class: 'muted small' }, 'Pelo seu IP (pode ser a cidade do provedor):'), h('div', { class: 'item', onclick: async () => {
            const places = [...(ctx.settings.places || [])];
            places[0] = { id: places[0]?.id || uid(), name: c.name, region: [c.region, c.country].filter(Boolean).join(', '), country: c.country, lat: c.lat, lon: c.lon, tz: null };
            await ctx.saveSettings({ places });
            load();
          } }, h('span', { class: 'ic' }, '📍'), h('div', { class: 'body' }, h('div', { class: 'tt' }, c.name), h('div', { class: 'tx' }, [c.region, c.country].filter(Boolean).join(' · ')))));
        } catch (e) { list.replaceChildren(h('p', { class: 'muted' }, e.message || 'Não deu para descobrir a cidade.')); }
        ipBtn.disabled = false;
      } }, '📍 Sugerir pela minha internet');
      (async () => { ipBtn.hidden = !((await getKeys()).hg && (await hasFeature('hgbrasil').catch(() => false))); })();
      body.replaceChildren(h('p', { class: 'muted' }, msg || 'Escolha a cidade:'), h('div', { class: 'row-input' }, input, h('button', { class: 'btn', onclick: go }, 'Buscar')), ipBtn, list);
      input.focus();
    }

    async function load() {
      const place = ctx.settings.places?.[0];
      if (!place) return askCity('Defina sua cidade para ver o clima.');
      const d = await getWeather(place);
      // HG Brasil (opcional, com a chave da pessoa): chance de chuva, sol e lua.
      const hg = ctx.settings.datahub?.weather === 'hg' ? await getHgWeather(place, ctx.settings).catch(() => null) : null;
      if (!d && !hg) { body.replaceChildren(h('p', { class: 'muted' }, 'Não foi possível carregar o clima.')); return; }
      if (!d) {
        body.replaceChildren(h('div', { class: 'wx-now' }, h('div', {}, h('div', { class: 'wx-t' }, `${Math.round(hg.temp)}°`), h('div', { class: 'wx-d' }, `${hg.desc || ''} · ${place.name}`))), hgExtra(hg) && h('div', { class: 'wx-extra' }, ...hgExtra(hg).parts.map((x) => h('span', {}, x))));
        return;
      }
      await renderWeather(body, env);
      const ex = hgExtra(hg); // HG Brasil (opcional): os dados dela continuam aparecendo
      if (ex) body.append(h('div', { class: 'wx-extra', title: ex.title || '' }, ...ex.parts.map((x) => h('span', {}, x))));
    }
    load();
    const off = ctx.on('data', () => load());
    // alertas novos (vindos do fundo) aparecem sem esperar a próxima meia hora
    const onStore = (ch, area) => { if (area === 'local' && ch[ALERTS_KEY]) load(); };
    chrome.storage.onChanged.addListener(onStore);
    const t = setInterval(load, 30 * 60e3);
    return { destroy: () => { clearInterval(t); off(); chrome.storage.onChanged.removeListener(onStore); } };
  },
};
