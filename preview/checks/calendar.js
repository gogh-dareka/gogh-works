// v7.2.3：最初の3件のときは余りを3行に配り、リンクは3件目のすぐ下（カードの下端）。展開・日付の一覧・1〜2件では行を広げず、リンクは最後の行のすぐ下。
// v7.2.2（確定）：カレンダーは月の行数（4〜6行）に関係なく常に6行分の高さ（ホーム・部屋のページ・日付を選ぶ・goghを始めた日）。
// ホームの「最近の記録」はカレンダーカードより短くならない（下端を ±1px でそろえる）。展開すると右だけ伸び、「よく訪れる部屋」は動かない。
// サイドバーの開閉に当たる幅の変化・1列⇔2列の切り替えにも追従する。1列表示のときは最低の高さを付けない
const {chromium} = require('playwright');
const verdict = require('./spec.js');
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
  const p = await b.newPage({viewport: {width: 1280, height: 1600}});
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => m.type() === 'error' && /ResizeObserver/.test(m.text()) && errs.push(m.text()));
  await p.goto(url);
  await p.evaluate(() => boot({popup: false, emojiStyle: 'native'}));
  await p.waitForTimeout(1200);
  // 2フレーム待ち、さらに「最近の記録」の写真が読み込まれて DOM に入るまで待つ（写真は読めてから入るので、行の高さが変わる）
  const frame = () =>
    p.evaluate(
      () =>
        new Promise(res => {
          const t0 = performance.now();
          const tick = () => {
            const cards = [...document.querySelectorAll('.gj5-recent > .gj-day-card')];
            const ready = cards.every(c => !c.querySelector('.gj-strip') || c.querySelector('.gj-strip img'));
            if (ready || performance.now() - t0 > 3000)
              requestAnimationFrame(() => requestAnimationFrame(res));
            else setTimeout(tick, 50);
          };
          tick();
        })
    );
  // 月（4行：2026年2月、5行：2026年12月、6行：2026年8月）
  const MONTHS = [
    ['4行', 2026, 1],
    ['5行', 2026, 11],
    ['6行', 2026, 7]
  ];
  const rows = () =>
    p.evaluate(() => {
      const d = document.querySelector('.mg-month-days');
      return Math.ceil(d.children.length / 7);
    });
  // ホーム：月ごとのカレンダーの高さと、下の段のそろい方
  const home = () =>
    p.evaluate(() => {
      const r = s => document.querySelector(s)?.getBoundingClientRect();
      const cal = document.querySelector('.gd-home-grid > .gj-side > .gj-panel').getBoundingClientRect(),
        recent = r('.gj5-recent'),
        often = r('.gd-often'),
        legend = r('.gj-legend'),
        foot = document.querySelector('.gd-recent-foot > button:not([hidden])')?.getBoundingClientRect();
      return {
        cal: Math.round(cal.height * 10) / 10,
        calBottom: cal.bottom,
        recentBottom: recent.bottom,
        recentTop: recent.top,
        calTop: cal.top,
        oftenTop: often?.top,
        legendBottom: legend?.bottom,
        footBottom: foot?.bottom,
        spread: document.querySelector('.gj5-recent').classList.contains('gd-recent-spread'),
        cards: [...document.querySelectorAll('.gj5-recent > .gj-day-card')].map(
          c => Math.round(c.getBoundingClientRect().height * 10) / 10
        ),
        linkGap: (() => {
          const last = [...document.querySelectorAll('.gj5-recent > .gj-day-card')]
            .at(-1)
            ?.getBoundingClientRect();
          return foot && last ? Math.round((foot.top - last.bottom) * 10) / 10 : null;
        })(),
        minHeight: getComputedStyle(document.querySelector('.gj5-recent')).minHeight
      };
    });
  const R = {home: {}, room: {}, roomModal: {}, picker: {}};
  let H_font;
  for (const [label, y, m] of MONTHS) {
    await p.evaluate(
      ([y, m]) => {
        view.month = new Date(y, m, 1);
        view.selected = '';
        view.recentCount = 3;
        return view.render();
      },
      [y, m]
    );
    await frame();
    R.home[label] = {rows: await rows(), ...(await home())};
  }
  // 月送り（‹ ›）で作り直しても高さが同じ
  await p.evaluate(() => document.querySelector('.gd-home-grid .gj-head > button:last-child').click());
  await frame();
  R.home.afterNav = await home();
  // 展開：右だけ伸びる。カレンダーと「よく訪れる部屋」は動かない
  await p.evaluate(() => {
    view.month = new Date(2026, 11, 1);
    view.recentCount = 3;
    return view.render();
  });
  await frame();
  const before = await home();
  await p.evaluate(() => document.querySelector('.gd-recent-foot > button:not([hidden])').click());
  await frame();
  R.home.expand = {before, after: await home()};
  // 日付を選んだとき（記録のある日）
  await p.evaluate(() => {
    view.month = new Date(2026, 10, 1);
    view.recentCount = 3;
    return view.render();
  });
  await frame();
  await p.evaluate(() =>
    document.querySelector('.gd-home-grid .mg-month-days button.marked:not(:disabled)')?.click()
  );
  await p.waitForTimeout(300);
  await frame();
  R.home.selected = await p.evaluate(() => {
    const cal = document.querySelector('.gd-home-grid > .gj-side > .gj-panel').getBoundingClientRect(),
      recent = document.querySelector('.gj5-recent').getBoundingClientRect(),
      back = document.querySelector('.gd-recent-back')?.getBoundingClientRect(),
      last = [...document.querySelectorAll('.gj5-recent > .gj-day-card')].at(-1)?.getBoundingClientRect();
    return {
      spread: document.querySelector('.gj5-recent').classList.contains('gd-recent-spread'),
      backGap: back && last ? Math.round((back.top - last.bottom) * 10) / 10 : null,
      calBottom: cal.bottom,
      recentBottom: recent.bottom,
      backBottom: back?.bottom,
      recentH: recent.height,
      calH: cal.height
    };
  });
  await p.evaluate(() => {
    view.selected = '';
    view.recentCount = 3;
    return view.render();
  });
  await frame();
  // 記録が2件だけのとき：行を広げず、空きはカードの下に残す
  R.home.few = await p.evaluate(async () => {
    const original = plugin.rooms;
    const all = await original.call(plugin);
    const r = all.find(x => !x.own && x.dated.length >= 2);
    const copy = Object.assign(Object.create(Object.getPrototypeOf(r)), r, {dated: r.dated.slice(0, 2)});
    plugin.rooms = async () => [copy];
    try {
      view.selected = '';
      view.recentCount = 3;
      await view.render();
      await new Promise(res => setTimeout(res, 1500));
      const recent = document.querySelector('.gj5-recent');
      const cards = [...recent.querySelectorAll(':scope > .gj-day-card')];
      const cal = document.querySelector('.gd-home-grid > .gj-side > .gj-panel').getBoundingClientRect();
      const rb = recent.getBoundingClientRect(),
        last = cards.at(-1).getBoundingClientRect();
      return {
        count: cards.length,
        spread: recent.classList.contains('gd-recent-spread'),
        cards: cards.map(c => Math.round(c.getBoundingClientRect().height * 10) / 10),
        bottomDiff: Math.round((rb.bottom - cal.bottom) * 10) / 10,
        spaceBelow: Math.round(rb.bottom - last.bottom)
      };
    } finally {
      plugin.rooms = original;
      view.recentCount = 3;
      await view.render();
    }
  });
  await frame();
  // 幅の変化（サイドバーの開閉に当たる）・1列⇔2列
  R.home.widths = {};
  for (const w of [1280, 1000, 860, 700, 1280]) {
    await p.setViewportSize({width: w, height: 1600});
    await p.waitForTimeout(150);
    await frame();
    const h = await home();
    const oneColumn = Math.abs(h.recentTop - h.calTop) > 1;
    R.home.widths[R.home.widths[w] ? w + 'b' : w] = {
      oneColumn,
      diff: Math.round((h.recentBottom - h.calBottom) * 10) / 10,
      minHeight: h.minHeight
    };
  }
  // カレンダーの高さそのものが変わったとき（文字サイズ・ズームの変更に当たる）も測り直す
  await p.addStyleTag({
    content: '.gj .gj-panel:has(> .gj-calendar) > .gj-head > strong { font-size: 30px !important; }'
  });
  await p.waitForTimeout(100);
  await frame();
  {
    const h = await home();
    H_font = {cal: h.cal, diff: Math.round((h.recentBottom - h.calBottom) * 10) / 10};
    R.home.font = H_font;
  }
  await p.evaluate(() =>
    document.querySelectorAll('style').forEach(s => s.textContent.includes('30px !important') && s.remove())
  );
  await frame();
  // 部屋のページの左のカレンダー：月送りで高さが変わらず、下のカードも動かない
  await p.evaluate(async () => {
    const r = (await plugin.rooms()).find(r => r.name === '星見の喫茶室');
    view.month = new Date(2026, 1, 1);
    await view.go('部屋', r.file.path);
    view.month = new Date(2026, 1, 1);
    await view.render();
  });
  await p.waitForTimeout(500);
  const roomMeasure = () =>
    p.evaluate(() => {
      const side = document.querySelector('.gj62-side');
      const cal = side.querySelector('.gj-panel').getBoundingClientRect();
      const next = side.firstElementChild.nextElementSibling?.getBoundingClientRect();
      const d = side.querySelector('.mg-month-days');
      return {rows: Math.ceil(d.children.length / 7), cal: cal.height, nextTop: next?.top};
    });
  R.room.list = [];
  for (let i = 0; i < 7; i++) {
    R.room.list.push(await roomMeasure());
    await p.evaluate(() => document.querySelector('.gj62-side .gj-head > button:last-child').click());
    await frame();
  }
  // 部屋のページの「日付を選ぶ」（中央の小さなウィンドウ）：月送りで ‹ › の位置が動かない
  await p.evaluate(() => document.querySelector('.gj62-cal')?.click());
  await p.waitForTimeout(400);
  const modalMeasure = () =>
    p.evaluate(() => {
      const box = document.querySelector('.modal-container .mg-month-days');
      const prev = [...document.querySelectorAll('.modal-container .gj-head > button')].map(b => {
        const r = b.getBoundingClientRect();
        return [Math.round(r.left), Math.round(r.top)];
      });
      return {rows: Math.ceil(box.children.length / 7), h: box.getBoundingClientRect().height, buttons: prev};
    });
  R.roomModal.list = [];
  for (let i = 0; i < 7; i++) {
    R.roomModal.list.push(await modalMeasure());
    await p.evaluate(() =>
      [...document.querySelectorAll('.modal-container .gj-head > button')].at(-1).click()
    );
    await frame();
  }
  await p.evaluate(() => document.querySelectorAll('.modal-container').forEach(c => c.remove()));
  // 「goghを始めた日」：月送りで ‹ の位置が動かない
  await p.evaluate(() => view.go('マイページ'));
  await p.waitForTimeout(800);
  await p.evaluate(() => document.querySelector('button.mg-identity')?.click());
  await p.waitForTimeout(400);
  await p.evaluate(() =>
    [...document.querySelectorAll('.gj-field')]
      .find(f => f.textContent.includes('goghを始めた日'))
      ?.querySelector('button')
      ?.click()
  );
  await p.waitForTimeout(400);
  const pickerMeasure = () =>
    p.evaluate(() => {
      const all = document.querySelectorAll('.modal-container');
      const box = all[all.length - 1].querySelector('.mg-month-days');
      const prev = all[all.length - 1].querySelector('.mg-month-nav > button').getBoundingClientRect();
      return {
        rows: Math.ceil(box.children.length / 7),
        h: box.getBoundingClientRect().height,
        prev: [Math.round(prev.left), Math.round(prev.top)]
      };
    });
  R.picker.list = [];
  for (let i = 0; i < 12; i++) {
    R.picker.list.push(await pickerMeasure());
    await p.evaluate(() => {
      const all = document.querySelectorAll('.modal-container');
      all[all.length - 1].querySelector('.mg-month-nav > button').click();
    });
    await frame();
  }
  R.errors = errs;
  await b.close();

  const H = R.home,
    near = (a, b, t = 1) => Math.abs(a - b) <= t,
    same = list => list.every(x => near(x, list[0], 0.5)),
    rowsSeen = list => new Set(list.map(x => x.rows));
  verdict('calendar', R, [
    [
      'ホーム：4行・5行・6行の月を表示できている',
      () => H['4行'].rows === 4 && H['5行'].rows === 5 && H['6行'].rows === 6
    ],
    [
      'ホーム：4行・5行・6行の月でカレンダーの高さが同じ',
      () => same([H['4行'].cal, H['5行'].cal, H['6行'].cal, H.afterNav.cal])
    ],
    [
      'ホーム：初期状態（3件）で「最近の記録」とカレンダーの下端が ±1px でそろう（どの月でも）',
      () => ['4行', '5行', '6行'].every(k => near(H[k].recentBottom, H[k].calBottom))
    ],
    [
      'ホーム：最初の3件では余りを3行に等しく配る（どの行も同じ高さで、展開したときの行より高い）',
      () =>
        ['4行', '5行', '6行'].every(k => H[k].spread && H[k].cards.length === 3 && same(H[k].cards)) &&
        H['5行'].cards[0] > H.expand.after.cards.at(-1) + 2
    ],
    [
      'ホーム：「さらに6件表示」は3件目のすぐ下（8px）で、カードの下端にあり、左の凡例と下端が ±2px でそろう',
      () => near(H['5行'].linkGap, 8, 1) && near(H['5行'].footBottom, H['5行'].legendBottom, 2)
    ],
    [
      'ホーム：展開すると行を広げるのをやめ、どの行も元の間隔に戻る',
      () => !H.expand.after.spread && same(H.expand.after.cards) && near(H.expand.after.linkGap, 8, 1)
    ],
    [
      'ホーム：記録が1〜2件のときは行を広げず、空きはカードの下に残す（下端はそろう）',
      () =>
        H.few.count === 2 &&
        !H.few.spread &&
        H.few.cards.every(c => near(c, H.expand.after.cards.at(-1), 0.5)) &&
        near(H.few.bottomDiff, 0) &&
        H.few.spaceBelow > 40
    ],
    [
      'ホーム：展開すると右だけ伸び、カレンダーと「よく訪れる部屋」は動かない',
      () =>
        H.expand.after.recentBottom > H.expand.before.recentBottom + 20 &&
        near(H.expand.after.calBottom, H.expand.before.calBottom, 0.5) &&
        near(H.expand.after.oftenTop, H.expand.before.oftenTop, 0.5)
    ],
    [
      'ホーム：日付を選んだときの一覧は行を広げず、「最近の記録に戻る」は最後の行のすぐ下（8px）',
      () => !H.selected.spread && near(H.selected.backGap, 8, 1)
    ],
    [
      'ホーム：日付を選んだときも、一覧が短ければ下端がそろう（長ければ右だけ伸びる）',
      () =>
        H.selected.recentH > H.selected.calH + 1
          ? H.selected.recentBottom > H.selected.calBottom
          : near(H.selected.recentBottom, H.selected.calBottom)
    ],
    [
      'ホーム：幅が変わっても（2列のあいだは）下端が ±1px でそろう',
      () =>
        Object.values(H.widths)
          .filter(w => !w.oneColumn)
          .every(w => Math.abs(w.diff) <= 1)
    ],
    [
      'ホーム：1列表示のときは最低の高さを付けない',
      () => {
        const one = Object.values(H.widths).filter(w => w.oneColumn);
        return one.length > 0 && one.every(w => w.minHeight === '0px');
      }
    ],
    [
      'ホーム：カレンダーの高さが変わっても（文字サイズなど）測り直して下端がそろう',
      () => H.font.cal > H['5行'].cal + 2 && Math.abs(H.font.diff) <= 1
    ],
    [
      'ホーム：2列⇔1列を行き来したあとも下端がそろう',
      () => !H.widths['1280b'].oneColumn && Math.abs(H.widths['1280b'].diff) <= 1
    ],
    [
      '部屋のページ：月送りでカレンダーの高さが変わらず、下のカードも動かない（4〜6行を含む）',
      () => {
        const l = R.room.list;
        return (
          rowsSeen(l).size >= 2 &&
          same(l.map(x => x.cal)) &&
          (l[0].nextTop == null || same(l.map(x => x.nextTop)))
        );
      }
    ],
    [
      '日付を選ぶ（小さなウィンドウ）：月送りで高さと ‹ › の位置が変わらない',
      () => {
        const l = R.roomModal.list;
        return (
          rowsSeen(l).size >= 2 &&
          same(l.map(x => x.h)) &&
          l.every(x => JSON.stringify(x.buttons) === JSON.stringify(l[0].buttons))
        );
      }
    ],
    [
      'goghを始めた日：月送りで高さと ‹ の位置が変わらない',
      () => {
        const l = R.picker.list;
        return (
          rowsSeen(l).size >= 2 &&
          same(l.map(x => x.h)) &&
          l.every(x => JSON.stringify(x.prev) === JSON.stringify(l[0].prev))
        );
      }
    ],
    ['エラーが出ていない（ResizeObserver の連鎖の警告を含む）', () => R.errors.length === 0]
  ]);
})();
