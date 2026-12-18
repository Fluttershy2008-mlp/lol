// SPDX-License-Identifier: MIT
// Build separately so the Classic and Revenge Next bundles are unchanged.
'use strict';
const { transformSync } = require('@babel/core');
const classes = require('@babel/plugin-transform-classes');
const { readFileSync, writeFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const path = require('node:path');
const source = readFileSync(path.join(__dirname, '../../../save-as-sticker/index.js'), 'utf8');
const digest = createHash('sha256').update(source).digest('hex');
// In a large, dynamically loaded function, Hermes can leave class expressions
// and async arrows undefined. Compile the PNG codecs and callbacks ahead of time.
const { code } = transformSync('var pluginExport = ' + source, {
    babelrc: false, configFile: false, sourceType: 'script', compact: true, comments: true,
    plugins: [classes, () => ({ visitor: {
        ArrowFunctionExpression(node) { if (node.node.async) node.arrowFunctionToExpression(); },
    } })],
});
const bundle = '/* Source SHA-256 ' + digest + ' */(function () {\n' + code + '\nreturn pluginExport;\n})()\n';
const dest = path.join(__dirname, 'bundle.js');
if (process.argv.includes('--check')) {
    if (readFileSync(dest, 'utf8') !== bundle) throw Error('Rebuild the Valenced SaveAsSticker bundle');
} else writeFileSync(dest, bundle);
