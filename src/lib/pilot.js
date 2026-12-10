// NeuroTab — NeuroPilot (0.9.4, #8): sugestões proativas locais, sem IA.
//
// Motor puro e testável: recebe os dados (itens do cérebro, finanças, agora) e devolve sugestões
// explicáveis, cada uma com origem, motivo e ação. Não lê o DOM nem os widgets; quem chama
// (o widget "Sugestões", o selo do 🧩 e o service worker) junta os dados e guarda o estado.
//
// Estado (nt_pilot, só neste computador): adiadas, dispensadas, silenciadas e um histórico mínimo
// (regra, ação e quando — nunca o conteúdo do item).
import { billsToRemind, budgetStatus, monthOf, today as finToday } from './finance/model.js';
import { fmtMoney } from './finance/money.js';
import { actionOf, isActive } from './parcels/model.js';

export const PILOT_KEY = 'nt_pilot';

/** Regras, na ordem em que aparecem nas configurações. */
export const RULES = {
  overdue: { icon: '⚠️', label: 'Tarefas e lembretes atrasados' },
  due: { icon: '⏰', label: 'Prazos chegando' },
  bills: { icon: '🧾', label: 'Contas a pagar vencendo' },
  budget: { icon: '📊', label: 'Orçamento perto do limite' },
  noTime: { icon: '🕓', label: 'Tarefas sem data' },
  stale: { icon: '🗂️', label: 'Notas, ideias e fontes paradas' },
  study: { icon: '🎓', label: 'Estudos: revisões, cronograma e provas' },
  receipts: { icon: '📄', label: 'Comprovantes nas imagens para lançar' },
  agenda: { icon: '📅', label: 'Compromissos da agenda chegando' },
  parcels: { icon: '📦', label: 'Encomendas que pedem ação' },
  habits: { icon: '🔥', label: 'Sequência de hábitos em risco' },
  weather: { icon: '☔', label: 'Chuva na hora de um compromisso' },
};

/** Escolhas das configurações (0.9.8.3, #138). */
export const AGENDA_LEAD = [30, 60, 120, 240]; // minutos antes de um compromisso
export const AGENDA_URGENT = [15, 30, 60]; // a partir de quantos minutos fica urgente
export const HABIT_STREAKS = [1, 3, 7]; // sequência mínima que vale avisar
const RAIN_PROB = 60; // % de chance de chuva que vale avisar

export const PILOT_DEFAULT = {
  on: true,
  rules: { overdue: true, due: true, bills: true, budget: true, noTime: true, stale: true, study: true, receipts: true, agenda: true, parcels: true, habits: true, weather: true },
  dueHours: 24, // avisa de um prazo a partir de quantas horas antes (24 = "1 dia antes e no dia")
  staleDays: 30, // nota/ideia/fonte sem mexer há quantos dias
  notify: false, // notificação do sistema para o urgente (uma por dia)
  badge: true, // selo com o número de sugestões no 🧩
  agendaLead: 120, // compromisso aparece a partir de quantos minutos antes
  agendaUrgent: 30, // e fica urgente a partir de quantos minutos antes
  habitHour: 20, // a partir de que hora avisa do hábito que falta
  habitStreak: 3, // só quando a sequência tem pelo menos isso de dias
  phone: false, // o urgente também vai para o celular (app NeuroTab Connect)
  learn: true, // aprende com o que você faz com as sugestões
};

const bool = (v, d) => (typeof v === 'boolean' ? v : d);
const num = (v, min, max, d) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Math.round(Number(v)))) : d);

export function sanitizePilot(o) {
  const r = o && typeof o === 'object' ? o : {};
  const rules = {};
  for (const k of Object.keys(RULES)) rules[k] = bool(r.rules?.[k], PILOT_DEFAULT.rules[k]);
  return {
    on: bool(r.on, PILOT_DEFAULT.on),
    rules,
    dueHours: [12, 24, 48, 72].includes(Number(r.dueHours)) ? Number(r.dueHours) : PILOT_DEFAULT.dueHours,
    staleDays: num(r.staleDays, 7, 365, PILOT_DEFAULT.staleDays),
    notify: bool(r.notify, PILOT_DEFAULT.notify),
    badge: bool(r.badge, PILOT_DEFAULT.badge),
    agendaLead: AGENDA_LEAD.includes(Number(r.agendaLead)) ? Number(r.agendaLead) : PILOT_DEFAULT.agendaLead,
    agendaUrgent: AGENDA_URGENT.includes(Number(r.agendaUrgent)) ? Number(r.agendaUrgent) : PILOT_DEFAULT.agendaUrgent,
    habitHour: num(r.habitHour, 17, 23, PILOT_DEFAULT.habitHour),
    habitStreak: HABIT_STREAKS.includes(Number(r.habitStreak)) ? Number(r.habitStreak) : PILOT_DEFAULT.habitStreak,
    phone: bool(r.phone, PILOT_DEFAULT.phone),
    learn: bool(r.learn, PILOT_DEFAULT.learn),
  };
}

export const emptyState = () => ({ snoozed: {}, dismissed: {}, muted: {}, history: [], notified: '' });

export function sanitizeState(o) {
  const r = o && typeof o === 'object' ? o : {};
  const map = (m) => Object.fromEntries(Object.entries(m && typeof m === 'object' ? m : {}).filter(([k, v]) => typeof k === 'string' && Number.isFinite(v)).slice(-500));
  return {
    snoozed: map(r.snoozed),
    dismissed: map(r.dismissed),
    muted: map(r.muted),
    history: Array.isArray(r.history) ? r.history.filter((h) => h && typeof h.rule === 'string' && typeof h.act === 'string' && Number.isFinite(h.at)).slice(-HISTORY_MAX) : [],
    notified: typeof r.notified === 'string' ? r.notified : '',
  };
}

const H = 3600e3;
const D = 24 * H;
export const HISTORY_MAX = 300; // ações guardadas (só regra, ação e quando)
export const HISTORY_DAYS = 60;
const MAX_PER_RULE = { noTime: 3, stale: 3 };

const isTaskLike = (it) => it.type === 'task' || !!it.remindAt;
const title = (it) => {
  if (it.title) return it.title;
  const first = (it.text || '').split('\n').find((l) => l.trim()) || it.pageTitle || it.url || '';
  return first.length > 70 ? first.slice(0, 68) + '…' : first || 'Sem título';
};

/** Distância curta e neutra de idioma: "10 min", "5 h", "3 d" (as frases em volta são traduzidas por padrões). */
export function span(ms, now) {
  const a = Math.abs(ms - now);
  return a < H ? `${Math.max(1, Math.round(a / 60e3))} min` : a < D ? `${Math.round(a / H)} h` : `${Math.round(a / D)} d`;
}

/**
 * Gera as sugestões. Cada uma: { key, rule, icon, title, why, from, urgency (1..3), target }.
 * `key` muda quando o motivo muda (ex.: o prazo foi trocado), para a sugestão voltar.
 * target: { kind: 'item', id } | { kind: 'bill', id, key } | { kind: 'budget', cat }
 */
export function computeSuggestions({ items = [], fin = null, study = null, receipts = null, events = null, parcels = null, habits = null, rain = null, now = Date.now(), prefs = PILOT_DEFAULT, money = {} } = {}) {
  const p = sanitizePilot(prefs);
  if (!p.on) return [];
  const out = [];
  const on = (r) => p.rules[r];
  const startToday = new Date(now); startToday.setHours(0, 0, 0, 0);
  const endToday = startToday.getTime() + D - 1;

  for (const it of items) {
    if (!isTaskLike(it) || it.done) continue;
    if (it.remindAt && it.remindAt < now && on('overdue')) {
      out.push({ key: `overdue:${it.id}:${it.remindAt}`, rule: 'overdue', icon: '⚠️', title: title(it), why: `Atrasado há ${span(it.remindAt, now)}.`, from: 'Lembretes e tarefas', urgency: now - it.remindAt > D ? 3 : 2, target: { kind: 'item', id: it.id }, at: it.remindAt });
    } else if (it.remindAt && it.remindAt >= now && on('due') && (it.remindAt - now <= p.dueHours * H || it.remindAt <= endToday)) {
      out.push({ key: `due:${it.id}:${it.remindAt}`, rule: 'due', icon: '⏰', title: title(it), why: it.remindAt <= endToday ? `Vence hoje, em ${span(it.remindAt, now)}.` : `Vence em ${span(it.remindAt, now)}.`, from: 'Lembretes e tarefas', urgency: it.remindAt <= endToday ? 2 : 1, target: { kind: 'item', id: it.id }, at: it.remindAt });
    }
  }

  if (on('noTime')) {
    items.filter((it) => it.type === 'task' && !it.done && !it.remindAt && now - (it.createdAt || now) > 2 * D)
      .sort((a, b) => a.createdAt - b.createdAt).slice(0, MAX_PER_RULE.noTime)
      .forEach((it) => out.push({ key: `noTime:${it.id}`, rule: 'noTime', icon: '🕓', title: title(it), why: `Tarefa sem data há ${span(it.createdAt, now)}. Que tal marcar quando fazer?`, from: 'Lembretes e tarefas', urgency: 1, target: { kind: 'item', id: it.id }, at: it.createdAt }));
  }

  if (on('stale')) {
    const lim = p.staleDays * D;
    items.filter((it) => ['note', 'idea', 'source'].includes(it.type) && !it.done && it.id !== 'pref-layout' && now - (it.updatedAt || it.createdAt || now) > lim && now - (it.createdAt || now) < lim * 4)
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || (a.updatedAt || a.createdAt) - (b.updatedAt || b.createdAt)).slice(0, MAX_PER_RULE.stale)
      .forEach((it) => {
        out.push({ key: `stale:${it.id}:${it.updatedAt || it.createdAt}`, rule: 'stale', icon: it.type === 'idea' ? '💡' : it.type === 'source' ? '📚' : '📝', title: title(it), why: `Sem mexer há ${span(it.updatedAt || it.createdAt, now)}. Revisitar, concluir ou arquivar?`, from: 'Meu cérebro', urgency: 1, target: { kind: 'item', id: it.id }, at: it.updatedAt || it.createdAt });
      });
  }

  if (fin) {
    const day = finToday(new Date(now));
    const fmt = (c) => fmtMoney(c, { currency: money.currency || 'BRL', hidden: !!money.discreet });
    if (on('bills')) {
      for (const o of billsToRemind(fin, day)) {
        out.push({ key: `bills:${o.bill}:${o.key}`, rule: 'bills', icon: '🧾', title: `${o.name} · ${fmt(o.amount)}`, why: o.days < 0 ? `Conta a pagar: venceu há ${-o.days} d.` : o.days === 0 ? 'Conta a pagar: vence hoje.' : `Conta a pagar: vence em ${o.days} d.`, from: 'Finanças', urgency: o.days <= 0 ? 3 : 2, target: { kind: 'bill', id: o.bill, key: o.key }, at: Date.parse(o.due + 'T12:00:00') });
      }
    }
    if (on('budget')) {
      const month = monthOf(day);
      for (const b of budgetStatus(fin, month)) {
        if (b.level === 'ok') continue;
        const cat = fin.categories.find((c) => c.id === b.cat);
        out.push({ key: `budget:${b.cat}:${month}:${b.level}`, rule: 'budget', icon: cat?.icon || '📊', title: `${cat?.name || b.cat}: ${Math.round(b.pct * 100)}% do orçamento`, why: b.level === 'over' ? `Passou do limite do mês (${fmt(b.spent)} de ${fmt(b.limit)}).` : `Perto do limite do mês (${fmt(b.spent)} de ${fmt(b.limit)}).`, from: 'Finanças', urgency: b.level === 'over' ? 3 : 2, target: { kind: 'budget', cat: b.cat }, at: now });
      }
    }
  }
  // Comprovantes achados nas imagens (0.9.6.3): perguntar se lança nas Finanças
  if (receipts?.length && on('receipts')) {
    const fmt = (c) => fmtMoney(c, { currency: money.currency || 'BRL', hidden: !!money.discreet });
    for (const r of receipts.filter((x) => x.status === 'pending').slice(0, 3)) {
      out.push({ key: `receipts:${r.captureId}`, rule: 'receipts', icon: '📄', title: `${r.unsure ? '' : r.kind === 'entrada' ? '+' : '−'}${fmt(r.amount)} · ${r.desc || r.label || 'Comprovante'}`, why: 'Achei este comprovante nas suas imagens. Lançar nas Finanças?', from: 'Imagens', urgency: 1, target: { kind: 'receipt', id: r.captureId }, at: r.at || now });
    }
  }
  // Modo Estudante (0.9.5): revisões do dia, cronograma atrasado e prova chegando
  if (study && on('study')) {
    const day = studyDay(now);
    const due = study.cards.filter((c) => !c.suspended && c.due <= day);
    if (due.length) {
      const late = due.some((c) => c.due < studyDay(now - 3 * D));
      out.push({ key: `study:due:${day}`, rule: 'study', icon: '🃏', title: `${due.length} cards para revisar`, why: late ? 'Há cards atrasados há mais de 3 dias. Revisar hoje evita esquecer.' : 'Revisão espaçada: revisar no dia certo fixa a memória.', from: 'Modo Estudante', urgency: late ? 2 : 1, target: { kind: 'study', id: 'revisar' }, at: now });
    }
    for (const s of study.schedule.filter((x) => !x.done && x.date < day).slice(0, 3)) {
      out.push({ key: `study:plan:${s.id}`, rule: 'study', icon: '🗓️', title: s.title, why: 'Ficou para trás no cronograma de estudos.', from: 'Modo Estudante', urgency: 1, target: { kind: 'study', id: s.topicId ? `t=${s.topicId}/cards` : 'progresso' }, at: Date.parse(`${s.date}T12:00:00`) });
    }
    for (const p of study.projects.filter((x) => x.examDate && x.examDate >= day)) {
      const left = Math.round((Date.parse(`${p.examDate}T12:00:00`) - Date.parse(`${day}T12:00:00`)) / D);
      if (left <= 7) out.push({ key: `study:exam:${p.id}:${p.examDate}`, rule: 'study', icon: '📅', title: `Prova: ${p.name}`, why: left === 0 ? 'A prova é hoje. Boa sorte!' : `A prova é em ${left} d. Que tal um simulado?`, from: 'Modo Estudante', urgency: left <= 2 ? 2 : 1, target: { kind: 'study', id: 'simulado' }, at: Date.parse(`${p.examDate}T12:00:00`) });
    }
  }
  // Agenda, encomendas, hábitos e chuva (0.9.8.3, #138)
  if (events?.length) {
    for (const o of events) {
      if (o.allDay || o.start <= now) continue;
      const left = o.start - now;
      const name = o.ev?.title || 'Compromisso';
      if (on('agenda') && left <= p.agendaLead * 60e3) {
        out.push({ key: `agenda:${o.ev?.id}:${o.key}`, rule: 'agenda', icon: '📅', title: name, why: `Começa em ${span(o.start, now)}${o.ev?.location ? ` · ${o.ev.location}` : ''}.`, from: 'Agenda', urgency: left <= p.agendaUrgent * 60e3 ? 3 : 2, target: { kind: 'event', id: o.ev?.id, start: o.start }, at: o.start });
      }
      if (on('weather') && rain && o.ev?.location && left <= D) {
        const prob = rainAt(rain, o.start);
        if (prob >= RAIN_PROB) out.push({ key: `weather:${o.ev?.id}:${o.key}`, rule: 'weather', icon: '☔', title: name, why: `Chance de chuva de ${prob}% na hora (${o.ev.location}). Leve guarda-chuva ou saia mais cedo.`, from: 'Clima e agenda', urgency: left <= p.agendaLead * 60e3 ? 2 : 1, target: { kind: 'event', id: o.ev?.id, start: o.start }, at: o.start });
      }
    }
  }
  if (parcels?.length && on('parcels')) {
    for (const pc of parcels.filter(isActive)) {
      const a = actionOf(pc);
      const out1 = (why, urgency) => out.push({ key: `parcels:${pc.id}:${pc.status}:${a}`, rule: 'parcels', icon: a ? '⚠️' : '🛵', title: pc.nick || pc.code, why, from: 'Encomendas', urgency, target: { kind: 'parcel', id: pc.id }, at: pc.last?.t || now });
      if (a === 'tax') out1('Tem taxa a pagar para liberar a entrega.', 3);
      else if (a === 'pickup') out1('Está esperando você retirar no local.', 3);
      else if (a === 'failed') out1('Não conseguiram entregar. Veja o que fazer.', 3);
      else if (pc.status === 'out') out1('Saiu para entrega hoje.', 2);
    }
  }
  if (habits?.habits?.length && on('habits') && new Date(now).getHours() >= p.habitHour) {
    const day = studyDay(now);
    for (const hb of habits.habits) {
      const target = Math.max(1, hb.target || 1);
      if ((habits.log?.[day]?.[hb.id] || 0) >= target) continue;
      const n = habitStreak(habits, hb, now);
      if (n < p.habitStreak) continue;
      out.push({ key: `habits:${hb.id}:${day}`, rule: 'habits', icon: hb.icon || '🔥', title: hb.name, why: n === 1 ? 'Falta marcar hoje.' : `Sua sequência de ${n} dias termina hoje se não marcar.`, from: 'Hábitos', urgency: 2, target: { kind: 'habit', id: hb.id }, at: now });
    }
  }
  return out.sort((a, b) => b.urgency - a.urgency || a.at - b.at);
}

/** Dias seguidos cumpridos antes de hoje. */
export function habitStreak(habits, hb, now = Date.now()) {
  const target = Math.max(1, hb.target || 1);
  let n = 0;
  const d = new Date(now);
  for (;;) {
    d.setDate(d.getDate() - 1);
    if ((habits.log?.[studyDay(d.getTime())]?.[hb.id] || 0) < target) return n;
    if (++n > 3650) return n;
  }
}

/**
 * Chance de chuva (%) na hora: rain = { times: [ms], prob: [%] } (previsão hora a hora da cidade principal).
 * Fora da previsão: 0.
 */
export function rainAt(rain, ts) {
  const i = rain.times.findIndex((t) => ts >= t && ts < t + H);
  return i >= 0 ? Number(rain.prob[i]) || 0 : 0;
}

/** Previsão do Open-Meteo (já guardada) no formato de rainAt. */
export function rainFromForecast(d) {
  const hr = d?.hourly;
  if (!hr?.time?.length) return null;
  const off = (d.utc_offset_seconds || 0) * 1000;
  return { times: hr.time.map((x) => Date.parse(x + 'Z') - off), prob: hr.precipitation_probability || [] };
}

/** Alvo de "não sugerir mais isso": o item, a conta ou a categoria (não a regra inteira). */
export const muteKey = (s) => `${s.rule}:${s.target.kind}:${s.target.id || s.target.cat}`;

function studyDay(ms) { const d = new Date(ms); const z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; }

/** Tira as adiadas (até vencer o prazo), as dispensadas e as silenciadas. */
export function visible(list, state, now = Date.now()) {
  const st = sanitizeState(state);
  return list.filter((s) => !(st.snoozed[s.key] > now) && !st.dismissed[s.key] && !st.muted[muteKey(s)]);
}

export const SNOOZE = {
  hour: (now) => now + H,
  tomorrow: (now) => { const d = new Date(now + D); d.setHours(9, 0, 0, 0); return d.getTime(); },
  week: (now) => { const d = new Date(now + 7 * D); d.setHours(9, 0, 0, 0); return d.getTime(); },
};

/**
 * Registra uma ação e devolve o estado novo. act: accept | snooze | dismiss | mute.
 * O histórico guarda só regra, ação e quando (sem título nem texto).
 */
export function applyAction(state, s, act, { now = Date.now(), until = 'tomorrow' } = {}) {
  const st = sanitizeState(state);
  if (act === 'snooze') st.snoozed[s.key] = (SNOOZE[until] || SNOOZE.tomorrow)(now);
  if (act === 'dismiss') st.dismissed[s.key] = now;
  if (act === 'mute') st.muted[muteKey(s)] = now;
  st.history = [...st.history, { rule: s.rule, act, at: now }].slice(-HISTORY_MAX);
  return prune(st, now);
}

// ---------- O que o NeuroPilot aprende com o histórico (0.9.8.3, #138) ----------
const IGNORED = new Set(['dismiss', 'mute']);
const DONE = new Set(['accept', 'done', 'paid', 'received', 'tomorrow']);

/**
 * Regras que a pessoa quase sempre dispensa: ≥ 8 ações em 30 dias e ≥ 80% dispensadas.
 * Devolve { [regra]: { n, ignored, pct } }.
 */
export function ignoredRules(state, now = Date.now()) {
  const st = sanitizeState(state);
  const by = {};
  for (const h of st.history) {
    if (now - h.at > 30 * D || !RULES[h.rule]) continue;
    const r = (by[h.rule] ||= { n: 0, ignored: 0 });
    r.n++;
    if (IGNORED.has(h.act)) r.ignored++;
  }
  const out = {};
  for (const [rule, r] of Object.entries(by)) if (r.n >= 8 && r.ignored / r.n >= 0.8) out[rule] = { ...r, pct: Math.round((r.ignored / r.n) * 100) };
  return out;
}

/** Hora em que a pessoa costuma resolver as sugestões (mediana), com ≥ 5 registros; senão null. */
export function usualHour(state) {
  const hours = sanitizeState(state).history.filter((h) => DONE.has(h.act)).map((h) => new Date(h.at).getHours()).sort((a, b) => a - b);
  return hours.length >= 5 ? hours[Math.floor(hours.length / 2)] : null;
}

/** Aplica o aprendizado: as regras muito dispensadas descem um nível (sem sumir). */
export function learnFrom(list, state, prefs = PILOT_DEFAULT, now = Date.now()) {
  if (!sanitizePilot(prefs).learn) return list;
  const ign = ignoredRules(state, now);
  if (!Object.keys(ign).length) return list;
  return list.map((s) => (ign[s.rule] ? { ...s, urgency: Math.max(1, s.urgency - 1), demoted: true } : s)).sort((a, b) => b.urgency - a.urgency || a.at - b.at);
}

/** Resumo para a página "O que o NeuroPilot aprendeu". */
export function learnedSummary(state, now = Date.now()) {
  return { ignored: ignoredRules(state, now), hour: usualHour(state), total: sanitizeState(state).history.length };
}

/** Limpa o que não serve mais: adiadas vencidas e dispensadas com mais de 90 dias. */
export function prune(state, now = Date.now()) {
  const st = sanitizeState(state);
  for (const [k, v] of Object.entries(st.snoozed)) if (v <= now) delete st.snoozed[k];
  for (const [k, v] of Object.entries(st.dismissed)) if (now - v > 90 * D) delete st.dismissed[k];
  st.history = st.history.filter((h) => now - h.at <= HISTORY_DAYS * D);
  return st;
}

/** Desfaz "não sugerir mais" (tudo ou uma chave). */
export function unmute(state, key = null) {
  const st = sanitizeState(state);
  if (key) delete st.muted[key]; else st.muted = {};
  return st;
}

/** O que merece notificação do sistema: só o urgente (nível 3). */
export const urgentOnes = (list) => list.filter((s) => s.urgency >= 3);
