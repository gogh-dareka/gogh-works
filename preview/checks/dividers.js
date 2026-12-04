// v7.1.5：カードの見出しはカードの中、一覧の区切り線はカードの内容の幅（左右の余白の内側）で止まる
const {chromium} = require('playwright');
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
  const p = await b.newPage({viewport: {width: 1280, height: 2200}});
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(url);
  await p.evaluate(() => boot({popup: false, emojiStyle: 'native'}));
  await p.waitForTimeout(1500);
  // 2 行目の区切り線（::before）の左右の端と、カードの内容の端との差
  const lines = rowSel =>
    p.evaluate(rowSel => {
      const rows = [...document.querySelectorAll(rowSel)];
      const row = rows[1];
      if (!row) return null;
      const panel = row.closest('.gj-panel');
      const pr = panel.getBoundingClientRect(),
        ps = getComputedStyle(panel);
      const left = pr.left + parseFloat(ps.paddingLeft),
        right = pr.right - parseFloat(ps.paddingRight);
      const rr = row.getBoundingClientRect(),
        bs = getComputedStyle(row, '::before');
      const l = rr.left + parseFloat(bs.left),
        r = rr.right - parseFloat(bs.right);
      return {left: Math.round(l - left), right: Math.round(right - r), height: bs.height};
    }, rowSel);
  const R = {};
  R.recent = await lines('.gj5-recent > button.gj-day-card');
  R.often = await lines('.gd-often > button.gj-line');
  R.headings = await p.evaluate(() => ({
    recentInCard: !!document.querySelector('.gj-panel > h2')?.textContent,
    oftenInCard: document.querySelector('.gd-often > h2')?.textContent === 'よく訪れる部屋'
  }));
  await p.evaluate(async () => {
    const r = (await plugin.rooms()).find(r => r.name === '星見の喫茶室');
    await view.go('部屋', r.file.path);
  });
  await p.waitForTimeout(800);
  R.album = await lines('details[data-day]');
  R.albumIndent = await p.evaluate(() => {
    const head = document.querySelector('.gj6-album-head, .gj-panel:has(details[data-day]) > .gj-head');
    const h = (head.querySelector('h2, strong') || head).getBoundingClientRect().left;
    const month = document.querySelector('h3.gj64-month');
    const r = document.createRange();
    r.selectNodeContents(month);
    return {
      month: Math.round(r.getBoundingClientRect().left - h),
      thumb: Math.round(
        document.querySelector('details[data-day] img.gj64-thumb').getBoundingClientRect().left - h
      )
    };
  });
  R.hostHeading = await p.evaluate(
    () => getComputedStyle(document.querySelector('.gj-host > .gj-head > strong')).fontWeight
  );
  // メニューの区切り線：項目の文字の左右の端にそろう
  await p.evaluate(() =>
    [...document.querySelectorAll('.gj-head button')].find(b => b.textContent.trim() === '⋯')?.click()
  );
  await p.waitForTimeout(300);
  R.menu = await p.evaluate(() => {
    const menu = document.querySelector('.gd-menu'),
      sep = menu?.querySelector('.gd-menu-sep'),
      item = menu?.querySelector('button.mg-command');
    if (!sep || !item) return null;
    const r = document.createRange();
    r.selectNodeContents(item);
    const t = r.getBoundingClientRect(),
      s = sep.getBoundingClientRect(),
      ir = item.getBoundingClientRect(),
      pad = parseFloat(getComputedStyle(item).paddingRight);
    return {left: Math.round(s.left - t.left), right: Math.round(ir.right - pad - s.right)};
  });
  R.errs = errs;
  const inset = x => x && Math.abs(x.left) <= 1 && Math.abs(x.right) <= 1 && x.height === '1px';
  require('./spec')('dividers', R, [
    ['ホーム「最近の記録」の区切り線はカードの内容の幅（v7.1.5）', R => inset(R.recent)],
    ['ホーム「よく訪れる部屋」の区切り線はカードの内容の幅（v7.1.5）', R => inset(R.often)],
    [
      '「最近の記録」「よく訪れる部屋」の見出しはカードの中（v7.1.5）',
      R => R.headings.recentInCard && R.headings.oftenInCard
    ],
    ['訪問アルバムの区切り線はカードの内容の幅（v7.1.5）', R => inset(R.album)],
    [
      '訪問アルバムの月の見出し・日付の写真は見出しの左端にそろう（v7.1.5）',
      R => Math.abs(R.albumIndent.month) <= 1 && Math.abs(R.albumIndent.thumb) <= 1
    ],
    ['「ホスト」の見出しは太字（「この部屋のアバター」と同じ・v7.1.5）', R => Number(R.hostHeading) >= 600],
    [
      'メニューの区切り線は項目の文字の左右の端にそろう（v7.1.5）',
      R => R.menu && Math.abs(R.menu.left) <= 1 && Math.abs(R.menu.right) <= 1
    ],
    ['エラーなし', R => !R.errs.length]
  ]);
  await b.close();
})();
