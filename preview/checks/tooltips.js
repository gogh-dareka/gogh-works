// v7.2.4（確定）：ツールチップの決まり。Obsidian は aria-label の付いた要素に黒いツールチップを出す。
// 1. 文字が見えている部品（文字のボタン・入力欄・選択欄）と写真そのものには出さない（読み上げ用の名前は aria-labelledby で持つ）
// 2. アイコン・記号だけのボタンには役割を出す（aria-label）
// 3. 見た目では分からない情報を足すとき（カレンダーの日の部屋数・記録待ちの数・ルームIDのコピー・ひとことの全文・記録済みの場所）だけ例外
// title（OS 標準のツールチップ）は使わない。例外は、押せないあいだだけ理由を出すボタン（押せないボタンには Obsidian のツールチップが出ない）
const {chromium} = require('playwright');
const verdict = require('./spec.js');
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
  const p = await b.newPage({viewport: {width: 1280, height: 1000}});
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(url);
  await p.evaluate(() => boot({popup: false, emojiStyle: 'native'}));
  await p.waitForTimeout(1500);
  // 見えている部品をすべて調べる
  const scan = where =>
    p.evaluate(where => {
      const SYMBOL = /^[\s‹›⋯×←→↑↓⌄＋+⠿·]*$/;
      // 例外 3：見た目では分からない情報を足すツールチップ
      const EXTRA =
        '.gd-cal-day.marked, .gj64-count, .gj61-id, .gd-memo-chip, .gj61-handle, .gj-card-bar > button';
      const PHOTO =
        '.gd-wall-photo, .mg-room-cover, .gd-album-photo, .gd-outfit-photo, .gd-memory-photo, .gd-history-photo, .gd-pick-photo, .gd-month-thumb, .gj-tile, .gd-person';
      const visible = e => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden';
      };
      const out = [];
      const roots = [...document.querySelectorAll('.gj, .modal-container')];
      const seen = new Set();
      for (const root of roots)
        for (const e of root.querySelectorAll('*')) {
          if (seen.has(e) || !visible(e)) continue;
          seen.add(e);
          const aria = e.getAttribute('aria-label'),
            title = e.getAttribute('title'),
            labelledby = e.getAttribute('aria-labelledby');
          const control = e.matches('button, a[href], [role=button], input, select, textarea');
          if (!control && !aria && !title) continue;
          const text = (e.innerText || '').replace(/\s+/g, ' ').trim();
          const photo = e.matches(PHOTO);
          const field = e.matches('input, select, textarea');
          const kind = photo
            ? 'photo'
            : field
              ? 'field'
              : !control
                ? 'other'
                : SYMBOL.test(text)
                  ? 'icon'
                  : 'text';
          const labelText = labelledby
            ? labelledby
                .split(' ')
                .map(id => document.getElementById(id)?.textContent)
                .join(' ')
            : null;
          const wrapped = !!e.closest('label');
          const name =
            aria ||
            labelText ||
            (wrapped && field) ||
            (field && e.placeholder) ||
            (photo && e.querySelector('img')?.alt) ||
            text;
          out.push({
            where,
            kind,
            cls: String(e.className).split(' ').slice(0, 3).join('.'),
            text: text.slice(0, 24),
            aria,
            title,
            labelledby: !!labelledby,
            labelledOk: !labelledby || !!labelText,
            extra: e.matches(EXTRA),
            disabled: !!e.disabled,
            named: !!name
          });
        }
      return out;
    }, where);
  const all = [];
  all.push(...(await scan('ホーム')));
  const go = async (page, path) => {
    await p.evaluate(([page, path]) => view.go(page, path), [page, path]);
    await p.waitForTimeout(900);
  };
  await go('マイページ');
  all.push(...(await scan('マイページ')));
  await go('訪れた部屋');
  all.push(...(await scan('訪れた部屋')));
  const path = await p.evaluate(
    async () => (await plugin.rooms()).find(r => r.name === '星見の喫茶室').file.path
  );
  await go('部屋', path);
  all.push(...(await scan('部屋')));
  // 拡大表示
  await p.evaluate(() => document.querySelector('.gd-album-photo')?.click());
  await p.waitForTimeout(800);
  all.push(...(await scan('拡大表示')));
  await p.evaluate(() => document.querySelectorAll('.modal-container').forEach(m => m.remove()));
  // goghを始めた日（日付を選ぶ小さなウィンドウ）
  await go('マイページ');
  await p.evaluate(() => document.querySelector('button.mg-identity')?.click());
  await p.waitForTimeout(400);
  await p.evaluate(() =>
    [...document.querySelectorAll('.gj-field')]
      .find(f => f.textContent.includes('goghを始めた日'))
      ?.querySelector('button')
      ?.click()
  );
  await p.waitForTimeout(400);
  all.push(...(await scan('日付を選ぶ')));
  await p.evaluate(() => document.querySelectorAll('.modal-container').forEach(m => m.remove()));
  // 写真を記録
  await p.evaluate(() => plugin.openReview());
  await p.waitForTimeout(1200);
  all.push(...(await scan('写真を記録')));
  const R = {count: all.length, errors: errs};
  const bad = (name, f) => {
    const hits = all.filter(f);
    R[name] = hits.slice(0, 12);
    return hits.length === 0;
  };
  await b.close();
  verdict('tooltips', R, [
    ['調べた部品が十分にある（100以上）', () => all.length >= 100],
    [
      'aria-label と title が両方付いた部品がない（ツールチップが二重に出ない）',
      () => bad('double', x => x.aria && x.title)
    ],
    [
      'title（OS 標準のツールチップ）は、押せないあいだのボタンだけ',
      () => bad('title', x => x.title && !x.disabled)
    ],
    [
      '文字のボタンには出さない（見た目では分からない情報を足す例外を除く）',
      () => bad('textTip', x => x.kind === 'text' && x.aria && !x.extra)
    ],
    ['アイコン・記号だけのボタンには役割を出す', () => bad('iconMissing', x => x.kind === 'icon' && !x.aria)],
    [
      '写真そのものには出さない（読み上げ用の名前はある）',
      () => bad('photoTip', x => x.kind === 'photo' && (x.aria || !x.named))
    ],
    [
      '入力欄・選択欄には出さない（読み上げ用の名前はある）',
      () => bad('fieldTip', x => x.kind === 'field' && (x.aria || !x.named))
    ],
    [
      'ボタン以外のまとまりには出さない（例外を除く）',
      () => bad('otherTip', x => x.kind === 'other' && x.aria && !x.extra)
    ],
    ['aria-labelledby の参照先がある', () => bad('labelledby', x => !x.labelledOk)],
    ['エラーが出ていない', () => errs.length === 0]
  ]);
})();
