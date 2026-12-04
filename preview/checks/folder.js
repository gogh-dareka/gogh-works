// v7.0.2：写真を入れるフォルダを一覧から選ぶ（設定と初回ガイド）
const {chromium} = require('playwright');
const out = process.argv[2] || '/tmp/folder';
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
  const rows = p =>
    p.evaluate(() =>
      [...document.querySelectorAll('.gd-folder-picker .gd-folder-row')].map(r =>
        [...r.children].map(c => c.textContent).join('|')
      )
    );
  const R = {};
  // A. 設定画面
  let p = await page();
  await p.evaluate(() => {
    __state.folders.add('取り込み');
    __state.folders.add('メモ/日記');
    __state.folders.add('.trash');
    boot({popup: false});
  });
  await p.waitForTimeout(800);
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
  await p.waitForTimeout(400);
  R.button = await p.evaluate(() => document.querySelector('.gd-folder-button')?.textContent);
  R.textInputs = await p.evaluate(
    () =>
      [...document.querySelectorAll('.setting-item')]
        .filter(s => /写真を入れるフォルダ/.test(s.textContent))
        .flatMap(s => [...s.querySelectorAll('input')]).length
  );
  await p.evaluate(() => document.querySelector('.gd-folder-button').click());
  await p.waitForTimeout(400);
  R.rows = await rows(p);
  await p.screenshot({path: out + '/settings-picker.png'});
  await p.fill('.gd-folder-filter', '日記');
  await p.waitForTimeout(100);
  R.filtered = await rows(p);
  await p.fill('.gd-folder-filter', 'zzz');
  R.none = await p.evaluate(() => document.querySelector('.gd-folder-list p')?.textContent);
  await p.fill('.gd-folder-filter', '');
  await p.evaluate(() =>
    [...document.querySelectorAll('.gd-folder-row')].find(r => /取り込み/.test(r.textContent)).click()
  );
  await p.waitForTimeout(400);
  R.afterPick = await p.evaluate(() => ({
    cfg: plugin.cfg.inbox,
    button: document.querySelector('.gd-folder-button')?.textContent,
    open: !!document.querySelector('.gd-folder-picker')
  }));
  // 新規作成：だめな名前は断り、よい名前は作られる
  await p.evaluate(() => document.querySelector('.gd-folder-button').click());
  await p.waitForTimeout(300);
  await p.evaluate(() =>
    [...document.querySelectorAll('.gd-folder-picker button')]
      .find(b => /新しいフォルダ/.test(b.textContent))
      .click()
  );
  await p.fill('.gd-folder-create input', '写真/だめ');
  await p.evaluate(() => document.querySelector('.gd-folder-create button').click());
  await p.waitForTimeout(300);
  R.rejected = await p.evaluate(() => ({
    toast: [...document.querySelectorAll('.gd-toast')].map(t => t.textContent).join('|'),
    stillOpen: !!document.querySelector('.gd-folder-picker')
  }));
  await p.screenshot({path: out + '/settings-create.png'});
  await p.fill('.gd-folder-create input', 'gogh/届いた写真');
  await p.press('.gd-folder-create input', 'Enter');
  await p.waitForTimeout(400);
  R.created = await p.evaluate(() => ({
    cfg: plugin.cfg.inbox,
    exists: !!app.vault.getAbstractFileByPath('gogh/届いた写真')
  }));
  // キャンセルでは変わらない
  await p.evaluate(() => document.querySelector('.gd-folder-button').click());
  await p.waitForTimeout(300);
  await p.keyboard.press('Escape');
  await p.evaluate(
    () =>
      document.querySelector('.gd-folder-picker') &&
      [...document.querySelectorAll('.gd-folder-picker button')]
        .find(b => b.textContent === 'キャンセル')
        .click()
  );
  await p.waitForTimeout(300);
  R.cancel = await p.evaluate(() => plugin.cfg.inbox);
  R.errsA = p.errs;
  await p.close();
  // B. 初回ガイド
  p = await page();
  await p.evaluate(() => boot({__empty: true, popup: false}));
  await p.waitForTimeout(800);
  const next = () => p.evaluate(() => document.querySelector('.gd-welcome .gj-foot button.mod-cta').click());
  await next();
  await p.waitForTimeout(300);
  R.welcome = await p.evaluate(() => ({
    button: document.querySelector('.gd-welcome .gd-folder-button')?.textContent,
    inputs: document.querySelectorAll('.gd-welcome input[type=text]').length,
    desc: [...document.querySelectorAll('.gd-welcome p')].map(x => x.textContent).join('|')
  }));
  await p.screenshot({path: out + '/welcome-inbox.png'});
  await p.evaluate(() => document.querySelector('.gd-welcome .gd-folder-button').click());
  await p.waitForTimeout(300);
  R.welcomeRows = await rows(p);
  await p.screenshot({path: out + '/welcome-picker.png'});
  await p.evaluate(() =>
    [...document.querySelectorAll('.gd-folder-picker button')]
      .find(b => /新しいフォルダ/.test(b.textContent))
      .click()
  );
  await p.fill('.gd-folder-create input', 'gogh写真');
  await p.press('.gd-folder-create input', 'Enter');
  await p.waitForTimeout(300);
  R.welcomeChosen = await p.evaluate(() => ({
    button: document.querySelector('.gd-welcome .gd-folder-button')?.textContent,
    exists: !!app.vault.getAbstractFileByPath('gogh写真')
  }));
  await next();
  await p.waitForTimeout(400);
  R.welcomeAfterNext = await p.evaluate(() => ({
    cfg: plugin.cfg.inbox,
    exists: !!app.vault.getAbstractFileByPath('gogh写真')
  }));
  R.errsB = p.errs;
  require('./spec')('folder', R, [
    [
      '設定のフォルダ指定は入力欄ではなく一覧から選ぶボタン（v7.0.2）',
      R => R.textInputs === 0 && /⌄/.test(R.button)
    ],
    [
      '一覧に保管庫のフォルダが出て、今のフォルダに ✓',
      R => R.rows.length > 0 && R.rows.some(x => x.endsWith('✓'))
    ],
    [
      '絞り込みと「一致するフォルダはありません。」',
      R => R.filtered.length === 1 && R.none === '一致するフォルダはありません。'
    ],
    ['クリックで選ぶと設定に入り、一覧が閉じる', R => R.afterPick.cfg === '取り込み' && !R.afterPick.open],
    [
      '部屋・ホスト・写真のフォルダは新規作成でも断る',
      R => R.rejected.stillOpen && /指定できません/.test(R.rejected.toast)
    ],
    [
      '「＋ 新しいフォルダを作成」で作って選べる',
      R => R.created.exists && R.created.cfg === 'gogh/届いた写真'
    ],
    ['キャンセルでは変わらない', R => R.cancel === 'gogh/届いた写真'],
    [
      '初回ガイドも同じ選び方（入力欄なし）',
      R => R.welcome.inputs === 0 && /⌄/.test(R.welcome.button) && R.welcomeAfterNext.exists
    ],
    ['エラーなし', R => !R.errsA.length && !R.errsB.length]
  ]);
  await b.close();
})();
