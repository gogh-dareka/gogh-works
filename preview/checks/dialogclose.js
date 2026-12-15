// v8.1.0：ダイアログは、× を押しても外を押しても同じく薄れて消える（× は Obsidian が開いたときの close を直接呼ぶため、
// プレビューでも × に「開いたときの close」を付け直して確かめる）。写真を大きく見る画面は、写しを作らず、
// その場で枠ごと元のサムネイルの場所へ縮めて戻し（0.18秒）、戻り終わってから閉じる。開くときも枠ごと広がる。広がる・戻る間は元のサムネイルを隠す
const {chromium} = require('playwright');
const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const p = await b.newPage({viewport: {width: 1100, height: 800}});
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(url);
  await p.evaluate(() => boot({popup: false, emojiStyle: 'native', onboarded: true}));
  await p.waitForTimeout(1000);
  await p.evaluate(() => view.go('部屋', '部屋/星見の喫茶室.md', '2026-11-29'));
  await p.waitForTimeout(1000);
  // Obsidian と同じく、× には開いたときの close を直接つなぎ（ここでは押した瞬間＝pointerdown で閉じる）、
  // 外（背景）を押したときは close を呼ぶ
  await p.evaluate(() => {
    const {Modal} = window.obsidianModule;
    const open = Modal.prototype.open;
    Modal.prototype.open = function () {
      const bound = Modal.prototype.close.bind(this);
      const x = this.modalEl.querySelector('.modal-close-button');
      x.onclick = null;
      x.addEventListener('pointerdown', () => bound());
      this.containerEl.querySelector('.modal-bg').onclick = () => this.close();
      return open.call(this);
    };
  });
  const closeWith = async how => {
    // × は押した瞬間（pointerdown）だけを送る。click は送らないので、gogh days の閉じ方に回るのは
    // Obsidian の close からの道だけ（実際の Obsidian と同じく、click を横取りする道は通らない）
    if (how === 'x') {
      await p.evaluate(() =>
        [...document.querySelectorAll('.modal .modal-close-button')]
          .pop()
          .dispatchEvent(new PointerEvent('pointerdown', {bubbles: true}))
      );
    } else await p.evaluate(() => [...document.querySelectorAll('.modal-bg')].pop().click());
    await p.waitForTimeout(30);
    const during = await p.evaluate(() => {
      const g = document.querySelector('.gd-leaving');
      const a = g?.querySelector('.modal')?.getAnimations()[0];
      const img = g?.querySelector('img');
      return {
        ghost: !!g,
        duration: a?.effect.getTiming().duration ?? null,
        // 写しの中の写真は、表示し直しの動きを繰り返さない（写真だけが先に消えない）
        imageSteady: !img || img.getAnimations().length === 0,
        // 写しの中の写真と、元の場所へ戻る写真は、本物（展開済み）を使う
        realImages: [...(g?.querySelectorAll('img') || [])].every(i => i.complete && i.naturalWidth > 0),
        // 写真を大きく見る画面：写しは作らず（ダイアログは1つだけ）、写真はその場で縮んで戻り、元のサムネイルは隠れている
        containers: document.querySelectorAll('.modal-container').length,
        // 枠ごと元のサムネイルの場所へ縮んで戻る（写真は枠の中で動かない）
        zoomBack: !!g?.querySelector('.modal.gd-zoom-close')?.getAnimations().some(a => a.effect.getTiming().duration === 180),
        photoOpacity: (i => (i ? Number(getComputedStyle(i).opacity) : null))(g?.querySelector('.gd-stage img')),
        sourceHidden: !!document.querySelector('.gj-main img.gd-zoom-source')
      };
    });
    await p.waitForTimeout(400);
    const gone = await p.evaluate(
      () => !document.querySelector('.gd-leaving') && !document.querySelector('.modal-container .modal')
    );
    const shownAgain = await p.evaluate(() => !document.querySelector('img.gd-zoom-source'));
    return {...during, gone, shownAgain};
  };
  const R = {};
  // 写真を大きく見る画面
  const photo = 'details[data-day="2026-11-29"] .gd-album-photo';
  await p.click(photo);
  await p.waitForTimeout(40);
  R.openSource = await p.evaluate(() => !!document.querySelector('img.gd-zoom-source'));
  await p.waitForTimeout(800);
  R.lightboxX = await closeWith('x');
  await p.click(photo);
  await p.waitForTimeout(800);
  R.lightboxOutside = await closeWith('outside');
  // 開くとき：後ろの暗い背景も、本体と同じ 0.18秒でふわっと出る
  await p.click(photo);
  await p.waitForFunction(() =>
    document.querySelector('.modal-container:not(.gd-leaving) .modal.gj-lightbox')
  );
  R.openZoom = await p.evaluate(() => {
    const m = document.querySelector('.modal-container:not(.gd-leaving) .modal.gj-lightbox');
    return {
      // 枠ごと広がる（写真が先、枠があとの二段にならない）
      frame: m.getAnimations().some(a => a.effect.getTiming().duration === 200 && a.effect.getKeyframes()[0].transform !== 'none'),
      photoStill: [...m.querySelectorAll('.gd-stage img')].every(i => !i.getAnimations().some(a => a.effect.getKeyframes().some(k => k.transform))),
      photo: !!m.querySelector('.gd-stage img'),
      // 広がっている間はサムネイルの代わりのまま（大きい写真は広がり終わってから重ねる。途中で描き込むとコマが飛ぶ）
      standInOnly: [...m.querySelectorAll('.gd-stage img')].every(i => i.classList.contains('gd-stand-in'))
    };
  });
  R.openBg = await p.evaluate(() => {
    const bg = document.querySelector('.modal-container:not(.gd-leaving) > .modal-bg');
    const a = bg?.getAnimations().find(x => x.animationName === 'gd-bg-in');
    return {
      duration: a?.effect.getTiming().duration ?? null,
      opacity: bg && Number(getComputedStyle(bg).opacity)
    };
  });
  await p.waitForTimeout(300);
  R.openDone = await p.evaluate(() => {
    const m = document.querySelector('.modal-container:not(.gd-leaving) .modal.gj-lightbox');
    return {
      hidden: m.classList.contains('gd-zoom-open'),
      foot: Number(getComputedStyle(m.querySelector('footer')).opacity),
      full: [...m.querySelectorAll('.gd-stage img')].some(i => !i.classList.contains('gd-stand-in'))
    };
  });
  await closeWith('outside');
  // ふつうのダイアログ：お気に入りの「すべて見る」
  await p.evaluate(() => view.go('ホーム'));
  await p.waitForTimeout(1000);
  await p.evaluate(() =>
    [...document.querySelectorAll('.gj-main button, .gj-main a')]
      .find(x => /すべて見る/.test(x.textContent))
      .click()
  );
  await p.waitForTimeout(800);
  R.dialogX = await closeWith('x');
  R.errors = errs;
  require('./spec')('dialogclose', R, [
    [
      '開くとき：開いた瞬間から、枠ごとサムネイルの場所から 0.2秒で広がる（写真は枠の中で動かない）',
      R => R.openZoom.frame && R.openZoom.photoStill && R.openZoom.photo
    ],
    [
      '広がっている間はサムネイルの代わりのまま、広がり終わってから大きい写真を重ねる',
      R => R.openZoom.standInOnly && R.openDone.full
    ],
    ['広がり終わると、枠と下の操作が出る', R => !R.openDone.hidden && R.openDone.foot === 1],
    [
      '開くとき：後ろの暗い背景も 0.18秒でふわっと出る（いきなり暗くならない）',
      R => R.openBg.duration === 180 && R.openBg.opacity < 0.9
    ],
    [
      '開くとき：広がる間は、ページ側の元のサムネイルを隠す（写真が2枚に見えない）',
      R => R.openSource
    ],
    [
      '写真を大きく見る画面：× では、写しを作らず、枠ごとその場で元の場所へ 0.18秒で縮んで戻り、戻り終わってから閉じる',
      R =>
        R.lightboxX.containers === 1 &&
        R.lightboxX.zoomBack &&
        R.lightboxX.photoOpacity === 1 &&
        R.lightboxX.sourceHidden &&
        R.lightboxX.gone &&
        R.lightboxX.shownAgain
    ],
    [
      '写真を大きく見る画面：外を押しても同じ',
      R =>
        R.lightboxOutside.containers === 1 &&
        R.lightboxOutside.zoomBack &&
        R.lightboxOutside.photoOpacity === 1 &&
        R.lightboxOutside.gone &&
        R.lightboxOutside.shownAgain
    ],
    [
      'ふつうのダイアログ：× でも薄れて消える（0.14秒）',
      R => R.dialogX.ghost && R.dialogX.duration === 140 && R.dialogX.gone
    ],
    ['エラーなし', R => R.errors.length === 0]
  ]);
  await b.close();
})();
