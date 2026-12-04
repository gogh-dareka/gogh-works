// v8.0.0（確定）：壊れたデータへの備え。他の人の保管庫で、1つの壊れたファイルのために全体が止まらないようにする。
// - プロパティ（YAML）が壊れた部屋ノートは表示から外し、ほかの部屋はいつもどおり。1回だけ通知し、健全性チェックに出す
// - 設定ファイル（data.json）が壊れていたら、控えを残して初期設定で起動し、そう知らせる
// - 写真を入れるフォルダの、中身が写真の形式でないファイルは「読み込めない写真」と表示し、最初は選ばない
const {chromium} = require('playwright');
const verdict = require('./spec.js');
const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
const broken = '---\nマルチルームID: [unclosed\n自分の部屋: false\n---\n\n## 訪問履歴\n';
const ok = n =>
  `---\nマルチルームID: DEMO0ROOM0${n}\n自分の部屋: false\n---\n\n## 訪問履歴\n\n### 2026-11-0${n}\n`;
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const errs = [];
  const open = async (data, cfg = {}) => {
    const p = await b.newPage({viewport: {width: 1100, height: 800}});
    p.on('pageerror', e => errs.push(e.message));
    await p.route(/\/preview\/vault\.json$/, r =>
      r.fulfill({contentType: 'application/json', body: JSON.stringify(data)})
    );
    await p.route(/%E5%9C%A7%E7%B8%AE.*203000/, r => r.fulfill({path: 'preview/vault/写真/p00.webp'}));
    await p.route(/%E5%9C%A7%E7%B8%AE.*20320[01]/, r =>
      r.fulfill({body: 'not an image ' + r.request().url(), contentType: 'text/plain'})
    );
    await p.goto(url);
    await p.evaluate(c => boot({popup: false, emojiStyle: 'native', onboarded: true, ...c}), cfg);
    await p.waitForTimeout(1500);
    return p;
  };
  const toasts = p => p.evaluate(() => [...document.querySelectorAll('.gd-toast')].map(x => x.innerText));
  const R = {};
  // 1. 壊れた部屋ノートが1つある
  let p = await open({
    notes: {'部屋/壊れた部屋.md': broken, '部屋/ふつうの部屋.md': ok(1), '部屋/もう一つ.md': ok(2)},
    images: []
  });
  await p.evaluate(() => view.go('訪れた部屋'));
  await p.waitForTimeout(800);
  R.rooms = await p.evaluate(() =>
    [...document.querySelectorAll('.gj-rooms .gj-room-name, .gj-rooms strong')].map(x => x.textContent)
  );
  R.roomsText = await p.evaluate(() => document.querySelector('.gj-main')?.innerText || '');
  R.toasts = await toasts(p);
  await p.evaluate(() => view.go('ホーム'));
  await p.waitForTimeout(600);
  R.home = await p.evaluate(() => !!document.querySelector('.gj-main .gj-stats'));
  R.toastsAfter = (await toasts(p)).filter(t => t.includes('プロパティが読めない')).length;
  // 通知の「確認する」で健全性チェックが開く
  await p.evaluate(() =>
    [...document.querySelectorAll('.gd-toast button')].find(x => x.textContent === '確認する')?.click()
  );
  await p.waitForTimeout(1500);
  R.health = await p.evaluate(() => {
    const m = document.querySelector('.gd-health');
    const row = [...(m?.querySelectorAll('.gd-health-row') || [])].find(r =>
      r.innerText.includes('プロパティが読めないノート')
    );
    return {
      found: !!row,
      count: row?.querySelector('.gd-health-count')?.textContent,
      detail: row?.querySelector('li')?.textContent,
      open: !!row && [...row.querySelectorAll('button')].some(x => x.textContent === 'ノートを開く')
    };
  });
  await p.close();
  // 2. 設定ファイルが壊れている
  p = await open({notes: {'部屋/ふつうの部屋.md': ok(1)}, images: []}, {corrupt: true});
  R.corrupt = {
    toasts: await toasts(p),
    copied: await p.evaluate(() => window.__copied || []),
    inbox: await p.evaluate(() => plugin.cfg.inbox),
    home: await p.evaluate(() => !!document.querySelector('.gj-main'))
  };
  await p.close();
  // 3. 写真を入れるフォルダに、中身が写真でないファイルがある
  p = await open({
    notes: {},
    images: ['圧縮済み/20261201203000.webp', '圧縮済み/20261201203200.webp', '圧縮済み/20261201203201.png']
  });
  await p.evaluate(() => plugin.openReview());
  await p.waitForTimeout(2000);
  R.review = await p.evaluate(() => {
    const cards = [...document.querySelectorAll('.modal .gj-card, .modal [data-hash]')];
    const labels = [...document.querySelectorAll('.modal .gj-card-bar small')].map(x => ({
      text: x.textContent,
      warn: x.classList.contains('gj-warning')
    }));
    return {
      labels,
      chosen: plugin.review?.photos.filter(x => x.chosen).length,
      unreadable: plugin.review?.photos.filter(x => x.unreadable).length,
      total: plugin.review?.photos.length,
      cards: cards.length
    };
  });
  await p.close();
  R.errors = errs;
  await b.close();
  verdict('robust', R, [
    [
      '壊れた部屋ノートは表示から外し、ほかの部屋はいつもどおり',
      () =>
        !R.roomsText.includes('壊れた部屋') &&
        R.roomsText.includes('ふつうの部屋') &&
        R.roomsText.includes('もう一つ')
    ],
    ['ホームも止まらない（統計が出る）', () => R.home],
    [
      '「プロパティが読めないノートが1件…」を1回だけ知らせる（「確認する」付き）',
      () =>
        R.toasts.filter(t => t.includes('プロパティが読めないノートが1件')).length === 1 &&
        R.toasts.some(t => t.includes('確認する')) &&
        R.toastsAfter <= 1
    ],
    [
      '健全性チェックに「プロパティが読めないノート」1件と場所、「ノートを開く」',
      () =>
        R.health.found &&
        R.health.count === '1件' &&
        R.health.detail === '部屋/壊れた部屋.md' &&
        R.health.open
    ],
    [
      '設定ファイルが壊れていたら、控えを残して初期設定で起動し、そう知らせる',
      () =>
        R.corrupt.home &&
        R.corrupt.copied.length === 1 &&
        /data\.broken-.*\.json$/.test(R.corrupt.copied[0][1]) &&
        R.corrupt.toasts.some(t => t.includes('設定ファイルが読めなかった') && t.includes('data.broken-'))
    ],
    [
      '設定ファイルが壊れていたときも、写真を入れるフォルダは保管庫から決める（写真がなければ「記録待ち」）',
      () => R.corrupt.inbox === '記録待ち'
    ],
    [
      '中身が写真でないファイルは「読み込めない写真」（注意の色）で、最初は選ばない',
      () =>
        R.review.unreadable === 2 &&
        R.review.total === 3 &&
        R.review.chosen === 1 &&
        R.review.labels.filter(l => l.text === '読み込めない写真' && l.warn).length === 2
    ],
    ['エラーが出ていない', () => errs.length === 0]
  ]);
})();
