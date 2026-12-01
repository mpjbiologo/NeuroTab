// Copia o math.js (Apache-2.0) para src/vendor/mathjs como módulo ES, sem mudar o código da biblioteca.
// Uso: node scripts/vendor-mathjs.mjs   (depois de npm install)
// O arquivo da biblioteca é UMD; o embrulho só dá a ele um `module.exports` para preencher e exporta o resultado.
// Motor das abas Científica, Financeira, Gráficos e Livre da Calculadora (src/lib/calc-engine.js).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const OUT = join(ROOT, 'src/vendor/mathjs');
const pkgDir = dirname(require.resolve('mathjs/package.json'));
const { version } = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
mkdirSync(OUT, { recursive: true });
const src = readFileSync(join(pkgDir, 'lib/browser/math.js'), 'utf8').replace(/\n?\/\/# sourceMappingURL=\S+\s*$/, '\n');
if (/https?:\/\/(cdn\.jsdelivr\.net|unpkg\.com)/.test(src)) throw new Error('math.js cita CDN de código');
writeFileSync(join(OUT, 'math.mjs'),
  `// math.js ${version} — https://mathjs.org (Apache-2.0). Gerado por scripts/vendor-mathjs.mjs; não editar.\n`
  + 'const module = { exports: {} };\nconst exports = module.exports;\n'
  + src
  + '\nexport default module.exports;\n');
writeFileSync(join(OUT, 'LICENSE.txt'),
  `math.js ${version} — https://github.com/josdejong/mathjs\nCopiado por scripts/vendor-mathjs.mjs (lib/browser/math.js embrulhado como módulo ES, sem alterações).\n\n`
  + readFileSync(join(pkgDir, 'LICENSE'), 'utf8')
  + '\n\n--- Avisos de terceiros incluídos no arquivo ---\n' + readFileSync(join(pkgDir, 'lib/browser/math.js.LICENSE.txt'), 'utf8'));
console.log(`math.js ${version} copiado para src/vendor/mathjs`);
