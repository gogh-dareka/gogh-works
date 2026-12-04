// v7.0.3：終了時の起動スナップショット（Obsidian 1.15）に画像切れが写らないこと。
// 終了直前の処理を走らせて画面を複製し、別ページ（前回の blob URL が読めない）の sandbox iframe に表示して比べる
const {chromium} = require('playwright');
const out = process.argv[2] || '/tmp/snapshot';
require('fs').mkdirSync(out, {recursive: true});
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
  const shot = async (prepare, name) => {
    const p = await b.newPage({viewport: {width: 1280, height: 860}});
    await p.goto(url);
    await p.evaluate(() => boot({popup: false, emojiStyle: 'native'}));
    await p.waitForTimeout(2500);
    const html = await p.evaluate(prepare => {
      if (prepare) window.dispatchEvent(new Event('beforeunload'));
      const doc = document.documentElement.cloneNode(true);
      // 写しの中では今のページの画像（blob: と vault/）は読めない
      for (const img of doc.querySelectorAll('img[src]'))
        img.setAttribute(
          'src',
          img.getAttribute('src').replace(/^(blob:|vault\/|\.\.\/preview\/vault\/)/, 'dead:$1')
        );
      for (const s of doc.querySelectorAll('script')) s.remove();
      const base = '<base href="' + location.href + '">';
      return '<!doctype html>' + doc.outerHTML.replace('<head>', '<head>' + base);
    }, prepare);
    const counts = await p.evaluate(() => ({
      withSrc: document.querySelectorAll('.gj img[src]').length,
      all: document.querySelectorAll('.gj img').length
    }));
    const q = await b.newPage({viewport: {width: 1280, height: 860}});
    await q.setContent(
      '<iframe id="startup-snapshot" sandbox="allow-same-origin" style="border:0;width:1280px;height:860px"></iframe>'
    );
    await q.evaluate(h => (document.getElementById('startup-snapshot').srcdoc = h), html);
    await q.waitForTimeout(1500);
    const inFrame = await q.frames()[1].evaluate(() => ({
      imgs: document.querySelectorAll('.gj img').length,
      withSrc: document.querySelectorAll('.gj img[src]').length,
      withAlt: [...document.querySelectorAll('.gj img')].filter(i => i.alt).length
    }));
    await q.screenshot({path: `${out}/${name}.png`});
    // 終了しなかったとき（5秒後）は元に戻る
    let restored = null;
    if (prepare) {
      await p.waitForTimeout(5300);
      restored = await p.evaluate(() => ({
        withSrc: document.querySelectorAll('.gj img[src]').length,
        loaded: [...document.querySelectorAll('.gj img')].filter(i => i.naturalWidth > 0).length
      }));
    }
    await p.close();
    await q.close();
    return {counts, inFrame, restored};
  };
  require('./spec')(
    'snapshot',
    {before: await shot(false, 'without-prepare'), after: await shot(true, 'with-prepare')},
    [
      ['対策なしでは写しに画像が入る（チェック自体が働いている）', R => R.before.inFrame.withSrc > 0],
      [
        '終了直前に写真の src と alt を外す（起動スナップショットに画像切れが写らない・v7.0.3）',
        R => R.after.inFrame.withSrc === 0 && R.after.inFrame.withAlt === 0
      ],
      [
        '終了しなかったときは 5 秒後に元に戻る',
        R => R.after.restored.withSrc === R.after.counts.all && R.after.restored.loaded > 0
      ]
    ]
  );
  await b.close();
})();
