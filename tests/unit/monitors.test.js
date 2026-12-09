import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  monitorSig, monitorId, matchMonitor, registerMonitor, setOwn, applyView, splitView, sanitizeMonitors, MONITORS_DEFAULT,
  activeKeyFor, bgKeyFor, panoramaSlice, shapeOf, arrangeFor, monitorName, MON_MAX,
} from '../../src/lib/monitors.js';
import { mergeSettings, defaultData } from '../../src/lib/store.js';

const NOTE = monitorSig({ w: 1536, h: 864, dpr: 1.25, left: 0, top: 0, primary: true });
const BIG = monitorSig({ w: 2560, h: 1440, dpr: 1, left: 1536, top: -200, label: 'DELL U2720Q' });
const TALL = monitorSig({ w: 1080, h: 1920, dpr: 1, left: -1080, top: 0 });

const dataWith = (monitors, extra = {}) => { const d = defaultData(); d.settings = mergeSettings({ ...d.settings, monitors, ...extra }); return d; };

test('padrão desligado; entra nas configurações; lixo é limpo', () => {
  assert.deepEqual(mergeSettings({}).monitors, MONITORS_DEFAULT);
  assert.equal(mergeSettings({}).uiZoom, 100);
  assert.equal(mergeSettings({ uiZoom: 333 }).uiZoom, 100);
  assert.equal(mergeSettings({ uiZoom: 125 }).uiZoom, 125);
  const m = sanitizeMonitors({ on: true, list: { x: { w: 0, h: 0 }, m1: { w: 1920, h: 1080, own: ['bg', 'hack'], over: { bg: { bgMode: 'anim', evil: 1 } } } } });
  assert.equal(Object.keys(m.list).length, 1);
  const only = Object.values(m.list)[0];
  assert.deepEqual(only.own, ['bg']); assert.deepEqual(only.over.bg, { bgMode: 'anim' });
});

test('reconhece o monitor pela posição; se ela mudar, pelo tamanho e escala', () => {
  let ms = { on: true, list: {} };
  ms = registerMonitor(ms, NOTE, {}, 1).monitors;
  ms = registerMonitor(ms, BIG, {}, 2).monitors;
  assert.equal(Object.keys(ms.list).length, 2);
  assert.equal(matchMonitor(ms, NOTE).id, monitorId(NOTE));
  const moved = { ...BIG, left: -2560, top: 0 };
  assert.equal(matchMonitor(ms, moved).id, monitorId(BIG), 'mesmo nome e tamanho: mudou de lugar');
  assert.equal(matchMonitor(ms, { ...NOTE, left: 5000 }), null, 'mesmo tamanho em outra posição: outro monitor (dois iguais lado a lado)');
  assert.equal(matchMonitor(ms, { ...NOTE, left: null, top: null }).id, monitorId(NOTE), 'sem posição: pelo tamanho');
  const r = registerMonitor(ms, moved, {}, 3);
  assert.equal(r.isNew, false);
  assert.equal(Object.keys(r.monitors.list).length, 2);
  assert.equal(r.mon.left, -2560);
  assert.equal(monitorName(r.mon), 'DELL U2720Q');
  assert.match(monitorName(registerMonitor(ms, NOTE, {}).mon), /1920×1080 \(principal\)/);
  assert.equal(matchMonitor(ms, monitorSig({ w: 800, h: 600, dpr: 1 })), null);
  // arredondamento do zoom da aba: quase igual ainda é o mesmo monitor
  assert.equal(matchMonitor(ms, { ...NOTE, w: NOTE.w + 9, h: NOTE.h - 5, dpr: 1.24 }).id, monitorId(NOTE));
});

test('monitor vertical e ultrawide: arrumação própria na primeira vez', () => {
  const settings = mergeSettings({ layoutMode: 'free', widgets: [{ id: 'capture', w: 6 }, { id: 'clock', w: 4 }] });
  const r = registerMonitor({ on: true, autoArrange: true }, TALL, settings);
  assert.equal(shapeOf(r.mon), 'vertical');
  assert.deepEqual(r.mon.own, ['widgets']);
  assert.equal(r.mon.over.widgets.layoutMode, 'grid');
  assert.deepEqual(r.mon.over.widgets.widgets.map((w) => w.w), [12, 6]);
  assert.deepEqual(arrangeFor('ultrawide', settings).widgets.map((w) => w.w), [4, 3]);
  assert.deepEqual(registerMonitor({ on: true, autoArrange: false }, TALL, settings).mon.own, []);
});

test('limite de monitores: sai o visto há mais tempo', () => {
  let ms = { on: true };
  for (let i = 0; i < MON_MAX + 3; i++) ms = registerMonitor(ms, monitorSig({ w: 1000 + i, h: 800, dpr: 1, left: i * 2000, top: 0 }), {}, i).monitors;
  assert.equal(Object.keys(ms.list).length, MON_MAX);
});

test('visão por monitor: itens próprios em cima do padrão e de volta ao salvar', () => {
  const idB = monitorId(BIG);
  let ms = registerMonitor({ on: true }, BIG, {}).monitors;
  const base = dataWith(ms, { bgMode: 'image', dockPosition: 'left', widgets: [{ id: 'capture', w: 6 }] });
  ms = setOwn(base.settings.monitors, idB, 'bg', true, base.settings);
  ms = setOwn(ms, idB, 'dock', true, base.settings);
  ms = setOwn(ms, idB, 'quality', true, { ...base.settings, anim: { quality: 'uhd' } });
  base.settings.monitors = ms;
  // neste monitor, a pessoa muda o fundo e a dock; e também os atalhos (comuns)
  const eff = applyView(base, idB);
  assert.equal(eff.settings.anim.quality, 'uhd');
  eff.settings.bgMode = 'anim';
  eff.settings.dockPosition = 'top';
  eff.settings.anim = { ...eff.settings.anim, style: 'julia', quality: 'native', formulas: [{ name: 'minha', src: 'r' }] };
  eff.settings.columns = 9;
  const saved = splitView(eff, base, idB);
  assert.equal(saved.settings.bgMode, 'image', 'o padrão continua');
  assert.equal(saved.settings.dockPosition, 'left');
  assert.equal(saved.settings.columns, 9, 'o que não é próprio vai para o padrão');
  assert.deepEqual(saved.settings.anim.formulas, [{ name: 'minha', src: 'r' }], 'fórmulas salvas valem para todos');
  const m = saved.settings.monitors.list[idB];
  assert.equal(m.over.bg.bgMode, 'anim'); assert.equal(m.over.bg.anim.style, 'julia');
  assert.equal(m.over.dock.dockPosition, 'top'); assert.equal(m.over.quality, 'native');
  // lendo de novo neste monitor: volta tudo
  const again = applyView(saved, idB);
  assert.equal(again.settings.bgMode, 'anim'); assert.equal(again.settings.dockPosition, 'top'); assert.equal(again.settings.anim.quality, 'native');
  assert.deepEqual(again.settings.anim.formulas, [{ name: 'minha', src: 'r' }]);
  // em outro monitor (ou desligado), vale o padrão
  assert.equal(applyView(saved, monitorId(NOTE)).settings.bgMode, 'image');
  saved.settings.monitors.on = false;
  assert.equal(applyView(saved, idB).settings.bgMode, 'image');
});

test('salvar de uma visão não apaga monitor registrado por outra aba', () => {
  const idB = monitorId(BIG);
  const base = dataWith(registerMonitor({ on: true }, BIG, {}).monitors);
  const eff = applyView(base, idB);
  base.settings.monitors = registerMonitor(base.settings.monitors, NOTE, {}).monitors; // outra aba registrou
  const saved = splitView(eff, base, idB);
  assert.equal(Object.keys(saved.settings.monitors.list).length, 2);
});

test('chaves próprias: grupo aberto e papel de parede', () => {
  const idB = monitorId(BIG);
  let ms = registerMonitor({ on: true }, BIG, {}).monitors;
  assert.equal(activeKeyFor('nt_active_group', ms, idB), 'nt_active_group');
  ms = setOwn(ms, idB, 'group', true, {}, 'g2');
  ms = setOwn(ms, idB, 'bg', true, {});
  assert.equal(activeKeyFor('nt_active_group', ms, idB), `nt_active_group@${idB}`);
  assert.equal(bgKeyFor('nt_bg', ms, idB), `nt_bg@${idB}`);
  assert.equal(bgKeyFor('nt_bg', { ...ms, on: false }, idB), 'nt_bg');
});

test('panorâmica: cada monitor mostra o seu pedaço da imagem', () => {
  const L = monitorSig({ w: 1920, h: 1080, dpr: 1, left: 0, top: 0 });
  const R = monitorSig({ w: 1920, h: 1080, dpr: 1, left: 1920, top: 0 });
  let ms = registerMonitor({ on: true, panorama: true }, L, {}).monitors;
  ms = registerMonitor(ms, R, {}).monitors;
  const img = { w: 3840, h: 1080 };
  const a = panoramaSlice(ms, monitorId(L), img, { w: 1920, h: 1080 });
  const b = panoramaSlice(ms, monitorId(R), img, { w: 1920, h: 1080 });
  assert.deepEqual(a, { size: [3840, 1080], pos: [0, 0], desk: { x: 0, y: 0, w: 3840, h: 1080 } });
  assert.deepEqual(b.pos, [-1920, 0]);
  // janela menor que o monitor: tudo na mesma proporção
  assert.deepEqual(panoramaSlice(ms, monitorId(R), img, { w: 960, h: 540 }).pos, [-960, 0]);
  assert.equal(panoramaSlice({ ...ms, panorama: false }, monitorId(L), img), null);
  assert.equal(panoramaSlice(registerMonitor({ on: true, panorama: true }, L, {}).monitors, monitorId(L), img), null, 'um monitor só');
});
