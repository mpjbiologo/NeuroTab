import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFormula, toJS, toGLSL, EXAMPLES, FormulaError, MAX_LEN } from '../../src/lib/anim/formula.js';

const env = (o = {}) => ({ x: 0.5, y: -0.25, r: 0.56, a: -0.46, t: 2, pi: Math.PI, som: 0.5, graves: 0.8, medios: 0.4, agudos: 0.2, ...o });
const run = (src, o) => toJS(parseFormula(src))(env(o));

test('contas, precedência e funções', () => {
  assert.equal(run('1 + 2 * 3').v, 7);
  assert.equal(run('(1 + 2) * 3').v, 9);
  assert.equal(run('2 ^ 3 ^ 2').v, 512);
  assert.equal(run('-2 ^ 2').v, -4);
  assert.equal(run('7 % 3').v, 1);
  assert.equal(run('-1 % 3').v, 2);
  assert.equal(run('1 / 0').v, 0, 'dividir por zero não quebra');
  assert.equal(run('sqrt(-4)').v, 0);
  assert.equal(run('log(0)').v, Math.log(1e-9));
  assert.ok(Math.abs(run('sin(pi/2)').v - 1) < 1e-12);
  assert.equal(run('clamp(5, 0, 1)').v, 1);
  assert.equal(run('mix(2, 4, 0.5)').v, 3);
  assert.equal(run('smoothstep(0, 1, 0.5)').v, 0.5);
  assert.equal(run('smoothstep(1, 0, 0.25)').v, 0.84375, 'bordas invertidas também valem');
  assert.equal(run('x + y').v, 0.25);
  assert.equal(run('graves').v, 0.8);
  assert.equal(run('bass + sound').v, 1.3, 'nomes em inglês');
  const n = run('noise(1.3, 2.7)').v;
  assert.ok(n >= 0 && n <= 1);
});

test('passos, variáveis próprias e cor livre', () => {
  const o = run('k = x*2; k + 1');
  assert.equal(o.v, 2);
  const c = run('r = 0.1; g = 0.2; b = 0.3');
  assert.deepEqual([c.red, c.green, c.blue], [0.1, 0.2, 0.3]);
  assert.equal(parseFormula('r = 1').rgb, true);
  assert.equal(parseFormula('k = r; k').rgb, false, 'ler r é a distância');
  assert.equal(run('k = r; k').v, 0.56);
  assert.equal(run('vermelho = 1; verde = som').green, 0.5);
});

test('recusa o que não é matemática, com explicação', () => {
  const bad = {
    'alert(1)': /Função desconhecida: alert/,
    'window': /Variável desconhecida: window/,
    'x.constructor': /Símbolo não permitido: \./,
    'fetch("a")': /Símbolo não permitido: "/,
    'x => 1': /Símbolo não permitido: >/,
    'x[0]': /Símbolo não permitido: \[/,
    '`a`': /Símbolo não permitido/,
    'sin(1, 2)': /sin pede 1 valor/,
    'mix(1)': /mix pede 3 valores/,
    't = 1': /Não dá para mudar a variável t/,
    'sin = 1': /nome de função/,
    '1 +': /terminou no meio/,
    '(1 + 2': /Esperava "\)"/,
    '1 2': /Falta ";"/,
    '': /Escreva uma fórmula/,
    'constructor': /Variável desconhecida/,
    'toString()': /Função desconhecida: toString/,
    'constructor(1)': /Função desconhecida/,
    'hasOwnProperty': /Variável desconhecida/,
    '__proto__ = 1; __proto__': null, // vira variável própria, inofensiva
  };
  for (const [src, re] of Object.entries(bad)) {
    if (re === null) { assert.doesNotThrow(() => run(src)); continue; }
    assert.throws(() => parseFormula(src), (e) => e instanceof FormulaError && re.test(e.message), src);
  }
  assert.throws(() => parseFormula('1+'.repeat(MAX_LEN)), /longa demais/);
  assert.throws(() => parseFormula('('.repeat(40) + '1' + ')'.repeat(40)), /Parênteses demais/);
});

test('todos os exemplos funcionam nos dois motores', () => {
  for (const [name, src] of EXAMPLES) {
    const prog = parseFormula(src);
    const o = toJS(prog)(env());
    for (const k of ['v', 'red', 'green', 'blue']) assert.ok(Number.isFinite(o[k]), `${name}: ${k}`);
    const gl = toGLSL(prog);
    assert.ok(gl.length > 5, name);
    assert.doesNotMatch(gl, /[;{}]\s*[;{}]|undefined|NaN/, name);
  }
});

test('GLSL: só nomes da lista, números com ponto, variáveis próprias declaradas uma vez', () => {
  const gl = toGLSL(parseFormula('k = x*2 + 3; k = k + som; r = k; v2 = atan2(y, x); v2 % 2'));
  assert.match(gl, /float uv_k = \(\(u_x\*2\.0\)\+3\.0\);/);
  assert.match(gl, /\nuv_k = \(uv_k\+u_som\);/);
  assert.match(gl, /nt_rgb\.r = uv_k;/);
  assert.match(gl, /float uv_v2 = atan\(u_y,u_x\);/);
  assert.match(gl, /nt_v = nt_mod\(uv_v2,2\.0\);/);
  assert.match(toGLSL(parseFormula('1/x')), /nt_div\(1\.0,u_x\)/);
  assert.match(toGLSL(parseFormula('.5 + 1e3')), /0\.5\+1000\.0/);
});
