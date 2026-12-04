// 8.0.1（確定）：アクセント色のカスタムのピッカー。選んでいる途中の色が、見本のバッジだけでなく
// 「カスタム」の行の色見本・色の値（#RRGGBB）と、ピッカーの「適用」ボタンにもその場で映る。
// キャンセルすると元の色に戻り、適用すると保存される。ライト・ダークとも
const {chromium} = require('playwright');
const verdict = require('./spec.js');
const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const errs = [];
  const R = {};
  for (const theme of ['light', 'dark']) {
    const p = await b.newPage({viewport: {width: 1100, height: 1000}});
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(url);
    await p.evaluate(t => {
      if (t === 'dark') document.body.classList.replace('theme-light', 'theme-dark');
      return boot({popup: false, emojiStyle: 'native', onboarded: true});
    }, theme);
    await p.waitForTimeout(1000);
    await p.evaluate(() => {
      app.setting.open();
      const c = document.querySelector('.mod-settings .vertical-tab-content');
      __tab.containerEl = c;
      __tab.display();
    });
    await p.waitForTimeout(400);
    // 色を RGB の配列で読む（canvas に塗って読み戻す）
    const read = () =>
      p.evaluate(() => {
        const rgb = color => {
          const c = document.createElement('canvas').getContext('2d');
          c.fillStyle = '#000';
          c.fillStyle = color;
          c.fillRect(0, 0, 1, 1);
          return [...c.getImageData(0, 0, 1, 1).data.slice(0, 3)];
        };
        const swatch = document.querySelector('.gd-color-row button.gd-swatch');
        const ok = [...document.querySelectorAll('.gd-color-editor button')].find(
          x => x.textContent === '適用'
        );
        const badge = document.querySelector('.mg-swatches button, .mg-swatches span');
        return {
          swatch: rgb(getComputedStyle(swatch).backgroundColor),
          hexText: document.querySelector('.gd-color-row .gd-color-label small').textContent,
          ok: ok ? rgb(getComputedStyle(ok).backgroundColor) : null,
          input: document.querySelector('.gd-color-editor input')?.value || '',
          saved: plugin.cfg.colors?.button || ''
        };
      });
    const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    R[theme] = {before: await read()};
    await p.click('.gd-color-row button.gd-swatch');
    await p.waitForTimeout(400);
    // 色面の左下寄り（暗い緑）をドラッグ、色相も動かす
    const hue = await p.locator('.gd-hue').boundingBox();
    await p.mouse.click(hue.x + hue.width * 0.45, hue.y + hue.height / 2);
    const sv = await p.locator('.gd-sv').boundingBox();
    await p.mouse.move(sv.x + sv.width * 0.5, sv.y + sv.height * 0.3);
    await p.mouse.down();
    await p.mouse.move(sv.x + sv.width * 0.6, sv.y + sv.height * 0.7, {steps: 4});
    await p.waitForTimeout(400); // ボタンの色の切り替えアニメーションが終わるまで
    R[theme].during = await read();
    await p.mouse.up();
    R[theme].picked = '#' + R[theme].during.input.toUpperCase();
    // キャンセルで元に戻る
    await p.evaluate(() =>
      [...document.querySelectorAll('.gd-color-editor button')]
        .find(x => x.textContent === 'キャンセル')
        .click()
    );
    await p.waitForTimeout(300);
    R[theme].cancelled = await read();
    // もう一度開いて適用
    await p.click('.gd-color-row button.gd-swatch');
    await p.waitForTimeout(300);
    await p.mouse.click(sv.x + sv.width * 0.6, sv.y + sv.height * 0.7);
    const picked2 = '#' + (await p.locator('.gd-color-editor input').first().inputValue()).toUpperCase();
    await p.evaluate(() =>
      [...document.querySelectorAll('.gd-color-editor button')].find(x => x.textContent === '適用').click()
    );
    await p.waitForTimeout(400);
    R[theme].applied = {...(await read()), picked2};
    R[theme].hexRgb = hexRgb(R[theme].picked);
    await p.close();
  }
  R.errors = errs;
  await b.close();
  const near = (a, c, d = 3) => a && c && a.every((x, i) => Math.abs(x - c[i]) <= d);
  const rows = [];
  for (const t of ['light', 'dark']) {
    const r = R[t];
    rows.push(
      [
        `${t}：ピッカーを動かすと、「カスタム」の色見本が選んでいる色になる`,
        () => near(r.during.swatch, r.hexRgb) && !near(r.before.swatch, r.hexRgb)
      ],
      [`${t}：「カスタム」の色の値（#RRGGBB）も選んでいる色になる`, () => r.during.hexText === r.picked],
      [`${t}：「適用」ボタンの色も選んでいる色になる`, () => near(r.during.ok, r.hexRgb)],
      [
        `${t}：キャンセルすると色見本と色の値が元に戻り、保存しない`,
        () =>
          near(r.cancelled.swatch, r.before.swatch) &&
          r.cancelled.hexText === r.before.hexText &&
          r.cancelled.saved === r.before.saved
      ],
      [
        `${t}：適用すると保存され、色見本と色の値がその色になる`,
        () =>
          r.applied.saved.toUpperCase() === r.applied.picked2 &&
          r.applied.hexText === r.applied.picked2 &&
          near(r.applied.swatch, hexRgbOf(r.applied.picked2))
      ]
    );
  }
  function hexRgbOf(h) {
    return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  }
  rows.push(['エラーが出ていない', () => errs.length === 0]);
  verdict('colors', R, rows);
})();
