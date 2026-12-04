// v7.2.4（確定）：写真は、スクロールする表示領域（.gj-main、モーダルの .gj-scroll）の 400px 手前で読み始める。
// それより遠い写真は、近づくまで読まない（開いた直後にすべてを読まない）
const {chromium} = require('playwright');
const verdict = require('./spec.js');
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
  const p = await b.newPage({viewport: {width: 1280, height: 900}});
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(url);
  await p.evaluate(() => boot({popup: false, emojiStyle: 'native'}));
  await p.waitForTimeout(1500);
  // 表示領域の下端からの距離ごとに、写真が入っているか（img）、待っているか（印だけ）を数える
  const measure = scroller =>
    p.evaluate(scroller => {
      const box = document.querySelector(scroller);
      const bottom = box.getBoundingClientRect().bottom;
      const rows = [];
      for (const e of box.querySelectorAll('*')) {
        const waiting = [...e.childNodes].some(c => c.nodeType === 8 && c.data === 'gd-img');
        const img = [...e.children].find(c => c.tagName === 'IMG');
        if (!waiting && !img) continue;
        const r = (img || e).getBoundingClientRect();
        rows.push({below: Math.round(r.top - bottom), loaded: !waiting});
      }
      return {
        near: rows.filter(r => r.below > 0 && r.below < 350),
        far: rows.filter(r => r.below > 520)
      };
    }, scroller);
  const R = {};
  // ホーム：初期の3件のうち、表示領域の少し下にある写真
  await p.evaluate(() => {
    view.month = new Date(2026, 11, 1);
    return view.render();
  });
  await p.waitForTimeout(1200);
  R.home = await measure('.gj-main');
  // 部屋のページ（写真の多い部屋）
  const path = await p.evaluate(
    async () => (await plugin.rooms()).sort((a, b) => b.dated.length - a.dated.length)[0].file.path
  );
  await p.evaluate(pth => view.go('部屋', pth), path);
  await p.waitForTimeout(1500);
  R.room = await measure('.gj-main');
  // スクロールすると、新しく 400px 以内に入った写真を読む
  await p.evaluate(() => (document.querySelector('.gj-main').scrollTop += 600));
  await p.waitForTimeout(1200);
  R.roomScrolled = await measure('.gj-main');
  // 訪れた部屋
  await p.evaluate(() => view.go('訪れた部屋'));
  await p.waitForTimeout(1500);
  R.rooms = await measure('.gj-main');
  R.errors = errs;
  await b.close();
  const loadedNear = m => m.near.length > 0 && m.near.every(r => r.loaded);
  verdict('preload', R, [
    [
      'ホーム：表示領域の下 350px 以内の写真は、スクロールしなくても読み込まれている',
      () => loadedNear(R.home)
    ],
    ['部屋のページ：表示領域の下 350px 以内の写真は読み込まれている', () => loadedNear(R.room)],
    [
      '部屋のページ：遠い写真（520px より下）は、まだ読まない',
      () => R.room.far.length > 0 && R.room.far.some(r => !r.loaded)
    ],
    ['部屋のページ：スクロールすると、新しく近づいた写真を先に読む', () => loadedNear(R.roomScrolled)],
    ['訪れた部屋：表示領域の下 350px 以内の写真は読み込まれている', () => loadedNear(R.rooms)],
    ['エラーが出ていない', () => R.errors.length === 0]
  ]);
})();
