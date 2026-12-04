// v7.0.4：ホームの下の段のそろい方と、タブの行き来で写真がちらつかないこと
const {chromium} = require('playwright');
const out = process.argv[2] || '/tmp/tabs';
require('fs').mkdirSync(out, {recursive: true});
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
  const R = {};
  for (const width of [1280, 1000, 860, 800]) {
    const p = await b.newPage({viewport: {width, height: 900}});
    await p.goto(url);
    await p.evaluate(() => boot({popup: false, emojiStyle: 'native'}));
    await p.waitForTimeout(1500);
    R['align' + width] = await p.evaluate(() => {
      const r = e => e.getBoundingClientRect();
      const cards = [...document.querySelectorAll('.gj-stats > div')].map(e => [
        Math.round(r(e).left),
        Math.round(r(e).right)
      ]);
      const side = r(document.querySelector('.gj-cols > .gj-side')),
        panel = r(document.querySelector('.gj-cols > .gj-panel'));
      return {
        cards,
        side: [Math.round(side.left), Math.round(side.right)],
        panel: [Math.round(panel.left), Math.round(panel.right)]
      };
    });
    await p.screenshot({path: `${out}/home-${width}.png`, fullPage: false});
    await p.close();
  }
  const p = await b.newPage({viewport: {width: 1280, height: 900}});
  await p.goto(url);
  await p.evaluate(() => boot({popup: false, emojiStyle: 'native'}));
  await p.waitForTimeout(2000);
  const tab = name => p.evaluate(n => document.querySelector(`.gd-tabs [data-page="${n}"]`).click(), name);
  // 同じタブを押しても描き直さない
  await p.evaluate(() => (window.__marker = document.querySelector('.gj-main')));
  await tab('ホーム');
  await tab('ホーム');
  await p.waitForTimeout(300);
  R.sameTabKeepsDom = await p.evaluate(() => document.querySelector('.gj-main') === window.__marker);
  // 行き来：描き終わった直後（次のフレームの前）に、写真がもう入っているか
  const _unused = () =>
    p.evaluate(
      () =>
        new Promise(res => {
          const v = app.workspace.getLeavesOfType('gogh-days-journal')[0]?.view || window.__view;
          const check = () => {
            const imgs = [...document.querySelectorAll('.gj-main img')];
            const slots = [...document.querySelectorAll('.gj-main *')].reduce(
              (n, e) => n + [...e.childNodes].filter(c => c.nodeType === 8 && c.data === 'gd-img').length,
              0
            );
            return {
              imgs: imgs.length,
              waiting: slots,
              portrait: !!document.querySelector(
                '.gj-main .gj-portrait img, .gj-main .mg-avatar img, .gj-main [class*=portrait] img'
              )
            };
          };
          requestAnimationFrame(() => res(check()));
        })
    );
  // 押してから 40 フレームのあいだ、毎フレーム「見えている範囲で待っている写真（印だけで中身がない）」を数える。
  // 見えている範囲の外の写真は、まだ一度も表示していないので数えない（スクロールで近づいたときに読む。v7.2.3 で数え方をはっきりさせた）
  const sw = name =>
    p.evaluate(
      n =>
        new Promise(res => {
          const frames = [];
          let k = 0;
          const tick = () => {
            const view = document.querySelector('.gj-main').getBoundingClientRect();
            const slots = [...document.querySelectorAll('.gj-main *')].reduce((c, e) => {
              const r = e.getBoundingClientRect();
              if (r.top >= view.bottom || r.bottom < view.top) return c;
              return c + [...e.childNodes].filter(x => x.nodeType === 8 && x.data === 'gd-img').length;
            }, 0);
            frames.push(slots);
            if (++k < 40) requestAnimationFrame(tick);
            else
              res({
                framesWithWaiting: frames.filter(x => x > 0).length,
                maxWaiting: Math.max(...frames),
                imgs: document.querySelectorAll('.gj-main img').length
              });
          };
          document.querySelector(`.gd-tabs [data-page="${n}"]`).click();
          requestAnimationFrame(tick);
        }),
      name
    );
  R.firstMyPage = await sw('マイページ');
  await p.waitForTimeout(1200);
  R.backToHome = await sw('ホーム');
  await p.waitForTimeout(500);
  R.againMyPage = await sw('マイページ');
  await p.waitForTimeout(500);
  R.againHome = await sw('ホーム');
  await p.screenshot({path: `${out}/mypage.png`});
  const aligned = a =>
    a.side[0] === a.cards[0][0] &&
    a.side[1] === a.cards[0][1] &&
    a.panel[0] === a.cards[1][0] &&
    a.panel[1] === a.cards.at(-1)[1];
  require('./spec')('tabs', R, [
    [
      'ホームの下の段が統計カードの列にそろう（1280／1000／860px・v7.0.4）',
      R => [R.align1280, R.align1000, R.align860].every(aligned)
    ],
    [
      '820px 以下では下の段を縦に並べる',
      R => R.align800.side[1] - R.align800.side[0] > R.align800.cards[0][1] - R.align800.cards[0][0] + 40
    ],
    ['今いるタブをもう一度押しても描き直さない（v7.0.4）', R => R.sameTabKeepsDom === true],
    [
      '一度表示した写真はタブの行き来で待たずに出る（ちらつかない・v7.0.4）',
      R => [R.backToHome, R.againMyPage, R.againHome].every(x => x.framesWithWaiting === 0)
    ]
  ]);
  await b.close();
})();
