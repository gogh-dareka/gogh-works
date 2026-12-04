// v7.2.3（確定）：表示領域はスクロールバーの幅をいつも取っておく（scrollbar-gutter: stable）。
// はみ出した瞬間（「さらに6件表示」）やタブの切り替えで、内容が横にずれない。片側だけなので、内容の左端はヘッダーの「gogh days」とそろったまま
const {chromium} = require('playwright');
const verdict = require('./spec.js');
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    // ヘッドレスはふだんスクロールバーを隠すので、実機と同じく幅を取るスクロールバーを出す
    ignoreDefaultArgs: ['--hide-scrollbars']
  });
  const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
  const p = await b.newPage({viewport: {width: 1000, height: 1600}});
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(url);
  await p.evaluate(() => boot({popup: false, emojiStyle: 'native'}));
  await p.waitForTimeout(1200);
  const measure = () =>
    p.evaluate(() => {
      const main = document.querySelector('.gj-main');
      const first = main.firstElementChild.getBoundingClientRect();
      const stats = document.querySelector('.gj-stats')?.getBoundingClientRect();
      const title = document.querySelector('.gj-nav > strong').getBoundingClientRect();
      return {
        overflow: main.scrollHeight > main.clientHeight,
        gutter: getComputedStyle(main).scrollbarGutter,
        left: first.left,
        right: first.right,
        statsRight: stats?.right,
        titleLeft: title.left
      };
    });
  // はみ出さない高さにしてから、「さらに6件表示」ではみ出させる
  await p.evaluate(() => {
    view.month = new Date(2026, 11, 1);
    view.recentCount = 3;
    return view.render();
  });
  await p.waitForTimeout(600);
  const need = await p.evaluate(() => {
    const main = document.querySelector('.gj-main');
    // 内容の実際の高さ（最後の要素の下端＋下の余白）と表示領域の高さの差
    const content =
      [...main.children].reduce((m, c) => Math.max(m, c.getBoundingClientRect().bottom), 0) -
      main.getBoundingClientRect().top +
      parseFloat(getComputedStyle(main).paddingBottom);
    return Math.ceil(content - main.clientHeight);
  });
  await p.setViewportSize({width: 1000, height: 1600 + need + 8});
  await p.waitForTimeout(300);
  const R = {};
  R.before = await measure();
  await p.evaluate(() => document.querySelector('.gd-recent-foot > button:not([hidden])').click());
  await p.waitForTimeout(400);
  R.expanded = await measure();
  // タブの切り替え：ホーム（はみ出さない）→ 訪れた部屋
  await p.evaluate(() => {
    view.recentCount = 3;
    return view.render();
  });
  await p.waitForTimeout(300);
  R.home = await measure();
  await p.evaluate(() => view.go('訪れた部屋'));
  await p.waitForTimeout(600);
  R.rooms = await measure();
  R.errors = errs;
  await b.close();
  const near = (a, b, t = 0.5) => Math.abs(a - b) <= t;
  verdict('gutter', R, [
    ['表示領域に scrollbar-gutter: stable が付いている', () => R.before.gutter === 'stable'],
    ['はみ出す前・後の状態を作れている', () => !R.before.overflow && R.expanded.overflow],
    [
      '「さらに6件表示」ではみ出しても、内容の左右の端が動かない',
      () =>
        near(R.before.left, R.expanded.left) &&
        near(R.before.right, R.expanded.right) &&
        near(R.before.statsRight, R.expanded.statsRight)
    ],
    [
      'ホーム → 訪れた部屋のタブの切り替えで、内容の左右の端が動かない',
      () =>
        !R.home.overflow &&
        R.rooms.overflow &&
        near(R.home.left, R.rooms.left) &&
        near(R.home.right, R.rooms.right)
    ],
    [
      '内容の左端は、ヘッダーの「gogh days」の左端と ±1px でそろう',
      () => near(R.before.left, R.before.titleLeft, 1)
    ],
    ['エラーが出ていない', () => R.errors.length === 0]
  ]);
})();
