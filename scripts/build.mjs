// Builds dist/index.html (single self-contained file). Run: npm run build
import { build } from 'esbuild';
import { compile } from 'tailwindcss';
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
const classes = [...new Set(walk('src').filter(f => f.endsWith('.tsx')).flatMap(f => readFileSync(f, 'utf8').split(/[\s"'`{}<>]+/)))];
const tw = dirname(require.resolve('tailwindcss/package.json'));
const compiler = await compile(readFileSync('src/styles.css', 'utf8'), {
  base: process.cwd(),
  loadStylesheet: async () => ({ base: tw, content: readFileSync(join(tw, 'index.css'), 'utf8') }),
});
const css = compiler.build(classes);
const js = (await build({ entryPoints: ['src/main.tsx'], bundle: true, minify: true, write: false, format: 'iife', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'none' })).outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>What A Solution · Prototype</title>
<meta name="claude:search" content="Clickable prototype of a management dashboard for a water refill business, using fictional demonstration data. Record sales, track stock, customers, expenses and deliveries. Blue and cyan SaaS layout with a sidebar.">
<style>${css}</style></head><body><div id="root"></div><script>${js}</script></body></html>`);
console.log('Built dist/index.html', Math.round((css.length + js.length) / 1024) + ' KB');
