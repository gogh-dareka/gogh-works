// 確定した見た目・振る舞いのチェックをまとめて流す（npm run check:preview）。
// プレビューのサーバー（リポジトリの直下で python3 -m http.server 8765）がなければ立ち上げる。
// Playwright と Chromium が必要（NODE_PATH・CHROMIUM は DEVELOPMENT.md を参照）
const {spawn, spawnSync} = require('child_process');
const path = require('path');
const http = require('http');
const root = path.join(__dirname, '../..');
const port = process.env.PORT || 8765;
const CHECKS = [
  'imgload',
  'snapshot',
  'tabs',
  'folder',
  'save',
  'toast',
  'buttons',
  'textbuttons',
  'dividers',
  'glide',
  'calendar',
  'gutter',
  'lightbox',
  'tooltips',
  'preload',
  'welcome',
  'guide',
  'empty',
  'robust',
  'colors',
  'tiles',
  'menuclose',
  'dialogclose'
];
const alive = () =>
  new Promise(res =>
    http.get(`http://127.0.0.1:${port}/`, r => res(r.resume() && true)).on('error', () => res(false))
  );
(async () => {
  let server = null;
  if (!(await alive())) {
    server = spawn('python3', ['-m', 'http.server', String(port)], {cwd: root, stdio: 'ignore'});
    for (let i = 0; i < 20 && !(await alive()); i++) await new Promise(r => setTimeout(r, 250));
  }
  const results = [];
  for (const name of CHECKS) {
    const r = spawnSync(
      process.execPath,
      [path.join(__dirname, name + '.js'), path.join(require('os').tmpdir(), 'gd-' + name)],
      {
        cwd: root,
        encoding: 'utf8',
        timeout: 600000,
        env: process.env
      }
    );
    const summary = (r.stdout || '')
      .split('\n')
      .filter(l => /の仕様を満たしています|^\s+✗|"problems"|問題/.test(l));
    const ok = r.status === 0;
    results.push([name, ok]);
    console.log(`${ok ? '✓' : '✗'} ${name}`);
    for (const l of summary) console.log('   ' + l.trim());
    if (!ok && r.stderr)
      console.log(
        r.stderr
          .split('\n')
          .filter(l => !/agent-proxy|Allowed domains|Use the Read|accounts\.google/.test(l))
          .slice(0, 8)
          .join('\n')
      );
  }
  server?.kill();
  const failed = results.filter(([, ok]) => !ok);
  console.log(
    failed.length
      ? `\n${failed.length} 件のチェックが外れました`
      : `\nすべて（${results.length} 件）のチェックを満たしています`
  );
  process.exitCode = failed.length ? 1 : 0;
})();
