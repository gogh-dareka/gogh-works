// v7.1.0：写真の保存（一覧のボタン・右クリック・拡大表示・選択して保存、Shift／⌘ クリック）
const {chromium} = require('playwright');
const out = process.argv[2] || '/tmp/save';
require('fs').mkdirSync(out, {recursive: true});
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
  const p = await b.newPage({viewport: {width: 1280, height: 900}});
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(url);
  await p.evaluate(() => boot({popup: false, emojiStyle: 'native'}));
  await p.waitForTimeout(1200);
  await p.evaluate(async () => {
    const r = (await plugin.rooms()).find(r => r.name === '星見の喫茶室');
    await view.go('訪れた部屋');
    await view.go('部屋', r.file.path);
  });
  await p.waitForTimeout(800);
  // 日ごとの記録をすべて開く（写真の多い一覧にする）
  await p.evaluate(() =>
    document.querySelectorAll('.gj-main details:not(.gj6-overflow)').forEach(d => (d.open = true))
  );
  await p.waitForTimeout(800);
  const R = {};
  const saved = () => p.evaluate(() => (window.__saved || []).slice());
  const toasts = () =>
    p.evaluate(() => [...document.querySelectorAll('.gd-toast')].map(t => t.textContent.trim()));
  const reset = () =>
    p.evaluate(() => {
      window.__saved = [];
      document.querySelectorAll('.gd-toast').forEach(t => t.remove());
    });
  // 1. 一覧：ホバーで保存ボタン（⋯ の左）
  const cell = '.gj-album > div:nth-child(1)';
  await p.evaluate(() =>
    document.querySelector('.gj-main').scrollTo(0, document.querySelector('.gj-album').offsetTop - 200)
  );
  await p.hover(cell);
  await p.waitForTimeout(200);
  R.hover = await p.evaluate(c => {
    const s = document.querySelector(c + ' .gd-save'),
      m = document.querySelector(c + ' .gj-more');
    const a = s.getBoundingClientRect(),
      z = m.getBoundingClientRect();
    return {
      opacity: getComputedStyle(s).opacity,
      leftOfMore: a.right <= z.left,
      sameRow: Math.abs(a.bottom - z.bottom) < 1,
      label: s.ariaLabel,
      svg: !!s.querySelector('svg')
    };
  }, cell);
  await p.screenshot({
    path: out + '/hover.png',
    clip: await p.evaluate(c => {
      const r = document.querySelector(c).getBoundingClientRect();
      return {x: r.x - 8, y: r.y - 8, width: r.width * 3 + 16, height: r.height + 16};
    }, cell)
  });
  await reset();
  await p.click(cell + ' .gd-save');
  await p.waitForTimeout(300);
  R.single = {saved: await saved(), toast: await toasts()};
  // 右クリック → ⋯ と同じメニューに「ダウンロードフォルダに保存」
  await reset();
  await p.click(cell, {button: 'right'});
  await p.waitForTimeout(200);
  R.contextMenu = await p.evaluate(() =>
    [...document.querySelectorAll('.gd-pop button, [role=menu] button, .mg-pop button')]
      .map(b => b.textContent.trim())
      .filter(Boolean)
  );
  await p.screenshot({path: out + '/menu.png'});
  await p.keyboard.press('Escape');
  await p.evaluate(() => document.body.click());
  // 2. 拡大表示：閉じるボタンの左
  await reset();
  await p.click(cell + ' > button');
  await p.waitForTimeout(500);
  R.lightbox = await p.evaluate(() =>
    [...document.querySelectorAll('.gj-lightbox .gj-foot > *')].map(e => e.textContent.trim())
  );
  await p.screenshot({path: out + '/lightbox.png'});
  await p.evaluate(() =>
    [...document.querySelectorAll('.gj-lightbox .gj-foot button')]
      .find(b => b.textContent === 'ダウンロード')
      .click()
  );
  await p.waitForTimeout(300);
  R.lightboxSaved = await saved();
  await p.evaluate(() => document.querySelector('.gj-lightbox .modal-close-button').click());
  await p.waitForTimeout(300);
  // 3. ⌘ クリックで選択開始 → Shift クリックで範囲 → 保存（ZIP）
  await reset();
  await p
    .locator('.gj-album > div > button:first-child')
    .nth(1)
    .click({modifiers: ['Meta']});
  await p.waitForTimeout(200);
  R.modClick = await p.evaluate(() => ({
    selecting: !!document.querySelector('.gj5-selecting'),
    count: document.querySelector('footer.gj6-bulk strong').textContent
  }));
  await p
    .locator('.gj-album > div > button:first-child')
    .nth(4)
    .click({modifiers: ['Shift']});
  await p.waitForTimeout(200);
  R.shiftRange = await p.evaluate(() => ({
    count: document.querySelector('footer.gj6-bulk strong').textContent,
    checked: [...document.querySelectorAll('.gj-album > div:has(.gj5-check)')]
      .map((c, i) => (c.querySelector('.gj5-check')?.checked ? i + 1 : 0))
      .filter(Boolean),
    bar: [
      ...document.querySelectorAll(
        'footer.gj6-bulk > button, footer.gj6-bulk > div > button, footer.gj6-bulk summary'
      )
    ]
      .filter(b => b.offsetParent)
      .map(b => b.textContent.trim())
  }));
  await p.screenshot({path: out + '/selecting.png'});
  await p.evaluate(() =>
    [...document.querySelectorAll('footer.gj6-bulk button')]
      .find(b => b.textContent === 'ダウンロード')
      .click()
  );
  await p.waitForTimeout(800);
  // ZIP の中身は tests/download.test.js（本物のファイル）で確かめる。ここでは呼び出しまで（プレビューの Buffer は簡易版）
  R.zip = {saved: await saved(), toast: await toasts()};
  await p.screenshot({path: out + '/zip-toast.png'});
  // Shift クリックで範囲を外す
  await p
    .locator('.gj-album > div > button:first-child')
    .nth(2)
    .click({modifiers: ['Shift']});
  await p.waitForTimeout(200);
  R.shiftOff = await p.evaluate(() => document.querySelector('footer.gj6-bulk strong').textContent);
  // 選択解除
  await p.evaluate(() =>
    [...document.querySelectorAll('footer.gj6-bulk button')].find(b => b.textContent === '選択解除').click()
  );
  await p.waitForTimeout(200);
  R.cleared = await p.evaluate(() => ({
    count: document.querySelector('footer.gj6-bulk strong').textContent,
    saveDisabled: [...document.querySelectorAll('footer.gj6-bulk button')].find(
      b => b.textContent === 'ダウンロード'
    ).disabled,
    stillSelecting: !!document.querySelector('.gj5-selecting')
  }));
  // v7.1.1：ステータスバー（Obsidian では右下に浮いている）と重ならない
  await p.evaluate(() => {
    const sb = document.createElement('div');
    sb.className = 'status-bar';
    sb.style.cssText =
      'position:fixed;right:0;bottom:0;height:26px;width:180px;background:rgba(255,0,0,.25);z-index:30';
    document.body.append(sb);
  });
  await p.setViewportSize({width: 1000, height: 900});
  await p.waitForTimeout(400);
  R.statusBar = await p.evaluate(() => {
    const bar = document.querySelector('footer.gj6-bulk'),
      sb = document.querySelector('.status-bar').getBoundingClientRect();
    const btns = [...bar.querySelectorAll('button, summary')].filter(b => b.offsetParent);
    const last = btns[btns.length - 1].getBoundingClientRect();
    return {
      inset: bar.style.getPropertyValue('--gd-bulk-inset'),
      lastRight: Math.round(last.right),
      statusLeft: Math.round(sb.left),
      clear: last.right <= sb.left
    };
  });
  await p.screenshot({path: out + '/statusbar.png'});
  // v7.1.1：長い名前（ハッシュ）の通知が枠に収まる
  await p.setViewportSize({width: 1280, height: 900});
  await p.evaluate(() => {
    window.__saved = [];
    document.querySelectorAll('.gd-toast').forEach(t => t.remove());
    const f = plugin.app.vault.getAbstractFileByPath('写真/p01.webp');
    Object.defineProperty(f, 'name', {
      value: '5ddf6d1627b3c9e8a41f0e2d7c6b5a49380217fe6d5c4b3a2918f7e6290124cd.webp'
    });
  });
  await p.evaluate(
    () =>
      document.querySelector('.gj5-selecting') &&
      [...document.querySelectorAll('.gj6-album-head button')].find(b => b.textContent === '完了').click()
  );
  await p.waitForTimeout(300);
  await p.evaluate(async () => {
    const f = plugin.app.vault.getAbstractFileByPath('写真/p01.webp');
    const {savePhotos} = window.__gdDownload || {};
    // 1枚保存を、写真のボタンから
    const btn = [...document.querySelectorAll('.gj-album > div')]
      .find(c => c.querySelector('[data-gd-path="写真/p01.webp"]'))
      ?.querySelector('.gd-save');
    btn?.click();
  });
  await p.waitForTimeout(400);
  R.longToast = await p.evaluate(() => {
    const t = document.querySelector('.gd-toast');
    if (!t) return null;
    const r = t.getBoundingClientRect();
    return {
      text: t.textContent,
      inside: [...t.querySelectorAll('button')].every(b => b.getBoundingClientRect().right <= r.right + 0.5),
      width: Math.round(r.width)
    };
  });
  await p.screenshot({path: out + '/long-toast.png', clip: {x: 240, y: 780, width: 800, height: 110}});
  R.errs = errs;
  require('./spec')('save', R, [
    [
      '一覧の写真：ホバーで保存ボタンが ⋯ の左に同じ高さで出る（v7.1.0）',
      R => R.hover.opacity === '1' && R.hover.leftOfMore && R.hover.sameRow && R.hover.svg
    ],
    [
      '1枚はそのままコピーし、通知に OS に合わせた「表示」ボタン',
      R =>
        R.single.saved.length === 1 &&
        R.single.saved[0].kind === 'copy' &&
        /Finderで表示/.test(R.single.toast[0])
    ],
    [
      '右クリックで ⋯ と同じメニュー（「ダウンロードフォルダに保存」入り）',
      R => R.contextMenu.includes('ダウンロードフォルダに保存')
    ],
    [
      '拡大表示の下の列：お気に入り → ダウンロード → ⋯（v7.1.2）',
      R => {
        const i = R.lightbox.indexOf('ダウンロード');
        return i > 0 && /お気に入り/.test(R.lightbox[i - 1]) && R.lightbox[i + 1] === '⋯';
      }
    ],
    ['⌘ クリックで選択を始める（v7.1.0）', R => R.modClick.selecting && R.modClick.count === '1枚選択中'],
    [
      'Shift クリックで範囲を選ぶ／外す',
      R =>
        R.shiftRange.count === '4枚選択中' &&
        R.shiftRange.checked.join() === '2,3,4,5' &&
        R.shiftOff === '1枚選択中'
    ],
    [
      '選択バーは「ダウンロード」…「選択解除」（v7.1.1）',
      R => R.shiftRange.bar[0] === 'ダウンロード' && R.shiftRange.bar.at(-1) === '選択解除'
    ],
    ['選択解除で全部外れ、選択は続く', R => R.cleared.saveDisabled && R.cleared.stillSelecting],
    ['選択バーがステータスバーと重ならない（v7.1.1）', R => R.statusBar.clear],
    [
      '長い名前の通知もボタンが枠に収まる（v7.1.1・v7.1.4）',
      R => R.longToast.inside && R.longToast.width <= 352
    ],
    ['エラーなし', R => !R.errs.length]
  ]);
  await b.close();
})();
