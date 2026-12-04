// v7.3.3（確定）：初回ガイドは5ステップ（言語・写真を入れるフォルダ・goghを始めた日・あなたとアバター・これまでの記録）。
// v7.4.1：初めての人は、閉じたら裏に残った Obsidian の設定画面を閉じてホームを前に出し、「使い方」は後ろのタブで開く
// v7.4.2：設定画面が開いているかは containerEl ではなくページの要素で判定する。設定画面から開いたときは設定画面を閉じない
// 初めての人に自動で開いたときだけ、閉じたら（どの閉じ方でも）「使い方」のタブを開く。設定から開き直したときは開かない。
// 「これまでの記録」で「Notion から取り込む」を選んで「はじめる」を押すと、取り込む画面 →（閉じたら）「使い方」の順に開く。
// v7.3.0：5ステップとも同じ大きさ（480 × 448px）。上に進み具合と「n / 5」、見出しの上にステップのアイコン。
// 下の列（あとで設定する／戻る／次へ・はじめる）は全ステップで同じ位置。1ステップ目の「戻る」は見えないが場所は取っておく。
// 中身はスクロールせずに収まる（ライト・ダークとも）
// v7.4.0：初めての人には、閉じたときの「準備ができました」の通知を出さない。2ステップ目は1文と小さな流れ図
const {chromium} = require('playwright');
const esbuild = require('esbuild');
const {builtinModules} = require('module');
const fs = require('fs');
const verdict = require('./spec.js');
(async () => {
  fs.mkdirSync('preview/.build', {recursive: true});
  fs.writeFileSync('preview/.build/welcome-entry.js', "export {welcome} from '../../src/welcome.js';\n");
  await esbuild.build({
    entryPoints: ['preview/.build/welcome-entry.js'],
    bundle: true,
    format: 'cjs',
    platform: 'browser',
    external: ['obsidian', 'electron', ...builtinModules],
    loader: {'.b64': 'text', '.md': 'text'},
    outfile: 'preview/.build/welcome.js',
    logLevel: 'error'
  });
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
  const R = {};
  const errs = [];
  for (const theme of ['light', 'dark']) {
    const p = await b.newPage({viewport: {width: 1280, height: 900}});
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(url);
    await p.evaluate(t => {
      if (t === 'dark') document.body.classList.replace('theme-light', 'theme-dark');
      boot({popup: false, emojiStyle: 'native'});
    }, theme);
    await p.waitForTimeout(1200);
    await p.evaluate(async () => {
      const src = await (await fetch('.build/welcome.js')).text();
      const module = {exports: {}};
      new Function('require', 'module', 'exports', src)(window.requireStub, module, module.exports);
      module.exports.welcome(window.plugin);
    });
    await p.waitForTimeout(500);
    R[theme] = [];
    for (let i = 0; i < 5; i++) {
      R[theme].push(
        await p.evaluate(() => {
          const m = document.querySelector('.gd-welcome'),
            r = m.getBoundingClientRect(),
            scroll = m.querySelector('.gj-scroll');
          const pos = sel => {
            const e = m.querySelector(sel);
            if (!e) return null;
            const b = e.getBoundingClientRect();
            return [
              Math.round(b.left),
              Math.round(b.top),
              Math.round(b.width),
              getComputedStyle(e).visibility
            ];
          };
          return {
            w: Math.round(r.width),
            h: Math.round(r.height),
            overflow: scroll.scrollHeight > scroll.clientHeight + 1,
            progress: m.querySelector('.gd-welcome-progress > small')?.textContent,
            icon: !!m.querySelector('.gd-welcome-icon svg'),
            heading: m.querySelector('.gj-scroll > h3')?.textContent,
            later: pos('.gd-welcome-left > button'),
            back: pos('.gd-welcome-back'),
            next: pos('.gd-welcome-next'),
            nextText: m.querySelector('.gd-welcome-next')?.textContent,
            text: m.querySelector('.gj-scroll').innerText,
            flow: [...m.querySelectorAll('.gd-welcome-flow > .gd-welcome-node')].map(n => [
              n.textContent,
              n.classList.contains('is-here'),
              n.getBoundingClientRect().height < 40
            ]),
            choices: [...m.querySelectorAll('.gd-welcome-choice')].map(c => [
              c.dataset.choice,
              c.getAttribute('aria-checked'),
              Math.round(c.getBoundingClientRect().height)
            ])
          };
        })
      );
      await p.evaluate(() => document.querySelector('.gd-welcome .gd-welcome-next').click());
      await p.waitForTimeout(500);
    }
    await p.close();
  }
  // 閉じ方ごとの流れ（毎回、保管庫を開き直す）
  const flow = async (first, run) => {
    const p = await b.newPage({viewport: {width: 1280, height: 900}});
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(url);
    await p.evaluate(() => boot({popup: false, emojiStyle: 'native'}));
    await p.waitForTimeout(1000);
    await p.evaluate(async first => {
      // プラグインを有効にした直後のように、裏に Obsidian の設定画面が開いている
      app.setting.open();
      const src = await (await fetch('.build/welcome.js')).text();
      const module = {exports: {}};
      new Function('require', 'module', 'exports', src)(window.requireStub, module, module.exports);
      module.exports.welcome(window.plugin, {first});
    }, first);
    await p.waitForTimeout(400);
    const state = () =>
      p.evaluate(() => ({
        guide: app.workspace.getLeavesOfType('gogh-days-guide').length,
        guideInFront: app.workspace.getLeavesOfType('gogh-days-guide').some(l => l.openedActive),
        front: __state.front?.type,
        active: __state.active?.type,
        setting: !!document.querySelector('.modal.mod-settings'),
        welcome: !!document.querySelector('.gd-welcome'),
        importing: !!document.querySelector('.gj5-import'),
        toast: [...document.querySelectorAll('.gd-toast')].map(t =>
          [...t.querySelectorAll('button')].map(x => x.textContent.trim()).filter(Boolean)
        )
      }));
    const click = sel => p.evaluate(sel => document.querySelector(sel).click(), sel);
    const out = await run({p, click, state});
    await p.close();
    return out;
  };
  const toEnd = async click => {
    for (let i = 0; i < 4; i++) await click('.gd-welcome .gd-welcome-next');
  };
  // 設定画面の「初回ガイドを開く」から開く：設定画面は閉じず、閉じたら設定画面へ戻って描き直す（v7.4.2）
  R.fromSettings = await (async () => {
    const p = await b.newPage({viewport: {width: 1280, height: 900}});
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(url);
    await p.evaluate(() => boot({popup: false, emojiStyle: 'native', onboarded: true}));
    await p.waitForTimeout(1000);
    await p.evaluate(() => {
      app.setting.open();
      __tab.containerEl = document.querySelector('.mod-settings .vertical-tab-content');
      __tab.display();
      const mark = document.createElement('i');
      mark.dataset.stale = '1';
      __tab.containerEl.append(mark);
    });
    await p.evaluate(() =>
      [...document.querySelectorAll('.mod-settings button')]
        .find(x => x.textContent === '初回ガイドを開く')
        .click()
    );
    await p.waitForTimeout(500);
    const during = await p.evaluate(() => ({
      welcome: !!document.querySelector('.gd-welcome'),
      setting: !!document.querySelector('.modal.mod-settings')
    }));
    await p.evaluate(() => document.querySelector('.gd-welcome-left > button').click());
    await p.waitForTimeout(500);
    // 描き直したかは、開く前に入れた目印の要素が消えたかで見る
    const after = await p.evaluate(() => ({
      welcome: !!document.querySelector('.gd-welcome'),
      setting: !!document.querySelector('.modal.mod-settings'),
      redrawn:
        !!document.querySelector('.mod-settings .vertical-tab-content button') &&
        !document.querySelector('.mod-settings .vertical-tab-content')?.querySelector('[data-stale]'),
      guide: app.workspace.getLeavesOfType('gogh-days-guide').length
    }));
    await p.close();
    return {during, after};
  })();
  R.flows = {
    later: await flow(true, async ({p, click, state}) => {
      await click('.gd-welcome-left > button');
      await p.waitForTimeout(500);
      return state();
    }),
    cross: await flow(true, async ({p, click, state}) => {
      await click('.gd-welcome .modal-close-button');
      await p.waitForTimeout(500);
      return state();
    }),
    start: await flow(true, async ({p, click, state}) => {
      await toEnd(click);
      await click('.gd-welcome .gd-welcome-next');
      await p.waitForTimeout(700);
      return state();
    }),
    notion: await flow(true, async ({p, click, state}) => {
      await toEnd(click);
      await click('.gd-welcome-choice[data-choice=notion]');
      await p.waitForTimeout(200);
      const checked = await p.evaluate(() =>
        document.querySelector('.gd-welcome-choice[data-choice=notion]').getAttribute('aria-checked')
      );
      await click('.gd-welcome .gd-welcome-next');
      await p.waitForTimeout(700);
      const during = await state();
      await click('.gj5-import .modal-close-button');
      await p.waitForTimeout(500);
      return {checked, during, after: await state()};
    }),
    manualLater: await flow(false, async ({p, click, state}) => {
      await click('.gd-welcome-left > button');
      await p.waitForTimeout(500);
      return state();
    }),
    manualStart: await flow(false, async ({p, click, state}) => {
      await toEnd(click);
      await click('.gd-welcome .gd-welcome-next');
      await p.waitForTimeout(700);
      return state();
    })
  };
  R.errors = errs;
  await b.close();
  const all = [...R.light, ...R.dark];
  const same = f => all.every(x => JSON.stringify(f(x)) === JSON.stringify(f(all[0])));
  verdict('welcome', R, [
    ['5ステップとも 480 × 448px', () => all.length === 10 && all.every(x => x.w === 480 && x.h === 448)],
    ['中身はスクロールせずに収まる', () => all.every(x => !x.overflow)],
    [
      '写真を入れるフォルダ：流れ図（gogh で撮った写真 → このフォルダ → 部屋ごとのアルバム。今の場所だけアクセント、各1行）',
      () =>
        JSON.stringify(R.light[1].flow) ===
        JSON.stringify([
          ['gogh で撮った写真', false, true],
          ['このフォルダ', true, true],
          ['部屋ごとのアルバム', false, true]
        ])
    ],
    ['初回ガイドに「保管庫」という言葉を出さない', () => all.every(x => !x.text.includes('保管庫'))],
    ['進み具合に「n / 5」が出る', () => R.light.every((x, i) => x.progress === i + 1 + ' / 5')],
    ['どのステップにも見出しの上にアイコンがある', () => all.every(x => x.icon)],
    [
      '見出し：表示する言語／写真を入れるフォルダ／goghを始めた日／あなたとアバター／これまでの記録',
      () =>
        JSON.stringify(R.light.map(x => x.heading)) ===
        JSON.stringify([
          '表示する言語',
          '写真を入れるフォルダ',
          'goghを始めた日',
          'あなたとアバター',
          'これまでの記録'
        ])
    ],
    ['「あとで設定する」は全ステップで同じ位置', () => same(x => x.later)],
    ['「次へ／はじめる」は全ステップで同じ位置・同じ幅', () => same(x => x.next.slice(0, 3))],
    [
      '「戻る」は全ステップで同じ位置（1ステップ目は見えない）',
      () =>
        same(x => x.back.slice(0, 2)) &&
        R.light[0].back[3] === 'hidden' &&
        R.light.slice(1).every(x => x.back[3] === 'visible')
    ],
    [
      '最後のステップは「はじめる」',
      () =>
        R.light[4].nextText === 'はじめる' && R.light[3].nextText === '次へ' && R.light[0].nextText === '次へ'
    ],
    [
      '「これまでの記録」は2つの選択肢で、最初は「はじめから記録する」が選ばれている',
      () =>
        JSON.stringify(R.light[4].choices.map(c => c.slice(0, 2))) ===
          JSON.stringify([
            ['new', 'true'],
            ['notion', 'false']
          ]) && R.light[4].choices.every(c => c[2] >= 44)
    ],
    [
      '初めての人：「あとで設定する」でも ×でも「はじめる」でも、閉じたら「使い方」が1つ開く',
      () =>
        ['later', 'cross', 'start'].every(
          k => R.flows[k].guide === 1 && !R.flows[k].welcome && !R.flows[k].importing
        )
    ],
    [
      '初めての人：閉じたら裏の設定画面を閉じ、ホームを前に。「使い方」は後ろのタブで開く（v7.4.1）',
      () =>
        ['later', 'cross', 'start'].every(
          k =>
            !R.flows[k].setting &&
            R.flows[k].front === 'gogh-journal-home' &&
            R.flows[k].active === 'gogh-journal-home' &&
            !R.flows[k].guideInFront
        ) &&
        !R.flows.notion.during.setting &&
        R.flows.notion.after.front === 'gogh-journal-home' &&
        !R.flows.notion.after.guideInFront
    ],
    [
      '設定画面の「初回ガイドを開く」：設定画面の上に開き、閉じたら設定画面へ戻る（描き直す・使い方は開かない）。v7.4.2',
      () =>
        R.fromSettings.during.welcome &&
        R.fromSettings.during.setting &&
        !R.fromSettings.after.welcome &&
        R.fromSettings.after.setting &&
        R.fromSettings.after.redrawn &&
        R.fromSettings.after.guide === 0
    ],
    [
      '初めての人：「はじめる」のあとに「準備ができました」の通知を出さない（使い方のタブとホームの案内が出るため。v7.4.0）',
      () => R.flows.start.toast.length === 0
    ],
    [
      '「Notion から取り込む」を選んで「はじめる」：取り込む画面が開き、閉じたあとに「使い方」が開く',
      () =>
        R.flows.notion.checked === 'true' &&
        R.flows.notion.during.importing &&
        R.flows.notion.during.guide === 0 &&
        !R.flows.notion.after.importing &&
        R.flows.notion.after.guide === 1
    ],
    [
      '設定から開き直したときは、閉じても「使い方」は開かない（「はじめる」の通知に「使い方を見る」）',
      () =>
        R.flows.manualLater.guide === 0 &&
        R.flows.manualStart.guide === 0 &&
        R.flows.manualStart.toast.some(bs => bs.includes('使い方を見る'))
    ],
    ['エラーが出ていない', () => errs.length === 0]
  ]);
})();
