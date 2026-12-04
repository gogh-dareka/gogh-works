// v7.2.0（確定）：先頭へ戻るの動き。約 0.26 秒・遠いときは手前まで一瞬で移ってから滑らせる・手の操作で止まる・視差効果を減らす設定では一瞬
const {chromium} = require('playwright');
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
  const p = await b.newPage({viewport: {width: 1280, height: 800}});
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(url);
  await p.evaluate(() => boot({popup: false, emojiStyle: 'native'}));
  await p.waitForTimeout(1200);
  await p.evaluate(async () => {
    const r = (await plugin.rooms()).find(r => r.name === '星見の喫茶室');
    await view.go('部屋', r.file.path);
  });
  await p.waitForTimeout(600);
  // 長い画面にする（日ごとの記録をすべて開く）
  await p.evaluate(() =>
    document.querySelectorAll('.gj-main details[data-day]').forEach(d => (d.open = true))
  );
  await p.waitForTimeout(600);
  // 押してから、毎フレームの位置を記録する
  const run = (from, {alt = false, interruptAt = 0} = {}) =>
    p.evaluate(
      ({from, alt, interruptAt}) =>
        new Promise(res => {
          const main = document.querySelector('.gj-main');
          main.scrollTop = from;
          const up = document.querySelector('.gj62-up');
          const frames = [];
          const t0 = performance.now();
          const tick = () => {
            frames.push([Math.round(performance.now() - t0), Math.round(main.scrollTop)]);
            if (interruptAt && performance.now() - t0 >= interruptAt && !tick.done) {
              tick.done = true;
              main.dispatchEvent(new WheelEvent('wheel', {deltaY: 40, bubbles: true}));
            }
            if (performance.now() - t0 < 600) requestAnimationFrame(tick);
            else
              res({
                start: main.scrollHeight > from ? from : main.scrollTop,
                height: main.clientHeight,
                frames
              });
          };
          up.dispatchEvent(new MouseEvent('click', {bubbles: true, altKey: alt}));
          requestAnimationFrame(tick);
        }),
      {from, alt, interruptAt}
    );
  const R = {};
  const max = await p.evaluate(() => {
    const m = document.querySelector('.gj-main');
    return m.scrollHeight - m.clientHeight;
  });
  R.max = max;
  const far = await run(max);
  const first = far.frames[0][1],
    done = far.frames.find(([, y]) => y === 0);
  R.far = {
    firstFrame: first,
    lead: Math.max(240, Math.min(600, far.height * 0.75)),
    landedAt: done?.[0],
    monotonic: far.frames.every((f, i) => i === 0 || f[1] <= far.frames[i - 1][1]),
    steps: far.frames.filter(([, y], i) => i && y !== far.frames[i - 1][1]).length
  };
  const near = await run(150);
  R.near = {firstFrame: near.frames[0][1], landedAt: near.frames.find(([, y]) => y === 0)?.[0]};
  const cut = await run(max, {interruptAt: 90});
  const after = cut.frames.filter(([t]) => t > 140).map(([, y]) => y);
  R.interrupt = {stoppedAt: after[0], stays: after.every(y => y === after[0])};
  // ⌥／Alt を押しても同じ動き（比べる用の一瞬の移動は確定で外した）
  const alt = await run(max, {alt: true});
  R.alt = {firstFrame: alt.frames[0][1], landedAt: alt.frames.find(([, y]) => y === 0)?.[0]};
  await p.emulateMedia({reducedMotion: 'reduce'});
  const reduced = await run(max);
  R.reduced = {firstFrame: reduced.frames[0][1]};
  await p.emulateMedia({reducedMotion: 'no-preference'});
  // ホームで今のタブ（ホーム）をもう一度押したときも同じ動き
  await p.evaluate(() => view.go('ホーム'));
  await p.waitForTimeout(800);
  R.homeTab = await p.evaluate(
    () =>
      new Promise(res => {
        const main = document.querySelector('.gj-main');
        main.scrollTop = main.scrollHeight;
        const from = main.scrollTop;
        const t0 = performance.now();
        document.querySelector('.gd-tabs [data-page="ホーム"]').click();
        const tick = () => {
          if (main.scrollTop === 0) return res({from, landedAt: Math.round(performance.now() - t0)});
          if (performance.now() - t0 > 1000) return res({from, landedAt: null, at: main.scrollTop});
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      })
  );
  R.errs = errs;
  require('./spec')('glide', R, [
    [
      '遠いときは、まず先頭の手前（1画面の 3/4、240〜600px）まで一瞬で移る',
      R => R.far.firstFrame <= R.far.lead && R.max > R.far.lead
    ],
    ['約 0.26 秒で着地する（200〜340ms）', R => R.far.landedAt >= 200 && R.far.landedAt <= 340],
    ['行き過ぎず、減速しながら止まる（位置が戻らない）', R => R.far.monotonic && R.far.steps >= 8],
    [
      '近いときは一瞬で移らず、そのまま滑らせる',
      R => R.near.firstFrame > 100 && R.near.landedAt >= 200 && R.near.landedAt <= 340
    ],
    ['途中でホイールを動かすと、その場で止まる', R => R.interrupt.stoppedAt > 0 && R.interrupt.stays],
    [
      '⌥／Alt を押しても同じ動き（比べる用の一瞬の移動はない）',
      R => R.alt.firstFrame > 0 && R.alt.landedAt >= 200
    ],
    ['「視差効果を減らす」では一瞬で移る', R => R.reduced.firstFrame === 0],
    [
      'ホームでホームのタブを押したときも約 0.26 秒で先頭へ',
      R => R.homeTab.landedAt != null && R.homeTab.landedAt <= 360
    ],
    ['エラーなし', R => !R.errs.length]
  ]);
  await b.close();
})();
