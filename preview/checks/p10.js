// フェーズ10の確認：初回ガイド・健全性チェック・診断情報
const {chromium} = require('playwright');
const out = process.argv[2] || '/tmp/p10';
require('fs').mkdirSync(out, {recursive: true});
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
  const page = async () => {
    const p = await b.newPage({viewport: {width: 1280, height: 860}});
    p.errs = [];
    p.on('pageerror', e => p.errs.push(e.message));
    await p.goto(url);
    return p;
  };
  // A. 新しい保管庫：初回ガイドが開く
  let p = await page();
  await p.evaluate(() => boot({__empty: true, popup: false}));
  await p.waitForTimeout(800);
  const A = {opened: await p.evaluate(() => !!document.querySelector('.gd-welcome'))};
  await p.screenshot({path: out + '/welcome-1.png'});
  await p.evaluate(() => {
    const s = document.querySelector('.gd-welcome select');
    s.value = 'en';
    s.dispatchEvent(new Event('change'));
  });
  await p.waitForTimeout(400);
  A.english = await p.evaluate(
    () =>
      document.querySelector('.gd-welcome h3')?.textContent +
      ' | ' +
      document.querySelector('.gd-welcome .modal-title')?.textContent
  );
  await p.screenshot({path: out + '/welcome-1-en.png'});
  await p.evaluate(() => {
    const s = document.querySelector('.gd-welcome select');
    s.value = 'ja';
    s.dispatchEvent(new Event('change'));
  });
  await p.waitForTimeout(300);
  const next = () => p.evaluate(() => document.querySelector('.gd-welcome .gj-foot button.mod-cta').click());
  await next();
  await p.waitForTimeout(300);
  // フォルダは一覧から選ぶ。新しく作るときは「＋ 新しいフォルダを作成」から
  const create = async name => {
    await p.evaluate(() => document.querySelector('.gd-welcome .gd-folder-button').click());
    await p.waitForTimeout(200);
    await p.evaluate(() =>
      [...document.querySelectorAll('.gd-folder-picker button')]
        .find(b => /新しいフォルダ/.test(b.textContent))
        .click()
    );
    await p.fill('.gd-folder-create input', name);
    await p.press('.gd-folder-create input', 'Enter');
    await p.waitForTimeout(300);
  };
  await create('写真/だめ');
  A.rejected = await p.evaluate(() =>
    [...document.querySelectorAll('.gd-toast')].map(t => t.textContent).join('|')
  );
  await p.evaluate(() =>
    [...document.querySelectorAll('.gd-folder-picker button')]
      .find(b => b.textContent === 'キャンセル')
      .click()
  );
  await p.waitForTimeout(200);
  await create('gogh写真');
  await p.screenshot({path: out + '/welcome-2.png'});
  await next();
  await p.waitForTimeout(400);
  A.folder = await p.evaluate(
    () => !!app.vault.getAbstractFileByPath('gogh写真') + ' cfg=' + plugin.cfg.inbox
  );
  await p.screenshot({path: out + '/welcome-3.png'});
  await next();
  await p.waitForTimeout(300);
  await p.evaluate(() => {
    const [n, a] = document.querySelectorAll('.gd-welcome input[type=text]');
    n.value = 'そら';
    a.value = 'ハク';
  });
  await p.screenshot({path: out + '/welcome-4.png'});
  await next();
  await p.waitForTimeout(600);
  A.after = await p.evaluate(() => ({
    closed: !document.querySelector('.gd-welcome'),
    onboarded: plugin.cfg.onboarded,
    me: plugin.cfg.myGogh?.name,
    avatars: plugin.cfg.myGogh?.avatars?.map(a => a.name),
    toast: [...document.querySelectorAll('.gd-toast')].map(t => t.textContent).pop()
  }));
  A.errors = p.errs;
  console.log('A', JSON.stringify(A));
  await p.screenshot({path: out + '/welcome-done.png'});
  await p.close();
  // B. 既存の保管庫：ガイドは開かない
  p = await page();
  await p.evaluate(() => boot({popup: false}));
  await p.waitForTimeout(1000);
  console.log(
    'B',
    JSON.stringify({
      opened: await p.evaluate(() => !!document.querySelector('.gd-welcome')),
      onboarded: await p.evaluate(() => plugin.cfg.onboarded)
    })
  );
  // C. 健全性チェック（見本の保管庫に、画像のないリンクと使われていない画像を足す）
  await p.evaluate(() => {
    const k = '部屋/星見の喫茶室.md';
    __state.notes[k] = __state.notes[k].replace(
      '### 2026-11-28\n\n> [!example]- 訪問写真\n',
      '### 2026-11-28\n\n> [!example]- 訪問写真\n> ![[写真/なくなった写真.webp]]\n'
    );
    __state.bin['写真/星見の喫茶室/orphan.webp'] = __state.bin['写真/p01.webp'];
    plugin.index?.clear?.();
  });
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
  await p.waitForTimeout(800);
  await p.screenshot({path: out + '/settings-maint.png'});
  await p.evaluate(() => {
    const row = [...document.querySelectorAll('.setting-item')].find(s => /健全性/.test(s.textContent));
    row.querySelector('button').click();
  });
  await p.waitForTimeout(1500);
  console.log(
    'C',
    JSON.stringify(
      await p.evaluate(() =>
        [...document.querySelectorAll('.gd-health-row')].map(
          r => r.querySelector('.gd-health-head').textContent
        )
      )
    )
  );
  await p.evaluate(() => document.querySelectorAll('.gd-health details').forEach(d => (d.open = true)));
  await p.screenshot({path: out + '/health.png'});
  await p.evaluate(() =>
    [...document.querySelectorAll('.gd-health button')].find(b => b.textContent === '記録から外す').click()
  );
  await p.waitForTimeout(1500);
  console.log(
    'C2',
    JSON.stringify(
      await p.evaluate(() => ({
        rows: [...document.querySelectorAll('.gd-health-row .gd-health-head')]
          .map(r => r.textContent)
          .slice(0, 2),
        note: __state.notes['部屋/星見の喫茶室.md'].includes('なくなった写真'),
        batch: !!plugin.cfg.batch,
        toast: [...document.querySelectorAll('.gd-toast')].map(t => t.textContent).pop()
      }))
    )
  );
  // D. 診断情報
  const D = await p.evaluate(async () => {
    let text = '';
    navigator.clipboard.writeText = async t => {
      text = t;
    };
    const row = [...document.querySelectorAll('.setting-item')].find(s => /診断情報/.test(s.textContent));
    row.querySelector('button').click();
    await new Promise(r => setTimeout(r, 1500));
    return text;
  });
  console.log('D\n' + D);
  console.log('errors', p.errs);
  await b.close();
})();
