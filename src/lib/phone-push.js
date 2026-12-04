// NeuroTab — do computador para o celular (0.9.7.1, #93), pelo app NeuroTab Connect e a Ponte (rede local).
// - "📱 Enviar para o celular" (botão direito): página, link ou texto chegam ao app com uma notificação.
// - Lembretes e compromissos dos próximos dias vão como uma lista que o app agenda no próprio celular,
//   e por isso tocam na hora mesmo com o computador desligado.
// - Opcional: o que for copiado no celular e mandado para cá entra direto na área de transferência do computador.
// Puro (sem chrome.*), para os testes.

export const PHONE_OUT_KEY = 'nt_phone_out'; // o que foi mandado e o celular ainda pode buscar (a Ponte só guarda na memória)
export const PHONE_APP_DEFAULT = { alerts: true, autoCopy: false, desk: true };
export const ALERT_DAYS = 7;
const OUT_DAYS = 3;
const OUT_MAX = 30;

export function sanitizePhoneApp(x) {
  const o = x && typeof x === 'object' ? x : {};
  return { alerts: o.alerts !== false, autoCopy: o.autoCopy === true, desk: o.desk !== false }; // desk: avisar neste computador as notificações do celular (0.9.7.2)
}

const clip = (s, n) => String(s ?? '').replace(/\s+$/g, '').slice(0, n);

/** O que vai ao celular: texto, link ou trecho. `push: true` = o app avisa (não é só a área de transferência espelhada). */
export function pushPayload({ text = '', title = '', url = '' } = {}, me = {}, now = Date.now(), id = '') {
  const u = /^https?:\/\//i.test(url) ? url.slice(0, 4000) : '';
  const body = clip(text, 20_000).trim();
  const t = clip(title, 200).trim();
  const out = u ? (t && t !== u ? `${t}\n${u}` : u) : body;
  if (!out) return null;
  return {
    v: 1, id: id || `push-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`, at: now,
    from: { id: String(me.id || '').slice(0, 80), name: String(me.name || 'Computador').slice(0, 60) },
    kind: 'text', text: out, title: t || (u ? '' : body.split('\n')[0].slice(0, 80)), url: u, push: true,
  };
}

/** Caixa de saída: só os últimos dias e no máximo 30 (o celular busca a cada 15 min). */
export function keepOut(list, now = Date.now()) {
  return (Array.isArray(list) ? list : []).filter((p) => p && p.id && now - (Number(p.at) || 0) < OUT_DAYS * 864e5).slice(0, OUT_MAX);
}

/**
 * Próximos avisos para o celular agendar: lembretes (itens com remindAt, não concluídos) e compromissos da agenda
 * com aviso. `occurrences` = eventsBetween(cal, from, to) já calculado; `titleOf` = displayTitle.
 */
export function phoneAlerts({ items = [], occurrences = [], now = Date.now(), days = ALERT_DAYS, titleOf = (it) => it.title || '', locale = 'pt-BR' } = {}) {
  const until = now + days * 864e5;
  const out = [];
  for (const it of items) {
    if (!it?.remindAt || it.done || it.remindAt < now - 60e3 || it.remindAt > until) continue;
    const title = clip(titleOf(it) || it.text || 'Lembrete', 200);
    const text = clip(it.text && it.text !== title ? it.text : it.summary || '', 500);
    out.push({ id: `rem-${it.id}-${it.remindAt}`, at: it.remindAt, title: `⏰ ${title}`, text, kind: 'remind' });
  }
  for (const o of occurrences) {
    if (o?.ev?.alarm == null) continue;
    const at = o.start - o.ev.alarm * 60e3;
    if (at < now - 60e3 || at > until || o.start < now) continue;
    const when = new Date(o.start).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    const place = o.ev.location ? ` · ${o.ev.location}` : '';
    out.push({ id: `cal-${o.calendar?.id || ''}|${o.ev.id}|${o.key}`, at, title: `📅 ${clip(o.ev.title || 'Compromisso', 180)}`, text: clip(`${when}${place}`, 500), kind: 'event' });
  }
  return out.sort((a, b) => a.at - b.at).slice(0, 200);
}

/** Assinatura da lista (só manda de novo quando muda). */
export const alertsSig = (list) => list.map((a) => `${a.id}@${a.at}:${a.title}`).join('\n');
