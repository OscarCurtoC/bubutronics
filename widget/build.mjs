// Joins the widget and the modules it shares with the web into one file, because Scriptable cannot import them.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8').replace(/\r\n/g, '\n');
const IMPORT = /^import \{(.+?)\} from '(.+?)';$/gm;
const nameOf = (path) => `$${path.split('/').at(-1).replace('.js', '').replace(/\W/g, '_')}`;
// Preact only draws the web: what uses it is never called here.
const link = (code) => code.replace(IMPORT, (_, names, path) => `const {${names}} = ${path.includes('vendor/') ? '{}' : nameOf(path)};`);
const unexport = (code) => code.replace(/^export /gm, '');

export function bundle() {
  const modules = ['config.js', 'js/dates.js', 'js/finance.js', 'js/groceries.js', 'js/emoji.js', 'js/event-text.js', 'js/plans.js'].map((path) => {
    const code = read(path);
    const names = [...code.matchAll(/^export (?:async )?(?:const|function) (\w+)/gm)].map((m) => m[1]);
    return `const ${nameOf(path)} = (() => {\n${unexport(link(code))}\nreturn { ${names.join(', ')} };\n})();\n`;
  });
  return `// icon-color: purple; icon-glyph: heart;\n// Bubutronics. Made by widget/build.mjs: do not edit by hand.\n\n${modules.join('\n')}\n${unexport(link(read('widget/source.js')))}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(new URL('widget/bubutronics.js', ROOT), bundle());
