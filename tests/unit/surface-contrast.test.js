import { test } from 'node:test';
import assert from 'node:assert/strict';
import { surfaceTone, targetFor, ratio, relLum, INK, badgeNeedsSolid, effLum } from '../../src/lib/surface-contrast.js';

const DARK_GLASS = [27, 29, 36]; // --surface-solid do tema escuro
const LIGHT_GLASS = [250, 250, 252];
const SKY = { lo: relLum([120, 160, 200]), hi: relLum([235, 240, 248]) }; // céu claro com nuvens (o print)

test('mínimos de contraste', () => {
  assert.equal(targetFor(), 3);
  assert.equal(targetFor({ labels: true }), 4.5);
  assert.equal(targetFor({ more: true }), 4.5);
  assert.equal(targetFor({ labels: true, more: true }), 7);
  assert.ok(Math.abs(ratio(INK.dark, INK.light) - 17) < 2);
});

test('vidro escuro fraco sobre céu claro: nunca fica abaixo do mínimo', () => {
  const r = surfaceTone(DARK_GLASS, 0.3, SKY, { target: 3 });
  assert.ok(r.ok, JSON.stringify(r));
  assert.ok(r.contrast >= 3);
  // com tinta escura dá sem reforço (o céu é claro) → não precisa mexer no vidro
  if (r.tone === 'light') assert.equal(r.boosted, false);
});

test('fundo médio e misturado: reforça o vidro só até chegar ao mínimo', () => {
  const mixed = { lo: relLum([40, 50, 60]), hi: relLum([245, 245, 245]) }; // prédio escuro + nuvem branca
  const r = surfaceTone(DARK_GLASS, 0.3, mixed, { target: 3 });
  assert.equal(r.ok, true);
  assert.equal(r.boosted, true);
  assert.equal(r.tone, 'dark', 'reforçar o vidro escuro pede tinta clara');
  assert.ok(r.alpha > 0.3 && r.alpha < 0.96, String(r.alpha));
  const less = surfaceTone(DARK_GLASS, r.alpha - 0.05, mixed, { target: 3, canBoost: false });
  assert.ok(less.contrast < 3, 'é o mínimo necessário');
});

test('papel escuro: tinta clara, sem reforço', () => {
  const night = { lo: relLum([5, 8, 20]), hi: relLum([50, 60, 80]) };
  const r = surfaceTone(DARK_GLASS, 0.5, night, { target: 3 });
  assert.equal(r.tone, 'dark');
  assert.equal(surfaceTone(LIGHT_GLASS, 0.2, night, { target: 3 }).ok, true);
  assert.equal(r.boosted, false);
});

test('cor própria: a tinta fica a da pessoa; só a opacidade sobe', () => {
  const r = surfaceTone([42, 51, 80], 0.55, { lo: relLum([200, 200, 200]), hi: relLum([255, 255, 255]) }, { target: 3, ink: 'dark' });
  assert.equal(r.tone, 'dark');
  assert.ok(r.ok && r.boosted);
});

test('sem fundo (não dá para reforçar): escolhe a melhor tinta mesmo abaixo do mínimo', () => {
  const r = surfaceTone(DARK_GLASS, 0, { lo: relLum([60, 60, 60]), hi: relLum([230, 230, 230]) }, { target: 3, canBoost: false });
  assert.equal(r.boosted, false);
  assert.equal(r.alpha, 0);
  assert.ok(['light', 'dark'].includes(r.tone));
});

test('contador: vira sólido quando o destaque se confunde com o fundo', () => {
  const sky = effLum(DARK_GLASS, 0.3, relLum([180, 200, 225]));
  assert.equal(badgeNeedsSolid([170, 190, 215], sky), true);
  assert.equal(badgeNeedsSolid([107, 79, 224], effLum(DARK_GLASS, 0.9, relLum([180, 200, 225]))), false);
});
