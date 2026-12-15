// v8.1.0：⋯ のメニューと「その他」は、閉じるときも短い動き（約0.1秒で薄くなって消える）。
// 閉じている間は押せず、閉じたらなくなる。「視差効果を減らす」が有効なときは、すぐ消える
const {chromium} = require('playwright');
const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const errs = [];
  const run = async reduced => {
    const p = await b.newPage({
      viewport: {width: 1100, height: 800},
      reducedMotion: reduced ? 'reduce' : 'no-preference'
    });
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(url);
    await p.evaluate(() => boot({popup: false, emojiStyle: 'native', onboarded: true}));
    await p.waitForTimeout(1000);
    await p.evaluate(() => view.go('部屋', '部屋/星見の喫茶室.md', '2026-11-29'));
    await p.waitForTimeout(1000);
    // 写真の ⋯ → Esc で閉じる
    await p.evaluate(() =>
      document.querySelector('details[data-day="2026-11-29"] .gj-album .gj-more').click()
    );
    await p.waitForTimeout(300);
    const open = await p.evaluate(() => !!document.querySelector('.gj.gd-menu'));
    await p.keyboard.press('Escape');
    const during = await p.evaluate(() => {
      const m = document.querySelector('.gj.gd-menu');
      return {
        there: !!m,
        closing: !!m?.classList.contains('gd-closing'),
        pointer: m && getComputedStyle(m).pointerEvents
      };
    });
    await p.waitForTimeout(250);
    const after = await p.evaluate(() => !!document.querySelector('.gj.gd-menu'));
    // 選択 → その他 → もう一度押して閉じる（狭い幅のときだけ出るので、幅を狭める）
    await p.setViewportSize({width: 900, height: 800});
    await p.evaluate(() =>
      [...document.querySelectorAll('.gj-main button')].find(x => x.textContent === '選択').click()
    );
    await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('.gj6-overflow > summary').click());
    await p.waitForTimeout(250);
    const moreOpen = await p.evaluate(() => document.querySelector('.gj6-overflow').open);
    await p.evaluate(() => document.querySelector('.gj6-overflow > summary').click());
    const moreDuring = await p.evaluate(() => ({
      open: document.querySelector('.gj6-overflow').open,
      closing: !!document.querySelector('.gj6-overflow > div.gd-closing')
    }));
    await p.waitForTimeout(250);
    const moreAfter = await p.evaluate(() => ({
      open: document.querySelector('.gj6-overflow').open,
      leftover: !!document.querySelector('.gd-closing'),
      opacity: getComputedStyle(document.querySelector('.gj6-overflow > div')).opacity
    }));
    await p.close();
    return {open, during, after, moreOpen, moreDuring, moreAfter};
  };
  const R = {motion: await run(false), reduced: await run(true), errors: errs};
  require('./spec')('menuclose', R, [
    [
      '⋯ のメニュー：閉じる間は残って薄くなり、押せない',
      R =>
        R.motion.open &&
        R.motion.during.there &&
        R.motion.during.closing &&
        R.motion.during.pointer === 'none'
    ],
    ['⋯ のメニュー：閉じ終わるとなくなる', R => !R.motion.after],
    [
      'その他：閉じる間は開いたまま薄くなり、終わると閉じる',
      R =>
        R.motion.moreOpen &&
        R.motion.moreDuring.open &&
        R.motion.moreDuring.closing &&
        !R.motion.moreAfter.open &&
        !R.motion.moreAfter.leftover
    ],
    [
      'その他：閉じたあと、次に開くときは普通に見える（薄いまま残らない）',
      R => R.motion.moreAfter.opacity === '1'
    ],
    [
      '視差効果を減らす：すぐ消える',
      R => R.reduced.open && !R.reduced.during.there && !R.reduced.moreDuring.open
    ],
    ['エラーなし', R => R.errors.length === 0]
  ]);
  await b.close();
})();
