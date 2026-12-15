import {DIR, K} from './constants.js';
import {L} from './core.js';
import {savePhotos} from './download.js';
import {detach, favoriteDates, findEmbed, personal, setMember, wikilink} from './data.js';
import {namedAvatar} from './hosts.js';
import {tr} from './i18n.js';
import {movePicker, roomPhotoPicker} from './rooms.js';
import {batchNotice, commitBatch, storePortrait} from './transactions.js';
import {
  action,
  chooseFile,
  closeFloat,
  el,
  input,
  miniDialog,
  motion,
  notify,
  pointerPick,
  popMenu,
  quietName,
  select,
  tip,
  toast
} from './ui.js';

// 部屋の記録から写真を外し、ほかで使っていない画像はゴミ箱へ。画像は控えを取ってから動かすので「元に戻す」で戻せる。
export async function deletePhotos(view, room, items) {
  const p = view.p,
    v = p.app.vault;
  if (p.batchBusy || p.recording || p.moving || p.reverting)
    throw Error(tr('ほかの処理を完了してください。'));
  if (p.cfg.batch?.pending) throw Error(tr('直前の整理を取り消してください。'));
  p.batchBusy = true;
  try {
    const before = await v.read(room.file);
    if (before !== room.body) throw Error(tr('部屋が更新されています。開き直してください。'));
    let after = before;
    const restore = [],
      seen = new Set();
    for (const {date, path} of items) {
      after = detach(after, room, date, path);
      const f = p.resolve(path, room.file.path);
      if (f && !seen.has(f.path)) {
        seen.add(f.path);
        const bytes = await v.readBinary(f),
          hash = L.hashOf(bytes);
        await p.stage(bytes, hash);
        restore.push({path: f.path, hash});
      }
    }
    await commitBatch(p, {notes: [{path: room.file.path, before, after}], restore});
    for (const item of restore) {
      const f = v.getAbstractFileByPath(item.path);
      if (f && !(await p.isUsed(item.path))) await p.app.fileManager.trashFile(f);
    }
  } finally {
    p.batchBusy = false;
  }
  await p.refresh();
  batchNotice(p, tr('{0}枚の写真を削除しました', items.length));
}
export function confirmDelete(view, room, items, done) {
  if (!items.length) return;
  miniDialog(view.p, tr('{0}枚の写真を削除', items.length), (b, f, m) => {
    el(
      b,
      'p',
      tr(
        '「{0}」の記録から外し、ほかで使っていない画像はゴミ箱へ移します。削除した直後なら、通知の「元に戻す」で戻せます。',
        room.name
      )
    );
    action(f, tr('キャンセル'), () => m.close());
    const del = action(
      f,
      tr('削除'),
      async () => {
        del.disabled = true;
        try {
          await deletePhotos(view, room, items);
          m.close();
          done?.();
        } finally {
          del.disabled = false;
        }
      },
      'mod-cta gj61-danger'
    );
  });
}
export function dateEditor(view, plans) {
  const p = view.p;
  miniDialog(p, tr('過去の写真の日付を整理'), (b, f, m) => {
    el(b, 'p', tr('期間見出しの写真を元ファイル名から整理します。訪問メモは元の見出しに残ります。'));
    if (!plans.length) {
      el(b, 'p', tr('整理対象の期間見出しはありません。'));
      return;
    }
    const scope = select(
      b,
      [...plans.map((x, i) => [String(i), x.r.name]), ['all', tr('すべての対象部屋')]],
      '0'
    );
    quietName(scope, tr('対象の部屋'));
    const list = el(b, 'div');
    let current = [];
    const save = action(
      f,
      tr('日付を整理'),
      async () => {
        if (p.batchBusy || p.recording) return;
        p.batchBusy = true;
        save.disabled = true;
        try {
          await commitBatch(p, {
            notes: current
              .filter(x => x.changes.length)
              .map(x => ({path: x.r.file.path, before: x.r.body, after: x.after}))
          });
          m.close();
          await p.refresh();
          batchNotice(
            p,
            tr(
              '{0}枚の日付を整理しました。',
              current.reduce((sum, plan) => sum + plan.changes.length, 0)
            )
          );
        } finally {
          save.disabled = false;
          p.batchBusy = false;
        }
      },
      'mod-cta'
    );
    scope.onchange = () => {
      current = scope.value === 'all' ? plans : [plans[Number(scope.value)]];
      list.replaceChildren();
      let total = 0;
      for (const x of current) {
        const d = el(list, 'details');
        d.open = current.length === 1;
        el(
          d,
          'summary',
          tr('{0} · 整理 {1}枚 ／ 要確認 {2}枚', x.r.name, x.changes.length, x.pending.length)
        );
        for (const row of x.changes) el(d, 'p', row.name + ' → ' + row.date);
        for (const row of x.pending) el(d, 'p', tr('要確認　{0}（{1}）', row.name, row.group));
        total += x.changes.length;
      }
      save.textContent = tr('{0}枚の日付を整理', total);
      save.disabled = !total;
    };
    scope.onchange();
  });
}
export function albumSelection(view, album, room) {
  const all = [...room.days].flatMap(([date, g]) => g.links.map(path => ({date, path})));
  const id = x => JSON.stringify([x.date, x.path]),
    keys = new Set(),
    byDate = new Map();
  for (const item of all) {
    if (!byDate.has(item.date)) byDate.set(item.date, []);
    byDate.get(item.date).push(item);
  }
  const refs = new Set([].concat(room.meta[K.refPhotos] || [])),
    excluded = new Set([].concat(room.meta[K.refExcluded] || []));
  const lines = room.body.split(/\r?\n/);
  for (let i = 1; i < lines.length; i++)
    if (/gogh-photo:[a-f0-9]{64}:ref/.test(lines[i])) refs.add(findEmbed(lines[i - 1]));
  const isRef = path => refs.has(path) && !excluded.has(path);
  const fav = new Set([].concat(room.meta[K.favorites] || []));
  let cover = wikilink(room.meta[K.cover]),
    active = false,
    busy = false,
    anchor = null;
  const main = album.closest('main'),
    head = el(album, 'div', '', 'gj6-album-head');
  el(head, 'h2', room.own ? tr('来訪アルバム') : tr('訪問アルバム'));
  const toggle = action(head, tr('選択'), () => mode(!active));
  // 写真がまだ1枚もないアルバムでは、選ぶものがないので「選択」を出さない（v7.4.0）
  toggle.hidden = !all.length;
  const total = action(head, '', () => setRows(all, !every(all)), 'gj-sub');
  const bar = el(view.contentEl, 'footer', '', 'gj6-bulk'),
    count = el(bar, 'strong');
  count.setAttribute('aria-live', 'polite');
  const selected = () => all.filter(x => keys.has(id(x)));
  // 保存：選んだ写真が1枚なら元のファイルのまま、2枚以上なら ZIP にまとめてダウンロードフォルダへ
  const download = action(bar, tr('ダウンロード'), async () => {
    const rows = selected(),
      files = [...new Set(rows.map(x => x.path))].map(path => view.p.resolve(path, room.file.path));
    download.disabled = true;
    try {
      await savePhotos(view.p, files, room.name);
    } finally {
      sync();
    }
  });
  const move = action(bar, tr('別の部屋へ移す'), () => movePicker(view, room, selected()), 'mod-cta');
  const extra = el(bar, 'div', '', 'gj6-secondary'),
    menu = el(bar, 'details', '', 'gj6-overflow');
  const more = el(menu, 'summary', tr('その他'));
  // 閉じるときも、⋯ のメニューと同じく短い動きを付ける
  more.addEventListener('click', e => {
    if (!menu.open) return;
    e.preventDefault();
    closeFloat(menu);
  });
  const pop = el(menu, 'div');
  const clear = action(bar, tr('選択解除'), () => setRows(all, false), 'gd-quiet gd-bulk-clear');
  view.bulkObserver?.disconnect();
  view.bulkObserver = new ResizeObserver(() => {
    bar.classList.toggle('gj6-compact', view.contentEl.clientWidth <= 1020);
    avoidStatusBar();
  });
  view.bulkObserver.observe(view.contentEl);
  // Obsidian の右下のステータスバーは画面の上に浮いているので、バーと重なるときはその分だけ右を空ける
  const avoidStatusBar = () => {
    bar.style.removeProperty('--gd-bulk-inset');
    const statusBar = view.contentEl.ownerDocument.querySelector('.status-bar');
    if (bar.hidden || !statusBar?.offsetWidth) return;
    const s = statusBar.getBoundingClientRect(),
      b = bar.getBoundingClientRect();
    if (s.top < b.bottom && s.bottom > b.top && s.left < b.right && s.right > b.left)
      bar.style.setProperty('--gd-bulk-inset', Math.ceil(b.right - s.left + 8) + 'px');
  };
  view.bulkObserver.observe(bar);
  const statusBar = view.contentEl.ownerDocument.querySelector('.status-bar');
  if (statusBar) view.bulkObserver.observe(statusBar);
  bar.classList.toggle('gj6-compact', view.contentEl.clientWidth <= 1020);
  const controls = [];
  for (const parent of [extra, pop]) {
    for (const [key, name, add, remove] of [
      ['fav', tr('お気に入り'), tr('すべてお気に入りに追加'), tr('すべてお気に入りを解除')]
    ]) {
      const btn = action(parent, name + ' ⌄', () =>
        popMenu(
          btn,
          ({add: item}) => {
            const rows = selected(),
              done = rows.filter(x => (key === 'fav' ? fav.has(x.path) : isRef(x.path))).length;
            item(
              key === 'fav'
                ? tr('未登録の{0}枚を追加', rows.length - done)
                : tr('未使用の{0}枚を判定に使う', rows.length - done),
              () => apply(key, true)
            );
            item(
              key === 'fav' ? tr('登録済みの{0}枚を解除', done) : tr('使用中の{0}枚を判定から外す', done),
              () => apply(key, false)
            );
          },
          name
        )
      );
      controls.push({btn, key, mixed: true});
    }
    for (const [label, key, on] of [
      [tr('お気に入りに追加'), 'fav', true],
      [tr('お気に入りを解除'), 'fav', false],
      [tr('表紙にする'), 'cover', true]
    ]) {
      const btn = action(parent, label, () => apply(key, on));
      controls.push({btn, key, on});
    }
    controls.push({
      btn: action(parent, tr('削除'), () => confirmDelete(view, room, selected()), 'gj61-danger'),
      key: 'delete'
    });
  }
  const every = items => items.length > 0 && items.every(x => keys.has(id(x)));
  function mode(on, item) {
    const cell = item && album.querySelector('[data-pick-key="' + CSS.escape(id(item)) + '"]')?.parentElement;
    const visible =
      cell ||
      Array.from(album.querySelectorAll('.gj-album>div')).find(
        c => c.getBoundingClientRect().bottom > head.getBoundingClientRect().bottom
      );
    const before = visible?.getBoundingClientRect().top;
    active = on;
    if (!on) {
      keys.clear();
      anchor = null;
    } else if (item) keys.add(id(item));
    closeFloat(menu);
    sync();
    bar.hidden = false;
    bar.inert = !on;
    avoidStatusBar();
    const frames = [
      {opacity: 0, transform: 'translateY(8px)'},
      {opacity: 1, transform: 'none'}
    ];
    const anim = motion(bar, on ? frames : frames.reverse(), 125);
    if (!on) {
      if (anim)
        anim.onfinish = () => {
          bar.hidden = !active;
        };
      else bar.hidden = true;
    }
    if (visible) main.scrollTop += visible.getBoundingClientRect().top - before;
  }
  function setRows(items, on) {
    for (const x of items)
      if (on) keys.add(id(x));
      else keys.delete(id(x));
    sync();
  }
  function sync() {
    const rows = selected();
    bar.classList.toggle('gj6-compact', view.contentEl.clientWidth <= 1020);
    bar.hidden = total.hidden = !active;
    album.classList.toggle('gj5-selecting', active);
    toggle.textContent = active ? tr('完了') : tr('選択');
    toggle.setAttribute('aria-pressed', String(active));
    move.disabled = !rows.length || busy;
    download.disabled = clear.disabled = !rows.length || busy;
    total.textContent = tr('全{0}枚を{1}', all.length, every(all) ? tr('解除') : tr('選択'));
    count.textContent = rows.length ? tr('{0}枚選択中', rows.length) : tr('写真を選んでください');
    const used = {ref: rows.filter(x => isRef(x.path)).length, fav: rows.filter(x => fav.has(x.path)).length};
    for (const {btn, key, on, mixed} of controls) {
      btn.disabled = busy || !rows.length;
      if (key === 'delete') {
        btn.hidden = false;
        continue;
      }
      const partial = used[key] > 0 && used[key] < rows.length;
      if (key === 'cover') {
        btn.hidden = false;
        btn.disabled = busy || rows.length !== 1;
        // 押せない理由は、押せないあいだだけ出す。押せないボタンには Obsidian のツールチップが出ないので、
        // ここだけは OS 標準のツールチップ（title）を使う（v7.2.4 の例外）
        if (btn.disabled) btn.title = tr('写真を1枚選ぶと使えます');
        else btn.removeAttribute('title');
        continue;
      }
      if (!rows.length && key === 'fav') {
        btn.hidden = mixed || !on;
        continue;
      }
      btn.hidden = mixed
        ? !partial
        : !rows.length || partial || (on ? used[key] === rows.length : used[key] === 0);
    }
    for (const c of album.querySelectorAll('[data-pick-key]')) c.checked = keys.has(c.dataset.pickKey);
    for (const btn of album.querySelectorAll('[data-pick-date]')) dayLabel(btn);
  }
  function dayLabel(btn) {
    const items = byDate.get(btn.dataset.pickDate) || [];
    btn.textContent = tr('この日を{0}', every(items) ? tr('解除') : tr('選択'));
  }
  function badges(node, path) {
    node.textContent = [cover === path ? tr('表紙') : ''].filter(Boolean).join(' · ');
  }
  async function apply(key, on) {
    if (busy) return;
    const rows = selected(),
      paths = [...new Set(rows.map(x => x.path))];
    const changed = paths.filter(path =>
      key === 'cover' ? path !== cover : key === 'fav' ? fav.has(path) !== on : isRef(path) !== on
    ).length;
    if (!rows.length || (key === 'cover' && rows.length !== 1)) return;
    busy = true;
    sync();
    try {
      await view.app.fileManager.processFrontMatter(room.file, fm => {
        if (key === 'cover') {
          fm[K.cover] = '[[' + paths[0] + ']]';
          return;
        }
        if (key === 'fav') favoriteDates(fm, paths, on);
        const updates =
          key === 'ref'
            ? [
                [K.refPhotos, on],
                [K.refExcluded, !on]
              ]
            : [[K.favorites, on]];
        for (const [field, include] of updates) {
          const members = new Set([].concat(fm[field] || []));
          for (const path of paths)
            if (include) members.add(path);
            else members.delete(path);
          fm[field] = Array.from(members);
        }
      });
      for (const path of paths) {
        if (key === 'cover') cover = path;
        if (key === 'fav') on ? fav.add(path) : fav.delete(path);
        if (key === 'ref') {
          if (on) {
            refs.add(path);
            excluded.delete(path);
          } else excluded.add(path);
        }
      }
      view.p.index.delete(room.file.path);
      const fresh = (await view.p.rooms()).find(x => x.file.path === room.file.path);
      if (fresh) Object.assign(room, fresh);
      if (key === 'cover') main.querySelector('header.gj-head')?.dispatchEvent(new Event('mg-cover-updated'));
      for (const b of album.querySelectorAll('[data-badge-path]')) badges(b, b.dataset.badgePath);
      if (
        key === 'fav' &&
        !on &&
        paths.some(path => view.p.cfg.homeFavorite === JSON.stringify([room.file.path, path]))
      ) {
        view.p.cfg.homeFavorite = '';
        await view.p.persist();
      }
      if (key === 'fav')
        for (const path of paths) for (const b of hearts.get(path) || []) renderHeart(b, path);
      notify(tr('対象{0}枚 · 変更{1}枚', paths.length, changed), {kind: changed ? 'success' : 'info'});
      closeFloat(menu);
    } finally {
      busy = false;
      sync();
    }
  }
  sync();
  const hearts = new Map(),
    pending = new Set();
  function renderHeart(b, path) {
    const liked = fav.has(path);
    if (!b.firstChild) {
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
      b.append(svg);
    }
    b.setAttribute('aria-pressed', String(liked));
    tip(b, liked ? tr('お気に入りを解除') : tr('お気に入りに追加'));
  }
  async function favorite(path) {
    if (pending.has(path) || busy) return;
    pending.add(path);
    const liked = !fav.has(path);
    try {
      await view.app.fileManager.processFrontMatter(room.file, fm => {
        favoriteDates(fm, [path], liked);
        setMember(fm, K.favorites, path, liked);
      });
      if (liked) fav.add(path);
      else {
        fav.delete(path);
        if (view.p.cfg.homeFavorite === JSON.stringify([room.file.path, path])) {
          view.p.cfg.homeFavorite = '';
          await view.p.persist();
        }
      }
      room.meta[K.favorites] = [...fav];
      view.p.index.delete(room.file.path);
      for (const b of hearts.get(path) || []) {
        renderHeart(b, path);
        if (liked)
          motion(
            b.firstChild,
            [{transform: 'scale(.88)'}, {transform: 'scale(1.1)'}, {transform: 'scale(1)'}],
            150
          );
      }
    } finally {
      pending.delete(path);
    }
  }
  main.querySelector('header.gj-head')?.addEventListener('mg-cover-updated', () => {
    cover = wikilink(room.meta[K.cover]);
    for (const badge of album.querySelectorAll('[data-badge-path]')) badges(badge, badge.dataset.badgePath);
  });
  view.startPhoto = (date, path) => mode(true, {date, path});
  return {
    start: view.startPhoto,
    favorite,
    liked: path => fav.has(path),
    date(body, date) {
      if (!byDate.has(date)) return;
      const items = byDate.get(date),
        btn = action(body, '', () => setRows(items, !every(items)), 'gj5-day');
      btn.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
      });
      btn.dataset.pickDate = date;
      dayLabel(btn);
    },
    photo(cell, a, date, path) {
      a.dataset.gdPath = path;
      const heart = action(cell, '', () => favorite(path), 'gd-heart');
      renderHeart(heart, path);
      if (!hearts.has(path)) hearts.set(path, []);
      hearts.get(path).push(heart);
      const item = {date, path},
        k = id(item);
      const cb = input(cell, 'checkbox', '', tr('この写真を選択'));
      cb.className = 'gj5-check';
      pointerPick(cb);
      cb.dataset.pickKey = k;
      cb.checked = keys.has(k);
      const toggle = on => {
        setRows([item], on);
        motion(cb, [{transform: 'scale(.84)'}, {transform: 'scale(1)'}], 110);
      };
      cb.onchange = () => toggle(cb.checked);
      const badge = el(cell, 'small', '', 'gj6-badge');
      badge.dataset.badgePath = path;
      badges(badge, path);
      // 選択中：Shift クリックで、前にクリックした写真からここまでをまとめて選ぶ（解除する）。
      // 選択していないとき：⌘（Windows は Ctrl）か Shift を押しながらクリックすると、その写真を選んで選択を始める
      cell.addEventListener(
        'click',
        e => {
          const mod = e.metaKey || e.ctrlKey;
          if (!active && (mod || e.shiftKey) && !e.target.closest('.gd-heart,.gj-more,.gd-save')) {
            e.preventDefault();
            e.stopImmediatePropagation();
            anchor = k;
            mode(true, item);
            return;
          }
          if (!active) return;
          if (e.shiftKey && anchor && anchor !== k) {
            e.preventDefault();
            e.stopImmediatePropagation();
            const order = [...album.querySelectorAll('[data-pick-key]')].map(c => c.dataset.pickKey),
              from = order.indexOf(anchor),
              to = order.indexOf(k);
            if (from >= 0 && to >= 0) {
              const span = new Set(order.slice(Math.min(from, to), Math.max(from, to) + 1));
              setRows(
                all.filter(x => span.has(id(x))),
                !keys.has(k)
              );
              anchor = k;
              return;
            }
          }
          if (e.target !== cb) {
            e.preventDefault();
            e.stopImmediatePropagation();
            toggle(!keys.has(k));
          }
          anchor = k;
        },
        true
      );
    }
  };
}
export function albumAvatar(view, room, file) {
  const p = view.p,
    me = personal(p);
  miniDialog(p, tr('写真からアバターを登録'), (b, f, m) => {
    action(b, tr('自分のアバターを作成'), () => {
      m.close();
      namedAvatar(view, room, '', '', false, null, {
        source: file,
        title: tr('自分のアバターを作成'),
        commit: async ({name, bio, bytes}) => {
          const icon = await storePortrait(p, bytes, DIR.photos + '/マイアバター');
          me.avatars.push({name, bio, icon, photos: []});
          await p.persist();
        }
      });
    });
    action(b, tr('この部屋のアバターを作成'), () => {
      m.close();
      namedAvatar(view, room, '', '', false, null, {source: file});
    });
    if (me.avatars.length) {
      el(b, 'h3', tr('自分のアバターのコーデに追加'));
      for (const a of me.avatars)
        action(b, a.name, async () => {
          if (!a.photos.includes(file.path)) a.photos.push(file.path);
          await p.persist();
          m.close();
          toast(tr('コーデに追加しました'));
        });
    }
    action(f, tr('閉じる'), () => m.close());
  });
}
export function changeCover(view, room) {
  const p = view.p;
  miniDialog(p, tr('表紙を変更'), (body, foot, m) => {
    const picture = el(body, 'img', '', 'mg-cover-preview');
    picture.alt = tr('表紙のプレビュー');
    const old = wikilink(room.meta[K.cover]);
    if (old) picture.src = p.src(old, room.file.path);
    else picture.hidden = true;
    const file = chooseFile(body, tr('パソコンから選ぶ'));
    file.accept = 'image/png,image/jpeg,image/webp';
    let local = null,
      link = '',
      url = '',
      busy = false;
    const release = () => {
      if (url) URL.revokeObjectURL(url);
      url = '';
    };
    const close = m.onClose?.bind(m);
    m.onClose = () => {
      release();
      close?.();
    };
    file.onchange = () => {
      const next = file.files[0];
      if (!next) return;
      release();
      local = next;
      link = '';
      url = URL.createObjectURL(next);
      picture.src = url;
      picture.hidden = false;
      save.disabled = false;
    };
    action(file.parentElement, tr('部屋のアルバムから選ぶ'), () =>
      roomPhotoPicker(
        view,
        [room],
        photo => {
          release();
          local = null;
          link = photo.path;
          picture.src = p.src(link, room.file.path);
          picture.hidden = false;
          save.disabled = false;
        },
        false,
        room
      )
    );
    action(foot, tr('キャンセル'), () => m.close());
    const save = action(
      foot,
      tr('表紙を保存'),
      async () => {
        if (busy) return;
        busy = true;
        save.disabled = true;
        try {
          body.inert = true;
          foot.inert = true;
          if (local) {
            await picture.decode();
            const bytes = await local.arrayBuffer();
            const sig = new Uint8Array(bytes);
            const ext =
              sig[0] === 137
                ? 'png'
                : sig[0] === 255
                  ? 'jpg'
                  : String.fromCharCode(...sig.slice(8, 12)) === 'WEBP'
                    ? 'webp'
                    : '';
            if (!ext) throw Error(tr('PNG・JPEG・WebPの画像を選んでください。'));
            const folder = DIR.photos + '/部屋の表紙';
            link = folder + '/' + L.hashOf(bytes) + '.' + ext;
            await p.folder(folder);
            if (!p.app.vault.getAbstractFileByPath(link)) await p.app.vault.createBinary(link, bytes);
          }
          await view.app.fileManager.processFrontMatter(room.file, fm => {
            fm[K.cover] = '[[' + link + ']]';
          });
          p.index.delete(room.file.path);
          room.meta[K.cover] = '[[' + link + ']]';
          m.close();
          view.contentEl.querySelector('header.gj-head')?.dispatchEvent(new Event('mg-cover-updated'));
        } finally {
          busy = false;
          body.inert = foot.inert = false;
          save.disabled = false;
        }
      },
      'mod-cta'
    );
    save.disabled = true;
  });
}
