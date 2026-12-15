// v8.1.0：ダイアログは、× を押しても外を押しても同じく薄れて消える（× は Obsidian が開いたときの close を直接呼ぶため、
// プレビューでも × に「開いたときの close」を付け直して確かめる）。写真を大きく見る画面も同じ動きで、写真は元の場所へ縮んで戻る（写しの写真は隠す）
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
        realImages: [
          ...(g?.querySelectorAll('img') || []),
          ...document.querySelectorAll('.gd-zoom-ghost')
        ].every(i => i.complete && i.naturalWidth > 0),
        zoomBack: !!document.querySelector('.gd-zoom-ghost')
      };
    });
    await p.waitForTimeout(400);
    const gone = await p.evaluate(
      () => !document.querySelector('.gd-leaving') && !document.querySelector('.modal-container .modal')
    );
    return {...during, gone};
  };
  const R = {};
  // 写真を大きく見る画面
  await p.evaluate(() => document.querySelector('details[data-day="2026-11-29"] .gd-album-photo').click());
  await p.waitForTimeout(800);
  R.lightboxX = await closeWith('x');
  await p.evaluate(() => document.querySelector('details[data-day="2026-11-29"] .gd-album-photo').click());
  await p.waitForTimeout(800);
  R.lightboxOutside = await closeWith('outside');
  // 開くとき：後ろの暗い背景も、本体と同じ 0.18秒でふわっと出る
  await p.evaluate(() => document.querySelector('details[data-day="2026-11-29"] .gd-album-photo').click());
  await p.waitForFunction(() =>
    document.querySelector('.modal-container:not(.gd-leaving) .modal.gj-lightbox')
  );
  R.openZoom = await p.evaluate(() => {
    const m = document.querySelector('.modal-container:not(.gd-leaving) .modal.gj-lightbox');
    return {hidden: m.classList.contains('gd-zoom-open'), photo: !!m.querySelector('.gd-stage img')};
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
      foot: Number(getComputedStyle(m.querySelector('footer')).opacity)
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
      '開くとき：写真は開いた瞬間からサムネイルの場所から広がり、その間は枠と下の操作を隠す',
      R => R.openZoom.hidden && R.openZoom.photo
    ],
    ['広がり終わると、枠と下の操作が出る', R => !R.openDone.hidden && R.openDone.foot === 1],
    [
      '開くとき：後ろの暗い背景も 0.18秒でふわっと出る（いきなり暗くならない）',
      R => R.openBg.duration === 180 && R.openBg.opacity < 0.9
    ],
    [
      '写真を大きく見る画面：× でも薄れて消える（ほかのダイアログと同じ 0.14秒）',
      R => R.lightboxX.ghost && R.lightboxX.duration === 140 && R.lightboxX.gone && R.lightboxX.imageSteady
    ],
    [
      '写真を大きく見る画面：外を押しても同じ',
      R =>
        R.lightboxOutside.ghost &&
        R.lightboxOutside.duration === 140 &&
        R.lightboxOutside.gone &&
        R.lightboxOutside.imageSteady
    ],
    [
      'ふつうのダイアログ：× でも薄れて消える（0.14秒）',
      R => R.dialogX.ghost && R.dialogX.duration === 140 && R.dialogX.gone
    ],
    ['エラーなし', R => R.errors.length === 0]
  ]);
  await b.close();
})();
