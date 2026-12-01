import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { transformSync } from '@babel/core';
import transformBlockScoping from '@babel/plugin-transform-block-scoping';

const result = await build({
    entryPoints: [fileURLToPath(new URL('mobile.ts', import.meta.url))],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'MessageLoggerPort',
    target: 'es2018',
    minifySyntax: true,
    plugins: [{
        name: 'valenced-compatibility-api',
        setup(builder) {
            builder.onResolve({ filter: /^@vendetta\// }, args => ({ path: args.path, namespace: 'adapter' }));
            builder.onLoad({ filter: /.*/, namespace: 'adapter' }, args => ({
                contents: 'module.exports = vendetta' + args.path.slice('@vendetta'.length)
                    .split('/').map(part => part ? `[${JSON.stringify(part)}]` : '').join('') + ';',
            }));
        },
    }],
});

const output = new URL('bundle.js', import.meta.url);
const wrapped = '(() => {\n' + result.outputFiles[0].text + 'return MessageLoggerPort;\n})()\n';
// Lower captured loop bindings in esbuild's module helpers as well as the plugin source.
const script = transformSync(wrapped, {
    babelrc: false, configFile: false, sourceType: 'script', plugins: [transformBlockScoping],
}).code.replace(/;$/, '') + '\n';
if (process.argv.includes('--check')) {
    if (await readFile(output, 'utf8') !== script) throw new Error('Regenerate the Valenced Message Logger bundle.');
} else {
    await writeFile(output, script);
}
