// NeuroTab — encomendas (0.9.8.1): acha códigos de rastreio num texto qualquer (lista colada, e-mail da loja,
// seleção do botão direito, voz) e reconhece a transportadora pelo formato. Puro, para os testes.

/** Transportadoras reconhecidas pelo formato do código. `site`: página da própria transportadora (quando há uma que aceita o código). */
export const CARRIERS = {
  correios: { name: 'Correios', icon: '🇧🇷', site: () => 'https://rastreamento.correios.com.br/app/index.php' },
  upu: { name: 'Correio internacional', icon: '🌍' },
  shopee: { name: 'Shopee (SPX)', icon: '🛍' },
  cainiao: { name: 'Cainiao (AliExpress)', icon: '📦', site: (c) => `https://global.cainiao.com/newDetail.htm?mailNoList=${encodeURIComponent(c)}` },
  yunexpress: { name: 'YunExpress', icon: '✈️' },
  jt: { name: 'J&T Express', icon: '🚚' },
  jadlog: { name: 'Jadlog', icon: '🚚' },
  mercadolivre: { name: 'Mercado Envios', icon: '🤝' },
  auto: { name: 'Outra transportadora', icon: '📦' },
};
export const CARRIER_IDS = Object.keys(CARRIERS);

// Correios de outros países pelo final do código (padrão UPU S10: AA123456789BR)
const POSTS = {
  CN: 'China Post', US: 'USPS', GB: 'Royal Mail', HK: 'Hongkong Post', SG: 'Singapore Post', NL: 'PostNL', DE: 'Deutsche Post',
  FR: 'La Poste', ES: 'Correos (Espanha)', PT: 'CTT (Portugal)', JP: 'Japan Post', KR: 'Korea Post', TW: 'Chunghwa Post',
  MY: 'Pos Malaysia', SE: 'PostNord', CH: 'Swiss Post', IT: 'Poste Italiane', AU: 'Australia Post', CA: 'Canada Post',
  BE: 'bpost', AR: 'Correo Argentino', MX: 'Correos de México', IL: 'Israel Post', TH: 'Thailand Post', IN: 'India Post',
};

/** Dígito verificador do padrão UPU S10 (os 8 números → o 9º). */
export function s10Check(digits8) {
  const w = [8, 6, 4, 2, 3, 5, 9, 7];
  let sum = 0;
  for (let i = 0; i < 8; i++) sum += Number(digits8[i]) * w[i];
  const r = 11 - (sum % 11);
  return r === 10 ? 0 : r === 11 ? 5 : r;
}
export const validS10 = (code) => {
  const m = /^[A-Z]{2}(\d{8})(\d)[A-Z]{2}$/.exec(code);
  return !!m && s10Check(m[1]) === Number(m[2]);
};

/** Nome para mostrar (com o país, nos correios de fora). */
export function carrierName(carrier, code = '') {
  if (carrier === 'upu') {
    const cc = String(code).slice(-2);
    return POSTS[cc] || `Correio (${cc})`;
  }
  return (CARRIERS[carrier] || CARRIERS.auto).name;
}

// Do mais específico para o mais geral. `ctx`: só vale se a linha falar da transportadora (evita confundir com CNPJ).
const RULES = [
  { carrier: 'shopee', re: /\bSPXBR\d{8,16}\b/g },
  { carrier: 'shopee', re: /\bBR\d{12,14}[A-Z]?\b/g },
  { carrier: 'cainiao', re: /\bLP\d{12,18}\b/g },
  { carrier: 'yunexpress', re: /\bYT\d{16}\b/g },
  { carrier: 'jt', re: /\bJT\d{12,14}\b/g },
  { carrier: 'mercadolivre', re: /\bMEL[A-Z0-9]{8,20}\b/g },
  { carrier: 's10', re: /\b[A-Z]{2}\d{9}[A-Z]{2}\b/g },
  { carrier: 'jadlog', re: /\b\d{14}\b/g, ctx: /jadlog/i },
];

// Palavras que costumam vir junto do código e não servem de apelido.
const LABEL = /\b(c[óo]digos?|cod\.?|rastreio|rastreamento|rastrear|rastreie|objeto|objetos|tracking|track|number|code|n[úu]mero|n[ºo°]\.?|pedido|encomenda|envio|seu|sua|meu|minha|is|your|el|su|seguimiento|paquete)\b/gi;

export function nickFrom(line, code) {
  let s = String(line || '');
  const i = s.toUpperCase().indexOf(code);
  if (i >= 0) s = s.slice(0, i) + ' ' + s.slice(i + code.length);
  s = s.replace(LABEL, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/[|•*:;#=()[\]{}<>"“”]+/g, ' ').replace(/\s+/g, ' ');
  for (let k = 0; k < 3; k++) { // sobra "— de" de "— código de rastreio": limpa até estabilizar
    s = s.replace(/^[\s,.\-–—/]+|[\s,.\-–—/]+$/g, '').trim()
      .replace(/^(de|do|da|dos|das|of|para|for)(\s+|$)/i, '').replace(/(^|\s+)(de|do|da|of|para|for)$/i, '').trim();
  }
  if (s.length < 2 || /^[\d\s.,-]+$/.test(s)) return '';
  return s.slice(0, 40);
}

/**
 * Acha os códigos num texto. Devolve [{ code, carrier, nick }] sem repetidos, na ordem em que aparecem.
 * `single`: o texto é só um código digitado (aceita formatos desconhecidos e S10 com dígito errado, com aviso).
 */
export function findCodes(text, { single = false } = {}) {
  const src = String(text ?? '').slice(0, 50_000);
  const out = [];
  const seen = new Set();
  for (const line of src.split(/\r?\n/)) {
    const up = line.toUpperCase();
    const taken = [];
    for (const r of RULES) {
      if (r.ctx && !r.ctx.test(line)) continue;
      r.re.lastIndex = 0;
      let m;
      while ((m = r.re.exec(up))) {
        const code = m[0];
        const at = m.index;
        if (taken.some(([a, b]) => at < b && at + code.length > a)) continue; // já pego por uma regra mais específica
        let carrier = r.carrier;
        if (carrier === 's10') {
          if (!validS10(code)) continue;
          carrier = code.endsWith('BR') ? 'correios' : 'upu';
        }
        taken.push([at, at + code.length]);
        if (seen.has(code)) continue;
        seen.add(code);
        out.push({ code, carrier, nick: nickFrom(line, code), at: out.length });
      }
    }
  }
  out.sort((a, b) => a.at - b.at);
  if (!out.length && single) {
    const code = src.trim().toUpperCase().replace(/\s+/g, '');
    if (/^[A-Z0-9-]{8,34}$/.test(code) && /\d/.test(code)) {
      const s10 = /^[A-Z]{2}\d{9}[A-Z]{2}$/.test(code);
      out.push({ code, carrier: s10 ? (code.endsWith('BR') ? 'correios' : 'upu') : 'auto', nick: '', warn: s10 ? 'check' : '' });
    }
  }
  return out.map(({ at, ...x }) => x);
}

/** Endereço para ver no site do 17TRACK (um ou vários de uma vez, até 40). */
export function trackUrl(codes, lang = 'pt') {
  const list = (Array.isArray(codes) ? codes : [codes]).filter(Boolean).slice(0, 40).map(encodeURIComponent);
  const l = /^en/.test(lang) ? 'en' : /^es/.test(lang) ? 'es' : 'pt';
  return `https://t.17track.net/${l}#nums=${list.join(',')}`;
}

/** Página da transportadora para o código, se houver uma conhecida; senão o 17TRACK. */
export function carrierUrl(carrier, code, lang) {
  return CARRIERS[carrier]?.site?.(code) || trackUrl(code, lang);
}

/**
 * Voz: "rastrear NB 123 456 789 BR fone" → junta os pedaços curtos do código ditado.
 * Devolve findCodes do texto já juntado (o resto das palavras vira o apelido).
 */
export function codesFromSpeech(text) {
  const direct = findCodes(text);
  if (direct.length) return direct;
  const toks = String(text || '').split(/\s+/).filter(Boolean);
  const out = []; let buf = [];
  const flush = () => { if (buf.length) { out.push(buf.join('')); buf = []; } };
  for (const w of toks) {
    if (/^[a-z0-9]{1,4}$/i.test(w) && (/\d/.test(w) || /^[a-z]{1,2}$/i.test(w) || buf.length)) buf.push(w);
    else { flush(); out.push(w); }
  }
  flush();
  const joined = out.join(' ');
  const f = findCodes(joined);
  if (f.length) return f;
  const cand = out.find((w) => /\d/.test(w) && w.length >= 8);
  return cand ? findCodes(cand, { single: true }).map((x) => ({ ...x, nick: nickFrom(joined, x.code) })) : [];
}
