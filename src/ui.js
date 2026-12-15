import {Modal, setIcon} from 'obsidian';
import {applyColors} from './colors.js';
import {nodePath} from './data.js';
import {savePhotos} from './download.js';
import {emojiText} from './emoji.js';
import {tr} from './i18n.js';
import {daysPlugin} from './state.js';
import {thumbs} from './thumbs.js';

export function disclose(details, prepare) {
  const summary = details.firstElementChild;
  let animation, want;
  summary.addEventListener('click', event => {
    if (event.target.closest('button,input,a')) return;
    event.preventDefault();
    // 閉じるときは即座に（写真の多い日でも重くならないように）、開くときだけ短く薄く出す
    if (details.open) {
      animation?.cancel();
      animation = null;
      details.open = false;
      return;
    }
    details.open = true;
    prepare?.();
    animation = motion(details.children[1], [{opacity: 0}, {opacity: 1}], 120);
    if (animation)
      animation.onfinish = () => {
        animation = null;
      };
  });
}
export function formatSize(n) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1000 && i < units.length - 1) {
    n /= 1000;
    i++;
  }
  return n.toLocaleString('ja-JP', {maximumFractionDigits: 2}) + ' ' + units[i];
}
export function highlight(node) {
  motion(
    node,
    [{backgroundColor: 'var(--background-modifier-hover)'}, {backgroundColor: 'transparent'}],
    320
  );
}
export function el(parent, tag, text = '', cls = '') {
  const node = document.createElement(tag);
  node.className = cls;
  emojiText(
    node,
    text,
    daysPlugin?.cfg?.emojiStyle === 'twemoji' && !['option', 'input', 'textarea'].includes(tag)
  );
  parent.appendChild(node);
  return node;
}
export function action(parent, label, fn, cls = '') {
  const b = el(parent, 'button', label, cls);
  b.type = 'button';
  // 見た目の役割クラスがないボタンには、基本のボタンの見た目（mg-command）を付ける。
  // 文字を後から入れるボタン（label が空）でも付け忘れないよう、クラスが何もないときは必ず付ける（v7.1.6）
  if (
    !cls.trim() ||
    (label &&
      !/(?:^| )(?:gj-line|gj-picker-item|gj-day-card|gj-tile|gj6-option|gj6-profile)(?: |$)/.test(cls))
  )
    b.classList.add('mg-command');
  b.onclick = async () => {
    try {
      await fn();
    } catch (e) {
      notify(e.message || String(e), {error: true});
    }
  };
  return b;
}
// ツールチップの決まり（v7.2.4）。Obsidian は aria-label の付いた要素にカーソルを乗せると黒いツールチップを出す。
// - 文字が見えている部品（文字のボタン・入力欄・選択欄）と写真そのものには出さない
// - アイコン・記号だけのボタンには役割を出す（tip）
// - 見た目では分からない情報を足すとき（カレンダーの日の部屋数など）だけ、例外として出す（tip）
// title（OS 標準のツールチップ）は使わない。二重に出たり、見た目がそろわなかったりするため
export function tip(node, text) {
  node.setAttribute('aria-label', text);
  node.removeAttribute('title');
  node.removeAttribute('aria-labelledby');
  return node;
}
// ツールチップを出さずに、読み上げ用の名前だけを付ける。名前は画面に出ない入れ物（body 直下の .gd-labels）の文字から取る
const labelIds = new WeakMap();
let labelSeq = 0;
export function quietName(node, text) {
  node.removeAttribute('aria-label');
  node.removeAttribute('title');
  const doc = node.ownerDocument;
  let ids = labelIds.get(doc);
  if (!ids) labelIds.set(doc, (ids = new Map()));
  let id = ids.get(text);
  if (!id || !doc.getElementById(id)) {
    let holder = doc.body.querySelector(':scope > .gd-labels');
    if (!holder) {
      holder = doc.createElement('div');
      holder.className = 'gd-labels';
      holder.hidden = true;
      doc.body.append(holder);
    }
    const span = doc.createElement('span');
    span.id = id = 'gd-label-' + ++labelSeq;
    span.textContent = text;
    holder.append(span);
    ids.set(text, id);
  }
  node.setAttribute('aria-labelledby', id);
  return node;
}
export function input(parent, type, value, label) {
  const x = el(parent, 'input');
  x.type = type;
  x.value = value ?? '';
  if (label) quietName(x, label);
  return x;
}
export function select(parent, items, value) {
  const s = el(parent, 'select');
  for (const [v, label] of items) el(s, 'option', label).value = v;
  s.value = value;
  return s;
}
// 写真を出す。<img> は中身を読めたと確かめるまで DOM に入れず、そのあいだは枠（親要素）だけが見える。
// 入れる位置は空のコメント（印）で覚えておく。印ごと消された（描き直された）ときは何も入れない。
const SLOT = 'gd-img';
export function thumb(parent, src, label, size) {
  if (!src) return;
  const img = document.createElement('img');
  img.alt = label;
  img.decoding = 'async';
  img.dataset.gdSrc = src;
  img.dataset.gdKey = size ? size + '|' + src : src;
  const slot = parent.appendChild(document.createComment(SLOT));
  parent.gdImage = img;
  watchImage(img, slot);
  const start = () => (size ? thumbs.apply(img, src, size) : (img.src = src));
  // さっきまで表示していた写真（タブの行き来など）は、待たずにその場で入れる。
  // ブラウザが読み込み済みの画像を持っていれば、src を入れた時点で読み終わっている
  if (shown.has(img.dataset.gdKey)) {
    start();
    if (img.complete && img.naturalWidth > 0) img.gdReady?.(true);
    return img;
  }
  whenNear(parent, () => {
    if (!slot.isConnected) return;
    start();
  });
  return img;
}
// 一度表示できた写真（キー：サイズ|元の src）
const shown = new Set();
// 画像（読み込み中のものも含む）があるか／取り除く
export function hasImage(node) {
  return !!node.querySelector('img') || [...node.childNodes].some(n => n.nodeType === 8 && n.data === SLOT);
}
export function dropImages(node) {
  for (const n of [...node.childNodes])
    if (n.nodeName === 'IMG' || (n.nodeType === 8 && n.data === SLOT)) n.remove();
}
// 画面に近づいてから読み込む（<img loading=lazy> は DOM の外では読み込まれないため、枠を見張る）。
// 「近づいた」は、スクロールする表示領域（.gj-main、モーダルの .gj-scroll、候補の一覧）の 400px 手前。
// ウィンドウ全体を基準にすると、表示領域の外は切り取られた扱いになり 400px の余白が効かない（v7.2.4 で直した）
const near = new WeakMap();
const NEAR_MARGIN = '400px 0px';
const SCROLLERS = '.gj-main, .gj-scroll, .gj6-options';
const nearObservers = new WeakMap();
let windowObserver = null;
function nearObserver(root) {
  const made = root ? nearObservers.get(root) : windowObserver;
  if (made) return made;
  const o = new IntersectionObserver(
    entries => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        o.unobserve(e.target);
        const fns = near.get(e.target) || [];
        near.delete(e.target);
        for (const f of fns) f();
      }
    },
    {root: root || null, rootMargin: NEAR_MARGIN}
  );
  if (root) nearObservers.set(root, o);
  else windowObserver = o;
  return o;
}
// 見張る相手が画面に入るまで待ってから、属する表示領域を決める（組み立て中の要素はまだ DOM の外にある）
export function nearRoot(target) {
  return target.isConnected ? target.closest(SCROLLERS) : null;
}
function whenNear(target, fn) {
  if (typeof IntersectionObserver === 'undefined') return fn();
  const fns = near.get(target);
  if (fns) return void fns.push(fn);
  near.set(target, [fn]);
  const attach = tries => {
    if (!near.has(target)) return;
    if (!target.isConnected && tries < 4) {
      if (tries === 0) queueMicrotask(() => attach(1));
      else requestAnimationFrame(() => attach(tries + 1));
      return;
    }
    // 最後まで DOM の外なら、これまでどおりウィンドウ基準で見張る（DOM に入れば読み込まれる）
    const root = nearRoot(target),
      before = watching.get(target);
    if (before && before !== root) nearObserver(before).unobserve(target);
    watching.set(target, root);
    nearObserver(root).observe(target);
  };
  attach(0);
}
// 見張っている相手ごとの表示領域（null はウィンドウ）
const watching = new WeakMap();
// 使い回す要素（部屋カードなど）を別の表示領域に付け直したとき、読み込み待ちの写真を新しい表示領域で見張り直す。
// 前の表示領域（描き直しで消えた .gj-main）の見張りは、もう反応しないため（v8.1.0 で直した）
export function rewatch(node) {
  if (typeof IntersectionObserver === 'undefined' || !near.has(node)) return;
  const fns = near.get(node);
  const before = watching.get(node);
  if (before !== undefined) nearObserver(before).unobserve(node);
  watching.delete(node);
  near.delete(node);
  for (const f of fns) whenNear(node, f);
}
// 読み込みを見張る。「表示してよい」のは、読み込み完了かつ naturalWidth > 0 を確かめたときだけ。
// - slot（印）があれば、そのときに初めて <img> を DOM に入れる（それまでは画像切れも alt の文字も出ようがない）
// - slot なしで呼ばれたとき（DOM にある画像）は、インラインの visibility で隠しておく
// - 一時的に読めないときは、間隔をあけて数回読み直す。最後まで読めなければ 'gd-giveup' を出す
const RETRY_DELAYS = [500, 1500, 3000, 6000];
export function watchImage(img, slot) {
  let started = 0,
    tries = 0;
  img.dataset.gdState = 'loading';
  if (!slot) img.classList.add('gd-img-wait');
  const alive = () => (slot ? slot.isConnected : img.isConnected);
  const show = instant => {
    if (slot) {
      // 組み立て中（まだ画面に付いていない）の枠にも入れてよい
      if (!slot.parentNode) return;
      slot.replaceWith(img);
      slot = null;
    }
    if (instant === true || performance.now() - started < 80) img.dataset.gdInstant = '';
    img.classList.remove('gd-img-wait');
    img.dataset.gdState = 'ready';
    if (img.dataset.gdKey) {
      if (shown.size > 3000) shown.clear();
      shown.add(img.dataset.gdKey);
    }
  };
  img.gdReady = show;
  const fail = () => {
    const src = img.getAttribute('src');
    if (!src) return;
    img.dataset.gdState = 'error';
    if (!slot) img.classList.add('gd-img-wait');
    if (tries >= RETRY_DELAYS.length) {
      slot?.remove();
      img.dispatchEvent(new Event('gd-giveup'));
      return;
    }
    setTimeout(() => {
      if (!alive() || img.getAttribute('src') !== src) return;
      img.dataset.gdState = 'loading';
      img.removeAttribute('src');
      img.src = src;
    }, RETRY_DELAYS[tries++]);
  };
  // 読み込みを始めた時刻（すぐ読めた画像はフェードインしない）
  new MutationObserver((_, o) => {
    if (img.getAttribute('src')) {
      started = performance.now();
      o.disconnect();
    }
  }).observe(img, {attributes: true, attributeFilter: ['src']});
  img.addEventListener('load', () => (img.naturalWidth > 0 ? show() : fail()));
  img.addEventListener('error', fail);
  return img;
}
// Obsidian 1.15 は終了時に画面の写し（起動スナップショット）を保存し、次の起動中に表示する。
// 写しの中の画像は読めないので、終了の直前に写真の src を外しておく（終了しなかったときは戻す）
export function prepareForSnapshot(root) {
  const imgs = [...root.querySelectorAll('img[data-gd-state]')];
  for (const img of imgs) {
    img.dataset.gdHeld = img.getAttribute('src') || '';
    img.removeAttribute('src');
    img.removeAttribute('srcset');
    img.dataset.gdAlt = img.alt;
    img.alt = '';
  }
  return () => {
    for (const img of imgs) {
      if (!img.isConnected || !('gdHeld' in img.dataset)) continue;
      img.alt = img.dataset.gdAlt || '';
      if (img.dataset.gdHeld) img.src = img.dataset.gdHeld;
      delete img.dataset.gdHeld;
      delete img.dataset.gdAlt;
    }
  };
}
// 選ぶ印（チェックボックス）をマウスで押したときは、押したあとに選択の枠（フォーカスの線）を残さない。
// キーボード（Tab・Space）で選んだときだけ線が出るので、見た目がそろう（v8.1.0）
export function pointerPick(target) {
  let pointer = 0;
  target.addEventListener('pointerdown', () => (pointer = Date.now()), true);
  target.addEventListener('change', e => {
    if (Date.now() - pointer < 1500 && e.target instanceof HTMLInputElement)
      requestAnimationFrame(() => e.target.blur());
  });
}
// ダイアログを閉じるときも、開くとき（styles.css の gd-modal-in）と同じくらい短く、薄れて消える（v8.1.0）。
// 閉じる処理（onClose など）は待たせずにすぐ済ませ、見た目だけを写し（中身は押せない）で消していく
// Obsidian のダイアログの閉じ方。× は Obsidian が、開いたときの close を直接呼ぶ（ダイアログに付けた閉じ方を通らない）ので、
// gogh days のダイアログ（gdFade を持つもの）だけ、元の close を gogh days の閉じ方に回す。ほかのプラグインのダイアログには触らない
const nativeClose = Modal.prototype.close;
export function installModalClose() {
  if (Modal.prototype.close?.gdPatched) return () => {};
  const patched = function (...args) {
    return this.gdFade && !this.gdClosing ? this.gdFade(...args) : nativeClose.apply(this, args);
  };
  patched.gdPatched = true;
  Modal.prototype.close = patched;
  return () => {
    if (Modal.prototype.close === patched) Modal.prototype.close = nativeClose;
  };
}
// ダイアログを閉じるときの動き（v8.1.0）。× を押しても、外を押しても、下の「閉じる」でも同じ
function leaveMotion(modal) {
  if (modal.gdLeave) return;
  modal.gdLeave = true;
  // そのダイアログ自身の close（閉じたあとの処理を足しているものもある）を、閉じる処理として呼ぶ
  const own = modal.close;
  const close = (...args) => own.apply(modal, args);
  const leave = (...args) => {
    if (modal.gdClosing || modal.gdHeld) return;
    modal.gdClosing = true;
    const container = modal.containerEl,
      win = container?.ownerDocument?.defaultView;
    const still = !!container?.isConnected && !win?.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // 写真を大きく見る画面は、写しを作らず、その場で写真を元の場所へ縮めて戻し、戻り終わってから閉じる（gdHold）。
    // 写真を別の場所へ付け替えると、Obsidian では大きい写真の描き直しが起きて、一瞬何も映らなくなるため
    const hold = still ? modal.gdHold?.() || 0 : 0;
    if (hold) {
      modal.gdClosing = false;
      modal.gdHeld = true;
      setTimeout(() => {
        modal.gdClosing = true;
        try {
          close(...args);
        } finally {
          modal.gdClosing = modal.gdHeld = false;
        }
      }, hold);
      return;
    }
    const ghost = still ? container.cloneNode(true) : null;
    // 写しの写真は読み込み直し（展開し直し）になり、最初の数コマ抜けることがあるので、
    // 閉じたあとに本物の写真（展開済み）を写しへ移す
    const reals = ghost ? [...container.querySelectorAll('img')] : [];
    let result;
    try {
      result = close(...args);
    } finally {
      modal.gdClosing = false;
    }
    if (!ghost || container.isConnected) return result;
    ghost.classList.add('gd-leaving');
    [...ghost.querySelectorAll('img')].forEach((copy, k) => {
      const real = reals[k];
      if (real && !real.isConnected) copy.replaceWith(real);
    });
    ghost.removeAttribute('id');
    ghost.querySelectorAll('[id]').forEach(x => x.removeAttribute('id'));
    ghost.querySelectorAll('video').forEach(v => v.removeAttribute('src'));
    container.ownerDocument.body.append(ghost);
    const box = ghost.querySelector('.modal'),
      bg = ghost.querySelector('.modal-bg');
    const ease = {duration: 140, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards'};
    const a = box?.animate?.([{opacity: 1}, {opacity: 0, transform: 'translateY(4px) scale(.99)'}], ease);
    bg?.animate?.([{opacity: getComputedStyle(bg).opacity}, {opacity: 0}], ease);
    if (a) a.onfinish = a.oncancel = () => ghost.remove();
    else ghost.remove();
    setTimeout(() => ghost.remove(), 400);
    return result;
  };
  // gdClose は写真を大きく見る画面が後片付けに使っている名前なので、別の名前にする
  modal.close = modal.gdFade = leave;
  // × を押したときは、Obsidian の処理より先に受け取って、同じ閉じ方にする（念のため）
  modal.containerEl?.addEventListener(
    'click',
    e => {
      if (!e.target.closest?.('.modal-close-button')) return;
      e.preventDefault();
      e.stopPropagation();
      leave();
    },
    true
  );
}
export function dialog(modal, title) {
  modal.modalEl.classList.add('gj-modal');
  leaveMotion(modal);
  const plugin = modal.p || daysPlugin;
  if (plugin) applyColors(modal.modalEl, plugin);
  modal.titleEl.setText(title);
  const root = modal.contentEl;
  root.classList.add('gj');
  root.replaceChildren();
  const body = el(root, 'div', '', 'gj-scroll');
  const foot = el(root, 'footer', '', 'gj-foot');
  return {body, foot};
}
export function field(parent, label, type, value) {
  const wrap = el(parent, 'label', '', 'gj-field');
  el(wrap, 'span', label);
  return input(wrap, type, value, label);
}
export function miniDialog(p, title, draw) {
  const m = new Modal(p.app);
  m.p = p;
  m.onOpen = () => {
    const {body, foot} = dialog(m, title);
    m.modalEl.classList.add('gj-small');
    draw(body, foot, m);
  };
  m.open();
  return m;
}
// 飛び出したもの（⋯ のメニュー・その他・色の編集）を閉じるときの動き（v8.1.0）。
// 開くとき（0.14秒）より短い 0.1秒で、すっと薄くして消す。閉じている間は押せない。
// 「視差効果を減らす」が有効なときは、これまでどおりすぐ消す
export function floatOut(node, done) {
  const win = node?.ownerDocument?.defaultView;
  if (!node?.animate || !node.isConnected || win.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    done();
    return;
  }
  node.classList.add('gd-closing');
  const anim = node.animate(
    [
      {opacity: 1, transform: 'none'},
      {opacity: 0, transform: 'translateY(-2px)'}
    ],
    {duration: 100, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards'}
  );
  let finished = false;
  anim.onfinish = anim.oncancel = () => {
    if (finished) return;
    finished = true;
    done();
    node.classList.remove('gd-closing');
    anim.cancel();
  };
}
// 「その他」などの details のメニューを、閉じる動きを付けて閉じる
export function closeFloat(details) {
  const pop = details?.open && details.querySelector(':scope > div');
  if (!pop) {
    if (details) details.open = false;
    return;
  }
  floatOut(pop, () => (details.open = false));
}
export function motion(node, frames, duration = 160) {
  if (!node?.animate || node.ownerDocument.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches)
    return;
  return node.animate(frames, {duration, easing: 'cubic-bezier(.2,.7,.25,1)'});
}
// 先頭へ戻る（v7.2.0 で確定）：距離にかかわらず約 0.26 秒で、減速してぴたりと止まる。
// - 遠いときは、先頭の手前（1画面の 3/4、240〜600px）まで一瞬で移り、残りだけを滑らせる（写真が大量に流れない）
// - 途中でホイール・トラックパッド・タッチ・キー・スクロールバーの操作があれば、その場で止める
// - 「視差効果を減らす」が有効なときは、一瞬で移る
export const GLIDE = {duration: 260, minLead: 240, maxLead: 600, leadRatio: 0.75};
const easeOutQuart = t => 1 - (1 - t) ** 4;
export function glideToTop(scroller, {onDone} = {}) {
  scroller.gdGlideStop?.();
  const win = scroller.ownerDocument.defaultView,
    start = scroller.scrollTop;
  const finish = () => onDone?.();
  if (start <= 0 || win.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    scroller.scrollTop = 0;
    return finish();
  }
  const lead = Math.min(
    start,
    Math.max(GLIDE.minLead, Math.min(GLIDE.maxLead, scroller.clientHeight * GLIDE.leadRatio))
  );
  // なめらかスクロールの設定は、動かしているあいだだけクラスで止める
  scroller.classList.add('gd-glide-instant');
  if (start > lead) scroller.scrollTop = lead;
  const from = scroller.scrollTop;
  let frame = 0,
    t0 = 0;
  const events = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
  const stop = () => {
    win.cancelAnimationFrame(frame);
    for (const e of events) scroller.removeEventListener(e, interrupt, true);
    win.removeEventListener('keydown', interrupt, true);
    scroller.classList.remove('gd-glide-instant');
    scroller.gdGlideStop = null;
  };
  // 手で動かし始めたら、そこで止める（止めた位置から手の操作に任せる）
  const interrupt = () => stop();
  for (const e of events) scroller.addEventListener(e, interrupt, {capture: true, passive: true});
  win.addEventListener('keydown', interrupt, {capture: true, passive: true});
  scroller.gdGlideStop = stop;
  const step = now => {
    t0 ||= now;
    const t = Math.min(1, (now - t0) / GLIDE.duration);
    scroller.scrollTop = Math.round(from * (1 - easeOutQuart(t)));
    if (t < 1) frame = win.requestAnimationFrame(step);
    else {
      stop();
      finish();
    }
  };
  frame = win.requestAnimationFrame(step);
}
// 共通メニュー：押した場所のすぐ近くに、全体を一度だけ短く動かして出す（項目はすぐ押せる）。
export let openMenu = null;
export function popMenu(anchor, build, label = '') {
  if (openMenu?.anchor === anchor) {
    openMenu.close();
    return;
  }
  openMenu?.close();
  const doc = anchor.ownerDocument,
    win = doc.defaultView,
    menu = doc.createElement('div');
  menu.className = 'gj gd-menu';
  menu.setAttribute('role', 'menu');
  if (label) quietName(menu, label);
  if (daysPlugin) applyColors(menu, daysPlugin);
  const items = () => [...menu.querySelectorAll('button:not(:disabled)')];
  const close = (restore = false) => {
    if (!menu.isConnected || menu.classList.contains('gd-closing')) return;
    floatOut(menu, () => menu.remove());
    doc.removeEventListener('pointerdown', away, true);
    doc.removeEventListener('keydown', keys, true);
    win.removeEventListener('resize', dismiss);
    doc.removeEventListener('scroll', dismiss, true);
    anchor.setAttribute('aria-expanded', 'false');
    if (openMenu?.menu === menu) openMenu = null;
    if (restore && anchor.isConnected) anchor.focus({preventScroll: true});
  };
  const dismiss = e => {
    if (e?.type === 'scroll' && menu.contains(e.target)) return;
    close();
  };
  const away = e => {
    if (!menu.contains(e.target) && !anchor.contains(e.target)) close();
  };
  const keys = e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
      return;
    }
    if (e.key === 'Tab') {
      close();
      return;
    }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      const list = items(),
        i = list.indexOf(doc.activeElement);
      list[
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? list.length - 1
            : (i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length
      ]?.focus();
    }
  };
  const add = (text, fn, cls = '') => {
    const b = action(
      menu,
      text,
      async () => {
        close(true);
        await fn();
      },
      ('gd-menu-item ' + cls).trim()
    );
    b.setAttribute('role', 'menuitem');
    return b;
  };
  build({
    menu,
    add,
    close,
    info: () => el(menu, 'div', '', 'gd-menu-info'),
    separator: () => el(menu, 'hr', '', 'gd-menu-sep')
  });
  // 危険な操作（赤）の直前には必ず区切り線。続く区切り線・端の区切り線は除く。
  for (const item of menu.querySelectorAll('.gj61-danger')) {
    const prev = item.previousElementSibling;
    if (prev && !prev.matches('.gd-menu-sep,.gj61-danger')) {
      const hr = doc.createElement('hr');
      hr.className = 'gd-menu-sep';
      item.before(hr);
    }
  }
  {
    let prev = null;
    for (const c of [...menu.children]) {
      if (c.matches('.gd-menu-sep') && (!prev || prev.matches('.gd-menu-sep'))) c.remove();
      else prev = c;
    }
    if (menu.lastElementChild?.matches('.gd-menu-sep')) menu.lastElementChild.remove();
  }
  doc.body.append(menu);
  const a = anchor.getBoundingClientRect(),
    m = menu.getBoundingClientRect(),
    vw = win.innerWidth,
    vh = win.innerHeight;
  const below = a.bottom + 4 + m.height <= vh - 8 || a.top - 4 - m.height < 8;
  const left = a.left + m.width > vw - 8 ? Math.max(8, a.right - m.width) : a.left;
  menu.style.setProperty(
    '--gd-menu-top',
    Math.max(8, below ? Math.min(a.bottom + 4, vh - 8 - m.height) : a.top - 4 - m.height) + 'px'
  );
  menu.style.setProperty('--gd-menu-left', left + 'px');
  menu.dataset.side = below ? 'below' : 'above';
  motion(
    menu,
    [
      {opacity: 0, transform: 'translateY(' + (below ? -4 : 4) + 'px)'},
      {opacity: 1, transform: 'none'}
    ],
    140
  );
  anchor.setAttribute('aria-haspopup', 'menu');
  anchor.setAttribute('aria-expanded', 'true');
  doc.addEventListener('pointerdown', away, true);
  doc.addEventListener('keydown', keys, true);
  win.addEventListener('resize', dismiss);
  doc.addEventListener('scroll', dismiss, true);
  items()[0]?.focus({preventScroll: true});
  return (openMenu = {anchor, menu, close});
}
// 共通の通知：画面下から少し浮かんで現れ、静かに薄れて消える。カーソルやフォーカスがある間は消えない。
// gogh days のトースト（Obsidian 標準の通知の代わり）。画面の右上に、種類の分かるアイコンと色の帯を付けて出す
// - kind：success（完了・既定）／info（お知らせ）／warning（注意）／error（失敗）／progress（進行中。自動では消えない）
// - すべてに × を付ける。アクションのボタンを押したら、すぐ閉じる
// - 表示時間：ふつう 3 秒、アクション付き 5 秒、失敗 6 秒（長い文は少し延ばす）。カーソルを乗せているあいだは止める
// 色の丸（styles.css）の中に描く印だけ。丸い枠は丸の背景が受け持つ（v8.1.0）
const TOAST_ICONS = {
  success: ['M20 6 9 17l-5-5'],
  info: ['M12 16v-5', 'M12 8h.01'],
  warning: ['M12 7v6', 'M12 17h.01'],
  error: ['m17 7-10 10', 'm7 7 10 10'],
  progress: ['M21 12a9 9 0 1 1-6.219-8.56']
};
function toastIcon(parent, kind) {
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('gd-toast-icon');
  for (const d of TOAST_ICONS[kind] || TOAST_ICONS.info) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  parent.append(svg);
}
export function toastDuration(message, actions = 0, kind = 'success') {
  const base = kind === 'error' ? 6000 : actions ? 5000 : 3000;
  const extra = Math.max(0, [...String(message)].length - 30) * 50;
  return base + Math.min(extra, 4000);
}
// 右上の置き場所：タブの列の下。ダイアログ（拡大表示など）が開いているあいだは、その閉じるボタンの下にずらす。
// 閉じるボタンは画面上の実際の位置（getBoundingClientRect）で測る。テーマや Obsidian の版で作りが違っても避けられるよう、
// 閉じるボタンらしい要素が見つからないときは、ダイアログの上端から見出しの高さ分（56px）下を基準にする。
// ダイアログが通知の列にかからないとき（右に通知の入る空きがあるとき）は避けない（v8.1.0）
const CLOSE_LIKE = '.modal-close-button, [class*="close"], [aria-label="Close"], [aria-label="閉じる"]';
export function toastTop(doc) {
  const head = doc.querySelector(
    '.mod-root .workspace-tab-header-container, .workspace-tab-header-container'
  );
  let top = Math.max(12, (head?.getBoundingClientRect().bottom || 40) + 12);
  // 通知の列（右端から 16px、幅 352px まで）。ダイアログと横に重ならなければ、いつもの右上のまま（v8.1.0）
  const width = doc.defaultView?.innerWidth || 0,
    column = width - 16 - Math.min(352, width - 32);
  for (const modal of doc.querySelectorAll('.modal-container .modal, .modal')) {
    const m = modal.getBoundingClientRect();
    if (!m.width || !m.height || modal.closest('.gd-toast')) continue;
    if (width && m.right <= column - 8) continue;
    let bottom = m.top + 56;
    for (const close of modal.parentElement?.querySelectorAll(CLOSE_LIKE) || []) {
      const r = close.getBoundingClientRect();
      // ダイアログの上のほうにあるものだけ（下の列のボタンなどは除く）
      if (r.width && r.height && r.top < m.top + 120) bottom = Math.max(bottom, r.bottom);
    }
    top = Math.max(top, bottom + 12);
  }
  return Math.round(top);
}
function placeToasts(layer) {
  const top = toastTop(layer.ownerDocument) + 'px';
  if (layer.style.getPropertyValue('--gd-toast-top') !== top) layer.style.setProperty('--gd-toast-top', top);
}
// 表示中は、ダイアログの開閉（DOM の変化）と、開くときのアニメーションの終わりにも追従する
let toastWatch = null;
function watchToasts(layer) {
  if (toastWatch) return;
  const doc = layer.ownerDocument;
  let queued = false;
  const update = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      placeToasts(layer);
    });
  };
  const observer =
    typeof MutationObserver !== 'undefined'
      ? new MutationObserver(records => {
          if (records.some(r => r.target !== layer && !layer.contains(r.target))) update();
        })
      : null;
  observer?.observe(doc.body, {childList: true, subtree: true});
  const timer = setInterval(update, 250);
  doc.defaultView.addEventListener('resize', update);
  toastWatch = {
    disconnect() {
      observer?.disconnect();
      clearInterval(timer);
      doc.defaultView.removeEventListener('resize', update);
    }
  };
}
export function toast(message, actions = [], {duration, error = false, kind} = {}) {
  const doc = document;
  kind = error ? 'error' : kind || 'success';
  let layer = doc.querySelector('.gd-toast-layer');
  if (!layer) {
    layer = doc.createElement('div');
    layer.className = 'gd-toast-layer';
    doc.body.append(layer);
  }
  const box = doc.createElement('div');
  box.className = 'gj gd-toast gd-toast-' + kind;
  box.setAttribute('role', kind === 'error' || kind === 'warning' ? 'alert' : 'status');
  if (daysPlugin) applyColors(box, daysPlugin);
  toastIcon(box, kind);
  const main = el(box, 'div', '', 'gd-toast-main');
  el(main, 'span', message, 'gd-toast-text');
  if (duration === undefined)
    duration = kind === 'progress' ? 0 : toastDuration(message, actions.length, kind);
  let timer = 0,
    left = duration,
    started = 0,
    hover = false,
    focus = false;
  const close = () => {
    clearTimeout(timer);
    if (!box.isConnected || box.dataset.closing) return;
    box.dataset.closing = '1';
    const done = () => {
      box.remove();
      if (!layer.children.length) {
        toastWatch?.disconnect();
        toastWatch = null;
      }
    };
    const a = motion(box, [{opacity: 1}, {opacity: 0, transform: 'translateX(8px)'}], 180);
    if (a) a.onfinish = done;
    else done();
  };
  const sync = () => {
    if (!duration) return;
    if (hover || focus) {
      if (started) {
        clearTimeout(timer);
        left -= Date.now() - started;
        started = 0;
      }
    } else if (!started) {
      started = Date.now();
      timer = setTimeout(close, Math.max(1200, left));
    }
  };
  if (actions.length) {
    const row = el(main, 'div', '', 'gd-toast-actions');
    for (const [label, fn] of actions)
      action(
        row,
        label,
        async () => {
          close();
          await fn();
        },
        'gd-toast-action'
      );
  }
  const x = action(box, '', close, 'gd-toast-close');
  setIcon(x, 'x');
  tip(x, tr('閉じる'));
  box.addEventListener('pointerenter', () => {
    hover = true;
    sync();
  });
  box.addEventListener('pointerleave', () => {
    hover = false;
    sync();
  });
  box.addEventListener('focusin', () => {
    focus = true;
    sync();
  });
  box.addEventListener('focusout', e => {
    if (!box.contains(e.relatedTarget)) {
      focus = false;
      sync();
    }
  });
  // 新しいものを上に積む（多くても3つまで）
  layer.prepend(box);
  while (layer.children.length > 3) layer.lastElementChild.remove();
  placeToasts(layer);
  watchToasts(layer);
  motion(
    box,
    [
      {opacity: 0, transform: 'translateX(12px)'},
      {opacity: 1, transform: 'none'}
    ],
    200
  );
  sync();
  return {close, box};
}
// Obsidian 標準の通知の代わり（gogh days のトーストに出す）
export function notify(message, options = {}) {
  return toast(message, [], options);
}
// 更新・巻き戻しのあとに出す。Obsidian の再読み込みが必要なことを、画面中央のダイアログではっきり伝える
export function reloadDialog(p, title, message = tr('反映するには、Obsidian を再読み込みしてください。')) {
  return miniDialog(p, title, (body, foot, m) => {
    m.modalEl.classList.add('gd-reload');
    el(body, 'p', message);
    const canReload = !!p.app.commands?.commands?.['app:reload'];
    if (!canReload) el(body, 'p', tr('Obsidian を一度終了して、もう一度開いてください。'), 'gj-muted');
    action(foot, tr('あとで'), () => m.close(), 'gj-sub');
    if (canReload)
      action(
        foot,
        tr('今すぐ再読み込み'),
        () => {
          m.close();
          p.app.commands.executeCommandById('app:reload');
        },
        'mod-cta'
      );
  });
}
export function undoLabel(u) {
  return u?.count && u?.newRooms?.length && u.newRooms.length === u.rooms?.length
    ? tr('{0}枚の記録を取り消す', u.count)
    : tr('元に戻す');
}
export function heartIcon(button) {
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg'),
    shape = document.createElementNS(ns, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  shape.setAttribute(
    'd',
    'M12 20.2C10.5 19.1 3 14.4 3 8.8a4.8 4.8 0 0 1 9-2.2 4.8 4.8 0 0 1 9 2.2c0 5.6-7.5 10.3-9 11.4Z'
  );
  svg.append(shape);
  button.append(svg);
  return button;
}
export function preview(p, items, index, extra, origin) {
  if (!items.length) return;
  const opener = origin || document.activeElement;
  let full,
    first = true;
  const source = () => {
    const nearby = opener?.closest('.gj-album,.gj-grid') || opener;
    const tile =
      items[index]?.key &&
      opener
        ?.closest('.gd-wall-grid,.gd-all-favorites')
        ?.querySelector('[data-favorite-key="' + CSS.escape(items[index].key) + '"] img');
    if (tile) return tile;
    const reviewImage =
      items[index]?.hash && nearby?.querySelector('[data-hash="' + CSS.escape(items[index].hash) + '"] img');
    if (reviewImage) return reviewImage;
    const specific =
      items[index]?.path &&
      nearby?.querySelector('[data-gd-path="' + CSS.escape(items[index].path) + '"] img');
    return specific || [...(nearby?.querySelectorAll('img') || [])].find(i => i.src === full?.src);
  };
  const transform = (a, b) =>
    'translate(' +
    (a.x + a.width / 2 - b.x - b.width / 2) +
    'px,' +
    (a.y + a.height / 2 - b.y - b.height / 2) +
    'px) scale(' +
    Math.min(a.width / b.width, a.height / b.height) +
    ')';
  // img の箱のうち、写真そのものが映っている部分（object-fit: contain）。広がる・戻る大きさは、箱ではなく写真で合わせる
  const fit = (img, r) => {
    const w = img.naturalWidth,
      h = img.naturalHeight;
    if (!w || !h) return r;
    const k = Math.min(r.width / w, r.height / h);
    return {x: r.x + (r.width - w * k) / 2, y: r.y + (r.height - h * k) / 2, width: w * k, height: h * k};
  };
  // 広がる・戻る間は、ページ側の元のサムネイルを隠す（写真がそこから出て、そこへ戻っていくように見える。2枚に見えない）
  const hidden = new Set();
  const hide = (node, ms) => {
    if (!node?.classList) return;
    node.classList.add('gd-zoom-source');
    hidden.add(node);
    setTimeout(() => {
      node.classList.remove('gd-zoom-source');
      hidden.delete(node);
    }, ms);
  };
  let stage,
    closing = false;
  const m = new Modal(p.app);
  // 閉じるとき（×・外・Esc・スペース）：写真は付け替えず、その場で元のサムネイルの場所へ縮めて戻す。
  // 戻る途中はくっきり見せたまま、サムネイルに重なる直前（55%）から薄れ、同じころに元のサムネイルを出して重ねて入れ替える。
  // 枠・ファイル名・下の操作と後ろの暗い背景は、そのあいだに薄れる。戻り終わってから本当に閉じる（leaveMotion の gdHold）
  const BACK = {duration: 180, easing: 'cubic-bezier(.25,0,.2,1)'};
  m.gdHold = () => {
    const photo = full?.isConnected ? full : null;
    const target = photo && source();
    const box = photo?.getBoundingClientRect();
    const to = target?.isConnected ? target.getBoundingClientRect() : null;
    const page = m.containerEl.ownerDocument.documentElement;
    const onScreen =
      to?.width &&
      to.height &&
      to.bottom > 0 &&
      to.right > 0 &&
      to.top < page.clientHeight &&
      to.left < page.clientWidth;
    closing = true;
    // 閉じている間は押せない（下の操作・前へ／次へが反応しない）
    m.containerEl.classList.add('gd-leaving');
    const bg = m.containerEl.querySelector('.modal-bg');
    bg?.animate([{opacity: getComputedStyle(bg).opacity}, {opacity: 0}], {
      duration: 160,
      easing: 'ease-out',
      fill: 'forwards'
    });
    if (!onScreen || !box?.width) {
      // 元の場所が見えないとき（消した・画面の外）は、ほかのダイアログと同じく、その場で薄れて消える
      m.modalEl.animate([{opacity: 1}, {opacity: 0, transform: 'translateY(4px) scale(.99)'}], {
        duration: 140,
        easing: 'cubic-bezier(.4,0,1,1)',
        fill: 'forwards'
      });
      return 140;
    }
    // 開いている途中で閉じたときは、今見えている大きさから戻す
    const now = getComputedStyle(photo).transform;
    stage.querySelectorAll('img').forEach(i => i !== photo && i.remove());
    photo.getAnimations().forEach(a => a.cancel());
    m.modalEl.classList.add('gd-zoom-close');
    photo.animate(
      [{transform: now && now !== 'none' ? now : 'none'}, {transform: transform(to, fit(photo, box))}],
      {...BACK, fill: 'forwards'}
    );
    photo.animate([{opacity: 1}, {opacity: 1, offset: 0.55}, {opacity: 0}], {
      duration: BACK.duration,
      fill: 'forwards'
    });
    hide(target, BACK.duration * 0.55);
    return BACK.duration;
  };
  m.onClose = () => {
    m.gdClose?.();
    for (const node of hidden) node.classList.remove('gd-zoom-source');
    hidden.clear();
    const target = source();
    const replacement =
      items[index]?.key &&
      document.querySelector('[data-favorite-key="' + CSS.escape(items[index].key) + '"]');
    const restore = target?.closest('button,[tabindex]') || replacement || opener;
    if (restore?.isConnected) restore.focus({preventScroll: true});
  };
  m.onOpen = () => {
    const {body, foot} = dialog(m, tr('写真'));
    m.modalEl.classList.add('gj-lightbox');
    // 写真は固定の枠（stage）に収める。読み込み中でも枠は潰れず、ファイル名と下の操作の列は動かない（v7.2.4）
    stage = el(body, 'div', '', 'gd-stage');
    const caption = el(body, 'small');
    // ダウンロードは下の操作の列に置く（⋯ の左）。保管庫の写真のときだけ出す
    let current = null;
    m.scope.register(['Mod'], 's', e => {
      e.preventDefault();
      if (current) savePhotos(p, [current]);
      return false;
    });
    // 番号と前へ／次へは、押した瞬間に更新する（押したことが伝わる）。写真・ファイル名・写真ごとの操作は、
    // 次の写真の読み込みと展開が終わってから一緒に切り替える。それまでは前の写真を出したまま（暗転させない）
    const prev = action(foot, tr('‹ 前へ'), () => step(-1));
    const counter = el(foot, 'span');
    const next = action(foot, tr('次へ ›'), () => step(1));
    let target = index,
      direction = 1,
      token = 0,
      open = true;
    const chrome = () => {
      prev.disabled = target === 0;
      next.disabled = target === items.length - 1;
      counter.textContent = target + 1 + ' / ' + items.length;
    };
    // 前後の写真を裏で読み込み、展開まで済ませておく（今の写真の前後1枚と、進んでいる方向の2枚先まで）
    const cache = new Map();
    const prepare = i => {
      const x = items[i];
      if (!x?.src) return Promise.resolve(null);
      const made = cache.get(x.src);
      if (made) return made.job;
      const img = document.createElement('img');
      img.alt = x.name;
      img.decoding = 'async';
      img.dataset.gdSrc = img.dataset.gdKey = x.src;
      img.dataset.gdState = 'loading';
      const job = new Promise(res => {
        const failed = () => {
          // 読めなかった写真は覚えておかない（次に来たときにもう一度読む）
          if (cache.get(x.src)?.img === img) cache.delete(x.src);
          img.dataset.gdState = 'error';
          res(null);
        };
        img.onerror = failed;
        img.onload = () =>
          (img.decode ? img.decode() : Promise.resolve())
            .catch(() => {})
            .then(() => {
              if (!(img.naturalWidth > 0)) return failed();
              img.dataset.gdState = 'ready';
              if (shown.size > 3000) shown.clear();
              shown.add(x.src);
              res(img);
            });
      });
      img.src = x.src;
      cache.set(x.src, {img, job});
      return job;
    };
    const keepAround = i => {
      const wanted = new Set([i - 1, i, i + 1, i + 2 * direction].map(k => items[k]?.src).filter(Boolean));
      for (const [src, {img}] of cache)
        if (!wanted.has(src) && img !== full) {
          img.removeAttribute('src');
          cache.delete(src);
        }
      for (const k of [i + direction, i - direction, i + 2 * direction])
        if (k >= 0 && k < items.length) prepare(k);
    };
    // 開くときに写真がサムネイルの場所から広がる動き。広がっている間は、画面の枠・ファイル名・下の操作を隠し、
    // 写真だけが背景の上を広がる（枠の内側の余白が縮んでいくのが見えない）。広がり終わったら枠をそっと出す
    // 動き出しは穏やかに、あとは減速してぴたりと止まる（最初の1コマで一気に大きくならない）
    const zoomTiming = {duration: 200, easing: 'cubic-bezier(.2,0,0,1)'};
    const settle = () => m.modalEl.classList.remove('gd-zoom-open');
    const zoomIn = (node, from) =>
      requestAnimationFrame(() => {
        // 差し替えで外れた写真（サムネイルの代わり）は何もしない。差し替えた側が締めくくる
        if (!node.isConnected) return;
        const r = node.getBoundingClientRect(),
          f = from.getBoundingClientRect();
        if (!r.width || !r.height || !f.width) return settle();
        node._rect = r;
        const frames = [
          {transform: transform(f, fit(node, r)), opacity: 0.9},
          {transform: 'none', opacity: 1}
        ];
        const anim = node.animate(frames, zoomTiming);
        node.gdZoom = {frames, timing: zoomTiming, anim};
        hide(from, zoomTiming.duration);
        // 写真がほぼ広がったころ（0.1秒、9割ほど）から枠を出しはじめ、写真と重ねて出しきる（後から出てくる感じにしない）
        setTimeout(settle, 100);
      });
    const render = (i, img) => {
      const x = items[i];
      index = i;
      current = x.file || thumbs.files.get(x.src) || null;
      caption.textContent = x.name;
      const opening = first;
      first = false;
      if (img) {
        const standIn = opening && stage.querySelector('img.gd-stand-in');
        full = img;
        // サムネイルの代わりが広がっている途中なら、大きい写真を上に重ね、描かれてから代わりを外す（一瞬消えない）
        if (standIn?.gdZoom && standIn.gdZoom.anim.playState === 'running') {
          stage.append(img);
          requestAnimationFrame(() => requestAnimationFrame(() => standIn.remove()));
        } else stage.replaceChildren(img);
        if (standIn?.gdZoom && standIn.gdZoom.anim.playState === 'running') {
          // サムネイルで始めた広がる動きを、同じところから大きい写真で続ける（差し替えで写真がちらつかないよう、出てくる動きは付けない）
          img.dataset.gdInstant = '';
          img._rect = standIn._rect;
          const rest = img.animate(standIn.gdZoom.frames, standIn.gdZoom.timing),
            base = standIn.gdZoom.anim;
          // 同じ時計に合わせる（始まる時刻をそろえる。まだ始まっていなければ、始まったときにそろえる）
          const sync = () => {
            if (base.startTime != null) rest.startTime = base.startTime;
            else rest.currentTime = base.currentTime ?? 0;
          };
          sync();
          base.ready?.then(sync, () => {});
        } else if (standIn?.gdZoom) {
          img._rect = standIn._rect;
          settle();
        } else if (standIn) {
          // 大きい写真がすぐに読めたとき（読み込み済み）は、サムネイルの代わりに大きい写真で広げる
          img.dataset.gdInstant = '';
          zoomIn(img, standIn.gdFrom);
        } else
          requestAnimationFrame(() => {
            if (!img.isConnected) return;
            const r = img.getBoundingClientRect();
            if (!r.width || !r.height) return;
            img._rect = r;
            const from = opening && source();
            if (from) return zoomIn(img, from);
            motion(img, [{opacity: 0.55}, {opacity: 1}]);
          });
      } else {
        settle();
        full = null;
        stage.replaceChildren();
        el(stage, 'p', tr('画像を読み込めませんでした。'), 'gd-stage-note');
      }
      // 写真ごとの操作（お気に入り・⋯・ダウンロード）は「次へ ›」の左に入れ直す
      for (const node of [...foot.children])
        if (node !== prev && node !== counter && node !== next) node.remove();
      const before = new Set(foot.children);
      if (extra) extra(foot, x, m);
      if (current) {
        const file = current;
        action(foot, tr('ダウンロード'), () => savePhotos(p, [file]), 'gd-lightbox-download');
      }
      const added = [...foot.children].filter(n => !before.has(n));
      const download = added.find(n => n.classList.contains('gd-lightbox-download'));
      const ordered = added.filter(n => n !== download);
      const more = ordered.findIndex(n => n.classList.contains('gj-more') || n.textContent.trim() === '⋯');
      if (download) ordered.splice(more < 0 ? ordered.length : more, 0, download);
      for (const node of ordered) foot.insertBefore(node, next);
    };
    const go = async () => {
      const mine = ++token,
        i = target;
      const img = await prepare(i);
      if (mine !== token || !open) return;
      render(i, img);
      keepAround(i);
    };
    const step = delta => {
      if (closing) return;
      const to = Math.max(0, Math.min(items.length - 1, target + delta));
      if (to === target) return;
      direction = delta < 0 ? -1 : 1;
      target = to;
      chrome();
      go();
    };
    m.gdClose = () => {
      open = false;
      for (const {img} of cache.values()) if (img !== full) img.removeAttribute('src');
      cache.clear();
    };
    for (const [key, fn] of [
      ['ArrowLeft', () => step(-1)],
      ['ArrowRight', () => step(1)],
      [' ', () => m.close()]
    ])
      m.scope.register([], key, e => {
        e.preventDefault();
        fn();
        return false;
      });
    chrome();
    // 開くときは、押したサムネイル（読み込み済み）を代わりに使って、押した瞬間から広げはじめる。
    // 大きい写真は読み込み終わった時点で、同じ動きの途中から差し替える（背景と写真が同じタイミングで動く）
    const thumbImg = source();
    if (
      thumbImg?.complete &&
      thumbImg.naturalWidth > 0 &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      // gd-no-enter：枠の「ふわっと出る」動きは使わない（広がり終わって枠を出すときに、やり直さない）
      m.modalEl.classList.add('gd-zoom-open', 'gd-no-enter');
      const standIn = document.createElement('img');
      standIn.alt = '';
      standIn.className = 'gd-stand-in';
      standIn.gdFrom = thumbImg;
      standIn.dataset.gdInstant = '';
      standIn.src = thumbImg.currentSrc || thumbImg.src;
      stage.replaceChildren(standIn);
      zoomIn(standIn, thumbImg);
    }
    go();
  };
  m.open();
}
export function revealFile(p, f) {
  if (!f) return;
  const full = nodePath.join(p.app.vault.adapter.getBasePath(), f.path);
  require('electron').shell.showItemInFolder(full);
}
export function keySave(root, button) {
  root.addEventListener('keydown', e => {
    if (!e.isComposing && e.keyCode !== 229 && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      e.stopPropagation();
      if (!button.disabled) button.click();
    }
  });
}
export function chooseFile(parent, title, folder = false) {
  const row = el(parent, 'div', '', 'gj5-file');
  const picker = input(row, 'file', '', title);
  picker.hidden = true;
  picker.webkitdirectory = folder;
  picker.multiple = folder;
  action(row, title, () => picker.click());
  const label = el(row, 'small');
  picker.addEventListener(
    'change',
    () =>
      (label.textContent = folder
        ? picker.files[0]?.webkitRelativePath.split('/')[0] || ''
        : picker.files[0]?.name || '')
  );
  return picker;
}
export function multiline(parent, label, value, rows) {
  const wrap = el(parent, 'label', '', 'gj-field');
  el(wrap, 'span', label);
  // 名前は包んでいる <label> の文字から決まる（ツールチップは出さない）
  const x = el(wrap, 'textarea');
  x.rows = rows;
  x.value = value || '';
  return x;
}
export function shortcutSave(root, button) {
  root.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      e.stopPropagation();
      button.click();
    }
  });
}
