// v7.4.0（確定）：はじめての人の導線と、空っぽの画面。
// - ホームは、記録が1件もないあいだ「はじめての記録」の3つの手順を出す（部屋の有無は問わない）。
//   写真が入ると ① に ✓ と「○枚が記録待ちです」、② に主ボタン「記録する」。最初の記録ができたら、いつものホーム
// - 「フォルダを開く」（ホームと記録する画面）は、記録待ちフォルダを OS のファイル管理アプリで開く。なければ作ってから
// - v7.4.1：記録待ちフォルダの初期値は新しく入れた人だけ「記録待ち」。今使っている人は「圧縮済み」のまま
// - 記録する画面（0枚）・訪れた部屋（0件）・部屋選び（0件）・写真のないアルバム・名前のないプロフィール・部屋の作成
const {chromium} = require('playwright');
const verdict = require('./spec.js');
const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
const room = '---\nマルチルームID: DEMO0ROOM010\n自分の部屋: false\n---\n\n## 訪問履歴\n';
const inbox = ['圧縮済み/20261201203000.webp'];
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const errs = [];
  const open = async (data, theme = 'light', extra = {}) => {
    const p = await b.newPage({viewport: {width: 1100, height: 800}});
    p.on('pageerror', e => errs.push(e.message));
    if (data)
      await p.route(/\/preview\/vault\.json$/, r =>
        r.fulfill({contentType: 'application/json', body: JSON.stringify(data)})
      );
    await p.route(/%E5%9C%A7%E7%B8%AE/, r => r.fulfill({path: 'preview/vault/写真/p00.webp'}));
    await p.goto(url);
    await p.evaluate(
      ([t, extra]) => {
        if (t === 'dark') document.body.classList.replace('theme-light', 'theme-dark');
        return boot({popup: false, emojiStyle: 'native', onboarded: true, ...extra});
      },
      [theme, extra]
    );
    await p.waitForTimeout(1500);
    return p;
  };
  const card = p =>
    p.evaluate(() => {
      const c = document.querySelector('.gj-main .gd-start');
      if (!c) return null;
      const box = c.getBoundingClientRect();
      const steps = [...c.querySelectorAll('.gd-start-steps > li')].map(li => ({
        text: li.querySelector('.gd-start-text > span')?.textContent,
        note: li.querySelector('.gd-start-text > small')?.textContent || '',
        done: li.classList.contains('done'),
        check: !!li.querySelector('.gd-start-mark svg'),
        buttons: [...li.querySelectorAll(':scope > button')].map(x => ({
          text: x.textContent,
          cta: x.classList.contains('mod-cta')
        }))
      }));
      const foot = [...c.querySelectorAll('.gd-start-foot > button')];
      const firstFoot = foot[0]?.getBoundingClientRect();
      const textLeft = (() => {
        const r = document.createRange();
        r.selectNodeContents(foot[0]);
        return r.getBoundingClientRect().left;
      })();
      const head = c.querySelector('h2').getBoundingClientRect();
      return {
        title: c.querySelector('h2')?.textContent,
        width: Math.round(box.width),
        bg: getComputedStyle(c).backgroundColor,
        steps,
        foot: foot.map(x => x.textContent),
        footAligned: Math.abs(textLeft - head.left) <= 1,
        stats: !!document.querySelector('.gj-main .gj-stats, .gj-main .gj-cols'),
        badge: document.querySelector('.gj64-count')?.textContent || ''
      };
    });
  const R = {};
  // 1. 何もない保管庫
  let p = await open({notes: {}, images: []});
  R.empty = await card(p);
  R.portrait = await p.evaluate(() => {
    const f = document.querySelector('.mg-identity .gj-portrait');
    return {text: f.textContent.trim(), icon: !!f.querySelector('.gd-portrait-icon svg')};
  });
  // フォルダがまだないときに「フォルダを開く」→ 作ってから開く
  await p.evaluate(() => __state.folders.delete('圧縮済み'));
  await p.click('.gd-start button:has-text("フォルダを開く")');
  await p.waitForTimeout(400);
  R.openFolder = await p.evaluate(() => ({
    created: __state.folders.has('圧縮済み'),
    opened: window.__opened || []
  }));
  // 訪れた部屋（0件）
  await p.evaluate(() => view.go('訪れた部屋'));
  await p.waitForTimeout(600);
  R.rooms = await p.evaluate(() => {
    const m = document.querySelector('.gj-main');
    return {
      search: !!m.querySelector('input'),
      sort: !!m.querySelector('.gj-sortbar'),
      text: m.querySelector('.gd-empty-state')?.innerText.replace(/\n+/g, ' | ') || '',
      create: !!m.querySelector('.gj-head button.mod-cta')
    };
  });
  // 部屋の作成（訪れた部屋）
  await p.click('.gj-head button.mod-cta');
  await p.waitForTimeout(500);
  R.form = await p.evaluate(() => {
    const m = [...document.querySelectorAll('.modal')].pop();
    const visible = [...m.querySelectorAll('label, .gj-field')]
      .filter(x => x.offsetParent && !x.closest('details:not([open])'))
      .map(x => x.querySelector('span')?.textContent || '')
      .filter(Boolean);
    const d = m.querySelector('details');
    return {
      visible: [...new Set(visible)],
      summary: d?.querySelector('summary')?.textContent || '',
      closed: d ? !d.open : false,
      folded: d
        ? [...d.querySelectorAll('.gj-field > span:first-child, label > span:first-child')].map(
            x => x.textContent
          )
        : [],
      placeholder: [...m.querySelectorAll('input')].find(i => i.placeholder === '任意') ? true : false
    };
  });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  // 記録する画面（写真0枚）
  await p.evaluate(() => {
    document.querySelectorAll('.modal-container').forEach(x => x.remove());
    window.__opened = [];
    plugin.openReview();
  });
  await p.waitForTimeout(800);
  R.review = await p.evaluate(() => {
    const d = document.querySelector('.gj-drop');
    return {
      title: d?.querySelector('strong')?.textContent,
      text: d?.querySelector('span')?.textContent,
      buttons: [...(d?.querySelectorAll('.gd-drop-actions > button') || [])].map(x => ({
        text: x.textContent,
        cta: x.classList.contains('mod-cta')
      })),
      note: d?.querySelector('small')?.textContent
    };
  });
  await p.click('.gd-drop-actions button:has-text("フォルダを開く")');
  await p.waitForTimeout(300);
  R.reviewOpen = await p.evaluate(() => window.__opened || []);
  await p.close();
  // 2. 写真が入ったあと（部屋0件）
  p = await open({notes: {}, images: inbox});
  R.inbox = await card(p);
  // 部屋選び（0件）
  await p.evaluate(() => plugin.openReview());
  await p.waitForTimeout(900);
  await p.click('.gj-picker-button');
  await p.waitForTimeout(500);
  R.picker = await p.evaluate(() =>
    [...document.querySelectorAll('.modal p')].map(x => x.textContent).join(' | ')
  );
  await p.keyboard.type('zzz'); // 部屋選びを開くと検索欄にフォーカスがある
  await p.waitForTimeout(300);
  R.pickerSearch = await p.evaluate(() =>
    [...document.querySelectorAll('.modal p')].map(x => x.textContent).join(' | ')
  );
  await p.close();
  // 主ボタン「記録する」で記録する画面が開く
  p = await open({notes: {}, images: inbox});
  await p.click('.gd-start button.mod-cta');
  await p.waitForTimeout(600);
  R.ctaOpens = await p.evaluate(() => !!plugin.review);
  await p.close();
  // 3. 部屋はあるが記録がない
  p = await open({notes: {'部屋/星見の喫茶室.md': room}, images: []});
  R.oneRoom = await card(p);
  await p.evaluate(() => view.go('部屋', '部屋/星見の喫茶室.md'));
  await p.waitForTimeout(700);
  R.album = await p.evaluate(() => {
    const t = [...document.querySelectorAll('.gj6-album-head button')].find(x => x.textContent === '選択');
    return {
      select: !!t && !!t.offsetParent,
      text: document.querySelector('.gj-main').innerText.includes('最初の写真を記録すると')
    };
  });
  await p.close();
  // 4. 記録のある保管庫：いつものホーム
  p = await open(null);
  R.normal = await card(p);
  R.normalStats = await p.evaluate(() => !!document.querySelector('.gj-main .gj-stats'));
  await p.close();
  // 6. v7.4.1：新しく入れた人（設定ファイルなし）の記録待ちフォルダは「記録待ち」。
  //    「圧縮済み」に写真があれば引き継ぐ。今使っている人（設定ファイルあり・空欄）は「圧縮済み」のまま
  p = await open({notes: {}, images: []}, 'light', {fresh: true});
  R.freshNew = await p.evaluate(() => ({
    inbox: plugin.cfg.inbox,
    step: document.querySelector('.gd-start-steps > li .gd-start-text > span')?.textContent
  }));
  await p.click('.gd-start button:has-text("フォルダを開く")');
  await p.waitForTimeout(300);
  R.freshNew.opened = await p.evaluate(() => window.__opened || []);
  R.freshNew.created = await p.evaluate(() => __state.folders.has('記録待ち'));
  await p.close();
  p = await open({notes: {}, images: inbox}, 'light', {fresh: true});
  R.freshLegacy = await p.evaluate(() => plugin.cfg.inbox);
  await p.close();
  p = await open({notes: {}, images: []}, 'light', {inbox: ''});
  R.existing = await p.evaluate(() => plugin.cfg.inbox);
  await p.close();
  // 5. ダーク
  p = await open({notes: {}, images: inbox}, 'dark');
  R.dark = await card(p);
  await p.close();
  R.errors = errs;
  await b.close();
  const steps = [
    'gogh の写真を「圧縮済み」フォルダに入れる',
    '「＋ 記録する」を押す',
    '部屋を選んで、記録する'
  ];
  const same = (c, list) => JSON.stringify(c.steps.map(s => s.text)) === JSON.stringify(list);
  verdict('empty', R, [
    [
      '記録0件のホーム：統計・カレンダーの代わりに「はじめての記録」（3つの手順）',
      () => R.empty.title === 'はじめての記録' && same(R.empty, steps) && !R.empty.stats
    ],
    ['カードの幅は 560px まで', () => R.empty.width <= 560],
    [
      '写真がないとき：① の右に「フォルダを開く」（文字ボタン）だけ。主ボタンはない',
      () =>
        !R.empty.steps[0].done &&
        R.empty.steps[0].buttons.length === 1 &&
        R.empty.steps[0].buttons[0].text === 'フォルダを開く' &&
        !R.empty.steps[0].buttons[0].cta &&
        R.empty.steps.slice(1).every(s => !s.buttons.length)
    ],
    [
      '下に「使い方を読む」「Notion から取り込む」。文字の端はカードの見出しとそろう（±1px）',
      () =>
        JSON.stringify(R.empty.foot) === JSON.stringify(['使い方を読む', 'Notion から取り込む']) &&
        R.empty.footAligned
    ],
    [
      '写真が入ると：① に ✓ と「○枚が記録待ちです」（右上の数と同じ）、② に主ボタン「記録する」',
      () =>
        R.inbox.steps[0].done &&
        R.inbox.steps[0].check &&
        R.inbox.steps[0].note === R.inbox.badge + '枚が記録待ちです' &&
        +R.inbox.badge > 0 &&
        R.inbox.steps[1].buttons.length === 1 &&
        R.inbox.steps[1].buttons[0].cta &&
        R.inbox.steps[1].buttons[0].text === '記録する'
    ],
    ['「記録する」で記録する画面が開く', () => R.ctaOpens],
    [
      '部屋があっても記録が0件なら「はじめての記録」',
      () => R.oneRoom?.title === 'はじめての記録' && !R.oneRoom.stats
    ],
    ['記録のある保管庫は、いつものホーム', () => R.normal === null && R.normalStats],
    [
      '「フォルダを開く」：フォルダがなければ作ってから、そのフォルダを開く',
      () =>
        R.openFolder.created &&
        R.openFolder.opened.length === 1 &&
        R.openFolder.opened[0].endsWith('/圧縮済み')
    ],
    [
      '記録する画面（0枚）：見出し・フォルダとのつながり・［フォルダを開く］［ダウンロードから選ぶ］［ファイルを選ぶ（主ボタン）］・ドロップの添え書き',
      () =>
        R.review.title === '記録待ちはありません' &&
        R.review.text === 'gogh の写真や会話ログを「圧縮済み」フォルダに入れると、ここに並びます。' &&
        JSON.stringify(R.review.buttons) ===
          JSON.stringify([
            {text: 'フォルダを開く', cta: false},
            {text: 'ダウンロードから選ぶ', cta: false},
            {text: 'ファイルを選ぶ', cta: true}
          ]) &&
        R.review.note === 'ここにドロップしても追加できます' &&
        R.reviewOpen.length === 1
    ],
    [
      '訪れた部屋（0件）：検索欄・並べ替えを出さず「まだ部屋がありません」',
      () =>
        !R.rooms.search &&
        !R.rooms.sort &&
        R.rooms.text === 'まだ部屋がありません | 部屋は、記録するときにも作れます。' &&
        R.rooms.create
    ],
    [
      '部屋選び（0件）：検索していないときは作り方を案内し、検索したときだけ「一致する部屋はありません」',
      () =>
        R.picker.includes('はじめての部屋は、上の「＋ 新しい部屋を作成」から作ります。') &&
        !R.picker.includes('一致する') &&
        R.pickerSearch.includes('一致する部屋はありません。')
    ],
    [
      '部屋の作成：部屋名・ルームID（任意）・ホスト名だけを見せ、説明とアバターは畳む',
      () =>
        JSON.stringify(R.form.visible) === JSON.stringify(['部屋名', 'ルームID', 'ホスト名']) &&
        R.form.placeholder &&
        R.form.summary === '部屋の説明・アバター（任意）' &&
        R.form.closed
    ],
    ['写真のないアルバムには「選択」を出さない', () => !R.album.select && R.album.text],
    ['名前のないプロフィールは「M」ではなく人のアイコン', () => R.portrait.icon && R.portrait.text === ''],
    ['ダークでもカードの面がある', () => R.dark && R.dark.bg !== 'rgba(0, 0, 0, 0)' && R.dark.steps[0].done],
    [
      '新しく入れた人：記録待ちフォルダは「記録待ち」（手順の文・フォルダを開く も同じ名前）',
      () =>
        R.freshNew.inbox === '記録待ち' &&
        R.freshNew.step === 'gogh の写真を「記録待ち」フォルダに入れる' &&
        R.freshNew.created &&
        R.freshNew.opened.length === 1 &&
        R.freshNew.opened[0].endsWith('/記録待ち')
    ],
    ['新しく入れた人でも「圧縮済み」に写真があれば引き継ぐ', () => R.freshLegacy === '圧縮済み'],
    ['今使っている人（初期値のまま）は「圧縮済み」のまま', () => R.existing === '圧縮済み'],
    ['エラーが出ていない', () => errs.length === 0]
  ]);
})();
