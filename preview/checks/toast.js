// v7.1.2：トースト（右上・種類の色とアイコン・×・表示時間）、拡大表示のダウンロード、再読み込みのダイアログ
const {chromium} = require('playwright');
const esbuild = require('esbuild');
const {builtinModules} = require('module');
const fs = require('fs');
const out = process.argv[2] || '/tmp/toast';
fs.mkdirSync(out, {recursive: true});
(async () => {
  // ui.js の関数をプレビューから直接呼べるように、別に小さく組み立てる
  fs.mkdirSync('preview/.build', {recursive: true});
  fs.writeFileSync(
    'preview/.build/entry.js',
    "export {toast, notify, reloadDialog} from '../../src/ui.js';\n"
  );
  await esbuild.build({
    entryPoints: ['preview/.build/entry.js'],
    bundle: true,
    format: 'cjs',
    platform: 'browser',
    external: ['obsidian', 'electron', ...builtinModules],
    loader: {'.b64': 'text', '.md': 'text'},
    outfile: 'preview/.build/ui.js',
    logLevel: 'error'
  });
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
  const R = {};
  for (const theme of ['light', 'dark']) {
    const p = await b.newPage({viewport: {width: 1280, height: 860}});
    const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(url);
    await p.evaluate(t => {
      if (t === 'dark')
        document.body.classList.replace('theme-light', 'theme-dark') ||
          document.body.classList.add('theme-dark');
      boot({popup: false, emojiStyle: 'native'});
    }, theme);
    await p.waitForTimeout(1200);
    await p.evaluate(async () => {
      const src = await (await fetch('.build/ui.js')).text();
      const module = {exports: {}};
      new Function('require', 'module', 'exports', src)(window.requireStub, module, module.exports);
      window.__ui = module.exports;
    });
    await p.evaluate(() => {
      const {toast, notify} = window.__ui;
      notify('3枚を「ひみつの書斎」へ移しました。');
      notify('画像を読み込めませんでした。', {kind: 'warning'});
      toast('「5ddf6d16…0124cd.webp」を保存しました', [['Finderで表示', () => (window.__acted = true)]]);
    });
    await p.waitForTimeout(400);
    R[theme] = await p.evaluate(() => {
      const layer = document.querySelector('.gd-toast-layer').getBoundingClientRect();
      return {
        top: Math.round(layer.top),
        rightGap: Math.round(innerWidth - layer.right),
        kinds: [...document.querySelectorAll('.gd-toast')].map(
          t => t.className.match(/gd-toast-(\w+)$/)?.[1]
        ),
        allHaveClose: [...document.querySelectorAll('.gd-toast')].every(t =>
          t.querySelector('.gd-toast-close')
        ),
        bg: getComputedStyle(document.querySelector('.gd-toast')).backgroundColor,
        width: Math.round(
          Math.max(...[...document.querySelectorAll('.gd-toast')].map(t => t.getBoundingClientRect().width))
        ),
        opaque: [...document.querySelectorAll('.gd-toast')].every(
          t => !/rgba\(.*, 0(\.\d+)?\)$/.test(getComputedStyle(t).backgroundColor)
        ),
        // v8.1.0：左端の色の帯はやめ、種類の色はアイコンの丸に出す
        bar: getComputedStyle(document.querySelector('.gd-toast'), '::before').content,
        tinted: [...document.querySelectorAll('.gd-toast-icon')].every(
          i =>
            getComputedStyle(i).backgroundColor !== 'rgba(0, 0, 0, 0)' &&
            getComputedStyle(i).borderRadius === '50%'
        ),
        icons: [...document.querySelectorAll('.gd-toast')].every(t => t.querySelector('svg.gd-toast-icon'))
      };
    });
    await p.screenshot({path: `${out}/toasts-${theme}.png`, clip: {x: 840, y: 0, width: 440, height: 340}});
    if (theme === 'light') {
      // 表示時間：ふつう 3 秒で消え、アクション付きは 5 秒まで残る
      await p.waitForTimeout(3200);
      R.after3s = await p.evaluate(() =>
        [...document.querySelectorAll('.gd-toast')].map(t => t.className.match(/gd-toast-(\w+)$/)[1])
      );
      // カーソルを乗せているあいだは消えない
      await p.hover('.gd-toast-success');
      await p.waitForTimeout(2500);
      R.hoverKeeps = await p.evaluate(() => !!document.querySelector('.gd-toast-success'));
      // アクションを押すとすぐ閉じる
      await p.click('.gd-toast-action');
      await p.waitForTimeout(300);
      R.actionCloses = await p.evaluate(() => ({
        acted: !!window.__acted,
        left: document.querySelectorAll('.gd-toast').length
      }));
      // × で閉じる
      await p.evaluate(() => window.__ui.notify('ファイル名をコピーしました。'));
      await p.waitForTimeout(250);
      await p.click('.gd-toast-close');
      await p.waitForTimeout(300);
      R.closeButton = await p.evaluate(() => document.querySelectorAll('.gd-toast').length);
      // 拡大表示：ダウンロードは下の列（お気に入りと ⋯ のあいだ）。トーストは × と下の列を塞がない
      await p.evaluate(async () => {
        const r = (await plugin.rooms()).find(r => r.name === '星見の喫茶室');
        await view.go('訪れた部屋');
        await view.go('部屋', r.file.path);
      });
      await p.waitForTimeout(800);
      await p.locator('.gj-album > div > button:first-child').nth(0).click();
      await p.waitForTimeout(500);
      await p.evaluate(() =>
        [...document.querySelectorAll('.gj-lightbox .gj-foot button')]
          .find(b => b.textContent === 'ダウンロード')
          .click()
      );
      await p.waitForTimeout(500);
      R.lightbox = await p.evaluate(() => {
        const foot = [...document.querySelectorAll('.gj-lightbox .gj-foot > *')].map(e =>
          e.textContent.trim()
        );
        const t = document.querySelector('.gd-toast')?.getBoundingClientRect(),
          x = document.querySelector('.gj-lightbox .modal-close-button').getBoundingClientRect(),
          f = document.querySelector('.gj-lightbox .gj-foot').getBoundingClientRect();
        const hit = (a, b) =>
          a && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        return {
          foot,
          toast: !!t,
          coversClose: hit(t, x),
          coversFoot: hit(t, f),
          topSave: !!document.querySelector('.gd-lightbox-save')
        };
      });
      await p.screenshot({path: `${out}/lightbox.png`});
      await p.evaluate(() => document.querySelector('.gj-lightbox .modal-close-button').click());
      await p.waitForTimeout(300);
      // v7.1.3：トーストを出したあとで拡大表示を開いても、× の下に避ける
      const overlap = () =>
        p.evaluate(() => {
          const t = document.querySelector('.gd-toast')?.getBoundingClientRect();
          const x = [
            ...document.querySelectorAll('.gj-lightbox .modal-close-button, .gj-lightbox .gd-fake-close')
          ]
            .pop()
            ?.getBoundingClientRect();
          return {
            toast: !!t,
            gapBelowClose: t && x ? Math.round(t.top - x.bottom) : null,
            covers: !!(t && x && t.left < x.right && t.right > x.left && t.top < x.bottom && t.bottom > x.top)
          };
        });
      await p.evaluate(() => window.__ui.notify('ファイル名をコピーしました。'));
      await p.waitForTimeout(200);
      R.beforeOpenTop = await p.evaluate(() =>
        document.querySelector('.gd-toast-layer').style.getPropertyValue('--gd-toast-top')
      );
      await p.locator('.gj-album > div > button:first-child').nth(0).click();
      await p.waitForTimeout(400);
      R.openedAfterToast = await overlap();
      await p.evaluate(() => document.querySelector('.gj-lightbox .modal-close-button').click());
      await p.waitForTimeout(400);
      R.afterCloseTop = await p.evaluate(
        () => document.querySelector('.gd-toast-layer')?.style.getPropertyValue('--gd-toast-top') || 'none'
      );
      // 閉じるボタンの作りが違う（クラス名が違う・見出しの行の中にある）ダイアログでも避ける
      await p.evaluate(() => {
        const orig = window.obsidianModule.Modal.prototype.open;
        window.obsidianModule.Modal.prototype.open = function () {
          const close = this.modalEl.querySelector('.modal-close-button');
          close.className = 'gd-fake-close';
          close.setAttribute('aria-label', 'Close');
          return orig.call(this);
        };
      });
      await p.locator('.gj-album > div > button:first-child').nth(0).click();
      await p.waitForTimeout(400);
      await p.evaluate(() => window.__ui.notify('ファイル名をコピーしました。'));
      await p.waitForTimeout(400);
      R.otherCloseMarkup = await overlap();
      await p.screenshot({path: `${out}/lightbox-avoid.png`, clip: {x: 700, y: 0, width: 580, height: 260}});
      // 閉じるボタンが見つからないときは、ダイアログの上端から 56px 下を基準にする
      await p.evaluate(() => document.querySelector('.gj-lightbox .gd-fake-close')?.remove());
      await p.waitForTimeout(400);
      R.noCloseFallback = await p.evaluate(() => {
        const t = document.querySelector('.gd-toast')?.getBoundingClientRect(),
          m = document.querySelector('.gj-lightbox').getBoundingClientRect();
        return t ? Math.round(t.top - m.top) : null;
      });
      await p.evaluate(() => document.querySelectorAll('.modal-container').forEach(c => c.remove()));
      await p.waitForTimeout(300);
      // 再読み込みのダイアログ
      await p.evaluate(() => {
        app.commands = {commands: {'app:reload': {}}, executeCommandById: id => (window.__ran = id)};
        window.__ui.reloadDialog(plugin, '更新が完了しました');
      });
      await p.waitForTimeout(300);
      R.reload = await p.evaluate(() => ({
        title: document.querySelector('.gd-reload .modal-title')?.textContent,
        text: document.querySelector('.gd-reload .gj-scroll')?.textContent,
        buttons: [...document.querySelectorAll('.gd-reload .gj-foot button')].map(b => b.textContent)
      }));
      await p.screenshot({path: `${out}/reload.png`});
      await p.evaluate(() =>
        [...document.querySelectorAll('.gd-reload .gj-foot button')]
          .find(b => b.textContent === '今すぐ再読み込み')
          .click()
      );
      R.reloadRan = await p.evaluate(() => window.__ran);
      // 再読み込みのコマンドがないときは手順を案内する
      await p.evaluate(() => {
        app.commands = {commands: {}};
        window.__ui.reloadDialog(plugin, 'v7.1.1 に戻しました');
      });
      await p.waitForTimeout(300);
      R.reloadFallback = await p.evaluate(() => ({
        text: document.querySelector('.gd-reload .gj-scroll')?.textContent,
        buttons: [...document.querySelectorAll('.gd-reload .gj-foot button')].map(b => b.textContent)
      }));
    }
    R['errs-' + theme] = errs;
    await p.close();
  }
  const look = t =>
    t.rightGap === 16 &&
    t.width <= 352 &&
    t.allHaveClose &&
    t.opaque &&
    t.bar === 'none' &&
    t.tinted &&
    t.icons;
  require('./spec')('toast', R, [
    [
      '右上・幅 352px 以内・不透明・左端 4px の帯とアイコン・すべてに ×（ライト／ダーク・v7.1.2〜v7.1.4）',
      R => look(R.light) && look(R.dark)
    ],
    ['新しい通知を上に積む（種類：完了・注意）', R => R.light.kinds.join() === 'success,warning,success'],
    ['ふつうは約 3 秒で消え、ボタン付きは残る', R => R.after3s.join() === 'success'],
    ['カーソルを乗せているあいだは消えない', R => R.hoverKeeps === true],
    [
      'ボタンを押すとすぐ閉じる／× で閉じる',
      R => R.actionCloses.acted && R.actionCloses.left === 0 && R.closeButton === 0
    ],
    [
      '拡大表示のダウンロードは下の列。通知は × と下の列を塞がない（v7.1.2・v7.1.3）',
      R =>
        R.lightbox.foot.includes('ダウンロード') &&
        !R.lightbox.topSave &&
        !R.lightbox.coversClose &&
        !R.lightbox.coversFoot
    ],
    [
      '通知のあとで開いたダイアログの × も避け、閉じると戻る（v7.1.3）',
      R =>
        R.openedAfterToast.covers === false &&
        R.openedAfterToast.gapBelowClose >= 12 &&
        R.afterCloseTop === R.beforeOpenTop
    ],
    [
      '閉じるボタンの作りが違っても避ける／見つからなければ上端から 56px＋12px',
      R => R.otherCloseMarkup.covers === false && R.noCloseFallback >= 68
    ],
    [
      '更新のあとは再読み込みのダイアログ（今すぐ再読み込み → app:reload・v7.1.2）',
      R =>
        R.reload.title === '更新が完了しました' &&
        R.reload.buttons.join() === 'あとで,今すぐ再読み込み' &&
        R.reloadRan === 'app:reload'
    ],
    [
      '再読み込みのコマンドがなければ手順を案内',
      R => R.reloadFallback.buttons.join() === 'あとで' && /終了して/.test(R.reloadFallback.text)
    ],
    ['エラーなし', R => !R['errs-light'].length && !R['errs-dark'].length]
  ]);
  await b.close();
})();
