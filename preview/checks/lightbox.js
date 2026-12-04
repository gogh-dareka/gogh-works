// v7.2.4（確定）：拡大表示の送り。写真は固定の枠に収め、読み込み中でも枠とファイル名の位置は動かない。
// 前後の写真を裏で読み込み・展開しておき、次の写真の準備ができてから切り替える（暗転させない）。
// 番号と前へ／次へは押した瞬間に更新し、写真・ファイル名・写真ごとの操作は一緒に切り替える。連打したときは最後の位置の写真だけを出す
const {chromium} = require('playwright');
const esbuild = require('esbuild');
const {builtinModules} = require('module');
const fs = require('fs');
const verdict = require('./spec.js');
(async () => {
  // ui.js の preview を直接呼べるように、別に小さく組み立てる（写真の枚数を自由に決めるため）
  fs.mkdirSync('preview/.build', {recursive: true});
  fs.writeFileSync('preview/.build/lightbox-entry.js', "export {preview} from '../../src/ui.js';\n");
  await esbuild.build({
    entryPoints: ['preview/.build/lightbox-entry.js'],
    bundle: true,
    format: 'cjs',
    platform: 'browser',
    external: ['obsidian', 'electron', ...builtinModules],
    loader: {'.b64': 'text', '.md': 'text'},
    outfile: 'preview/.build/lightbox.js',
    logLevel: 'error'
  });
  const b = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
  const url = 'http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html';
  const p = await b.newPage({viewport: {width: 1280, height: 900}});
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(url);
  await p.evaluate(() => boot({popup: false, emojiStyle: 'native'}));
  await p.waitForTimeout(1200);
  // 写真の候補（訪れた部屋の一覧から、原寸の src を8枚）
  await p.evaluate(() => view.go('訪れた部屋'));
  await p.waitForTimeout(1200);
  const n = await p.evaluate(async () => {
    const src = await (await fetch('.build/lightbox.js')).text();
    const module = {exports: {}};
    new Function('require', 'module', 'exports', src)(window.requireStub, module, module.exports);
    window.__lb = module.exports;
    const srcs = [
      ...new Set([...document.querySelectorAll('[data-gd-src]')].map(i => i.dataset.gdSrc))
    ].slice(0, 8);
    window.__items = srcs.map((src, i) => ({src, name: 'photo-' + (i + 1) + '.png'}));
    // 原寸の読み込み・展開に 250ms かかる状況をまねる（拡大表示が作る画像だけ）
    const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    window.__loads = [];
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      configurable: true,
      get() {
        return d.get.call(this);
      },
      set(v) {
        if (this.dataset.gdKey && this.dataset.gdKey === v && !this.closest('.gj-main')) {
          window.__loads.push(v);
          setTimeout(() => d.set.call(this, v), 250);
        } else d.set.call(this, v);
      }
    });
    return window.__items.length;
  });
  const open = (items, i) =>
    p.evaluate(([items, i]) => window.__lb.preview(window.plugin, items || window.__items, i), [items, i]);
  const close = () =>
    p.evaluate(() => {
      document.querySelector('.gj-lightbox .modal-close-button')?.click();
      document.querySelectorAll('.modal-container').forEach(m => m.remove());
    });
  const button = which =>
    `[...document.querySelectorAll('.gj-lightbox footer button')].find(b => b.textContent.includes('${which}'))`;
  // 押してから frames フレームのあいだ、毎フレームの様子を記録する
  const trace = (presses, frames = 30) =>
    p.evaluate(
      ([presses, frames, nextSel, prevSel]) =>
        new Promise(res => {
          const out = [];
          let k = 0;
          const snap = () => {
            const stage = document.querySelector('.gj-lightbox .gd-stage');
            const img = stage?.querySelector('img');
            const caption = document.querySelector('.gj-lightbox .gj-scroll > small');
            out.push({
              img: !!img,
              alt: img?.alt || null,
              stageH: Math.round(stage.getBoundingClientRect().height),
              captionTop: Math.round(caption.getBoundingClientRect().top),
              caption: caption.textContent,
              counter: document.querySelector('.gj-lightbox footer span').textContent,
              note: !!stage.querySelector('.gd-stage-note')
            });
          };
          snap();
          for (const d of presses) (d > 0 ? eval(nextSel) : eval(prevSel)).click();
          const tick = () => {
            snap();
            if (++k < frames) requestAnimationFrame(tick);
            else res(out);
          };
          requestAnimationFrame(tick);
        }),
      [presses, frames, button('次へ'), button('前へ')]
    );
  const R = {count: n};
  // 開いて1枚目が出るまで待ち、先読みが落ち着くまで待つ
  await open(null, 0);
  await p.waitForTimeout(900);
  R.loadsAfterOpen = await p.evaluate(() => window.__loads.length);
  // ふつうの速さで送る（先読みが間に合う）
  R.forward = [];
  for (let i = 0; i < 4; i++) {
    R.forward.push(await trace([1], 12));
    await p.waitForTimeout(500);
  }
  // 戻る
  R.back = await trace([-1], 12);
  await p.waitForTimeout(500);
  // 先読みが間に合わない速さ：同じ瞬間に3回押す
  R.burst = await trace([1, 1, 1], 40);
  await p.waitForTimeout(600);
  await close();
  await p.waitForTimeout(300);
  R.released = await p.evaluate(() => document.querySelectorAll('.gj-lightbox').length === 0);
  // 読み込めない写真
  await p.evaluate(() => {
    window.__bad = [window.__items[0], {src: 'missing-photo.png', name: 'missing.png'}, window.__items[1]];
  });
  await p.evaluate(() => window.__lb.preview(window.plugin, window.__bad, 0));
  await p.waitForTimeout(900);
  R.bad = await trace([1], 40);
  await close();
  R.errors = errs;
  await b.close();

  const all = [...R.forward.flat(), ...R.back, ...R.burst];
  const same = list => list.every(x => x === list[0]);
  verdict('lightbox', R, [
    ['送る写真が5枚以上ある', () => R.count >= 5],
    ['開くと、いまの写真に加えて次の2枚を裏で読み込む（1枚目なので前はない）', () => R.loadsAfterOpen === 3],
    ['どのフレームでも写真が出ている（暗転しない）', () => all.every(f => f.img)],
    [
      'どのフレームでも写真の枠の高さとファイル名の位置が同じ',
      () => same(all.map(f => f.stageH)) && same(all.map(f => f.captionTop))
    ],
    [
      'ファイル名はいつも表示中の写真の名前（写真と一緒に切り替わる）',
      () => all.every(f => f.caption === f.alt)
    ],
    [
      '番号は押した次のフレームで変わる',
      () => [...R.forward, R.back, R.burst].every(t => t[1].counter !== t[0].counter)
    ],
    [
      'ふつうの速さで送ると、先読みが間に合い2フレーム以内に次の写真に切り替わる（読み込みに 250ms かかっても）',
      () =>
        [...R.forward, R.back].every(
          t => t[2].alt !== t[0].alt && t[2].counter.startsWith(t[2].alt.match(/\d+/)[0] + ' ')
        )
    ],
    [
      '連打したときは途中の写真を出さず、最後の位置の写真だけを出す',
      () => {
        const alts = [...new Set(R.burst.map(f => f.alt))];
        const last = R.burst.at(-1);
        return alts.length === 2 && last.counter.startsWith(last.alt.match(/\d+/)[0] + ' ');
      }
    ],
    [
      '読み込めない写真は案内を出し、枠とファイル名の位置は変わらない',
      () => {
        const last = R.bad.at(-1);
        return (
          last.note &&
          !last.img &&
          last.caption === 'missing.png' &&
          same(R.bad.map(f => f.captionTop)) &&
          same(R.bad.map(f => f.stageH))
        );
      }
    ],
    ['エラーが出ていない', () => R.errors.length === 0]
  ]);
})();
