// 「使い方」の説明用画像を撮る台本（v7.3.1）。プレビューの見本の保管庫（部屋も写真も架空）を使い、
// ライト・ダークの両方を assets/guides/images/<名前>-light.webp / -dark.webp に書き出す。
// - 写真は「部屋の写真風イラスト」（preview/guide-scenes.js）に差し替えて撮る
// - 写真の読み込みとレイアウトが落ち着くのを待ってから番号と枠を描き、すぐに撮る。撮ったあと対象の位置を測り直し、
//   1px でもずれていたら止まる。番号の丸は画像の内側に収める
// 使い方：プレビューのサーバー（python3 -m http.server 8765）を立ててから `node preview/guide-images.js`
// （NODE_PATH に Playwright、CHROMIUM に Chromium の実行ファイル）。画面が変わったら撮り直す。
// 英語版（v8.0.0）：GUIDE_LANG=en で、英語の画面・英語の見本の名前で撮り、assets/guides/images/en/ に書き出す
const {chromium} = require('playwright');
const fs = require('fs');
const path = require('path');
const vaultData = require('./vault.json');
const LANG = process.env.GUIDE_LANG === 'en' ? 'en' : 'ja';
const OUT = path.join(__dirname, '..', 'assets', 'guides', 'images', ...(LANG === 'en' ? ['en'] : []));
// 英語版の見本の名前（部屋・ホスト・アバター・ひとこと）。項目名や見出しなどノートの書式は変えない
const EN_NAMES = {
  'とても長い名前の部屋 — 星降る丘の上の小さな図書館と温室カフェ':
    'A Room With a Very Long Name — A Small Library and Greenhouse Café on a Starry Hill',
  '窓の外は雪。カウンター席とレコードの棚がある、夜だけ開く喫茶室です。':
    'Snow outside the window. A night-only café with counter seats and a record shelf.',
  '見本のアバター❤️ いつもカウンターの端にいる。': 'Sample avatar❤️ Always at the end of the counter.',
  '2025/11/29 オープン（見本）': 'Opened 2025/11/29 (sample)',
  窓辺の光がきれいだった: 'The light by the window was lovely',
  レコードと古書の店: 'Records & Books',
  ゆっくり話せた: 'We had a nice long chat',
  '二階は読書席。': 'Upstairs is for reading.',
  また来たい: 'Want to come back',
  星見の喫茶室: 'Stargazer Café',
  ひだまり温室: 'Sunny Greenhouse',
  もくもく作業部屋: 'Quiet Work Room',
  青い屋根のアトリエ: 'Blue Roof Atelier',
  夏空の古民家: 'Summer Sky Farmhouse',
  森にかえる部屋: 'Back to the Forest',
  おさかな食堂: 'Fish Diner',
  作業する帆船: 'Working Sailboat',
  '（港）': ' (Harbor)',
  '（航海）': ' (Voyage)',
  きつねの作業座敷: 'Fox Tatami Studio',
  魔法使いの屋根裏: 'Wizard Attic',
  ねこカフェ: 'Cat Café',
  海の底の寝室: 'Bedroom Under the Sea',
  夕なぎの小部屋: 'Evening Calm Nook',
  ふゆごもり: 'Winter Hideaway',
  夜の喫茶室: 'Night Café',
  ひみつの書斎: 'Secret Study',
  ものかきうさぎ: 'Writer Bunny',
  鳥居のうえ: 'Atop the Torii',
  白うさぎ: 'White Bunny',
  'なぎ(NAGI)': 'Nagi(NAGI)',
  ぽんぽん: 'Ponpon',
  ひなた: 'Hinata',
  かのん: 'Kanon',
  あさひ: 'Asahi',
  ゆき: 'Yuki',
  そら: 'Sora',
  もも: 'Momo',
  るる: 'Ruru',
  ルル: 'Lulu'
};
const vaultEn = () => {
  let s = JSON.stringify(vaultData);
  for (const [ja, en] of Object.entries(EN_NAMES).sort((a, b) => b[0].length - a[0].length))
    s = s.split(ja).join(en);
  return s;
};
// 画面の文字で探す対象（英語版では英語の表示）
const UI =
  LANG === 'en'
    ? {
        選択: 'Select',
        完了: 'Done',
        前へ: 'Previous',
        選択中: 'selected',
        マイプロフィール: 'My profile',
        自分の部屋: 'My room',
        自分のアバター: 'My avatars',
        模様替え: 'Makeovers',
        星見の喫茶室: 'Stargazer Café'
      }
    : {};
const T = s => UI[s] || s;
// README_SHOTS=1：README 用のスクリーンショット（番号や枠のない画面、ライト、1440×860）を docs/images/ に書き出す
const README = !!process.env.README_SHOTS;
const DOCS = path.join(__dirname, '..', 'docs', 'images');
const WIDTH = 1200; // 書き出す画像の幅（px）
const QUALITY = 0.8;
fs.mkdirSync(OUT, {recursive: true});

// 写真ごとの場面。説明に出てくる「星見の喫茶室」の写真は喫茶室に、ほかは書斎・温室・寝室・喫茶室を順に
function sceneMap() {
  const all = vaultData.images.filter(p => /\/p\d+\.webp$/.test(p)).map(p => p.split('/').pop());
  const cafe = [...new Set(vaultData.notes['部屋/星見の喫茶室.md'].match(/p\d+\.webp/g))];
  const kinds = ['study', 'garden', 'bedroom', 'cafe'];
  const map = {};
  let k = 0;
  all.forEach((name, i) => {
    const n = Number(name.slice(1, -5));
    map[name] = cafe.includes(name)
      ? {kind: 'cafe', seed: n + 1, night: n % 3 === 0}
      : {kind: kinds[k++ % kinds.length], seed: n + 2, night: i % 2 === 1};
  });
  return map;
}

// 記録待ちの見本の写真（架空の部屋の絵）を、写真を入れるフォルダに置く
function addInboxPhotos() {
  const s = window.__state;
  const scenes = [
    ['bedroom', 3, true],
    ['bedroom', 4, true],
    ['study', 5, true],
    ['bedroom', 6, false],
    ['study', 7, false],
    ['garden', 8, true]
  ];
  scenes.forEach(([kind, seed, night], i) => {
    const cv = document.createElement('canvas');
    cv.width = 960;
    cv.height = 540;
    window.paintRoom(cv, kind, seed, night);
    s.bin['圧縮済み/2026120120' + (10 + i) + '00.webp'] = cv.toDataURL('image/webp', 0.9);
  });
}

// 写真の読み込みとレイアウトが落ち着くのを待つ（対象の位置が2回続けて同じ、読み込み中の写真がない）
async function settle(p, targets) {
  let last = '';
  for (let i = 0; i < 40; i++) {
    const now = await p.evaluate(
      ([targets]) => {
        const find = window.__guideFind;
        const rects = targets.map(t => {
          const r = find(t)?.getBoundingClientRect();
          return r ? [r.left, r.top, r.width, r.height].map(Math.round).join(',') : 'none';
        });
        const loading = [...document.querySelectorAll('.gj-page *, .modal-container *')].some(e =>
          [...e.childNodes].some(c => {
            if (c.nodeType !== 8 || c.data !== 'gd-img') return false;
            const r = e.getBoundingClientRect();
            return r.bottom > 0 && r.top < innerHeight;
          })
        );
        const pending = [...document.querySelectorAll('img')].some(
          img => !img.complete && img.getBoundingClientRect().top < innerHeight
        );
        return rects.join('|') + (loading || pending ? '|loading' : '');
      },
      [targets]
    );
    if (now === last && !now.includes('loading')) return;
    last = now;
    await p.waitForTimeout(150);
  }
  throw Error('レイアウトが落ち着かない：' + last);
}

// ページに入れる道具：対象を探す・番号と枠を描く
function tools() {
  // 対象はセレクター、または {sel, text, up}（sel の中で text を含む最初の要素。up 段だけ親へ上がる）
  window.__guideFind = t => {
    if (typeof t === 'string') return document.querySelector(t);
    let e = [...document.querySelectorAll(t.sel)].find(x => !t.text || x.textContent.trim().includes(t.text));
    for (let i = 0; e && i < (t.up || 0); i++) e = e.parentElement;
    return e;
  };
  window.__guideMark = (marks, clip) => {
    document.querySelectorAll('.gd-guide-mark').forEach(x => x.remove());
    const dark = document.body.classList.contains('theme-dark');
    const accent = getComputedStyle(document.querySelector('.gj')).getPropertyValue('--gd-accent').trim();
    // ダークでは、番号と枠を明るめの色にし、数字は暗い色にする
    const fill = dark ? 'color-mix(in oklab, ' + accent + ' 55%, white)' : accent;
    const ink = dark ? '#1b1630' : '#ffffff';
    const halo = dark ? 'rgba(0, 0, 0, .55)' : 'rgba(255, 255, 255, .9)';
    const placed = [];
    for (const [n, target, opt = {}] of marks) {
      const e = window.__guideFind(target);
      if (!e) throw Error('見つからない：' + JSON.stringify(target));
      // 枠で囲むのは、ボタンなどピンポイントで指すもの（opt.frame）だけ。広いエリアは番号の丸だけを角の近くに置く
      const r = e.getBoundingClientRect(),
        pad = opt.frame ? (opt.pad ?? 4) : 0;
      const box = {
        left: r.left - pad,
        top: r.top - pad,
        width: r.width + pad * 2,
        height: r.height + pad * 2
      };
      if (opt.frame) {
        const frame = document.createElement('div');
        frame.className = 'gd-guide-mark gd-guide-frame';
        Object.assign(frame.style, {
          position: 'fixed',
          left: box.left + 'px',
          top: box.top + 'px',
          width: box.width + 'px',
          height: box.height + 'px',
          // 線を枠の内側に描く（content-box だと右と下にだけ線の太さぶん広がり、中心がずれる）
          boxSizing: 'border-box',
          border: '2px solid ' + fill,
          borderRadius: '10px',
          boxShadow: '0 0 0 1px ' + halo,
          zIndex: 99999,
          pointerEvents: 'none'
        });
        document.body.append(frame);
      }
      // 番号の丸は枠の左上（opt.corner が right なら右上）の角に置き、画像の内側に収める
      const size = 28,
        edge = 4;
      // 広いエリアでは、丸を角から少し内側に置く（opt.inset で調整）。見出しなどは、文字のすぐ後ろに置く（opt.place = 'after'）
      const inset = opt.inset ?? (opt.frame ? 0 : 6);
      let x = (opt.corner === 'right' ? box.left + box.width - inset : box.left + inset) - size / 2,
        y = box.top + inset - size / 2;
      if (opt.place === 'after') {
        const range = document.createRange();
        range.selectNodeContents(e);
        const t = [...range.getClientRects()].filter(q => q.width > 0);
        const last = t.reduce((a, q) => (q.right > a.right ? q : a), t[0]);
        x = last.right + 8;
        y = last.top + last.height / 2 - size / 2;
      }
      x = Math.min(Math.max(x, clip.x + edge), clip.x + clip.width - size - edge);
      y = Math.min(Math.max(y, clip.y + edge), clip.y + clip.height - size - edge);
      const badge = document.createElement('div');
      badge.className = 'gd-guide-mark';
      badge.textContent = String(n);
      Object.assign(badge.style, {
        position: 'fixed',
        left: x + 'px',
        top: y + 'px',
        width: size + 'px',
        height: size + 'px',
        borderRadius: '50%',
        background: fill,
        color: ink,
        font: '700 15px/28px -apple-system, "Noto Sans CJK JP", sans-serif',
        textAlign: 'center',
        boxShadow: '0 0 0 2px ' + halo + ', 0 2px 6px rgba(0, 0, 0, .3)',
        zIndex: 100000,
        pointerEvents: 'none'
      });
      document.body.append(badge);
      // 枠の中心が対象の中心と同じか（1px まで）
      const f = opt.frame
        ? document
            .querySelectorAll('.gd-guide-frame')
            [document.querySelectorAll('.gd-guide-frame').length - 1].getBoundingClientRect()
        : null;
      const off = f
        ? Math.max(
            Math.abs(f.left + f.width / 2 - (r.left + r.width / 2)),
            Math.abs(f.top + f.height / 2 - (r.top + r.height / 2))
          )
        : 0;
      placed.push({left: r.left, top: r.top, width: r.width, height: r.height, badge: [x, y], off});
    }
    return placed;
  };
}

(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
  const scenes = sceneMap();
  // 写真のイラストを作る（ブラウザの canvas で描いて WebP にする）
  const painter = await b.newPage();
  await painter.addScriptTag({path: path.join(__dirname, 'guide-scenes.js')});
  const photos = {};
  for (const [name, s] of Object.entries(scenes)) {
    const b64 = await painter.evaluate(
      ([s]) => {
        const cv = document.createElement('canvas');
        cv.width = 960;
        cv.height = 540;
        window.paintRoom(cv, s.kind, s.seed, s.night);
        return cv.toDataURL('image/webp', 0.9).split(',')[1];
      },
      [s]
    );
    photos[name] = Buffer.from(b64, 'base64');
  }
  await painter.close();
  const sizes = {};
  for (const theme of ['light', 'dark']) {
    if (README && theme === 'dark') continue;
    const p = await b.newPage({
      viewport: README ? {width: 1440, height: 860} : {width: 1040, height: 1400},
      deviceScaleFactor: README ? 1 : 2
    });
    // 見本の写真の代わりにイラストを返す
    await p.route(/\/preview\/vault\/.+\/(p\d+\.webp)$/, route =>
      route.fulfill({
        body: photos[
          route
            .request()
            .url()
            .match(/(p\d+\.webp)$/)[1]
        ],
        contentType: 'image/webp'
      })
    );
    if (LANG === 'en')
      await p.route(/\/preview\/vault\.json$/, route =>
        route.fulfill({contentType: 'application/json', body: vaultEn()})
      );
    await p.goto(url);
    await p.addScriptTag({path: path.join(__dirname, 'guide-scenes.js')});
    await p.evaluate(tools);
    await p.evaluate(
      ([t, language]) => {
        if (t === 'dark') document.body.classList.replace('theme-light', 'theme-dark');
        return boot({popup: false, emojiStyle: 'native', language});
      },
      [theme, LANG]
    );
    await p.waitForTimeout(1500);
    await p.evaluate(addInboxPhotos);
    if (README) {
      fs.mkdirSync(DOCS, {recursive: true});
      const save = async name => {
        await settle(p, ['.gj-page']);
        await p.evaluate(() => document.activeElement?.blur?.());
        const file = path.join(DOCS, name + (LANG === 'en' ? '-en' : '') + '.png');
        await p.screenshot({path: file});
        sizes[path.basename(file)] = Math.round(fs.statSync(file).size / 1024);
      };
      await p.evaluate(async () => {
        await view.go('ホーム');
        view.month = new Date(2026, 10, 1);
        await view.render();
      });
      await save('home');
      await p.evaluate(async name => {
        const r = (await plugin.rooms()).find(r => r.name === name);
        await view.go('部屋', r.file.path);
        view.month = new Date(2026, 10, 1);
        await view.render?.();
      }, T('星見の喫茶室'));
      await save('room');
      await p.evaluate(() => view.go('ホーム'));
      await p.evaluate(() => plugin.openReview());
      await p.waitForTimeout(1200);
      await p.evaluate(() => document.querySelector('.gj-picker-button').click());
      await p.waitForTimeout(700);
      await p.evaluate(() =>
        [...document.querySelectorAll('.modal-container:last-child .gj-picker-item')]
          .find(x => x.textContent.includes('Notturno'))
          .click()
      );
      await p.waitForTimeout(600);
      await save('review');
      await p.close();
      continue;
    }
    // 落ち着くのを待つ → 切り抜く範囲を決める → 番号と枠を描く → すぐ撮る → 位置を測り直す → WebP にして保存
    const shoot = async (name, clipSel, marks, opt = {}) => {
      const targets = marks.map(m => m[1]);
      await settle(p, [clipSel, ...targets]);
      const clip = await p.evaluate(
        ([sel, o]) => {
          const r = window.__guideFind(sel).getBoundingClientRect();
          const m = o.margin ?? 0;
          let end = r.bottom;
          // 中身の下端まで（ページの下の空きは入れない）
          if (o.content) {
            const main = document.querySelector('.gj-main');
            end = Math.max(...[...main.children].map(c => c.getBoundingClientRect().bottom)) + 24;
          }
          const top = Math.max(0, r.top - m);
          let bottom = Math.min(innerHeight, end + m);
          if (o.maxHeight) bottom = Math.min(bottom, top + o.maxHeight);
          return {
            x: Math.max(0, r.left - m),
            y: top,
            width: Math.min(innerWidth - Math.max(0, r.left - m), r.width + m * 2),
            height: bottom - top
          };
        },
        [clipSel, opt]
      );
      // 選んだ直後の「選択中」の輪（フォーカスの輪）が枠と二重にならないよう、外してから撮る
      const focused = await p.evaluate(() => {
        document.activeElement?.blur?.();
        const f = document.querySelector(':focus-visible, :focus');
        return f ? f.tagName + '.' + f.className : '';
      });
      if (focused) throw Error(name + '-' + theme + '：選択中の輪が残っている（' + focused + '）');
      const placed = await p.evaluate(([marks, clip]) => window.__guideMark(marks, clip), [marks, clip]);
      const png = await p.screenshot({clip});
      // 撮ったあとも対象が同じ位置にあるか（1px まで）。番号の丸が画像の内側にあるか
      const after = await p.evaluate(
        ([targets]) =>
          targets.map(t => {
            const r = window.__guideFind(t).getBoundingClientRect();
            return {left: r.left, top: r.top, width: r.width, height: r.height};
          }),
        [targets]
      );
      after.forEach((r, i) => {
        const was = placed[i];
        for (const k of ['left', 'top', 'width', 'height'])
          if (Math.abs(r[k] - was[k]) > 1)
            throw Error(`${name}-${theme}：${i + 1}番の枠が ${k} で ${r[k] - was[k]}px ずれた`);
        if (was.off > 1) throw Error(`${name}-${theme}：${i + 1}番の枠の中心が ${was.off}px ずれている`);
        const [x, y] = was.badge;
        if (x < clip.x || y < clip.y || x + 28 > clip.x + clip.width || y + 28 > clip.y + clip.height)
          throw Error(`${name}-${theme}：${i + 1}番の丸が画像からはみ出した`);
      });
      const webp = await p.evaluate(
        async ([b64, width, q]) => {
          const img = new Image();
          img.src = 'data:image/png;base64,' + b64;
          await img.decode();
          const w = Math.min(width, img.naturalWidth),
            h = Math.round((img.naturalHeight * w) / img.naturalWidth);
          const cv = document.createElement('canvas');
          cv.width = w;
          cv.height = h;
          const g = cv.getContext('2d');
          g.imageSmoothingQuality = 'high';
          g.drawImage(img, 0, 0, w, h);
          return cv.toDataURL('image/webp', q).split(',')[1];
        },
        [png.toString('base64'), WIDTH, QUALITY]
      );
      const file = path.join(OUT, name + '-' + theme + '.webp');
      fs.writeFileSync(file, Buffer.from(webp, 'base64'));
      sizes[path.basename(file)] = Math.round(fs.statSync(file).size / 1024);
      await p.evaluate(() => document.querySelectorAll('.gd-guide-mark').forEach(x => x.remove()));
    };

    // 1. ホーム（記録のある11月を出す）
    await p.evaluate(async () => {
      await view.go('ホーム');
      view.month = new Date(2026, 10, 1);
      await view.render();
    });
    await shoot(
      'home',
      '.gj-page',
      [
        [1, '.gd-tabs', {frame: true}],
        [2, '.gd-record', {frame: true}],
        [3, '.gd-home-grid > .gj-side > .gj-panel'],
        [4, '.gj5-recent']
      ],
      {content: true}
    );

    // 2. 写真が記録されるまでの流れ（図）。文字はどれも1行に収める
    await p.evaluate(language => {
      const icon = d =>
        '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        d +
        '</svg>';
      const en = language === 'en';
      const steps = [
        [
          en ? 'Take in gogh' : 'gogh で撮る',
          en ? 'Your photos' : '撮った写真',
          '<rect x="3" y="6" width="18" height="14" rx="2"/><circle cx="12" cy="13" r="3.5"/><path d="M8 6l1.5-2h5L16 6"/>'
        ],
        [
          en ? 'Add to folder' : 'フォルダに入れる',
          en ? 'Folder for new photos' : '写真を入れるフォルダ',
          '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 13h6M12 10v6"/>'
        ],
        [
          en ? 'Waiting' : '記録待ちになる',
          en ? '+ Add photos' : '＋ 写真を記録',
          '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
        ],
        [
          en ? 'Choose a room' : '部屋を選ぶ',
          en ? 'Logging screen' : '記録する画面',
          '<path d="M20 6 9 17l-5-5"/>'
        ],
        [
          en ? 'In the album' : 'アルバムに並ぶ',
          en ? 'Room page' : '部屋のページ',
          '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'
        ]
      ];
      const main = document.querySelector('.gj-main');
      main.replaceChildren();
      const wrap = document.createElement('div');
      wrap.className = 'gd-guide-flow';
      wrap.style.cssText =
        'display:flex;align-items:stretch;gap:6px;padding:16px;margin:24px auto;width:800px;box-sizing:border-box;border-radius:16px;background:var(--gd-group)';
      steps.forEach(([title, sub, d], i) => {
        if (i) {
          const arrow = document.createElement('div');
          arrow.style.cssText = 'display:flex;align-items:center;color:var(--text-faint);flex:none';
          arrow.innerHTML = icon('<path d="M5 12h14M13 6l6 6-6 6"/>');
          wrap.append(arrow);
        }
        const card = document.createElement('div');
        card.className = 'gd-guide-flow-card';
        card.style.cssText =
          'flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:6px;padding:14px 6px;border-radius:12px;background:var(--background-primary);text-align:center';
        card.innerHTML =
          '<span style="width:40px;height:40px;display:grid;place-items:center;border-radius:12px;background:var(--gd-accent-soft);color:var(--gd-accent-text)">' +
          icon(d) +
          '</span><strong style="font-size:13px;color:var(--text-normal);white-space:nowrap">' +
          title +
          '</strong><small style="font-size:11px;color:var(--text-muted);white-space:nowrap">' +
          sub +
          '</small>';
        wrap.append(card);
      });
      main.append(wrap);
    }, LANG);
    const clipped = await p.evaluate(() =>
      [...document.querySelectorAll('.gd-guide-flow-card strong, .gd-guide-flow-card small')]
        .filter(x => x.scrollWidth > x.parentElement.clientWidth - 8)
        .map(x => x.textContent)
    );
    if (clipped.length) throw Error('図の文字が収まらない：' + clipped.join('、'));
    await shoot('flow', '.gd-guide-flow', [], {margin: 12});

    // 3. 記録する画面（記録先を選んだところ）
    await p.evaluate(() => view.go('ホーム'));
    await p.evaluate(() => plugin.openReview());
    await p.waitForTimeout(1200);
    await p.evaluate(() => document.querySelector('.gj-picker-button').click());
    await p.waitForTimeout(700);
    await p.evaluate(() =>
      [...document.querySelectorAll('.modal-container:last-child .gj-picker-item')]
        .find(x => x.textContent.includes('Notturno'))
        .click()
    );
    await p.waitForTimeout(600);
    await shoot(
      'review',
      '.modal.gj-modal',
      [
        [1, '.gj-picker-button', {frame: true}],
        [2, '.gj-modal .gj-grid', {inset: -10}],
        [3, '.gj-modal .gj-foot .mod-cta', {frame: true, corner: 'right'}]
      ],
      {margin: 8}
    );
    await p.evaluate(() => document.querySelectorAll('.modal-container').forEach(m => m.remove()));

    // 4. 部屋のページ
    const room = await p.evaluate(
      async name => (await plugin.rooms()).find(r => r.name === name).file.path,
      T('星見の喫茶室')
    );
    await p.evaluate(pth => view.go('部屋', pth), room);
    await p.waitForTimeout(800);
    await shoot(
      'room',
      '.gj-page',
      [
        [1, '.gj61-id', {frame: true}],
        [2, '.gd-head-actions .mod-cta', {frame: true, corner: 'right'}],
        [3, '.gj62-side > :first-child'],
        [4, 'details[data-day] > summary'],
        [5, {sel: '.gj6-album-head button', text: T('選択')}, {frame: true, corner: 'right'}]
      ],
      {maxHeight: 1100}
    );

    // 5. 拡大表示：写真（16:9）が枠いっぱいに収まる高さのウィンドウで撮る
    await p.evaluate(() => {
      document.querySelectorAll('details[data-day][open]').forEach(d => (d.open = false));
      const day = [...document.querySelectorAll('details[data-day]')].find(d =>
        /[4-9](枚| photos)/.test(d.querySelector('summary').textContent)
      );
      day.querySelector('summary').click();
    });
    await p.waitForTimeout(1000);
    await p.evaluate(() => document.querySelectorAll('details[data-day][open] .gd-album-photo')[1].click());
    await p.waitForTimeout(1000);
    for (let i = 0; i < 3; i++) {
      const gap = await p.evaluate(() => {
        const s = document.querySelector('.gj-lightbox .gd-stage').getBoundingClientRect();
        return Math.round(s.height - (s.width * 9) / 16);
      });
      if (Math.abs(gap) <= 8) break;
      const vp = p.viewportSize();
      // 拡大表示の高さはウィンドウの 92%。写真の上下の空きがなくなるように、ウィンドウの高さを変える
      await p.setViewportSize({width: vp.width, height: Math.round(vp.height - gap / 0.92)});
      await p.waitForTimeout(400);
    }
    await shoot(
      'lightbox',
      '.modal.gj-lightbox',
      [
        [1, {sel: '.gj-lightbox footer button', text: T('前へ')}, {frame: true, pad: 3}],
        [2, '.gj-lightbox footer button[aria-pressed]', {frame: true, pad: 3}],
        [3, '.gj-lightbox .gd-lightbox-download', {frame: true, pad: 3}],
        [4, {sel: '.gj-lightbox footer button', text: '⋯'}, {frame: true, corner: 'right', pad: 3}]
      ],
      {margin: 8}
    );
    await p.evaluate(() => document.querySelectorAll('.modal-container').forEach(m => m.remove()));
    await p.setViewportSize({width: 1040, height: 860});

    // 6. 選択して、まとめて操作する
    await p.evaluate(
      label =>
        [...document.querySelectorAll('.gj6-album-head button')].find(x => x.textContent === label).click(),
      T('選択')
    );
    await p.waitForTimeout(500);
    await p.evaluate(() => {
      [...document.querySelectorAll('details[data-day][open] input[type=checkbox]')]
        .slice(0, 3)
        .forEach(c => c.click());
      document.querySelector('details[data-day][open]').scrollIntoView({block: 'center'});
    });
    await shoot('select', '.gj-page', [
      [1, 'details[data-day][open] .gj-album', {inset: -10}],
      [2, {sel: 'footer.gj6-bulk *', text: T('選択中')}, {place: 'after'}]
    ]);
    await p.evaluate(
      label =>
        [...document.querySelectorAll('.gj6-album-head button')].find(x => x.textContent === label)?.click(),
      T('完了')
    );
    await p.setViewportSize({width: 1040, height: 1400});

    // 7. マイページ
    await p.evaluate(() => view.go('マイページ'));
    await shoot(
      'mypage',
      '.gj-page',
      [
        [1, {sel: 'button.mg-identity *', text: T('マイプロフィール')}, {place: 'after'}],
        [2, {sel: '.gj-main h2', text: T('自分の部屋')}, {place: 'after'}],
        [3, {sel: '.gj-main h2', text: T('自分のアバター')}, {place: 'after'}],
        [4, {sel: '.gj-main h2', text: T('模様替え')}, {place: 'after'}]
      ],
      {content: true}
    );
    await p.close();
  }
  await b.close();
  const total = Object.values(sizes).reduce((a, b) => a + b, 0);
  console.log(sizes);
  console.log('合計 ' + total + ' KB');
})();
