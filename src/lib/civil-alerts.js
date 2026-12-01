// Alertas oficiais para a cidade principal (0.9.3.9): Defesa Civil (IDAP, o mesmo canal do SMS 40199 e do
// WhatsApp, em CAP 1.2) e avisos meteorológicos do INMET. Desligados por padrão; pedem permissão aos dois sites.
// Nada sobre a pessoa é enviado: baixamos o feed nacional e filtramos aqui pela área do alerta.
// Roda também no service worker, então o XML é lido com expressões regulares (lá não há DOMParser).

export const IDAP_FEED = 'https://idapfile.mdr.gov.br/idap/api/rss/cap';
export const INMET_FEED = 'https://apiprevmet3.inmet.gov.br/avisos/ativos';
export const ALERTS_KEY = 'nt_civil_alerts';
export const REFRESH_MS = 15 * 60e3;
export const ALERTS_DEFAULT = { on: false, idap: true, inmet: true, notify: true, min: 'Moderate' };
export const alertsConfig = (settings) => ({ ...ALERTS_DEFAULT, ...(settings?.weatherAlerts || {}) });

export const SEVERITY = {
  Extreme: { n: 4, label: 'Extremo', cls: 'extreme' },
  Severe: { n: 3, label: 'Alto', cls: 'severe' },
  Moderate: { n: 2, label: 'Moderado', cls: 'moderate' },
  Minor: { n: 1, label: 'Baixo', cls: 'minor' },
  Unknown: { n: 0, label: 'Aviso', cls: 'unknown' },
};

// ---------- XML mínimo ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export function decode(s) {
  return String(s ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m))
    .trim();
}
const tagRe = (name, flags = 'i') => new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`, flags);
export const tag = (xml, name) => { const m = String(xml || '').match(tagRe(name)); return m ? m[1] : ''; };
export const tags = (xml, name) => [...String(xml || '').matchAll(tagRe(name, 'gi'))].map((m) => m[1]);
const text = (xml, name) => decode(tag(xml, name));
const stripHtml = (s) => decode(s).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n\s+/g, '\n').trim();

/** Normaliza nomes para comparar ("São João del-Rei" → "sao joao del rei"). */
export const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// ---------- geometria ----------
/** "lat,lon lat,lon ..." (CAP) → [[lat, lon], ...] */
export function parsePolygon(s) {
  return String(s || '').trim().split(/\s+/).map((p) => p.split(',').map(Number)).filter((p) => p.length >= 2 && p.every(Number.isFinite));
}
/** Ponto dentro do polígono (raio par-ímpar). */
export function inPolygon([lat, lon], poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i];
    const [yj, xj] = poly[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** "lat,lon raio_km" (CAP circle). */
export function inCircle([lat, lon], s) {
  const m = String(s || '').trim().match(/^(-?[\d.]+),(-?[\d.]+)\s+([\d.]+)$/);
  if (!m) return false;
  const [la, lo, r] = [+m[1], +m[2], +m[3]];
  const R = 6371;
  const dLa = ((lat - la) * Math.PI) / 180;
  const dLo = ((lon - lo) * Math.PI) / 180;
  const a = Math.sin(dLa / 2) ** 2 + Math.cos((la * Math.PI) / 180) * Math.cos((lat * Math.PI) / 180) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a)) <= r;
}

// ---------- CAP 1.2 ----------
/** Lê um documento CAP (texto XML) → alerta normalizado, ou null. */
export function parseCap(xml, source = 'Defesa Civil') {
  const alert = tag(xml, 'alert') || (/<(?:[\w-]+:)?identifier>/i.test(xml) ? xml : '');
  if (!alert) return null;
  const info = tags(alert, 'info').find((i) => /pt/i.test(text(i, 'language')) || !text(i, 'language')) || tag(alert, 'info');
  const areas = tags(info, 'area').map((a) => ({
    desc: text(a, 'areaDesc'),
    polygons: tags(a, 'polygon').map((p) => parsePolygon(decode(p))).filter((p) => p.length >= 3),
    circles: tags(a, 'circle').map(decode),
    geocodes: tags(a, 'geocode').map((g) => ({ name: text(g, 'valueName'), value: text(g, 'value') })),
  }));
  const sev = text(info, 'severity');
  return {
    id: text(alert, 'identifier') || text(info, 'headline'),
    sender: text(info, 'senderName') || text(alert, 'sender'),
    source,
    sent: text(alert, 'sent'),
    msgType: text(alert, 'msgType') || 'Alert',
    status: text(alert, 'status') || 'Actual',
    references: text(alert, 'references'),
    event: text(info, 'event'),
    severity: SEVERITY[sev] ? sev : 'Unknown',
    urgency: text(info, 'urgency'),
    headline: text(info, 'headline') || text(info, 'event'),
    description: stripHtml(tag(info, 'description')),
    instruction: stripHtml(tag(info, 'instruction')),
    effective: text(info, 'effective') || text(info, 'onset') || text(alert, 'sent'),
    expires: text(info, 'expires'),
    web: text(info, 'web'),
    areas,
  };
}

/** Itens de um feed RSS ou Atom: devolve { cap (XML embutido) ou link }. */
export function feedItems(xml) {
  const list = tags(xml, 'entry').length ? tags(xml, 'entry') : tags(xml, 'item');
  return list.map((it) => {
    const inline = /<(?:[\w-]+:)?alert[\s>]/i.test(it) ? it : /&lt;(?:[\w-]+:)?alert[\s&]/i.test(it) ? decode(tag(it, 'content') || tag(it, 'description')) : '';
    const href = (it.match(/<link[^>]*href="([^"]+)"/i) || [])[1] || decode(tag(it, 'link'));
    return { cap: inline, link: decode(href), title: text(it, 'title') };
  });
}

/** "Itaúna - MG, Divinópolis/MG" → ['itauna', 'divinopolis'] (só o nome da cidade, sem o estado). */
export const cityList = (s) => String(s || '').split(/[,;|\n]+|\s+e\s+/).map((p) => norm(p.split(/\s[-–]\s|\/|\(/)[0])).filter(Boolean);

/** O alerta atinge o lugar? Polígono, círculo ou, sem geometria, o nome da cidade na descrição da área. */
export function affects(alert, place) {
  if (!alert || !place) return false;
  const pt = [+place.lat, +place.lon];
  const city = norm(place.name);
  return alert.areas.some((a) => a.polygons.some((p) => inPolygon(pt, p))
    || a.circles.some((c) => inCircle(pt, c))
    || (!a.polygons.length && !a.circles.length && city && cityList(a.desc).includes(city)));
}

const live = (a, now) => a.status === 'Actual' && (!a.expires || Date.parse(a.expires) > now);

/** Junta os alertas: tira os cancelados/atualizados e os vencidos; o mais recente de cada um fica. */
export function consolidate(alerts, now = Date.now()) {
  const gone = new Set();
  for (const a of alerts) {
    if (a.msgType === 'Cancel' || a.msgType === 'Update') {
      for (const ref of a.references.split(/\s+/)) { const id = ref.split(',')[1]; if (id) gone.add(id); }
    }
  }
  const byId = new Map();
  for (const a of alerts) {
    if (a.msgType === 'Cancel' || gone.has(a.id) || !live(a, now)) continue;
    const prev = byId.get(a.id);
    if (!prev || Date.parse(a.sent) > Date.parse(prev.sent)) byId.set(a.id, a);
  }
  return [...byId.values()].sort((x, y) => SEVERITY[y.severity].n - SEVERITY[x.severity].n || Date.parse(y.sent) - Date.parse(x.sent));
}

// ---------- INMET (JSON de avisos ativos) ----------
const INMET_SEV = { 'perigo potencial': 'Moderate', perigo: 'Severe', 'grande perigo': 'Extreme' };
const UF = { acre: 'AC', alagoas: 'AL', amapa: 'AP', amazonas: 'AM', bahia: 'BA', ceara: 'CE', 'distrito federal': 'DF', 'espirito santo': 'ES', goias: 'GO', maranhao: 'MA', 'mato grosso': 'MT', 'mato grosso do sul': 'MS', 'minas gerais': 'MG', para: 'PA', paraiba: 'PB', parana: 'PR', pernambuco: 'PE', piaui: 'PI', 'rio de janeiro': 'RJ', 'rio grande do norte': 'RN', 'rio grande do sul': 'RS', rondonia: 'RO', roraima: 'RR', 'santa catarina': 'SC', 'sao paulo': 'SP', sergipe: 'SE', tocantins: 'TO' };

/**
 * Avisos do INMET ({ hoje: [...], futuro: [...] }). O formato não é documentado, então a leitura é defensiva:
 * a cidade entra pela lista de municípios do aviso (nome + estado) ou pelo polígono, quando houver.
 */
export function parseInmet(json, place, now = Date.now()) {
  const list = [...(json?.hoje || []), ...(json?.futuro || [])].filter((x) => x && typeof x === 'object');
  const city = norm(place?.name);
  const uf = UF[norm(String(place?.region || '').split(',')[0])] || '';
  const out = [];
  for (const a of list) {
    const states = String(a.estados || a.estado || '').toUpperCase();
    const poly = parsePolygon(String(a.poligono || a.polygon || '').replace(/;/g, ' '));
    const hitPoly = poly.length >= 3 && place && inPolygon([+place.lat, +place.lon], poly);
    const hitName = city && cityList(a.municipios || a.municipio || '').includes(city) && (!uf || !states || states.includes(uf));
    if (!hitPoly && !hitName) continue;
    const sev = INMET_SEV[norm(a.severidade || a.descricao_severidade || '')] || 'Moderate';
    const fim = a.fim || a.data_fim;
    const exp = fim ? Date.parse(String(fim).replace(' ', 'T')) : NaN;
    if (Number.isFinite(exp) && exp < now) continue;
    out.push({
      id: `inmet-${a.id ?? a.id_aviso ?? norm(a.descricao) + a.inicio}`,
      sender: 'INMET', source: 'INMET', sent: String(a.inicio || a.data_inicio || ''), msgType: 'Alert', status: 'Actual', references: '',
      event: String(a.descricao || a.evento || 'Aviso meteorológico'), severity: sev, urgency: '',
      headline: `${a.descricao || 'Aviso meteorológico'}${a.severidade ? ` — ${a.severidade}` : ''}`,
      description: stripHtml(a.riscos || ''), instruction: stripHtml(a.instrucoes || ''),
      effective: String(a.inicio || '').replace(' ', 'T'), expires: Number.isFinite(exp) ? new Date(exp).toISOString() : '',
      web: a.id ? `https://alertas2.inmet.gov.br/${a.id}` : 'https://alertas2.inmet.gov.br/', areas: [],
    });
  }
  return out;
}

// ---------- busca ----------
async function getText(url, timeout = 15000) {
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.text();
  } finally { clearTimeout(tm); }
}

/** Baixa os feeds e devolve { list (só o que atinge o lugar), errors }. */
export async function fetchCivilAlerts(place, { idap = true, inmet = true, now = Date.now() } = {}) {
  const errors = [];
  const caps = [];
  if (idap) {
    try {
      const items = feedItems(await getText(IDAP_FEED));
      const links = [];
      for (const it of items) {
        if (it.cap) { const a = parseCap(it.cap); if (a) caps.push(a); } else if (it.link) links.push(it.link);
      }
      for (const url of links.slice(0, 60)) { // sem CAP embutido: lê o documento de cada item (limitado)
        try { const a = parseCap(await getText(url, 8000)); if (a) caps.push(a); } catch { /* um item fora não derruba o resto */ }
      }
    } catch (e) { errors.push(`Defesa Civil: ${e.message}`); }
  }
  let list = consolidate(caps, now).filter((a) => affects(a, place));
  if (inmet) {
    try { list = list.concat(parseInmet(JSON.parse(await getText(INMET_FEED)), place, now)); } catch (e) { errors.push(`INMET: ${e.message}`); }
  }
  return { list: list.sort((x, y) => SEVERITY[y.severity].n - SEVERITY[x.severity].n), errors };
}

/**
 * Atualiza o que está guardado e devolve os alertas NOVOS (para notificar uma vez só).
 * Guarda { at, place, list, seen, errors } em nt_civil_alerts.
 */
export async function refreshCivilAlerts(place, opts = {}) {
  const prev = (await chrome.storage.local.get(ALERTS_KEY))[ALERTS_KEY] || {};
  const r = await fetchCivilAlerts(place, opts);
  // se um feed falhou, mantém os alertas dele que ainda valem
  const keepOld = (prev.list || []).filter((a) => r.errors.some((e) => e.startsWith(a.source === 'INMET' ? 'INMET' : 'Defesa')) && (!a.expires || Date.parse(a.expires) > Date.now()));
  const list = [...r.list, ...keepOld.filter((a) => !r.list.some((b) => b.id === a.id))];
  const seen = new Set(prev.seen || []);
  const fresh = list.filter((a) => !seen.has(a.id));
  fresh.forEach((a) => seen.add(a.id));
  await chrome.storage.local.set({ [ALERTS_KEY]: { at: Date.now(), place: place?.name || '', list, seen: [...seen].slice(-300), errors: r.errors } });
  return { list, fresh, errors: r.errors };
}

export async function storedAlerts() {
  const s = (await chrome.storage.local.get(ALERTS_KEY))[ALERTS_KEY];
  if (!s) return { at: 0, list: [], errors: [] };
  return { ...s, list: (s.list || []).filter((a) => !a.expires || Date.parse(a.expires) > Date.now()) };
}

/** Texto curto da notificação. */
export function notifyText(a) {
  const sev = SEVERITY[a.severity] || SEVERITY.Unknown;
  return { title: `⚠️ ${a.source}: ${a.event || a.headline}`.slice(0, 120), message: `${sev.label} · ${a.headline}${a.instruction ? ` — ${a.instruction}` : ''}`.slice(0, 250) };
}
