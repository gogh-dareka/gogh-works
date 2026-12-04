// npm run build → main.js（Obsidian が読み込む1ファイル）を作る
import esbuild from 'esbuild';
import {builtinModules} from 'node:module';
const watch = process.argv.includes('--watch');
const test = process.argv.includes('--test');
const options = {
  entryPoints: [test ? 'tests/entry.js' : 'src/main.js'],
  bundle: true,
  format: 'cjs',
  target: 'es2022',
  platform: 'browser',
  external: ['obsidian', 'electron', ...builtinModules, ...builtinModules.map(m => 'node:' + m)],
  loader: {'.b64': 'text', '.md': 'text', '.webp': 'binary'},
  outfile: test ? 'tests/.build/test-bundle.js' : 'main.js',
  legalComments: 'inline',
  logLevel: test ? 'warning' : 'info',
  charset: 'utf8'
};
if (watch) (await esbuild.context(options)).watch();
else await esbuild.build(options);
