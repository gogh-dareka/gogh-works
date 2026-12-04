import {startDatePicker} from './calendar.js';
import {K} from './constants.js';
import {day, metaFor, personal, txt, wikilink} from './data.js';
import {namedAvatar, portrait} from './hosts.js';
import {tr} from './i18n.js';
import {photoChoice, roomPhoto, roomPhotoPicker} from './rooms.js';
import {pinFavorite, setFavorite, storeOutfit} from './transactions.js';
import {
  action,
  el,
  field,
  heartIcon,
  input,
  miniDialog,
  motion,
  multiline,
  notify,
  popMenu,
  preview,
  quietName,
  select,
  shortcutSave,
  thumb,
  tip,
  toast
} from './ui.js';

export async function unfavoriteFromHome(view, item) {
  const p = view.p,
    stamp = Number(item.room.meta[K.favoriteDates]?.[item.path]) || 0,
    pinned = p.cfg.homeFavorite === item.key;
  await setFavorite(p, item.room, item.path, false);
  await view.render();
  toast(tr('お気に入りを解除しました'), [
    [
      tr('元に戻す'),
      async () => {
        await setFavorite(p, item.room, item.path, true, stamp);
        if (pinned) {
          p.cfg.homeFavorite = item.key;
          await p.persist();
        }
        await p.refresh();
      }
    ]
  ]);
}
export function profileEdit(view, rooms, avatar) {
  const model = personal(view.p),
    me = !avatar,
    record = avatar || model;
  miniDialog(view.p, me ? tr('マイプロフィール') : tr('アバターのプロフィール'), (b, f, m) => {
    const name = field(b, tr('名前'), 'text', record.name),
      info = multiline(b, me ? tr('ひとこと') : tr('紹介文'), record.bio, me ? 2 : 5);
    const image = photoChoice(view, b, rooms, record.icon, me ? tr('マイプロフィール') : tr('マイアバター'));
    let start, home;
    if (me) {
      start = startDatePicker(view.p, b, model.start);
      const own = rooms.filter(r => r.own);
      if (own.length) {
        const label = el(b, 'label', '', 'gj-field');
        el(label, 'span', tr('ホームに飾る部屋'));
        if (own.length === 1) el(label, 'strong', own[0].name);
        else
          home = select(
            label,
            [['', tr('自動（{0}）', own[0].name)], ...own.map(r => [r.file.path, r.name])],
            model.homeRoom
          );
      }
    }
    action(f, tr('キャンセル'), () => m.close());
    const save = action(
      f,
      tr('保存'),
      async () => {
        if (!me && !name.value.trim()) throw Error(tr('アバターの名前を入力してください。'));
        if (start?.value && start.value > day(Date.now()))
          throw Error(tr('今日までの日付を選んでください。'));
        save.disabled = true;
        try {
          const icon = await image();
          if (!m.modalEl.isConnected) return;
          Object.assign(record, {name: name.value.trim(), bio: info.value.trim(), icon});
          if (me) {
            if (model.start !== start.value) model.celebrated = 0;
            model.start = start.value;
            if (home) model.homeRoom = home.value;
          } else if (!model.avatars.includes(record)) model.avatars.push(record);
          await view.p.persist();
          m.close();
          await view.render();
        } finally {
          save.disabled = false;
        }
      },
      'mod-cta'
    );
    shortcutSave(b, save);
  });
}
// コーデ一覧：写真は切り抜かず元の縦横比で並べる（靴まで見えるように）
export function outfitGrid(view, parent, items, menu) {
  const grid = el(parent, 'div', '', 'gd-outfits'),
    photos = items.map(x => ({...x, src: view.p.src(x.path, x.source || '')})).filter(x => x.src);
  photos.forEach((x, i) => {
    const cell = el(grid, 'figure', '', 'gd-outfit'),
      open = action(
        cell,
        '',
        () =>
          preview(
            view.p,
            photos.map(y => ({src: y.src, name: y.name || ''})),
            i,
            null,
            open
          ),
        'gd-outfit-photo'
      );
    quietName(open, tr('{0}を拡大', x.name || tr('コーデ')));
    thumb(open, x.src, x.name || '', 's');
    if (x.name) el(cell, 'figcaption', x.name);
    if (menu) {
      const more = action(cell, '⋯', () => menu(more, x), 'gd-outfit-more');
      tip(more, tr('{0}の操作', x.name || tr('コーデ')));
    }
  });
  return grid;
}
export function avatarDetail(view, room, key) {
  const p = view.p;
  let current = room;
  miniDialog(p, '', (b, f, m) => {
    m.modalEl.classList.add('mg-photo-browser', 'gd-avatar-detail');
    const picker = input(f, 'file', '', tr('パソコンから選ぶ'));
    picker.hidden = true;
    picker.accept = 'image/png,image/jpeg,image/webp';
    const edit = async change => {
      await p.app.fileManager.processFrontMatter(current.file, fm => {
        const all = {...fm[K.avatarOutfits]},
          list = [].concat(all[key] || []);
        change(list);
        if (list.length) all[key] = list;
        else delete all[key];
        if (Object.keys(all).length) fm[K.avatarOutfits] = all;
        else delete fm[K.avatarOutfits];
      });
      p.index.delete(current.file.path);
      await draw();
      await view.render();
    };
    const askName = path =>
      miniDialog(p, tr('コーデを追加'), (body, foot, ask) => {
        thumb(body, p.src(path, current.file.path), '', 's')?.classList.add('gd-outfit-preview');
        const name = field(body, tr('コーデ名（任意）'), 'text', '');
        name.placeholder = tr('冬のおでかけ');
        action(foot, tr('キャンセル'), () => ask.close());
        const save = action(
          foot,
          tr('追加'),
          async () => {
            await edit(list => {
              if (list.some(x => wikilink(x?.[K.outfitPhoto]) === path))
                throw Error(tr('このコーデはもう追加されています。'));
              list.push({[K.outfitPhoto]: '[[' + path + ']]', [K.outfitName]: name.value.trim()});
            });
            ask.close();
          },
          'mod-cta'
        );
        shortcutSave(body, save);
        name.onkeydown = e => {
          if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
            e.preventDefault();
            save.click();
          }
        };
        requestAnimationFrame(() => name.focus());
      });
    picker.onchange = async () => {
      const file = picker.files[0];
      picker.value = '';
      if (file)
        try {
          askName(await storeOutfit(p, current, file));
        } catch (e) {
          notify(e.message, {error: true});
        }
    };
    async function draw() {
      current = (await p.rooms()).find(x => x.file.path === room.file.path) || current;
      if (![].concat(current.meta[K.avatars] || []).includes(key)) {
        m.close();
        return;
      }
      const label =
        current.meta[K.avatarNames]?.[key] ||
        wikilink(key)
          .split('/')
          .pop()
          .replace(/\.(png|jpe?g|webp)$/i, '');
      m.titleEl.setText(tr('アバター'));
      b.replaceChildren();
      const head = el(b, 'div', '', 'gd-avatar-head');
      portrait(head, p, label, p.src(wikilink(key), current.file.path));
      const text = el(head, 'div');
      el(text, 'strong', label);
      const bio = txt(current.meta[K.avatarBios]?.[key]);
      if (bio) el(text, 'p', bio, 'mg-bio');
      el(text, 'small', current.name);
      action(head, tr('プロフィールを編集'), () => {
        m.close();
        namedAvatar(view, current, key, label, false);
      });
      const bar = el(b, 'div', '', 'gd-outfit-head');
      el(bar, 'h3', tr('コーデ'));
      const add = action(
        bar,
        tr('＋ コーデを追加'),
        () =>
          popMenu(
            add,
            ({add: item}) => {
              item(tr('この部屋のアルバムから選ぶ'), () =>
                roomPhotoPicker(view, [current], file => askName(file.path), false, current)
              );
              item(tr('パソコンから選ぶ'), () => picker.click());
            },
            tr('コーデを追加')
          ),
        'gj-sub'
      );
      const items = []
        .concat(current.meta[K.avatarOutfits]?.[key] || [])
        .map(x => ({
          path: wikilink(x?.[K.outfitPhoto]),
          name: txt(x?.[K.outfitName]),
          source: current.file.path
        }))
        .filter(x => x.path);
      if (!items.length) {
        el(
          b,
          'p',
          tr(
            'まだコーデはありません。「＋ コーデを追加」から、この部屋のアルバムやパソコンの画像を選べます。'
          ),
          'gj-muted gd-empty'
        );
        return;
      }
      outfitGrid(view, b, items, (anchor, x) =>
        popMenu(
          anchor,
          ({add: item}) => {
            item(tr('名前を変更'), () =>
              miniDialog(p, tr('コーデ名'), (body, foot, ask) => {
                const name = field(body, tr('コーデ名（任意）'), 'text', x.name);
                action(foot, tr('キャンセル'), () => ask.close());
                const save = action(
                  foot,
                  tr('保存'),
                  async () => {
                    await edit(list => {
                      const hit = list.find(y => wikilink(y?.[K.outfitPhoto]) === x.path);
                      if (hit) hit[K.outfitName] = name.value.trim();
                    });
                    ask.close();
                  },
                  'mod-cta'
                );
                shortcutSave(body, save);
                requestAnimationFrame(() => name.focus());
              })
            );
            item(
              tr('コーデから外す'),
              async () => {
                await edit(list => {
                  const i = list.findIndex(y => wikilink(y?.[K.outfitPhoto]) === x.path);
                  if (i >= 0) list.splice(i, 1);
                });
                toast(tr('コーデから外しました（写真はアルバムに残ります）'));
              },
              'gj61-danger'
            );
          },
          tr('コーデの操作')
        )
      );
    }
    action(f, tr('閉じる'), () => m.close());
    draw().catch(e => notify(e.message, {error: true}));
  });
}
export function myAlbum(view, rooms, a) {
  miniDialog(view.p, a.name, (b, f, m) => {
    if (a.icon) thumb(b, view.p.src(a.icon, ''), a.name);
    if (a.bio) el(b, 'p', a.bio, 'mg-bio');
    m.modalEl.classList.add('mg-photo-browser');
    const bar = el(b, 'div', '', 'gd-outfit-head');
    el(bar, 'h3', tr('コーデ'));
    if (a.photos.length)
      outfitGrid(
        view,
        b,
        a.photos.map(path => ({path, name: ''}))
      );
    else el(b, 'p', tr('まだコーデはありません。'), 'gj-muted gd-empty');
    action(bar, tr('＋ コーデを追加'), () =>
      miniDialog(view.p, tr('コーデを追加'), (body, foot, pick) => {
        const image = photoChoice(view, body, rooms, '');
        action(foot, tr('キャンセル'), () => pick.close());
        action(
          foot,
          tr('追加'),
          async () => {
            const path = image();
            if (!path) throw Error(tr('写真を選んでください。'));
            if (!a.photos.includes(path)) a.photos.push(path);
            await view.p.persist();
            pick.close();
            m.close();
            myAlbum(view, rooms, a);
          },
          'mod-cta'
        );
      })
    );
    action(f, tr('閉じる'), () => m.close());
    action(f, tr('プロフィールを編集'), () => {
      m.close();
      profileEdit(view, rooms, a);
    });
  });
}
export function makeover(view, rooms, room) {
  const model = personal(view.p);
  miniDialog(view.p, tr('模様替えを記録'), (b, f, m) => {
    const photo = photoChoice(view, b, [room], ''),
      date = field(b, tr('模様替えの日'), 'date', day(Date.now())),
      note = field(b, tr('ひとこと'), 'text', '');
    action(f, tr('キャンセル'), () => m.close());
    action(
      f,
      tr('記録'),
      async () => {
        if (!photo() || !date.value) throw Error(tr('写真と日付を選んでください。'));
        model.changes.push({room: room.file.path, photo: photo(), date: date.value, note: note.value.trim()});
        await view.p.persist();
        m.close();
        await view.render();
      },
      'mod-cta'
    );
  });
}
export function favoriteWall(view, hero, rooms) {
  const p = view.p,
    items = [];
  for (const room of rooms) {
    const favorites = new Set([].concat(room.meta[K.favorites] || []).filter(Boolean));
    if (!favorites.size) continue;
    const dates = new Map();
    for (const [date, group] of room.days)
      for (const path of group.links)
        if (favorites.has(path) && (!dates.has(path) || date > dates.get(path))) dates.set(path, date);
    for (const path of favorites) {
      const src = p.src(path, room.file.path);
      if (!src) continue;
      const date = dates.get(path) || '',
        key = JSON.stringify([room.file.path, path]);
      items.push({
        path,
        key,
        src,
        room,
        date,
        name: [room.name, date].filter(Boolean).join(' · '),
        added: Number(room.meta[K.favoriteDates]?.[path]) || 0
      });
    }
  }
  if (!items.length) return;
  items.sort((a, b) => b.added - a.added || b.date.localeCompare(a.date) || a.key.localeCompare(b.key));
  const wall = document.createElement('section');
  wall.className = 'gd-wall';
  hero.after(wall);
  const head = el(wall, 'div', '', 'gd-wall-head');
  el(head, 'h2', tr('お気に入り'));
  const all = action(
    head,
    tr('すべて見る（{0}枚）', items.length),
    () => {
      miniDialog(p, tr('お気に入り'), (body, foot, m) => {
        m.modalEl.classList.add('mg-photo-browser');
        const gallery = el(body, 'div', '', 'gd-all-favorites');
        let shown = 0;
        const more = action(body, tr('さらに表示'), append);
        function append() {
          const end = Math.min(items.length, shown + 48);
          while (shown < end) {
            card(gallery, items, shown);
            shown++;
          }
          more.hidden = shown === items.length;
        }
        append();
        action(foot, tr('閉じる'), () => {
          m.close();
          all.focus({preventScroll: true});
        });
      });
    },
    'gj-sub'
  );
  const grid = el(wall, 'div', '', 'gd-wall-grid');
  function card(parent, photos, i) {
    const item = photos[i],
      frame = el(parent, 'div', '', 'gd-wall-card');
    const button = action(
      frame,
      '',
      () =>
        preview(
          p,
          photos,
          i,
          (foot, x) => {
            const pin = action(
              foot,
              p.cfg.homeFavorite === x.key ? tr('ホームの固定を解除') : tr('ホームに飾る'),
              async () => {
                await pinFavorite(p, x.key);
                pin.textContent =
                  p.cfg.homeFavorite === x.key ? tr('ホームの固定を解除') : tr('ホームに飾る');
              }
            );
          },
          button
        ),
      'gd-wall-photo'
    );
    button.dataset.favoriteKey = item.key;
    quietName(button, tr('{0}を拡大', item.name));
    thumb(button, item.src, '', parent === grid ? undefined : 's');
    const caption = el(frame, 'div', '', 'gd-caption');
    el(caption, 'strong', item.room.name);
    if (item.date) el(caption, 'small', item.date);
    const heart = heartIcon(
      action(
        frame,
        '',
        async () => {
          heart.disabled = true;
          try {
            await unfavoriteFromHome(view, item);
            frame.remove();
          } finally {
            heart.disabled = false;
          }
        },
        'gd-heart gd-wall-heart'
      )
    );
    heart.setAttribute('aria-pressed', 'true');
    tip(heart, tr('お気に入りを解除'));
    const menu = action(
      caption,
      '⋯',
      () =>
        popMenu(
          menu,
          ({add}) => {
            add(p.cfg.homeFavorite === item.key ? tr('ホームの固定を解除') : tr('ホームに飾る'), () =>
              pinFavorite(p, item.key)
            );
            add(tr('お気に入りを解除'), async () => {
              await unfavoriteFromHome(view, item);
              frame.remove();
            });
          },
          tr('写真の操作')
        ),
      'gd-wall-more'
    );
    tip(menu, tr('{0}の操作', item.name));
  }
  function draw(animate) {
    const previous = animate && grid.querySelector('.gd-wall-photo img')?.cloneNode();
    const pinned = items.find(x => x.key === p.cfg.homeFavorite);
    const shown = (pinned ? [pinned, ...items.filter(x => x !== pinned)] : items).slice(0, 3);
    grid.replaceChildren();
    grid.dataset.count = String(shown.length);
    shown.forEach((_, i) => card(grid, shown, i));
    const first = grid.querySelector('.gd-wall-photo'),
      next = first.gdImage;
    if (previous && next && previous.dataset.gdSrc !== next.dataset.gdSrc) {
      previous.className = 'gd-wall-ghost';
      first.append(previous);
      const fade = () => {
        const anim = motion(previous, [{opacity: 1}, {opacity: 0}], 160);
        if (anim) anim.onfinish = () => previous.remove();
        else previous.remove();
      };
      if (next.complete && next.naturalWidth > 0) fade();
      else {
        next.onload = fade;
        next.onerror = () => previous.remove();
      }
    }
  }
  wall.addEventListener('gd-pin', () => draw(true));
  draw(false);
}
// 「去年の今日」：その日の写真とひとことをその場で見る。右上から部屋ページへ。
export function memoryView(view, r, d) {
  const g = r.days.get(d),
    note = r.meta[K.visitNotes]?.[d] ?? g.memo[0] ?? '';
  const items = g.links
    .map(path => ({path, src: view.p.src(path, r.file.path), name: metaFor(r, path).name}))
    .filter(x => x.src);
  const m = miniDialog(view.p, tr('{0}年の今日', d.slice(0, 4)), (b, f, m) => {
    m.modalEl.classList.add('gd-memory-dialog');
    const head = el(b, 'div', '', 'gd-memory-head'),
      who = el(head, 'div');
    el(who, 'strong', r.name);
    el(who, 'small', d);
    action(
      head,
      tr('部屋ページを開く'),
      async () => {
        m.close();
        await view.p.jump(r.file.path, d);
      },
      'gj-sub'
    );
    if (note) el(b, 'p', note, 'gd-memory-note');
    const grid = el(b, 'div', '', 'gd-memory-grid');
    items.forEach((x, i) => {
      const cell = action(grid, '', () => preview(view.p, items, i, null, cell), 'gd-memory-photo');
      quietName(cell, tr('{0}を拡大', x.name || tr('写真')));
      thumb(cell, x.src, x.name || '', 's');
    });
    action(f, tr('閉じる'), () => m.close());
  });
  return m;
}
export function mySpace(view, main, rooms, full) {
  const model = personal(view.p),
    own = rooms.filter(r => r.own),
    home = own.find(r => r.file.path === model.homeRoom) || own[0];
  const hero = el(main, 'section', '', 'mg-hero'),
    who = action(hero, '', () => (full ? profileEdit(view, rooms) : view.go('マイページ')), 'mg-identity');
  const face = portrait(who, view.p, model.name || '', view.p.src(model.icon, ''));
  // 名前がまだないときは、意味のない頭文字ではなく人のアイコンを出す（v7.4.0）
  if (!model.name) {
    for (const node of [...face.childNodes]) if (node.nodeType === Node.TEXT_NODE) node.remove();
    const icon = el(face, 'span', '', 'gd-portrait-icon');
    icon.setAttribute('aria-hidden', 'true');
    require('obsidian').setIcon(icon, 'user');
    face.prepend(icon);
  }
  const title = el(who, 'span');
  el(title, 'strong', model.name || tr('マイプロフィール'));
  if (model.bio) el(title, 'span', model.bio, full ? 'mg-bio' : 'mg-bio mg-clamp');
  const today = day(Date.now());
  if (model.start) {
    const days = Math.floor((Date.parse(today) - Date.parse(model.start)) / 86400000);
    if (days >= 0) el(title, 'small', tr('goghを始めて{0}日目', (days + 1).toLocaleString('ja-JP')));
  }
  if (home) {
    const btn = action(hero, '', () => view.go('部屋', home.file.path), 'mg-cover');
    thumb(btn, roomPhoto(view.p, home), home.name, 'xs');
    el(btn, 'span', home.name);
  }
  if (!full) {
    favoriteWall(view, hero, rooms);
    if (model.start) {
      let years = Number(today.slice(0, 4)) - Number(model.start.slice(0, 4));
      if (today.slice(5) < model.start.slice(5)) years--;
      if (years > 0 && model.celebrated < years)
        action(
          main,
          tr('goghを始めて{0}年　›', years),
          () =>
            miniDialog(view.p, tr('{0}周年おめでとうございます', years), (b, f, m) => {
              const first = rooms
                .flatMap(r => r.dated.filter(d => r.days.get(d).links.length).map(d => ({r, d})))
                .sort((a, b) => a.d.localeCompare(b.d))[0];
              if (first) {
                thumb(
                  b,
                  view.p.src(first.r.days.get(first.d).links[0], first.r.file.path),
                  tr('はじめの一枚')
                );
                el(b, 'p', tr('はじめの一枚 · {0} · {1}', first.d, first.r.name));
              }
              const frequent = rooms
                .filter(r => !r.own && r.dated.length)
                .sort((a, b) => b.dated.length - a.dated.length)[0];
              if (frequent) el(b, 'p', tr('よく訪れた部屋　{0}', frequent.name));
              action(f, tr('お祝いを閉じる'), async () => {
                model.celebrated = years;
                await view.p.persist();
                m.close();
                await view.render();
              });
            }),
          'mg-memory'
        );
    }
    const memory = rooms
      .flatMap(r =>
        r.dated
          .filter(d => d < today && d.slice(5) === today.slice(5) && r.days.get(d).links.length)
          .map(d => ({r, d}))
      )
      .sort((a, b) => b.d.localeCompare(a.d))[0];
    if (memory) {
      const btn = action(main, '', () => memoryView(view, memory.r, memory.d), 'mg-memory');
      thumb(btn, view.p.src(memory.r.days.get(memory.d).links[0], memory.r.file.path), '', 'xs');
      el(btn, 'span', tr('{0}年の今日 · {1}', memory.d.slice(0, 4), memory.r.name));
    }
    return;
  }
  const section = (name, label, fn) => {
    const h = el(main, 'header', '', 'gj-head');
    el(h, 'h2', name);
    action(h, label, fn, 'gj-sub');
  };
  section(tr('自分の部屋'), tr('＋ 自分の部屋を作成'), () => view.create(true));
  const grid = el(main, 'div', '', 'gj-rooms');
  own.forEach(r => view.tile(grid, r));
  section(tr('自分のアバター'), tr('＋ アバターを追加'), () =>
    profileEdit(view, rooms, {name: '', icon: '', bio: '', photos: []})
  );
  const people = el(main, 'div', '', 'mg-people');
  for (const a of model.avatars) {
    const btn = action(people, '', () => myAlbum(view, rooms, a), 'gd-person');
    portrait(btn, view.p, a.name, view.p.src(a.icon, ''));
    el(btn, 'strong', a.name);
  }
  if (own.length) {
    section(tr('模様替えの記録'), tr('＋ 模様替えを記録'), () =>
      own.length === 1
        ? makeover(view, rooms, own[0])
        : miniDialog(view.p, tr('自分の部屋を選ぶ'), (b, f, m) =>
            own.forEach(r =>
              action(b, r.name, () => {
                m.close();
                makeover(view, rooms, r);
              })
            )
          )
    );
    const history = el(main, 'div', '', 'mg-gallery');
    for (const entry of model.changes.slice().sort((a, b) => b.date.localeCompare(a.date))) {
      const src = view.p.src(entry.photo, ''),
        name = [entry.date, own.find(r => r.file.path === entry.room)?.name, entry.note]
          .filter(Boolean)
          .join(' · ');
      const btn = action(history, '', () => preview(view.p, [{src, name}], 0), 'gd-history-photo');
      thumb(btn, src, name, 's');
      el(btn, 'small', name);
    }
  }
}
