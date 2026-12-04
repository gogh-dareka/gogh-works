// 起動直後のバッジ：届いたフォルダに写真が多くても枚数が出ること
const {chromium} = require('playwright');
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html');
  await p.evaluate(async () => {
    if (!window.YAML) await new Promise(r => addEventListener('yaml', r, {once: true}));
    const c = new OffscreenCanvas(64, 64),
      x = c.getContext('2d');
    for (let i = 0; i < 30; i++) {
      x.fillStyle = 'hsl(' + i * 12 + ',50%,50%)';
      x.fillRect(0, 0, 64, 64);
      x.fillText(String(i), 5, 20);
      window.__pre = window.__pre || {};
      __pre['圧縮済み/2026113000' + String(i).padStart(4, '0') + '.webp'] = URL.createObjectURL(
        await c.convertToBlob({type: 'image/webp'})
      );
    }
  });
  await p.evaluate(() => {
    const orig = window.boot;
    window.boot = async cfg => {
      const r = orig(cfg);
      await new Promise(res => setTimeout(res, 30));
      Object.assign(__state.bin, __pre);
      return r;
    };
  });
  await p.evaluate(() => boot({popup: false}));
  const seen = [];
  for (let i = 0; i < 12; i++) {
    await p.waitForTimeout(250);
    seen.push(await p.evaluate(() => document.querySelector('.gj64-count')?.textContent || ''));
  }
  console.log('badge over time', seen.join(' '), errs);
  await b.close();
})();
