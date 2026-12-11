// NeuroTab — navegação das configurações (#46): categorias na lateral esquerda, cada uma com sub-abas,
// conteúdo ocupando a tela, busca, links antigos (#ia, #contas…) e gaveta em telas estreitas.
//
// O HTML continua com as seções de antes; cada <h2 data-page="…"> começa uma sub-aba. Aqui as seções viram
// páginas (.pane), e o menu é montado a partir de NAV.
import { h } from './lib/ui.js';
import { t } from './lib/i18n.js';

export const NAV = [
  { id: 'aparencia', icon: '🎨', label: 'Aparência', pages: ['tema', 'clean', 'editor', 'layout', 'estilo-atalhos', 'monitores'],
    subs: [{ id: 'fundos', icon: '🖼️', label: 'Fundos', pages: ['fundo', 'slides', 'fundo-animado', 'fundo-formula', 'fundo-som', 'fundo-video'] }] },
  { id: 'novaaba', icon: '🏠', label: 'Nova aba', pages: ['pesquisa', 'atalhos', 'paginas', 'relogio', 'timer'] },
  { id: 'widgets', icon: '🧩', label: 'Widgets', pages: ['neuropilot', 'estudante', 'financas', 'encomendas', 'fontes-dados'] },
  { id: 'ia', icon: '🤖', label: 'Inteligência artificial', pages: ['ia', 'ia-tarefas', 'ia-organizar', 'ia-aprendeu'] },
  { id: 'voz', icon: '🎙️', label: 'Voz', pages: ['voz', 'voz-leitura', 'voz-ativacao', 'voz-conversa', 'voz-comandos'] },
  { id: 'captura', icon: '📥', label: 'Captura e notas', pages: ['botao-direito', 'imagens', 'salvar-midia', 'keep', 'exportar-notas', 'limpeza', 'integracoes'] },
  { id: 'celular', icon: '📱', label: 'Celular', pages: ['celular', 'celular-manual', 'celular-senha', 'celular-app'] },
  { id: 'contas', icon: '☁️', label: 'Contas, sincronização e backup', pages: ['contas', 'sync', 'importar', 'exportar'] },
  { id: 'sistema', icon: '⚙️', label: 'Privacidade e sistema', pages: ['fluxo', 'permissoes', 'teclado', 'armazenamento', 'lixeira', 'atualizacoes', 'apps', 'restaurar', 'creditos'] },
  { id: 'apoie', icon: '❤', label: 'Apoie', pages: ['apoie'], heart: true },
];

/** Todas as páginas de uma categoria, com as dos submenus (0.9.8.4). */
export const allPages = (cat) => [...cat.pages, ...(cat.subs || []).flatMap((s) => s.pages)];
/** Categoria e submenu de uma página. */
export function placeOf(page) {
  for (const cat of NAV) {
    if (cat.pages.includes(page)) return { cat, sub: null };
    const sub = (cat.subs || []).find((x) => x.pages.includes(page));
    if (sub) return { cat, sub };
  }
  return null;
}

// Endereços antigos continuam funcionando: abas de antes do #46 (#ia, #contas…) e as categorias de antes da 0.9.8.4.
export const LEGACY = {
  geral: 'tema', fundo: 'fundo', ia: 'ia', midia: 'imagens', notas: 'keep', contas: 'contas', backup: 'importar', apoie: 'apoie', 'reset-tema': 'editor', videos: 'salvar-midia', sobre: 'creditos', ponte: 'apps', 'apps-externos': 'apps', aparencia: 'editor', tarefas: 'ia-tarefas', compartilhar: 'celular', 'rede-local': 'celular',
  fundos: 'fundo', novaaba: 'pesquisa', widgets: 'neuropilot', captura: 'botao-direito', privacidade: 'fluxo', sistema: 'teclado',
};
const FIRST = 'tema';

const $ = (s) => document.querySelector(s);
const fold = (x) => String(x || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Transforma as seções em páginas: cada h2[data-page] e o que vem depois dele, até o próximo. */
export function buildPanes(main = $('main')) {
  const panes = new Map();
  for (const sec of [...main.querySelectorAll(':scope > section')]) {
    let pane = null;
    for (const node of [...sec.childNodes]) {
      if (node.nodeType === 1 && node.matches('h2[data-page]')) {
        const id = node.dataset.page;
        pane = h('section', { class: 'pane', id: 'page-' + id, 'data-page': id, hidden: true, tabindex: '-1' });
        node.classList.add('pane-title');
        main.append(pane);
        panes.set(id, pane);
      }
      if (pane) pane.append(node);
      else if (node.nodeType === 1 || node.textContent.trim()) {
        // conteúdo antes do primeiro título: vai para a primeira página dessa seção (se houver)
        sec.dataset.orphan = '1';
      }
    }
    if (!sec.dataset.orphan) sec.remove();
  }
  // opções com campo de texto ou vários botões ocupam a linha toda; as simples ficam lado a lado
  for (const pane of panes.values()) {
    for (const opt of pane.querySelectorAll(':scope > .opt')) {
      const fields = opt.querySelectorAll('input:not([type]), input[type=text], input[type=url], input[type=password], input[type=search], textarea').length;
      if (fields || opt.querySelectorAll('button, .btn').length > 1) opt.classList.add('wide');
    }
  }
  return panes;
}

// ---------- 0.9.8.4: básico e avançado, selo "Novo" ----------
// Opções finas ficam atrás de "Mostrar avançado" (escolha lembrada). O que entrou nas duas versões mais novas
// que trouxeram opções ganha o selo "Novo", que some depois que você visita a página.
export const UI_KEY = 'nt_options_ui';
export const ADVANCED = {
  clean: ['Grupo dos atalhos', 'Colunas dos atalhos', 'Fonte do relógio', 'Dica "Busca rápida Ctrl K"', 'Desfoque do fundo', 'Escurecer o fundo', 'Atalhos soltos', 'Alinhamento', 'Comportamento', 'Ao abrir uma pasta', 'Espaçamento', 'Opacidade do fundo', 'Cor própria do fundo', 'Borda e sombra', 'Aumentar o ícone sob o mouse', 'Nomes embaixo dos ícones'],
  layout: ['Barra como no começo', 'Fundo dos widgets como o da dock', 'Fundo', 'Opacidade do fundo', 'Cor própria do fundo', 'Borda e sombra', 'Copiar entre dock e widgets'],
  'estilo-atalhos': ['Cantos arredondados', 'Espaço entre os blocos', 'Opacidade do fundo', 'Contorno', 'Sombra', 'Atualizar os ícones dos atalhos'],
  relogio: ['Mesmas informações nas outras cidades'],
  pesquisa: ['Ao apertar Enter na barra'],
  atalhos: ['Blocos por linha no widget "Atalhos"', 'Estilo dos ícones dos grupos'],
  paginas: ['Deslizar para trocar de página'],
  neuropilot: ['Avisar dos prazos com antecedência de', 'Item parado depois de (dias)', 'Selo com o número de sugestões no 🧩'],
  financas: ['A partir de que horas', 'Seus nomes nos comprovantes', 'Avisar de e-mails de fatura'],
  encomendas: ['Principal', 'Consultar a cada', 'Arquivar as entregues depois de', 'Janelinha da Ponte'],
  slides: ['Texto sobre o papel de parede', 'Caixas de texto que combinam com o fundo'],
  'fundo-animado': ['Intensidade', 'Qualidade', 'Fluidez', 'Pausar na bateria'],
  'fundo-som': ['Sensibilidade'],
  monitores: ['Arrumar sozinho monitor vertical e ultrawide', 'Tamanho da nova aba', 'Panorâmica'],
  voz: ['Endereço do Whisper local', 'Modelo', 'Somente local'],
  'voz-leitura': ['Tom da voz'],
  'voz-ativacao': ['Sinal sonoro', 'Tempo para falar o comando', 'Desligar sozinha após'],
  'voz-conversa': ['Voz da saudação', 'Cumprimentar mesmo com o pedido junto', 'Encerrar a conversa após', 'Ondas seguem o volume do microfone', 'Botões 💬 e 📋 perto do microfone', 'Desligar o modo conversa após', 'Interromper falando por cima', 'Aba da reunião fixada', 'Apagar áudios de reuniões antigos'],
  'salvar-midia': ['Como baixar', 'Qualidade', 'Pasta dos vídeos', 'Pasta das imagens', 'Pasta dos áudios', 'Formato do áudio', 'Uma pasta por categoria', 'Perguntar onde salvar', 'Usar o meu login nos sites'],
  'ia-organizar': ['Enviar locais salvos à IA'],
  armazenamento: ['Apagar áudios de reuniões antigos'],
};
const optTitle = (opt) => opt.querySelector(':scope > div > b')?.textContent.trim() || '';

/** Marca as opções avançadas (pelo título, em português, antes da tradução). Devolve quantas marcou. */
export function markAdvanced(panes) {
  let n = 0;
  for (const [page, titles] of Object.entries(ADVANCED)) {
    const pane = panes.get(page);
    if (!pane) continue;
    const want = [...new Set(titles.flatMap((x) => [x, t(x)]))]; // a página já pode estar traduzida
    for (const opt of pane.querySelectorAll(':scope > .opt')) {
      const tt = optTitle(opt);
      if (want.some((x) => tt === x || tt.startsWith(x))) { opt.classList.add('adv'); n++; }
    }
  }
  return n;
}

/** As duas versões mais novas que trouxeram opções (data-new). */
export function newVersions(root = document) {
  const cmp = (a, b) => { const x = a.split('.').map(Number); const y = b.split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (y[i] || 0) - (x[i] || 0); return 0; };
  return [...new Set([...root.querySelectorAll('[data-new]')].map((e) => e.dataset.new))].sort(cmp).slice(0, 2);
}

export function setupNav() {
  const panes = buildPanes();
  markAdvanced(panes);
  const nav = $('#sideNav');
  const crumb = $('#crumb');
  const tabs = $('#pageTabs');
  const advBtn = $('#advToggle');
  const side = $('#side');
  const scrim = $('#sideScrim');
  const menuBtn = $('#menuBtn');
  const search = $('#setSearch');
  const title = (page) => { const el = panes.get(page)?.querySelector('.pane-title'); return el ? [...el.childNodes].filter((n) => !n.classList?.contains('new-badge')).map((n) => n.textContent).join('').trim() : page; };
  let current = null;
  let ui = { adv: false, seen: {} };

  // ---------- selo "Novo" ----------
  const fresh = new Set(newVersions());
  const newIn = (page) => {
    const pane = panes.get(page);
    if (!pane) return null;
    const v = [...pane.querySelectorAll('[data-new]')].map((e) => e.dataset.new).find((x) => fresh.has(x));
    return v || null;
  };
  for (const el of document.querySelectorAll('[data-new]')) {
    if (!fresh.has(el.dataset.new)) continue;
    const target = el.matches('.opt') ? el.querySelector(':scope > div > b') : el;
    target?.append(h('span', { class: 'new-badge', title: t('Novo na versão') + ' ' + el.dataset.new }, t('Novo')));
  }

  // ---------- lateral: categorias, páginas e submenus ----------
  const links = new Map();
  const groups = [];
  const subgroups = [];
  const link = (page) => {
    const a = h('a', { href: '#' + page, class: 'side-link', 'data-page': page, onclick: (e) => { e.preventDefault(); go(page, { hit: search.value.trim() }); } }, title(page));
    links.set(page, a);
    return h('li', {}, a);
  };
  nav.replaceChildren(...NAV.map((cat) => {
    const list = h('ul', { class: 'side-sub', id: 'sub-' + cat.id });
    const many = allPages(cat).length > 1;
    const head = h('button', { class: 'side-cat' + (cat.heart ? ' heart' : ''), type: 'button', 'aria-expanded': 'false', 'aria-controls': list.id,
      onclick: () => { if (!many || placeOf(current)?.cat !== cat) go(cat.pages[0], { keepDrawer: many }); else toggle(cat, head.getAttribute('aria-expanded') !== 'true'); } }, // abre direto na 1ª opção; na categoria atual, só recolhe/abre a lista
      h('span', { class: 'ico', 'aria-hidden': 'true' }, cat.icon), h('span', { class: 'lbl' }, cat.label),
      many ? h('span', { class: 'chev', 'aria-hidden': 'true' }, '›') : null);
    for (const page of cat.pages) if (panes.has(page)) list.append(link(page));
    for (const sub of cat.subs || []) {
      const ul = h('ul', { class: 'side-sub side-sub2', id: 'sub-' + sub.id });
      const btn = h('button', { class: 'side-subcat', type: 'button', 'aria-expanded': 'false', 'aria-controls': ul.id,
        onclick: () => { if (placeOf(current)?.sub !== sub) go(sub.pages[0], { keepDrawer: true }); else subToggle(sub, btn.getAttribute('aria-expanded') !== 'true'); } },
        h('span', { class: 'ico', 'aria-hidden': 'true' }, sub.icon), h('span', { class: 'lbl' }, sub.label), h('span', { class: 'chev', 'aria-hidden': 'true' }, '›'));
      for (const page of sub.pages) if (panes.has(page)) ul.append(link(page));
      const li = h('li', { class: 'side-subgroup', 'data-sub': sub.id }, btn, ul);
      subgroups.push({ sub, cat, li, btn });
      list.append(li);
    }
    const g = h('div', { class: 'side-group', 'data-cat': cat.id }, head, many ? list : null);
    groups.push({ cat, g, head, list });
    return g;
  }));

  function toggle(cat, open) {
    const gr = groups.find((x) => x.cat === cat);
    if (!gr) return;
    gr.head.setAttribute('aria-expanded', String(open));
    gr.g.classList.toggle('open', open);
  }
  function subToggle(sub, open) {
    const sg = subgroups.find((x) => x.sub === sub);
    if (!sg) return;
    sg.btn.setAttribute('aria-expanded', String(open));
    sg.li.classList.toggle('open', open);
  }

  function paintBadges() {
    for (const [page, a] of links) {
      const v = newIn(page);
      const show = v && ui.seen[page] !== v && page !== current;
      a.querySelector('.new-dot')?.remove();
      if (show) a.append(h('span', { class: 'new-dot', title: t('Novo') }, t('Novo')));
    }
    for (const sg of subgroups) sg.btn.classList.toggle('has-new', sg.sub.pages.some((p) => links.get(p)?.querySelector('.new-dot')));
    for (const gr of groups) gr.head.classList.toggle('has-new', allPages(gr.cat).some((p) => links.get(p)?.querySelector('.new-dot')));
  }

  // ---------- abas no topo ----------
  function paintTabs(page) {
    const { cat, sub } = placeOf(page);
    const list = sub ? sub.pages : cat.pages;
    const items = list.filter((p) => panes.has(p)).map((p) => ({ page: p, label: title(p) }));
    if (!sub) for (const s of cat.subs || []) items.push({ page: s.pages[0], label: `${s.icon} ${t(s.label)}`, sub: s });
    tabs.hidden = items.length < 2;
    tabs.replaceChildren(...items.map((it) => h('button', {
      type: 'button', role: 'tab', class: 'page-tab' + (it.sub ? ' to-sub' : ''), 'data-page': it.page,
      'aria-selected': String(!it.sub && it.page === page), tabindex: !it.sub && it.page === page ? '0' : '-1',
      onclick: () => go(it.page),
    }, it.label)));
  }
  tabs.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const all = [...tabs.querySelectorAll('.page-tab')];
    let i = all.indexOf(document.activeElement);
    i = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length;
    all[i].focus();
    e.preventDefault();
  });

  // ---------- básico e avançado ----------
  function paintAdv() {
    document.body.classList.toggle('show-adv', !!ui.adv);
    const n = panes.get(current)?.querySelectorAll(':scope > .opt.adv').length || 0;
    advBtn.hidden = !n;
    advBtn.setAttribute('aria-pressed', String(!!ui.adv));
    advBtn.textContent = ui.adv ? t('Esconder avançado') : `${t('Mostrar avançado')} (${n})`;
  }
  const saveUi = () => chrome.storage.local.set({ [UI_KEY]: ui }).catch(() => {});
  advBtn.addEventListener('click', () => { ui.adv = !ui.adv; saveUi(); paintAdv(); });

  /** Leva até a opção que bate com a busca: rola, destaca e, se for avançada, mostra as avançadas. */
  function highlight(page, q) {
    const f = fold(q);
    if (!f) return null;
    const opt = [...panes.get(page).querySelectorAll(':scope > .opt, :scope > p, :scope > h3, :scope > label, :scope > div')].find((el) => fold(el.textContent).includes(f));
    if (!opt) return null;
    if (opt.classList.contains('adv') && !ui.adv) { ui.adv = true; saveUi(); paintAdv(); }
    opt.classList.remove('hit');
    void opt.offsetWidth; // reinicia a animação
    opt.classList.add('hit');
    setTimeout(() => opt.classList.remove('hit'), 2600);
    opt.scrollIntoView({ block: 'center' });
    return opt;
  }

  function go(page, { focus = true, replace = false, keepDrawer = false, hit = '' } = {}) {
    if (!panes.has(page)) page = FIRST;
    const prev = current;
    current = page;
    const { cat, sub } = placeOf(page);
    for (const [id, pane] of panes) pane.hidden = id !== page;
    for (const [id, a] of links) { if (id === page) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
    // só a categoria (e o submenu) atual fica aberta, a menos que haja uma busca
    for (const gr of groups) { gr.g.classList.toggle('active', gr.cat === cat); if (!search.value.trim()) toggle(gr.cat, gr.cat === cat); }
    for (const sg of subgroups) { sg.li.classList.toggle('active', sg.sub === sub); if (!search.value.trim()) subToggle(sg.sub, sg.sub === sub); }
    const many = allPages(cat).length > 1;
    crumb.replaceChildren(...[
      h('span', {}, `${cat.icon} ${t(cat.label)}`),
      sub && h('span', { class: 'sep' }, ' › '), sub && h('span', {}, `${sub.icon} ${t(sub.label)}`),
      many && h('span', { class: 'sep' }, ' › '), many && h('b', {}, title(page)),
    ].filter(Boolean));
    paintTabs(page);
    (replace ? history.replaceState : history.pushState).call(history, null, '', '#' + page);
    if (!keepDrawer) setDrawer(false); // na gaveta, a categoria abre a 1ª opção e deixa a lista à vista
    document.querySelector('.content')?.scrollTo?.({ top: 0 });
    scrollTo({ top: 0 });
    // a página visitada perde o selo "Novo" (na próxima visita as opções também)
    if (prev && prev !== page) { const v = newIn(prev); if (v && ui.seen[prev] !== v) { ui.seen[prev] = v; saveUi(); } }
    const v = newIn(page);
    panes.get(page).classList.toggle('seen-new', !!v && ui.seen[page] === v); // já visitada: sem selo nas opções
    if (v && ui.seen[page] !== v) { ui.seen[page] = v; saveUi(); }
    paintBadges();
    paintAdv();
    if (focus && !keepDrawer) panes.get(page).focus({ preventScroll: true });
    if (hit) highlight(page, hit);
    dispatchEvent(new CustomEvent('nt-page', { detail: page })); // páginas que calculam algo ao abrir (Armazenamento)
  }

  // ---------- busca ----------
  const texts = new Map([...panes].map(([id, pane]) => { const pl = placeOf(id); return [id, fold(`${title(id)} ${pl?.cat.label || ''} ${pl?.sub?.label || ''} ${pane.textContent} ${[...pane.querySelectorAll('[placeholder],[title],[aria-label]')].map((e) => e.getAttribute('placeholder') || e.title || e.getAttribute('aria-label')).join(' ')}`)]; }));
  const empty = h('p', { class: 'side-empty hint', hidden: true }, 'Nada encontrado.');
  nav.append(empty);
  function filter() {
    const q = fold(search.value.trim());
    let first = null;
    let any = false;
    for (const gr of groups) {
      let shown = 0;
      for (const page of allPages(gr.cat)) {
        const a = links.get(page);
        const ok = !q || texts.get(page)?.includes(q);
        if (a) a.parentElement.hidden = !ok;
        if (ok) { shown++; first ??= page; }
      }
      for (const sg of subgroups.filter((x) => x.cat === gr.cat)) {
        const n = sg.sub.pages.filter((p) => links.get(p) && !links.get(p).parentElement.hidden).length;
        sg.li.hidden = !n;
        if (q && n) subToggle(sg.sub, true);
      }
      gr.g.hidden = !shown;
      if (q && shown) toggle(gr.cat, true);
      any ||= shown > 0;
    }
    if (!q) {
      const pl = placeOf(current);
      for (const gr of groups) toggle(gr.cat, gr.cat === pl?.cat);
      for (const sg of subgroups) subToggle(sg.sub, sg.sub === pl?.sub);
    }
    empty.hidden = any;
    return first;
  }
  search.addEventListener('input', filter);
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { const f = filter(); if (f) go(f, { hit: search.value.trim() }); }
    if (e.key === 'Escape') { search.value = ''; filter(); }
  });
  addEventListener('keydown', (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
    if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); setDrawer(true); search.focus(); search.select(); }
  });

  // ---------- gaveta (telas estreitas) ----------
  function setDrawer(open) {
    side.classList.toggle('open', open);
    scrim.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
  }
  menuBtn.addEventListener('click', () => setDrawer(!side.classList.contains('open')));
  scrim.addEventListener('click', () => setDrawer(false));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && side.classList.contains('open')) setDrawer(false); });

  // ---------- endereço ----------
  const fromHash = () => {
    const hsh = decodeURIComponent(location.hash.slice(1));
    const page = panes.has(hsh) ? hsh : LEGACY[hsh] || FIRST;
    if (page === current && hsh === page) return; // popstate e hashchange chegam juntos: uma vez basta
    go(page, { focus: false, replace: true });
  };
  addEventListener('popstate', fromHash);
  addEventListener('hashchange', fromHash);
  fromHash();
  // escolhas lembradas (avançado e páginas já vistas) chegam logo depois, sem atrasar a abertura
  chrome.storage.local.get(UI_KEY).then((r) => {
    const u = r[UI_KEY] || {};
    ui = { adv: u.adv === true, seen: u.seen && typeof u.seen === 'object' ? u.seen : {} };
    const v = newIn(current);
    panes.get(current)?.classList.toggle('seen-new', !!v && ui.seen[current] === v);
    if (v && ui.seen[current] !== v) { ui.seen[current] = v; saveUi(); }
    paintBadges();
    paintAdv();
  }).catch(() => {});
  $('#donateBtn')?.addEventListener('click', () => go('apoie'));
  return { go, panes };
}
