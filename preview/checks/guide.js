// v7.3.1（確定）：「使い方」は専用タブ（読むだけの画面）。見え方は1つで、プロパティ欄も編集もない。
// 画像はプラグインに埋め込んだものを使い、テーマに合う方だけを出す（テーマを切り替えたら差し替える）。
// 目次のリンクは、このタブの中で見出しまでスクロールする。2回開いても同じタブに切り替わる
// v8.0.0：画面の言語が英語なら英語版（本文と、英語の画面で撮った画像）
const {chromium} = require('playwright');
const esbuild = require('esbuild');
const fs = require('fs');
const verdict = require('./spec.js');
(async () => {
  // プレビューの MarkdownRenderer（mock.js）が使う markdown-it を、ブラウザ用に組み立てる
  fs.mkdirSync('preview/.build', {recursive: true});
  await esbuild.build({
    stdin: {contents: "window.markdownit = require('markdown-it');", resolveDir: process.cwd()},
    bundle: true,
    format: 'iife',
    platform: 'browser',
    nodePaths: (process.env.NODE_PATH || '').split(':').filter(Boolean),
    outfile: 'preview/.build/markdown-it.js',
    logLevel: 'error'
  });
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
  const p = await b.newPage({viewport: {width: 1100, height: 900}});
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(url);
  await p.addScriptTag({path: 'preview/.build/markdown-it.js'});
  await p.evaluate(() => boot({popup: false, emojiStyle: 'native'}));
  await p.waitForTimeout(1200);
  await p.evaluate(() => plugin.openGuide());
  await p.waitForTimeout(1200);
  const look = () =>
    p.evaluate(() => {
      const root = document.querySelector('.gd-guide-view');
      const page = root?.querySelector('.gd-guide');
      const imgs = [...(page?.querySelectorAll('img[data-gd-guide]') || [])];
      const li = page?.querySelector('ol > li');
      return {
        exists: !!page,
        headings: [...(page?.querySelectorAll('h2') || [])].map(h => h.textContent.trim()),
        metadata: !!root?.querySelector('.metadata-container, .frontmatter'),
        editable: !!root?.querySelector('[contenteditable=true], textarea, .cm-editor'),
        leftovers:
          !!page && (page.textContent.includes('〔画像：') || !!page.querySelector('.internal-embed')),
        images: imgs.map(i => ({
          name: i.dataset.gdGuide,
          theme: i.dataset.gdTheme,
          src: i.src,
          w: i.naturalWidth,
          alt: !!i.alt
        })),
        callouts: page?.querySelectorAll('.callout').length || 0,
        badge: li ? getComputedStyle(li, '::before').width : null
      };
    });
  const R = {};
  R.light = await look();
  // テーマを切り替える
  await p.evaluate(() => document.body.classList.replace('theme-light', 'theme-dark'));
  await p.waitForTimeout(600);
  R.dark = await look();
  // 目次のリンク
  R.toc = await p.evaluate(async () => {
    const root = document.querySelector('.gd-guide-view');
    const link = [...root.querySelectorAll('a.internal-link')].find(
      a => a.textContent.trim() === '便利な使い方'
    );
    root.scrollTop = 0;
    link.click();
    await new Promise(r => setTimeout(r, 300));
    const h = [...root.querySelectorAll('h2')].find(x => x.textContent.trim() === '便利な使い方');
    return {
      scrolled: root.scrollTop > 0,
      offset: Math.round(h.getBoundingClientRect().top - root.getBoundingClientRect().top)
    };
  });
  // 2回開いても同じタブ
  await p.evaluate(() => plugin.openGuide());
  await p.waitForTimeout(300);
  R.tabs = await p.evaluate(() => app.workspace.getLeavesOfType('gogh-days-guide').length);
  R.command = await p.evaluate(() => !!window.__cmds?.guide);
  // 英語版（v8.0.0）：画面の言語が英語なら、英語の本文と英語の画面で撮った画像
  const jaSrc = R.light.images.map(i => i.src);
  const q = await b.newPage({viewport: {width: 1100, height: 900}});
  q.on('pageerror', e => errs.push(e.message));
  await q.goto(url);
  await q.addScriptTag({path: 'preview/.build/markdown-it.js'});
  await q.evaluate(() => boot({popup: false, emojiStyle: 'native', language: 'en'}));
  await q.waitForTimeout(1200);
  await q.evaluate(() => plugin.openGuide());
  await q.waitForTimeout(1500);
  R.en = await q.evaluate(() => {
    const page = document.querySelector('.gd-guide-view .gd-guide');
    const imgs = [...page.querySelectorAll('img[data-gd-guide]')];
    return {
      h1: page.querySelector('h1')?.textContent.trim(),
      headings: [...page.querySelectorAll('h2')].map(h => h.textContent.trim()),
      images: imgs.map(i => ({name: i.dataset.gdGuide, w: i.naturalWidth, alt: i.alt})),
      jp: /[ぁ-んァ-ヶ一-龥]/.test(
        page.innerText.replace(/“(記録待ち|圧縮済み)”|(部屋|写真|ホスト)(?= for)/g, '')
      )
    };
  });
  R.enDifferent = await q.evaluate(() =>
    [...document.querySelectorAll('img[data-gd-guide]')].map(i => i.getAttribute('src'))
  );
  R.enDifferent = R.enDifferent.every(src => !jaSrc.includes(src));
  R.errors = errs;
  await b.close();
  const names = ['flow', 'review', 'home', 'room', 'lightbox', 'mypage', 'select'];
  verdict('guide', R, [
    ['専用タブに本文が出る', () => R.light.exists],
    [
      '見出しの順：はじめての記録 → 毎日の記録 → 振り返る → 便利な使い方 → 困ったとき → 必要なときに → クレジット（v7.4.0）',
      () =>
        JSON.stringify(R.light.headings) ===
        JSON.stringify([
          'はじめての記録',
          '毎日の記録',
          '振り返る',
          '便利な使い方',
          '困ったとき',
          '必要なときに',
          'クレジット'
        ])
    ],
    ['プロパティ欄がなく、編集もできない', () => !R.light.metadata && !R.light.editable],
    ['画像の印や保管庫の埋め込みが残っていない', () => !R.light.leftovers],
    [
      '7枚の画像が本文の順に出て、読み込めている（読み上げ用の説明つき）',
      () =>
        JSON.stringify(R.light.images.map(i => i.name)) === JSON.stringify(names) &&
        R.light.images.every(i => i.w > 0 && i.alt)
    ],
    ['ライトではライト用の画像だけ', () => R.light.images.every(i => i.theme === 'light')],
    [
      'ダークに切り替えると、ダーク用の画像に差し替わる',
      () => R.dark.images.every((i, k) => i.theme === 'dark' && i.src !== R.light.images[k].src && i.w > 0)
    ],
    ['コールアウトが Obsidian の形で出る', () => R.light.callouts >= 5],
    ['番号付きの手順は丸い番号（26px）', () => R.light.badge === '26px'],
    [
      '目次のリンクで、タブの中の見出しまでスクロールする',
      () => R.toc.scrolled && Math.abs(R.toc.offset - 16) <= 4
    ],
    ['2回開いても、同じタブに切り替わる', () => R.tabs === 1],
    ['コマンドパレットに「使い方を開く」がある', () => R.command],
    [
      '英語にすると、英語の本文（同じ章立て）と英語の画面の画像7枚（英語の説明つき）。v8.0.0',
      () =>
        R.en.h1 === 'How to use gogh days' &&
        JSON.stringify(R.en.headings) ===
          JSON.stringify([
            'Your first record',
            'Everyday logging',
            'Looking back',
            'Handy features',
            'Troubleshooting',
            'When you need it',
            'Credits'
          ]) &&
        JSON.stringify(R.en.images.map(i => i.name)) === JSON.stringify(names) &&
        R.en.images.every(i => i.w > 0 && /^[\x00-\x7f…·’“”—]+$/.test(i.alt)) &&
        R.enDifferent
    ],
    ['英語版の本文に日本語が混ざらない（フォルダ名を除く）', () => !R.en.jp],
    ['エラーが出ていない', () => errs.length === 0]
  ]);
})();
