// v8.1.0：使い回した部屋カードの写真が出ないことがある不具合の確認。
// 訪れた部屋 → 部屋を開く → 戻る（カードを使い回す）→ 最新訪問順で一番下までスクロールしても、
// すべてのカードに写真が入る（前の表示領域の見張りのまま止まっていた）
const {chromium} = require('playwright');
const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const p = await b.newPage({viewport: {width: 700, height: 500}});
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  // 部屋を増やす（元の部屋を名前を変えて4倍に）
  const data = JSON.parse(
    require('fs').readFileSync(require('path').join(__dirname, '../vault.json'), 'utf8')
  );
  for (const [path, text] of Object.entries({...data.notes}))
    if (path.startsWith('部屋/'))
      for (const n of [2, 3, 4]) data.notes[path.replace(/\.md$/, ` ${n}.md`)] = text;
  await p.route(/\/preview\/vault\.json$/, r =>
    r.fulfill({contentType: 'application/json', body: JSON.stringify(data)})
  );
  await p.goto(url);
  await p.evaluate(() => boot({popup: false, emojiStyle: 'native', onboarded: true}));
  await p.waitForTimeout(1200);
  const go = page => p.evaluate(page => view.go(page), page);
  await go('訪れた部屋');
  await p.waitForTimeout(600);
  // 最新訪問順にする
  await p.evaluate(() => {
    const s = [...document.querySelectorAll('.gj-main select')].find(x =>
      [...x.options].some(o => o.value === 'recent')
    );
    s.value = 'recent';
    s.dispatchEvent(new Event('change'));
  });
  await p.waitForTimeout(600);
  const before = await p.evaluate(
    () => [...document.querySelectorAll('.gj-main .gj-tile img')].filter(i => i.naturalWidth > 0).length
  );
  // 一番上の部屋を開いて戻る（カードは作り直さずに使い回される）
  await p.evaluate(() => document.querySelector('.gj-main .gj-tile').click());
  await p.waitForTimeout(800);
  await go('訪れた部屋');
  await p.waitForTimeout(600);
  // 少しずつ一番下までスクロール
  for (let i = 0; i < 80; i++) {
    const end = await p.evaluate(() => {
      const m = document.querySelector('.gj-main');
      m.scrollTop += 300;
      return m.scrollTop + m.clientHeight >= m.scrollHeight - 2;
    });
    await p.waitForTimeout(120);
    if (end) break;
  }
  await p.waitForTimeout(1500);
  const R = await p.evaluate(() => {
    const tiles = [...document.querySelectorAll('.gj-main .gj-tile')];
    const waiting = tiles.filter(t => [...t.childNodes].some(c => c.nodeType === 8 && c.data === 'gd-img'));
    return {
      tiles: tiles.length,
      withCover: tiles.filter(t => !t.querySelector('.gj-empty-cover')).length,
      loaded: tiles.filter(t => t.querySelector('img')?.naturalWidth > 0).length,
      waiting: waiting.map(t => t.querySelector('strong')?.textContent)
    };
  });
  R.errors = errs;
  R.loadedBeforeLeaving = before;
  require('./spec')('tiles', R, [
    [
      '部屋カードが並ぶ（離れる前は一部だけ読み込み済み）',
      R => R.tiles > 40 && R.loadedBeforeLeaving < R.tiles
    ],
    [
      '戻ったあとも、写真のあるカードはすべて写真が入る',
      R => R.waiting.length === 0 && R.loaded === R.withCover
    ],
    ['エラーなし', R => R.errors.length === 0]
  ]);
  await b.close();
})();
