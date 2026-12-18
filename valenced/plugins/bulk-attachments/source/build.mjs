// SPDX-License-Identifier: GPL-3.0-or-later

import { build } from 'esbuild'
import { transformSync } from '@babel/core'
import transformBlockScoping from '@babel/plugin-transform-block-scoping'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const external = {
    '@valenced/discord/actions': ['valenced.discord.actions', 'ActionSheetActionCreators AlertActionCreators ToastActionCreators'],
    '@valenced/discord/common/flux': ['valenced.discord.common.flux', 'Dispatcher'],
    '@valenced/discord/utils/modules/finders': ['valenced.discord.utils.modules.finders', 'getModuleWithImportedPath'],
    '@valenced/discord/design': ['valenced.discord.design', 'Design'],
    '@valenced/discord/flux': ['valenced.discord.flux', 'Stores'],
    '@valenced/modules/finders': ['valenced.modules.finders', 'getModules lookupModule'],
    '@valenced/modules/finders/filters': ['valenced.modules.finders.filters', 'createFilterGenerator withName withProps'],
    '@valenced/patcher': ['valenced.patcher', 'instead'],
    '@valenced/utils/discord': ['valenced.utils.discord', 'lookupGeneratedIconComponent'],
    'react': ['valenced.react.React', 'cloneElement isValidElement useRef useState'],
    'react-native': ['valenced.react.ReactNative', 'View'],
    'react/jsx-runtime': ['valenced.react.ReactJSXRuntime', 'Fragment jsx jsxs'],
}

const { outputFiles } = await build({
    absWorkingDir: fileURLToPath(new URL('../', import.meta.url)),
    entryPoints: [fileURLToPath(new URL('./index.tsx', import.meta.url))],
    tsconfigRaw: { compilerOptions: { useDefineForClassFields: false, alwaysStrict: true } },
    bundle: true,
    format: 'cjs',
    platform: 'neutral',
    target: 'es2019',
    jsx: 'automatic',
    legalComments: 'none',
    write: false,
    plugins: [{
        name: 'valenced-runtime',
        setup({ onResolve, onLoad }) {
            onResolve({ filter: /^(?:@valenced\/|react(?:-native|\/jsx-runtime)?$)/ }, ({ path }) => {
                if (!external[path]) throw new Error(`Unmapped runtime module ${path}`)
                return { namespace: 'valenced', path }
            })
            onLoad({ filter: /.*/, namespace: 'valenced' }, ({ path }) => {
                const [global, names] = external[path]
                return {
                    contents: names.split(' ').map(name =>
                        `Object.defineProperty(exports, '${name}', { enumerable: true, get: () => ${global}.${name} })`,
                    ).join('\n'),
                    loader: 'js',
                }
            })
        },
    }],
})

const header = '/* Bulk Attachments for Valenced | GPL-3.0-or-later */'
const script = `(function () {
  ${header}
  const module = { exports: {} };
${outputFiles[0].text}
  return module.exports;
})()
`

// Hermes can reuse one loop variable for all of esbuild's lazy import getters.
// Transform the complete bundle so each getter retains its own export name.
const output = transformSync(script, {
    babelrc: false, configFile: false, sourceType: 'script',
    plugins: [transformBlockScoping],
}).code + '\n'
const destination = new URL('../index.js', import.meta.url)
if (process.argv.includes('--check')) {
    if (await readFile(destination, 'utf8') !== output) throw new Error('Rebuild Bulk Attachments')
} else await writeFile(destination, output)
