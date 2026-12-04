// 画像の読み込み中は枠の背景だけが見え、画像切れアイコンや alt が出ないこと
const {chromium} = require('playwright');
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const p = await b.newPage({viewport: {width: 1280, height: 900}});
  const out = process.argv[2] || '/tmp';
  await p.goto('http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html');
  // 画像の読み込みを遅らせ、1枚は一度だけ失敗させる
  await p.route('**/preview/vault/**', async route => {
    await new Promise(r => setTimeout(r, 1200));
    route.continue();
  });
  await p.evaluate(() => {
    __state.bin['写真/avatar.png'] = 'vault/写真/avatar.png?broken-once';
  });
  // アバターは3回続けて失敗、別の1枚は中身が空の200（壊れた画像）を2回返す
  let avatarFails = 0,
    emptyFails = 0;
  await p.route('**/avatar.png?broken-once', route => (avatarFails++ < 3 ? route.abort() : route.continue()));
  await p.route('**/p01.webp', route =>
    emptyFails++ < 2 ? route.fulfill({status: 200, contentType: 'image/webp', body: ''}) : route.continue()
  );
  await p.evaluate(() => boot({popup: false, emojiStyle: 'native'}));
  // 一定間隔で「読み込めていないのに見えている画像」がないか見張る
  const samples = [];
  for (let t = 0; t < 30; t++) {
    samples.push(
      await p.evaluate(() => {
        const imgs = [...document.querySelectorAll('.gj img')];
        return {
          total: imgs.length,
          visibleUnloaded: imgs.filter(
            i => getComputedStyle(i).visibility !== 'hidden' && !(i.naturalWidth > 0)
          ).length,
          // v7.0.3：読めていない <img> はそもそも DOM にない
          inDomUnloaded: imgs.filter(i => !(i.naturalWidth > 0)).length,
          slots: [...document.querySelectorAll('.gj *')].reduce(
            (n, e) => n + [...e.childNodes].filter(c => c.nodeType === 8 && c.data === 'gd-img').length,
            0
          )
        };
      })
    );
    await p.waitForTimeout(100);
  }
  const during = {
    maxImages: Math.max(...samples.map(x => x.total)),
    worstVisibleUnloaded: Math.max(...samples.map(x => x.visibleUnloaded)),
    worstInDomUnloaded: Math.max(...samples.map(x => x.inDomUnloaded)),
    maxWaitingSlots: Math.max(...samples.map(x => x.slots))
  };
  await p.screenshot({path: out + '/imgload-during.png'});
  await p.waitForTimeout(6000);
  const after = await p.evaluate(() => {
    const imgs = [...document.querySelectorAll('.gj img')].filter(
      i => i.getBoundingClientRect().top < innerHeight
    );
    return {
      visible: imgs.length,
      ready: imgs.filter(i => i.dataset.gdState === 'ready').length,
      states: [...new Set(imgs.map(i => i.dataset.gdState))],
      avatar: !!document.querySelector('.gj img[src*="avatar.png"]'),
      x: 0
    };
  });
  await p.screenshot({path: out + '/imgload-after.png'});
  require('./spec')('imgload', {during, after, tries: {avatarFails, emptyFails}}, [
    ['読めていない画像が見えた瞬間がない（v7.0.2〜）', R => R.during.worstVisibleUnloaded === 0],
    ['読めていない <img> を DOM に入れない（v7.0.3）', R => R.during.worstInDomUnloaded === 0],
    ['失敗した画像も読み直しで表示される', R => R.after.visible > 0 && R.after.ready === R.after.visible]
  ]);
  await b.close();
})();
