// Copia o leitor de texto local (Tesseract.js, Apache-2.0) para src/vendor/tesseract.
// Uso: node scripts/vendor-tesseract.mjs   (depois de npm install)
// Só o motor vai no pacote; o idioma (≈1,4–3 MB) é baixado uma vez, no primeiro uso, e fica guardado.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const OUT = join(ROOT, 'src/vendor/tesseract');
const js = dirname(require.resolve('tesseract.js/package.json'));
const core = dirname(require.resolve('tesseract.js-core/package.json'));
mkdirSync(OUT, { recursive: true });
const files = [
  [join(js, 'dist/tesseract.esm.min.js'), 'tesseract.esm.min.js'],
  [join(js, 'dist/worker.min.js'), 'worker.min.js'],
  [join(core, 'tesseract-core-simd-lstm.js'), 'tesseract-core-simd-lstm.js'],
  [join(core, 'tesseract-core-simd-lstm.wasm'), 'tesseract-core-simd-lstm.wasm'],
];
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const [from, to] of files) copyFileSync(from, join(OUT, to));
// Sem o comentário do mapa de origem (o .map não vai no pacote) e sem os endereços de CDN que o Tesseract usa
// por padrão quando não recebe caminhos: a NeuroTab sempre passa o worker e o núcleo do próprio pacote
// (src/lib/vision.js), e a Chrome Web Store recusa pacotes MV3 que citam código hospedado fora (Blue Argon).
export const CDN_DEFAULTS = [
  ['"https://cdn.jsdelivr.net/npm/tesseract.js@v".concat(c,"/dist/worker.min.js")', '""'],
  ['"https://cdn.jsdelivr.net/npm/tesseract.js-core@v".concat(h.substring(1))', '""'],
  ['"https://cdn.jsdelivr.net/npm/@tesseract.js-data/".concat(i,m?"/4.0.0_best_int":"/4.0.0")', '""'],
];
export function stripCdn(src) {
  let out = src.replace(/\n?\/\/# sourceMappingURL=\S+\s*$/, '\n');
  for (const [from, to] of CDN_DEFAULTS) out = out.split(from).join(to);
  if (/https?:\/\/(cdn\.jsdelivr\.net|unpkg\.com)/.test(out)) throw new Error('Sobrou endereço de CDN no Tesseract: ajuste CDN_DEFAULTS em scripts/vendor-tesseract.mjs');
  return out;
}
for (const f of ['tesseract.esm.min.js', 'worker.min.js']) {
  const p = join(OUT, f);
  writeFileSync(p, stripCdn(readFileSync(p, 'utf8')));
}
const v = (p) => require(p + '/package.json').version;
writeFileSync(join(OUT, 'LICENSE.txt'), `Tesseract.js ${v('tesseract.js')} e tesseract.js-core ${v('tesseract.js-core')}
https://github.com/naptha/tesseract.js — copiados por scripts/vendor-tesseract.mjs; a única mudança é tirar os endereços de CDN padrão (a extensão passa os caminhos do próprio pacote).

` + readFileSync(join(core, 'LICENSE'), 'utf8'));
console.log('Tesseract copiado para', OUT);
