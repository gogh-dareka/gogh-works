// v7.1.7：文字ボタン（背景なし）の位置・間隔と、ホバー時の文字色の変化の見えやすさ
// - 文字の端が基準の線（写真・見出し・カード・検索欄の端）と ±1px でそろっているか
// - 横に並ぶ文字ボタンの文字同士の間隔
// - すべてのプリセット色 × ライト／ダークで、ホバーの色の変化（OKLab の差）が十分か
const {chromium} = require('playwright');
(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
  const p = await b.newPage({viewport: {width: 1280, height: 2200}});
  await p.goto(url);
  await p.evaluate(() => boot({popup: false, emojiStyle: 'native'}));
  await p.waitForTimeout(1500);
  const problems = [];
  const R = {align: {}, gaps: {}};
  // 文字（またはアイコンの線）の端と、基準の要素の端の差
  const edge = pairs =>
    p.evaluate(pairs => {
      const ink = e => {
        const rects = [];
        const walk = n => {
          if (n.nodeType === 3 && n.textContent.trim()) {
            const r = document.createRange();
            r.selectNodeContents(n);
            rects.push(...[...r.getClientRects()].filter(x => x.width));
          } else if (n.nodeType === 1 && n.matches('svg path, svg polyline, svg line')) {
            // 線の太さの半分だけ外側まで、実際に色が付く（矢印の先の見た目の位置）
            const r = n.getBoundingClientRect(),
              svg = n.ownerSVGElement,
              scale = svg.getBoundingClientRect().width / (svg.viewBox.baseVal?.width || 24),
              half = ((parseFloat(getComputedStyle(n).strokeWidth) || 0) * scale) / 2;
            rects.push({left: r.left - half, right: r.right + half, width: r.width + half * 2});
          } else n.childNodes?.forEach(walk);
        };
        walk(e);
        return {l: Math.min(...rects.map(x => x.left)), r: Math.max(...rects.map(x => x.right))};
      };
      const content = e => {
        const r = e.getBoundingClientRect(),
          cs = getComputedStyle(e);
        return {
          l: r.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth),
          r: r.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth)
        };
      };
      const out = {};
      for (const [name, sel, text, ref, mode, side] of pairs) {
        const e = [...document.querySelectorAll(sel)].find(x => !text || x.textContent.includes(text));
        const f = document.querySelector(ref);
        if (!e || !f) {
          out[name] = 'なし';
          continue;
        }
        const a = ink(e),
          c = mode === 'content' ? content(f) : f.getBoundingClientRect();
        out[name] = Math.round((side === 'l' ? a.l - (c.l ?? c.left) : (c.r ?? c.right) - a.r) * 10) / 10;
      }
      return out;
    }, pairs);
  Object.assign(
    R.align,
    await edge([
      ['ホーム：さらに6件表示（左）', '.gd-recent-foot button', 'さらに', '.gj5-recent > h2', 'box', 'l'],
      ['ホーム：すべて見る（右）', '.gd-wall-head button', '', '.gd-wall-grid', 'box', 'r'],
      ['ホーム：統計カードを編集（右）', '.gj-head > button', '統計カード', '.gj-stats', 'box', 'r']
    ])
  );
  // カレンダー（v7.1.6）：月送りは控えめなグレー、押せる日はホバーで薄い背景
  const calendar = async () => {
    const nav = await p.evaluate(() =>
      [...document.querySelectorAll('.gj-panel:has(> .gj-calendar) > .gj-head > button')].map(
        b => getComputedStyle(b).color
      )
    );
    const muted = await p.evaluate(() => {
      const s = document.createElement('span');
      s.style.color = 'var(--text-muted)';
      document.querySelector('.gj-main').append(s);
      const c = getComputedStyle(s).color;
      s.remove();
      return c;
    });
    // ホーム・部屋のカレンダーは、記録のある日だけ押せる（記録のない日は押せない＝反応もしない）
    const onlyMarkedClickable = await p.evaluate(() =>
      [...document.querySelectorAll('.gj-panel:has(> .gj-calendar) .mg-month-days button')].every(
        b => b.classList.contains('marked') === !b.disabled
      )
    );
    return {navMuted: nav.length === 2 && nav.every(c => c === muted), onlyMarkedClickable};
  };
  R.calendarHome = await calendar();
  // 日付を選ぶダイアログ（マイプロフィールの「goghを始めた日」）：押せる日はホバーで薄い丸い背景（v7.1.6）
  await p.evaluate(() => view.go('マイページ'));
  await p.waitForTimeout(800);
  await p.evaluate(() => document.querySelector('button.mg-identity')?.click());
  await p.waitForTimeout(400);
  await p.evaluate(() =>
    [...document.querySelectorAll('.gj-field')]
      .find(f => f.textContent.includes('goghを始めた日'))
      ?.querySelector('button')
      ?.click()
  );
  await p.waitForTimeout(400);
  // 今月は今日より後が押せないので、前の月を表示する
  await p.evaluate(() => document.querySelector('.mg-month-nav > button')?.click());
  await p.waitForTimeout(300);
  const pickDay = p
    .locator('.mg-month-days button.gd-cal-day:not(:disabled):not(.marked):not(.current):not(.today)')
    .first();
  let pickerHover = null;
  if (await pickDay.count()) {
    await pickDay.hover();
    await p.waitForTimeout(200);
    pickerHover = await pickDay.evaluate(e => getComputedStyle(e).backgroundColor);
  }
  R.datePicker = {hover: pickerHover};
  await p.mouse.move(1, 1);
  await p.evaluate(() => document.querySelectorAll('.modal-container').forEach(c => c.remove()));
  await p.evaluate(() => view.go('ホーム'));
  await p.waitForTimeout(800);
  if (!pickerHover || /rgba\(0, 0, 0, 0\)/.test(pickerHover))
    problems.push('日付を選ぶダイアログ：押せる日にホバーの反応がない');
  R.gaps.recentFoot = await p.evaluate(async () => {
    view.recentCount = 9;
    await view.render();
    const [a, b] = [...document.querySelectorAll('.gd-recent-foot button')].filter(x => !x.hidden);
    const t = e => {
      const r = document.createRange();
      r.selectNodeContents(e);
      return r.getBoundingClientRect();
    };
    return a && b ? Math.round(t(b).left - t(a).right) : null;
  });
  await p.evaluate(() => view.go('マイページ'));
  await p.waitForTimeout(800);
  Object.assign(
    R.align,
    await edge([
      ['マイページ：＋ 自分の部屋を作成（右）', '.gj-head > button', '自分の部屋', '.gj-rooms', 'box', 'r']
    ])
  );
  await p.evaluate(() => view.go('訪れた部屋'));
  await p.waitForTimeout(800);
  Object.assign(
    R.align,
    await edge([
      ['訪れた部屋：新しい順（右・検索欄）', '.gj-sortbar > button', '', '.gj-search', 'box', 'r'],
      ['訪れた部屋：新しい順（右・カード）', '.gj-sortbar > button', '', '.gj-rooms', 'box', 'r']
    ])
  );
  R.gaps.sort = await p.evaluate(() => {
    const s = document.querySelector('.gj6-sort > span'),
      b = document.querySelector('.gj-sortbar > button');
    const r = document.createRange();
    r.selectNodeContents(b);
    // 「⌄」は span の ::after なので、span の文字側の右端（余白の内側）から測る
    const sr = s.getBoundingClientRect(),
      pad = parseFloat(getComputedStyle(s).paddingRight);
    return Math.round(r.getBoundingClientRect().left - (sr.right - pad));
  });
  await p.evaluate(async () => {
    const r = (await plugin.rooms()).find(r => r.name === '星見の喫茶室');
    await view.go('部屋', r.file.path);
  });
  await p.waitForTimeout(800);
  R.calendarRoom = await calendar();
  Object.assign(
    R.align,
    await edge([
      ['部屋：‹ の先（左・ルームIDの枠）', 'button.gj-back', '', 'button.gj61-id', 'box', 'l'],
      [
        '部屋：‹ の先（左・カレンダーのカード）',
        'button.gj-back',
        '',
        '.mg-room-columns .gj-side > .gj-panel',
        'box',
        'l'
      ],
      [
        '部屋：＋ 登録（右）',
        '.gj-head > button',
        '登録',
        '.gj-side > .gj-panel:has(.gj-avatar-row)',
        'content',
        'r'
      ],
      [
        '部屋：＋ ひとこと／編集（左・写真）',
        'details[data-day] > div > button.gj-sub',
        '',
        'details[data-day][open] .gj-album',
        'box',
        'l'
      ]
    ])
  );
  for (const [k, v] of Object.entries(R.align))
    // 「‹」はとがった形なので、線の先を 1〜3px 内側に置くと、四角い枠の端とそろって見える（v7.1.8）
    if (v === 'なし' || (/‹ の先/.test(k) ? v < 1 || v > 3 : Math.abs(v) > 1))
      problems.push(`位置：${k} ${v}px`);
  for (const [k, v] of Object.entries({ホーム: R.calendarHome, 部屋: R.calendarRoom})) {
    if (!v.navMuted) problems.push(`カレンダー：${k}の月送りが控えめなグレーではない`);
    if (!v.onlyMarkedClickable)
      problems.push(`カレンダー：${k}で記録のない日が押せる／記録のある日が押せない`);
  }
  for (const [k, v] of Object.entries(R.gaps))
    if (v != null && (v < 12 || v > 20)) problems.push(`間隔：${k} ${v}px`);
  // ホバーの色の変化：すべてのプリセット × ライト／ダーク（プリセットの名前は src/colors.js から読む）
  const src = require('fs').readFileSync(require('path').join(__dirname, '../../src/colors.js'), 'utf8');
  const block = src.slice(
    src.indexOf('export const paletteList = {'),
    src.indexOf('};', src.indexOf('export const paletteList = {'))
  );
  const palettes = [...block.matchAll(/^\s+'?([^':\s][^':]*?)'?: \[/gm)].map(m => m[1]);
  await p.evaluate(list => (window.__palettes = list), palettes);
  R.hover = await p.evaluate(async () => {
    const toRGB = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 1;
      const x = c.getContext('2d', {willReadFrequently: true});
      return s => {
        x.clearRect(0, 0, 1, 1);
        x.fillStyle = '#000';
        x.fillStyle = s;
        x.fillRect(0, 0, 1, 1);
        return [...x.getImageData(0, 0, 1, 1).data.slice(0, 3)].map(v => v / 255);
      };
    })();
    const oklab = ([r, g, b]) => {
      const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      [r, g, b] = [r, g, b].map(lin);
      const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
        m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
        s = Math.cbrt(0.0883024619 * r + 0.2817104289 * g + 0.6299787046 * b);
      return [
        0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
      ];
    };
    const lum = ([r, g, b]) => {
      const f = v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const contrast = (a, b) => {
      const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
      return (x + 0.05) / (y + 0.05);
    };
    const out = [];
    for (const theme of ['theme-light', 'theme-dark']) {
      document.body.classList.remove('theme-light', 'theme-dark');
      document.body.classList.add(theme);
      for (const name of window.__palettes) {
        plugin.cfg.palette = name;
        plugin.cfg.colors = {};
        await view.render();
        const root = document.querySelector('.gj-main');
        const probe = document.createElement('span');
        root.append(probe);
        const read = v => {
          probe.style.color = v;
          return toRGB(getComputedStyle(probe).color);
        };
        const bg = toRGB(getComputedStyle(document.querySelector('.gj-panel')).backgroundColor),
          page = toRGB(getComputedStyle(root.closest('.gj') || root).backgroundColor);
        const rest = read('var(--gd-accent-text)'),
          hover = read('var(--gd-accent-text-hover)'),
          qRest = read('var(--text-muted)'),
          qHover = read('var(--text-normal)');
        probe.remove();
        const d = (a, b) => {
          const [x, y] = [oklab(a), oklab(b)];
          return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
        };
        out.push({
          theme,
          name,
          accentDelta: +d(rest, hover).toFixed(3),
          accentL: +(oklab(hover)[0] - oklab(rest)[0]).toFixed(3),
          restContrast: +contrast(rest, bg).toFixed(2),
          hoverContrast: +contrast(hover, bg).toFixed(2),
          quietDelta: +d(qRest, qHover).toFixed(3)
        });
      }
    }
    document.body.classList.remove('theme-dark');
    document.body.classList.add('theme-light');
    return out;
  });
  const weakest = R.hover.reduce((a, b) => (a.accentDelta < b.accentDelta ? a : b));
  for (const h of R.hover) {
    if (h.accentDelta < 0.07) problems.push(`ホバーの変化が小さい：${h.theme} ${h.name} ΔE=${h.accentDelta}`);
    if (h.restContrast < 3) problems.push(`文字が背景と近い：${h.theme} ${h.name} ${h.restContrast}:1`);
  }
  console.log(
    JSON.stringify(
      {
        align: R.align,
        gaps: R.gaps,
        calendar: {home: R.calendarHome, room: R.calendarRoom, datePicker: R.datePicker},
        weakestHover: weakest,
        quietDelta: R.hover.map(h => h.quietDelta)[0],
        problems
      },
      null,
      1
    )
  );
  if (process.argv.includes('--all')) console.log(JSON.stringify(R.hover));
  process.exitCode = problems.length ? 1 : 0;
  await b.close();
})();
