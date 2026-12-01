// Clima completo (0.9.3.9): agora, alertas oficiais, 48 h, 14 dias, Sol, Lua e qualidade do ar.
// Usado pelo widget Clima (compacto) e pela página em tela cheia (src/weather.html).
// env = { compact, getSettings, saveSettings(partial), toast, openPage(hash) }
import { h } from '../lib/ui.js';
import { t, LOCALE } from '../lib/i18n.js';
import { getWeather, getAirQuality, wxIcon, wxDesc } from '../lib/weather.js';
import { moonPhase, upcomingPhases, moonSVG, hm, goldenHours, windDir, uvLevel, aqiLevel } from '../lib/astro.js'; // goldenHours: checa se há nascer/pôr
import { storedAlerts, refreshCivilAlerts, alertsConfig, SEVERITY, REFRESH_MS } from '../lib/civil-alerts.js';
import { hasFeature, requestFeature } from '../lib/permissions.js';

const r0 = (v) => (Number.isFinite(v) ? Math.round(v) : '–');
const n1 = (v) => (Number.isFinite(v) ? v.toLocaleString(LOCALE, { maximumFractionDigits: 1 }) : '–');
const svgEl = (markup) => document.importNode(new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement, true);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Horário local de uma string "2026-12-01T05:12" do Open-Meteo (já no fuso da cidade). */
const localTime = (s) => (s ? String(s).slice(11, 16) : '–');
/** "05:12" + 60 → "06:12" (horário da cidade, sem depender do fuso deste computador). */
const addMin = (hhmmS, m) => { const [a, b] = String(hhmmS).split(':').map(Number); if (!Number.isFinite(a)) return '–'; const x = (((a * 60 + b + m) % 1440) + 1440) % 1440; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
const localDate = (s) => new Date(`${String(s).slice(0, 10)}T12:00`);

function section(title, ...kids) {
  return h('section', { class: 'wxs' }, title ? h('h4', { class: 'wxs-h' }, t(title)) : null, ...kids.filter(Boolean));
}

// ---------- agora ----------
function nowBlock(d, place) {
  const c = d.current;
  const uv = uvLevel(c.uv_index);
  const cell = (ic, label, value, cls = '') => h('div', { class: `wx-cell ${cls}` }, h('span', { class: 'wx-cell-k' }, ic, ' ', t(label)), h('b', {}, value));
  return h('div', { class: 'wx-nowbox' },
    h('div', { class: 'wx-now' },
      h('div', { class: 'wx-ic' }, wxIcon(c.weather_code, c.is_day)),
      h('div', {},
        h('div', { class: 'wx-t' }, `${r0(c.temperature_2m)}°`),
        h('div', { class: 'wx-d' }, `${t(wxDesc(c.weather_code))} · ${place.name}`),
        h('div', { class: 'wx-d' }, `${t('Máx.')} ${r0(d.daily.temperature_2m_max[0])}° · ${t('Mín.')} ${r0(d.daily.temperature_2m_min[0])}° · ${t('Chuva hoje')} ${d.daily.precipitation_probability_max?.[0] ?? 0}%`))),
    h('div', { class: 'wx-grid' },
      cell('🌡️', 'Sensação', `${r0(c.apparent_temperature)}°`),
      cell('💧', 'Umidade', `${r0(c.relative_humidity_2m)}%`),
      cell('🌬️', 'Vento', `${r0(c.wind_speed_10m)} km/h ${windDir(c.wind_direction_10m)}`),
      Number.isFinite(c.wind_gusts_10m) ? cell('💨', 'Rajadas', `${r0(c.wind_gusts_10m)} km/h`) : null,
      Number.isFinite(c.uv_index) ? cell('🔆', 'UV', `${n1(c.uv_index)} · ${t(uv[0])}`, `lv-${uv[1]}`) : null,
      Number.isFinite(c.pressure_msl) ? cell('🧭', 'Pressão', `${r0(c.pressure_msl)} hPa`) : null,
      Number.isFinite(c.visibility) ? cell('👁️', 'Visibilidade', `${n1(c.visibility / 1000)} km`) : null,
      Number.isFinite(c.cloud_cover) ? cell('☁️', 'Nuvens', `${r0(c.cloud_cover)}%`) : null,
      Number.isFinite(c.dew_point_2m) ? cell('🌫️', 'Ponto de orvalho', `${r0(c.dew_point_2m)}°`) : null,
    ));
}

// ---------- hora a hora: temperatura (linha) e chance de chuva (barras) ----------
export function hourlySVG(d, hours = 24, { w = 720, hh = 150 } = {}) {
  const H = d.hourly;
  if (!H?.time?.length) return null;
  const n = Math.min(hours, H.time.length);
  const temps = H.temperature_2m.slice(0, n);
  const rain = (H.precipitation_probability || []).slice(0, n);
  const lo = Math.min(...temps) - 1;
  const hi = Math.max(...temps) + 1;
  const pad = 16;
  const top = 22;
  const base = hh - 22;
  const X = (i) => pad + (i * (w - pad * 2)) / Math.max(1, n - 1);
  const Y = (v) => base - ((v - lo) / (hi - lo || 1)) * (base - top - 6);
  const bw = Math.max(2, (w - pad * 2) / n - 2);
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${hh}" class="wx-hourly" role="img" aria-label="${esc(t('Temperatura e chance de chuva nas próximas horas'))}">`];
  rain.forEach((p, i) => { if (p > 0) { const bh = (p / 100) * (base - top); parts.push(`<rect class="rain" x="${(X(i) - bw / 2).toFixed(1)}" y="${(base - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="1.5"><title>${esc(`${H.time[i].slice(11, 16)} · ${t('chuva')} ${p}%`)}</title></rect>`); } });
  parts.push(`<path class="temp" d="${temps.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('')}" fill="none" stroke-width="2.2" stroke-linejoin="round"/>`);
  const step = n > 30 ? 4 : n > 16 ? 3 : 2;
  temps.forEach((v, i) => {
    if (i % step) return;
    parts.push(`<circle class="dot" cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="2.5"/><text class="tv" x="${X(i).toFixed(1)}" y="${(Y(v) - 7).toFixed(1)}" text-anchor="middle">${Math.round(v)}°</text>`);
    parts.push(`<text class="tl" x="${X(i).toFixed(1)}" y="${hh - 6}" text-anchor="middle">${H.time[i].slice(11, 13)}h</text>`);
  });
  parts.push('</svg>');
  return parts.join('');
}

// ---------- 14 dias ----------
function daysBlock(d, count) {
  const D = d.daily;
  const n = Math.min(count, D.time.length);
  const lo = Math.min(...D.temperature_2m_min.slice(0, n));
  const hi = Math.max(...D.temperature_2m_max.slice(0, n));
  const span = hi - lo || 1;
  return h('div', { class: 'wx-week' }, ...D.time.slice(0, n).map((day, i) => {
    const dt = localDate(day);
    const wd = i === 0 ? t('Hoje') : i === 1 ? t('Amanhã') : dt.toLocaleDateString(LOCALE, { weekday: 'short' }).replace('.', '');
    const left = ((D.temperature_2m_min[i] - lo) / span) * 100;
    const width = ((D.temperature_2m_max[i] - D.temperature_2m_min[i]) / span) * 100;
    const mm = D.precipitation_sum?.[i];
    return h('div', { class: 'wx-day', title: `${dt.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })} · ${t(wxDesc(D.weather_code[i]))}` },
      h('span', { class: 'wd' }, wd, h('small', {}, dt.toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit' }))),
      h('span', { class: 'ic' }, wxIcon(D.weather_code[i])),
      h('span', { class: 'rain' + ((D.precipitation_probability_max?.[i] ?? 0) >= 50 ? ' hi' : '') }, `💧${D.precipitation_probability_max?.[i] ?? 0}%`, Number.isFinite(mm) && mm >= 0.1 ? h('small', {}, ` ${n1(mm)} mm`) : ''),
      h('span', { class: 'lo' }, `${r0(D.temperature_2m_min[i])}°`),
      h('span', { class: 'bar' }, h('i', { style: `left:${left.toFixed(1)}%;width:${Math.max(4, width).toFixed(1)}%` })),
      h('span', { class: 'hi' }, `${r0(D.temperature_2m_max[i])}°`),
      h('span', { class: 'wind' }, Number.isFinite(D.wind_speed_10m_max?.[i]) ? `🌬️ ${r0(D.wind_speed_10m_max[i])} ${windDir(D.wind_direction_10m_dominant?.[i])}` : ''));
  }));
}

// ---------- Sol e Lua ----------
function sunBlock(d) {
  const D = d.daily;
  if (!D.sunrise?.[0]) return null;
  const g = goldenHours(D.sunrise[0], D.sunset[0]);
  const rise = new Date(D.sunrise[0]);
  const set = new Date(D.sunset[0]);
  const tz = d.timezone;
  const nowThere = new Date(new Date().toLocaleString('en-US', { timeZone: tz || undefined }));
  const p = Math.min(1, Math.max(0, (nowThere - rise) / (set - rise)));
  const up = nowThere > rise && nowThere < set;
  const tomorrowRise = D.sunrise[1] ? localTime(D.sunrise[1]) : null;
  const diff = D.daylight_duration?.[1] && D.daylight_duration?.[0] ? Math.round((D.daylight_duration[1] - D.daylight_duration[0]) / 60) : null;
  return h('div', { class: 'wx-sun' },
    h('div', { class: 'wx-arc', title: up ? `${Math.round(p * 100)}% ${t('do dia claro')}` : t('O Sol está abaixo do horizonte') },
      svgEl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 64"><path class="arc" d="M6 60 A54 54 0 0 1 114 60" fill="none" stroke-width="2" stroke-dasharray="3 4"/>${up ? `<circle class="sun" cx="${(60 - 54 * Math.cos(Math.PI * p)).toFixed(1)}" cy="${(60 - 54 * Math.sin(Math.PI * p)).toFixed(1)}" r="6"/>` : ''}<line class="hz" x1="0" y1="60" x2="120" y2="60"/></svg>`)),
    h('div', { class: 'wx-kv' },
      h('div', {}, '🌅 ', t('Nascer'), h('b', {}, localTime(D.sunrise[0]))),
      h('div', {}, '🌇 ', t('Pôr'), h('b', {}, localTime(D.sunset[0]))),
      D.daylight_duration?.[0] ? h('div', {}, '⏱️ ', t('Dia claro'), h('b', {}, hm(D.daylight_duration[0])), diff ? h('small', { class: 'muted' }, ` (${diff > 0 ? '+' : '−'}${Math.abs(diff)} min ${t('amanhã')})`) : '') : null,
      g ? h('div', { title: t('Aproximada: a primeira hora depois do nascer e a última antes do pôr do sol') }, '📸 ', t('Hora dourada'), h('b', {}, `${t('até')} ${addMin(localTime(D.sunrise[0]), 60)} · ${t('desde')} ${addMin(localTime(D.sunset[0]), -60)}`)) : null,
      tomorrowRise ? h('div', { class: 'muted small' }, `${t('Amanhã nasce às')} ${tomorrowRise}`) : null,
      Number.isFinite(D.uv_index_max?.[0]) ? h('div', {}, '🔆 ', t('UV máximo hoje'), h('b', {}, `${n1(D.uv_index_max[0])} · ${t(uvLevel(D.uv_index_max[0])[0])}`)) : null));
}

function moonBlock(place, { full = false } = {}) {
  const now = new Date();
  const m = moonPhase(now);
  const next = upcomingPhases(now);
  const fmt = (dt) => dt.toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' }).replace('.', '') + (full ? ` ${dt.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })}` : '');
  return h('div', { class: 'wx-moon' },
    h('div', { class: 'wx-moon-pic', title: `${t(m.name)} · ${Math.round(m.illum * 100)}%` }, svgEl(moonSVG(m.frac, { size: full ? 96 : 64, south: +place.lat < 0 }))),
    h('div', { class: 'wx-kv' },
      h('div', {}, h('b', { class: 'big' }, t(m.name))),
      h('div', {}, `${Math.round(m.illum * 100)}% ${t('iluminada')} · ${n1(m.age)} ${t('dias')}`),
      ...(full ? next : next.filter((x) => x.id === 'full' || x.id === 'new')).map((x) => h('div', { class: 'small' }, `${x.emoji} ${t(x.name)}: `, h('b', {}, fmt(x.date))))));
}

// ---------- qualidade do ar ----------
function aqBlock(aq) {
  const c = aq?.current;
  if (!c) return h('p', { class: 'muted small' }, t('Sem dados de qualidade do ar agora.'));
  const lv = aqiLevel(c.european_aqi);
  const pollen = [['grass_pollen', 'Gramíneas'], ['birch_pollen', 'Bétula'], ['alder_pollen', 'Amieiro'], ['olive_pollen', 'Oliveira'], ['ragweed_pollen', 'Ambrósia'], ['mugwort_pollen', 'Artemísia']]
    .filter(([k]) => Number.isFinite(c[k]) && c[k] > 0);
  return h('div', { class: 'wx-aq' },
    h('div', { class: `wx-aqi lv-${lv?.[1] || 'ok'}` }, h('b', {}, r0(c.european_aqi)), h('span', {}, `${t('Ar')} ${t(lv?.[0] || '')}`)),
    h('div', { class: 'wx-kv' },
      h('div', {}, 'PM2,5 ', h('b', {}, `${n1(c.pm2_5)} µg/m³`)),
      h('div', {}, 'PM10 ', h('b', {}, `${n1(c.pm10)} µg/m³`)),
      Number.isFinite(c.ozone) ? h('div', {}, 'O₃ ', h('b', {}, `${r0(c.ozone)} µg/m³`)) : null,
      Number.isFinite(c.nitrogen_dioxide) ? h('div', {}, 'NO₂ ', h('b', {}, `${r0(c.nitrogen_dioxide)} µg/m³`)) : null,
      pollen.length ? h('div', {}, '🌼 ', t('Pólen'), ': ', h('b', {}, pollen.map(([k, l]) => `${t(l)} ${r0(c[k])}`).join(' · '))) : null,
      h('div', { class: 'muted small' }, t('Índice europeu (EAQI): até 40 é bom. Pólen só existe para a Europa.'))));
}

// ---------- alertas oficiais ----------
function alertCard(a, { open = false } = {}) {
  const sev = SEVERITY[a.severity] || SEVERITY.Unknown;
  const when = [a.effective && new Date(a.effective), a.expires && new Date(a.expires)].map((x) => (x && !Number.isNaN(+x) ? x.toLocaleString(LOCALE, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : null));
  return h('details', { class: `wx-alert sev-${sev.cls}`, open },
    h('summary', {}, h('span', { class: 'sev' }, t(sev.label)), h('b', {}, a.event || a.headline), h('small', {}, ` · ${a.source}`)),
    a.headline && a.headline !== a.event ? h('p', {}, a.headline) : null,
    a.description ? h('p', { class: 'small' }, a.description) : null,
    a.instruction ? h('p', { class: 'small' }, h('b', {}, `${t('O que fazer')}: `), a.instruction) : null,
    h('p', { class: 'muted small' }, [when[0] && `${t('Desde')} ${when[0]}`, when[1] && `${t('até')} ${when[1]}`, a.sender].filter(Boolean).join(' · '),
      a.web && /^https:\/\//.test(a.web) ? [' · ', h('a', { href: a.web, target: '_blank', rel: 'noopener' }, t('Fonte oficial'))] : ''));
}

async function alertsBlock(env, place, { full }) {
  const cfg = alertsConfig(env.getSettings());
  const box = h('div', { class: 'wx-alerts' });
  const granted = await hasFeature('civilalerts');
  if (!cfg.on || !granted) {
    if (!full) return null;
    box.append(h('p', { class: 'small' }, t('Receba aqui (e por notificação) os alertas oficiais da Defesa Civil — os mesmos do SMS 40199 e do WhatsApp — e os avisos do INMET para a sua cidade.')),
      h('button', { type: 'button', class: 'btn', onclick: async () => {
        if (!(await requestFeature('civilalerts'))) { env.toast(t('Sem permissão para ler os alertas.')); return; }
        await env.saveSettings({ weatherAlerts: { ...cfg, on: true } });
        env.repaint();
      } }, `⚠️ ${t('Ligar alertas')}`),
      h('p', { class: 'muted small' }, t('Nada sobre você é enviado: a NeuroTab baixa a lista nacional e filtra pela sua cidade. Não substitui o SMS 40199 nem o alerta no celular.')));
    return box;
  }
  let st = await storedAlerts();
  if (Date.now() - (st.at || 0) > REFRESH_MS || st.place !== place.name) {
    try { await refreshCivilAlerts(place, { idap: cfg.idap, inmet: cfg.inmet }); st = await storedAlerts(); } catch { /* sem conexão: mostra o que tinha */ }
  }
  const list = st.list || [];
  if (list.length) box.append(...list.map((a, i) => alertCard(a, { open: full && i === 0 })));
  else if (full) box.append(h('p', { class: 'muted small' }, `✅ ${t('Nenhum alerta oficial ativo para')} ${place.name}.`));
  if (full) {
    box.append(h('p', { class: 'muted small' }, `${t('Conferido às')} ${st.at ? new Date(st.at).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' }) : '–'}`,
      st.errors?.length ? ` · ⚠️ ${st.errors.join('; ')}` : ''));
    const minSel = h('select', { 'aria-label': t('Notificar a partir de') }, ...['Minor', 'Moderate', 'Severe', 'Extreme'].map((k) => new Option(t(SEVERITY[k].label), k)));
    minSel.value = cfg.min;
    const opt = (k, label) => h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!cfg[k], onchange: async (e) => { await env.saveSettings({ weatherAlerts: { ...alertsConfig(env.getSettings()), [k]: e.target.checked } }); } }), ' ', t(label));
    minSel.addEventListener('change', async () => env.saveSettings({ weatherAlerts: { ...alertsConfig(env.getSettings()), min: minSel.value } }));
    box.append(h('div', { class: 'row wx-alert-cfg' }, opt('notify', 'Notificar'), h('label', { class: 'chk' }, t('a partir de'), ' ', minSel), opt('idap', 'Defesa Civil'), opt('inmet', 'INMET'),
      h('button', { type: 'button', class: 'linkish', onclick: async () => { await env.saveSettings({ weatherAlerts: { ...alertsConfig(env.getSettings()), on: false } }); env.repaint(); } }, t('Desligar alertas'))));
  }
  return list.length || full ? box : null;
}

/** Monta o clima completo dentro de `body`. */
export async function renderWeather(body, env) {
  const s = env.getSettings();
  const place = s.places?.[0];
  if (!place) return false;
  const full = !env.compact;
  const d = await getWeather(place);
  if (!d) { body.replaceChildren(h('p', { class: 'muted' }, t('Não foi possível carregar o clima.'))); return true; }
  const aqOk = await hasFeature('airquality');
  const aq = aqOk ? await getAirQuality(place) : null;
  const alerts = await alertsBlock(env, place, { full });
  const days = env.state?.days || (full ? 14 : 7);
  const week = h('div');
  const paintWeek = (n) => {
    week.replaceChildren(...[daysBlock(d, n), d.daily.time.length > 7 && !full ? h('button', { type: 'button', class: 'linkish', onclick: () => { env.state.days = n === 7 ? 14 : 7; paintWeek(env.state.days); } }, n === 7 ? `＋ ${t('14 dias')}` : `− ${t('7 dias')}`) : null].filter(Boolean));
  };
  paintWeek(days);
  const hourly = hourlySVG(d, full ? 48 : 24, { w: full ? 960 : 520, hh: full ? 170 : 130 });
  const aqSec = aqOk ? aqBlock(aq) : h('button', { type: 'button', class: 'linkish', onclick: async () => { if (await requestFeature('airquality')) env.repaint(); } }, `🌫️ ${t('Mostrar a qualidade do ar')}`);
  body.replaceChildren(...[
    alerts ? section(full ? 'Alertas oficiais' : null, alerts) : null,
    nowBlock(d, place),
    hourly ? section(full ? 'Próximas 48 horas' : 'Próximas 24 horas', h('div', { class: 'wx-hourly-wrap' }, svgEl(hourly))) : null,
    section(full ? 'Próximos 14 dias' : null, week),
    h('div', { class: 'wx-pair' }, section('Sol', sunBlock(d)), section('Lua', moonBlock(place, { full }))),
    section('Qualidade do ar', aqSec),
    h('p', { class: 'muted small wx-src' }, `Open-Meteo${aqOk ? ' · Open-Meteo Air Quality' : ''} · ${t('Lua calculada aqui')}`),
  ].filter(Boolean));
  return true;
}
