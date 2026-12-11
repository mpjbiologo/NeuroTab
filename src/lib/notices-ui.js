// NeuroTab — o cartão de um recado do desenvolvedor (0.9.8.5), igual na nova aba e no ícone da extensão.
// Todo texto entra com textContent (via h): mesmo o que vem do site nunca vira HTML.
import { h } from './ui.js';
import { t, LANG } from './i18n.js';
import { STORES, SITE, SHARE_TEXT, textOf, storeFor, feedbackUrl, feedbackMail, langOf } from './notices.js';

const open = (url) => (chrome.tabs?.create ? chrome.tabs.create({ url }) : window.open(url, '_blank', 'noopener'));

/**
 * Monta o cartão. opts: { version, ua, onAct(what), toast(msg), index, total, onNav(delta) }.
 * what: 'later' (lembrar na próxima semana), 'never' (não mostrar de novo), 'read' (entendi).
 */
export function noticeCard(n, { version, ua = navigator.userAgent, onAct, toast = () => {}, index = 0, total = 1, onNav } = {}) {
  const tx = textOf(n, LANG);
  const lang = langOf(LANG);
  const body = tx.body.map((p) => (p.startsWith('• ')
    ? h('li', {}, p.slice(2))
    : h('p', {}, p)));
  // parágrafos que começam com "• " viram uma lista
  const blocks = [];
  for (const el of body) {
    if (el.tagName === 'LI') {
      const last = blocks.at(-1);
      if (last?.tagName === 'UL') last.append(el); else blocks.push(h('ul', {}, el));
    } else blocks.push(el);
  }

  const acts = [];
  if (n.actions.includes('share')) {
    acts.push(h('button', { type: 'button', class: 'btn', 'data-act': 'share', onclick: async () => {
      const text = `${SHARE_TEXT[lang]} ${SITE}`;
      try {
        if (navigator.share) { await navigator.share({ title: 'NeuroTab', text: SHARE_TEXT[lang], url: SITE }); return; }
      } catch (e) { if (e?.name === 'AbortError') return; }
      await navigator.clipboard.writeText(text).catch(() => {});
      toast(t('Texto com o link copiado. É só colar para quem você quiser.'));
    } }, '📣 ', t('Compartilhar')));
  }
  if (n.actions.includes('feedback')) {
    acts.push(h('button', { type: 'button', class: 'btn', 'data-act': 'feedback', onclick: () => open(feedbackUrl({ version, ua })) }, '💬 ', t('Mandar feedback')));
    acts.push(h('a', { class: 'btn ghost', 'data-act': 'mail', href: feedbackMail({ version, ua }), target: '_blank', rel: 'noopener' }, '✉️ ', t('Por e-mail')));
  }
  const rate = [];
  if (n.actions.includes('rate')) {
    const mine = storeFor(ua);
    const order = [mine, ...['chrome', 'edge', 'firefox'].filter((k) => k !== mine)];
    rate.push(h('div', { class: 'nt-rate' },
      h('small', { class: 'muted' }, '⭐ ', t('Avalie a NeuroTab: leva 30 segundos e ajuda outras pessoas a encontrarem.')),
      h('div', { class: 'nt-row' }, ...order.map((k) => h('button', { type: 'button', class: 'btn' + (k === mine ? ' primary' : ''), 'data-store': k, onclick: () => open(STORES[k].url) }, STORES[k].label)))));
  }
  const links = tx.links.map((l) => h('button', { type: 'button', class: 'btn', onclick: () => open(l.url) }, l.label));

  const foot = n.kind === 'ask'
    ? [h('button', { type: 'button', class: 'link-btn', 'data-act': 'later', onclick: () => onAct?.('later') }, t('Lembrar na próxima semana')),
      h('span', { class: 'muted', 'aria-hidden': 'true' }, ' · '),
      h('button', { type: 'button', class: 'link-btn', 'data-act': 'never', onclick: () => onAct?.('never') }, t('Não mostrar de novo'))]
    : [h('button', { type: 'button', class: 'btn primary', 'data-act': 'read', onclick: () => onAct?.('read') }, t('Entendi'))];

  return h('article', { class: `nt-notice kind-${n.kind}`, 'data-notice': n.id, 'aria-labelledby': `ntn-${n.id}` },
    h('header', { class: 'nt-notice-head' },
      h('h2', { id: `ntn-${n.id}` }, tx.title),
      total > 1 ? h('span', { class: 'nt-nav' },
        h('button', { type: 'button', class: 'link-btn', 'aria-label': t('Recado anterior'), disabled: index === 0, onclick: () => onNav?.(-1) }, '‹'),
        h('small', { class: 'muted' }, `${index + 1} ${t('de')} ${total}`),
        h('button', { type: 'button', class: 'link-btn', 'aria-label': t('Próximo recado'), disabled: index === total - 1, onclick: () => onNav?.(1) }, '›')) : null),
    h('div', { class: 'nt-notice-body no-tr' }, ...blocks),
    n.sign ? h('p', { class: 'nt-sign muted' }, '— ', t('Marcos, desenvolvedor da NeuroTab')) : null,
    acts.length || links.length ? h('div', { class: 'nt-row' }, ...acts, ...links) : null,
    ...rate,
    h('footer', { class: 'nt-notice-foot' }, ...foot));
}
