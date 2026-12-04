// v7.1.6：ボタンの見た目の付け忘れ・ホバーの抜けを見つける（v7.1.7：文字ボタンはホバーで背景を出さない）。すべての操作要素を集めて、役割クラス・文字色・背景（普段／ホバー）・余白を調べる
const {chromium} = require('playwright');
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM});
  const p = await b.newPage({viewport: {width: 1280, height: 2200}});
  await p.goto('http://127.0.0.1:8765/preview/index.html');
  await p.evaluate(() => boot({popup: false, emojiStyle: 'native'}));
  await p.waitForTimeout(1500);
  const rows = [];
  const collect = async (scene, root = '.gj-main, .modal-container') => {
    const handles = await p.$$(`:is(${root}) :is(button, summary, .gj6-sort, select)`);
    for (const h of handles) {
      const info = await h.evaluate(e => {
        const r = e.getBoundingClientRect();
        if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) return null;
        const cs = getComputedStyle(e);
        return {
          tag: e.tagName.toLowerCase(),
          text: (e.textContent || e.ariaLabel || '').trim().replace(/\s+/g, ' ').slice(0, 24),
          cls: e.className && typeof e.className === 'string' ? e.className : '',
          color: cs.color,
          bg: cs.backgroundColor,
          pl: cs.paddingLeft,
          pr: cs.paddingRight,
          fw: cs.fontWeight,
          disabled: e.disabled || false,
          inSetting: !!e.closest('.setting-item'),
          pressed: e.getAttribute('aria-pressed') === 'true',
          covered: (() => {
            const x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return !(x && (x === e || e.contains(x)));
          })()
        };
      });
      if (!info) continue;
      if (info.tag === 'select') continue;
      try {
        await h.hover({timeout: 300, force: true});
        await p.waitForTimeout(160);
        Object.assign(
          info,
          await h.evaluate(e => {
            const cs = getComputedStyle(e.matches('.gj6-sort') ? e.querySelector('span') : e);
            return {hoverBg: cs.backgroundColor, hoverColor: cs.color};
          })
        );
      } catch {
        info.hoverBg = '?';
      }
      rows.push({scene, ...info});
    }
    await p.mouse.move(1, 1);
  };
  await collect('home');
  await p.evaluate(() => view.go('マイページ'));
  await p.waitForTimeout(1000);
  await collect('mypage');
  await p.evaluate(() => view.go('訪れた部屋'));
  await p.waitForTimeout(1000);
  await collect('rooms');
  await p.evaluate(async () => {
    const r = (await plugin.rooms()).find(r => r.name === '星見の喫茶室');
    await view.go('部屋', r.file.path);
  });
  await p.waitForTimeout(1000);
  await collect('room');
  await p.evaluate(() =>
    [...document.querySelectorAll('.gj6-album-head button')].find(b => b.textContent === '選択')?.click()
  );
  await p.waitForTimeout(400);
  await collect('room-select', '.gj-main, footer.gj6-bulk');
  await p.evaluate(() =>
    [...document.querySelectorAll('.gj6-album-head button')].find(b => b.textContent === '完了')?.click()
  );
  await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('.gj-album > div > button')?.click());
  await p.waitForTimeout(500);
  await collect('lightbox', '.modal-container');
  await p.evaluate(() => document.querySelectorAll('.modal-container').forEach(c => c.remove()));
  await p.evaluate(() => view.go('ホーム'));
  await p.waitForTimeout(800);
  await p.evaluate(() =>
    [...document.querySelectorAll('.gj-main button')].find(b => b.textContent === '統計カードを編集')?.click()
  );
  await p.waitForTimeout(400);
  await collect('stats-edit');
  await p.evaluate(() => view.render());
  await p.waitForTimeout(600);
  await p.evaluate(() =>
    [...document.querySelectorAll('header button')].find(b => /写真を記録/.test(b.textContent))?.click()
  );
  await p.waitForTimeout(800);
  await collect('review', '.modal-container');
  await p.evaluate(() => document.querySelectorAll('.modal-container').forEach(c => c.remove()));
  await p.evaluate(() => {
    const w = document.createElement('div');
    w.className = 'modal-container';
    const m = document.createElement('div');
    m.className = 'modal vertical-tab-content';
    m.style.cssText = 'width:760px;height:86vh;overflow:auto;padding:24px 32px';
    w.append(m);
    document.body.append(w);
    __tab.containerEl = m;
    __tab.display();
  });
  await p.waitForTimeout(500);
  await collect('settings', '.modal-container');
  const allow =
    /(^| )(gj-tile|gd-heart|gd-wall-heart|gd-wall-photo|gd-swatch|gd-folder-button|gd-album-photo|gd-memory-photo|gd-history-photo|gd-pick-photo|gd-month-thumb|mg-cover|mg-room-cover)( |$)/;
  const problems = rows
    .filter(
      r =>
        r.tag === 'button' &&
        !r.inSetting &&
        !r.pressed &&
        !r.covered &&
        !r.disabled &&
        r.text &&
        !/^\d+$/.test(r.text)
    )
    .flatMap(r => {
      const out = [];
      if (!r.cls.trim()) out.push('クラスなし');
      // ホバーで背景か文字色のどちらかが変わること
      if (r.hoverBg === r.bg && r.hoverColor === r.color && !allow.test(r.cls) && r.tag === 'button')
        out.push('ホバーで変化なし');
      // 文字だけのボタン（gj-sub／gd-quiet／戻る）は、ホバーで背景を出さない（v7.1.7）
      if (
        /(^| )(gj-sub|gd-quiet|gj-back)( |$)/.test(r.cls) &&
        !/rgba\(0, 0, 0, 0\)|transparent/.test(r.hoverBg)
      )
        out.push('文字ボタンのホバーで背景が出る');
      return out.map(x => x + '：' + r.scene + ' / ' + r.text + ' [' + r.cls + ']');
    });
  console.log(JSON.stringify({checked: rows.length, problems: [...new Set(problems)]}, null, 1));
  process.exitCode = problems.length ? 1 : 0;
  await b.close();
})();
