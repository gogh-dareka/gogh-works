import {Modal, stringifyYaml} from 'obsidian';
import {DIR, K} from './constants.js';
import {displayName, foldHost, freePath, normalizeID, safeFileName, wikilink} from './data.js';
import {hostChooser, hostProfile, namedAvatar} from './hosts.js';
import {tr} from './i18n.js';
import {moveSet, storePortrait} from './transactions.js';
import {
  action,
  dialog,
  el,
  field,
  input,
  keySave,
  miniDialog,
  motion,
  notify,
  quietName,
  thumb,
  tip
} from './ui.js';

export class RoomForm extends Modal {
  constructor(p, room, done, view) {
    super(p.app);
    Object.assign(this, {p, room, done, view});
  }
  onOpen() {
    const isOwn = this.room?.own ?? !!this.own;
    const {body, foot} = dialog(
      this,
      this.room
        ? isOwn
          ? tr('自分の部屋を編集')
          : tr('訪れた部屋を編集')
        : isOwn
          ? tr('自分の部屋を作成')
          : tr('訪れた部屋を作成')
    );
    this.modalEl.classList.add('mg-form');
    const m = this.room?.meta || {};
    const name = field(body, tr('部屋名'), 'text', this.room?.name || this.initialName);
    // 作るときは、部屋名（と訪れた部屋ではルームID・ホスト名）だけを見せ、ほかは「（任意）」に畳む（v7.4.0）
    const optional = !this.room ? el(body, 'details', '', 'mg-details') : body;
    if (optional !== body)
      el(
        optional,
        'summary',
        isOwn ? tr('部屋の詳細・アバター（任意）') : tr('部屋の説明・アバター（任意）')
      );
    const id = field(isOwn ? optional : body, tr('ルームID'), 'text', m[K.roomId]);
    if (!isOwn && !this.room) id.placeholder = tr('任意');
    const match = el(body, 'div', '', 'gj-banner');
    let matchToken = 0;
    const duplicate = async () => {
      const key = normalizeID(id.value);
      return (
        key &&
        (await this.p.rooms()).find(
          r => r.file.path !== this.room?.file.path && normalizeID(r.meta[K.roomId]) === key
        )
      );
    };
    id.oninput = async () => {
      const token = ++matchToken;
      const r = await duplicate();
      if (token !== matchToken) return;
      match.replaceChildren();
      if (r) {
        el(match, 'span', tr('登録済み · {0}', r.name));
        action(match, tr('この部屋を開く'), async () => {
          this.close();
          await this.done(r.file);
        });
      }
    };
    const description = field(optional, tr('部屋の説明'), 'text', m[K.description]);

    const host = hostChooser(this.p, body, this.room);
    // 訪れた部屋を作るときは、畳んだ欄をホスト名の下へ
    if (!isOwn && optional !== body) body.append(optional);
    const names = [].concat(m[K.avatars] || []);
    const tags = el(optional, 'div', '', 'mg-tags');
    const avatar = field(optional, tr('この部屋のアバター'), 'text', '');
    const drafts = new Map();
    const paintTags = () => {
      tags.replaceChildren();
      for (const n of names) {
        const row = el(tags, 'div', '', 'mg-tagrow');
        el(row, 'span', drafts.get(n)?.name || m[K.avatarNames]?.[n] || n);
        if (!this.room)
          action(row, tr('画像・紹介文'), () => {
            const draft = drafts.get(n) || {};
            namedAvatar(
              {p: this.p, render: async () => {}},
              {
                file: {path: '', basename: ''},
                name: name.value || (isOwn ? tr('自分の部屋') : tr('訪れた部屋')),
                own: isOwn,
                meta: {}
              },
              '',
              draft.name || n,
              false,
              null,
              {
                title: tr('アバターのプロフィール'),
                bio: draft.bio,
                bytes: draft.bytes,
                commit: async value => {
                  drafts.set(n, value);
                  paintTags();
                }
              }
            );
          });
        tip(
          action(row, '×', () => {
            names.splice(names.indexOf(n), 1);
            drafts.delete(n);
            paintTags();
          }),
          tr('{0}を外す', n)
        );
      }
    };
    paintTags();
    const addName = () => {
      const n = avatar.value.trim();
      if (n && !names.includes(n)) names.push(n);
      avatar.value = '';
      paintTags();
    };
    action(optional, tr('アバター名を追加'), addName);
    avatar.onkeydown = e => {
      if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        addName();
      }
    };
    host.wrap.hidden = isOwn;
    if (this.room && this.view)
      action(
        body,
        tr('この部屋を削除'),
        () => deleteRoom(this.view, this.room, this),
        'gj61-danger gj62-delete'
      );
    action(foot, tr('キャンセル'), () => this.close());
    const b = action(
      foot,
      this.room ? tr('保存') : tr('部屋を作成'),
      async () => {
        b.disabled = true;
        try {
          if (await duplicate()) {
            await id.oninput();
            throw Error(tr('同じIDの部屋が登録されています。'));
          }
          const title = displayName(name.value, tr('部屋名'));
          const v = this.app.vault;
          if (!this.room && (await this.p.rooms()).some(r => r.name === title))
            throw Error(tr('同じ名前の部屋が登録されています。'));
          const base = this.room
            ? this.room.file.basename
            : freePath(v, DIR.rooms, safeFileName(title), '.md').split('/').pop();
          addName();
          const h = isOwn ? '' : await host.link();
          const props = {
            [K.roomName]: title,
            [K.roomId]: id.value.trim(),
            [K.description]: description.value.trim(),
            [K.own]: isOwn,
            [K.avatars]: names
          };
          if (drafts.size) {
            props[K.avatars] = [];
            props[K.avatarNames] = {};
            props[K.avatarBios] = {};
            for (const n of names) {
              const d = drafts.get(n);
              const key = d?.bytes
                ? '[[' +
                  (await storePortrait(this.p, d.bytes, DIR.photos + '/' + base + '/' + DIR.avatarSub)) +
                  ']]'
                : d?.name || n;
              props[K.avatars].push(key);
              Object.defineProperty(props[K.avatarNames], key, {
                value: d?.name || n,
                enumerable: true,
                configurable: true
              });
              Object.defineProperty(props[K.avatarBios], key, {
                value: d?.bio || '',
                enumerable: true,
                configurable: true
              });
            }
          }
          if (h) props[K.host] = '[[' + h + ']]';
          else if (!isOwn) props[K.host] = '';
          let f = this.room?.file;
          if (f) await this.app.fileManager.processFrontMatter(f, fm => Object.assign(fm, props));
          else {
            await this.p.folder(DIR.rooms);
            f = await v.create(
              DIR.rooms + '/' + base + '.md',
              '---\n' + stringifyYaml(props) + '---\n\n## 訪問履歴\n'
            );
          }
          this.p.index.delete(f.path);
          this.close();
          await this.done(f);
        } finally {
          b.disabled = false;
        }
      },
      'mod-cta'
    );
    keySave(this.modalEl, b);
  }
}
export function roomCard(parent, p, room, select, subtitle) {
  const button = action(parent, '', select, 'gj-picker-item');
  const image = roomPhoto(p, room);
  if (image) thumb(button, image, '', 's');
  else el(button, 'span', '⌂', 'mg-empty-cover').ariaHidden = 'true';
  el(button, 'strong', room.name);
  el(button, 'small', subtitle);
  return button;
}
export function roomTabs(parent, change) {
  let own = false;
  const bar = el(parent, 'div', '', 'mg-picker-path'),
    buttons = [];
  for (const [label, flag] of [
    [tr('訪れた部屋'), false],
    [tr('自分の部屋'), true]
  ]) {
    // 2つの切り替えは、どちらを押しても切り替わる（押したのが今のほうなら、もう一方へ。v8.1.0）
    const b = action(bar, label, () => {
      own = flag === own ? !own : flag;
      buttons.forEach(([btn, v]) => btn.setAttribute('aria-pressed', String(v === own)));
      change();
    });
    b.setAttribute('aria-pressed', String(flag === own));
    buttons.push([b, flag]);
  }
  // 枠の余白を押しても切り替わる
  bar.addEventListener('click', e => {
    if (e.target === bar) buttons.find(([, v]) => v === own)?.[0].click();
  });
  return () => own;
}
export function roomPicker(review, use, perPhoto = false) {
  const p = review.p;
  return miniDialog(p, tr('部屋を検索'), (body, foot, modal) => {
    const q = input(body, 'search', '', tr('部屋名・ホスト名・ルームIDで検索'));
    q.placeholder = tr('部屋名・ホスト名・ルームID');
    q.className = 'gj-search';
    modal.modalEl.classList.add('mg-photo-browser');
    const pick = r => {
      modal.close();
      use(r);
    };
    const create = action(
      body,
      tr('＋ 新しい部屋を作成'),
      () => {
        const form = new RoomForm(p, null, async file => {
          (review.createdRooms || (review.createdRooms = new Set())).add(file.path);
          review.rooms = await p.rooms();
          pick(review.rooms.find(r => r.file.path === file.path));
        });
        form.own = own();
        form.initialName = q.value.trim();
        form.open();
      },
      'gj-picker-item gd-create'
    );
    const own = roomTabs(body, () => {
      q.value = '';
      render();
    });
    const list = el(body, 'div');
    const cache = new Map(),
      profiles = review.rooms.map(r => {
        const host = hostProfile(p, r).name;
        return {
          r,
          host,
          terms: [r.name, host, r.meta[K.roomId]].map(foldHost),
          id: normalizeID(r.meta[K.roomId])
        };
      });
    let idx = 0;
    const render = () => {
      idx = 0;
      list.replaceChildren();
      const query = foldHost(q.value.trim());
      const row = (grid, {r, host}) => {
        let card = cache.get(r);
        if (!card) {
          card = roomCard(grid, p, r, () => pick(r), [host, r.meta[K.roomId]].filter(Boolean).join(' · '));
          cache.set(r, card);
        }
        card.classList.remove('active');
        grid.append(card);
      };
      const recent = query
        ? []
        : (p.cfg.recent || [])
            .map(path => profiles.find(e => e.r.file.path === path && !!e.r.own === own()))
            .filter(Boolean)
            .slice(0, 3);
      if (recent.length) {
        el(list, 'h3', tr('最近記録した部屋'));
        const grid = el(list, 'div', '', 'mg-room-cards');
        recent.forEach(e => row(grid, e));
        el(list, 'h3', tr('部屋一覧'));
      }
      const id = normalizeID(query),
        matches = profiles.filter(e =>
          query ? e.terms.some(t => t.includes(query)) || (id && e.id.includes(id)) : !!e.r.own === own()
        );
      const remaining = matches.filter(e => !recent.includes(e)),
        both = query && remaining.some(e => e.r.own) && remaining.some(e => !e.r.own);
      for (const flag of both ? [true, false] : [null]) {
        const entries = flag === null ? remaining : remaining.filter(e => !!e.r.own === flag);
        if (both) el(list, 'h3', flag ? tr('自分の部屋') : tr('訪れた部屋'));
        const grid = el(list, 'div', '', 'mg-room-cards');
        let shown = 0,
          more;
        const append = () => {
          entries.slice(shown, shown + 36).forEach(e => row(grid, e));
          shown += 36;
          if (shown >= entries.length) more?.remove();
        };
        append();
        if (shown < entries.length) more = action(list, tr('さらに部屋を表示'), append);
      }
      // 検索していないのに「一致する」とは言わない。まだ部屋がないときは、作り方を案内する（v7.4.0）
      if (!matches.length)
        el(
          list,
          'p',
          query
            ? tr('一致する部屋はありません。')
            : tr('はじめての部屋は、上の「＋ 新しい部屋を作成」から作ります。'),
          'gj-muted'
        );
      create.textContent = q.value.trim() ? tr('＋『{0}』を作成', q.value.trim()) : tr('＋ 新しい部屋を作成');
      list.querySelector('button')?.classList.add('active');
    };
    q.onkeydown = e => {
      if (e.isComposing || e.keyCode === 229) return;
      const opts = [...list.querySelectorAll('button')];
      if (!opts.length) {
        if (e.key === 'Enter' && q.value.trim()) {
          e.preventDefault();
          create.click();
        }
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        opts[idx]?.click();
      } else if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        idx = Math.min(opts.length - 1, Math.max(0, idx + (e.key === 'ArrowUp' ? -1 : 1)));
        opts.forEach((o, i) => o.classList.toggle('active', idx === i));
        opts[idx].scrollIntoView({block: 'nearest'});
      }
    };
    q.oninput = render;
    render();
    q.focus();
    if (!perPhoto) action(foot, tr('写真ごとに選ぶ'), () => pick(null));
  });
}
export function deleteRoom(view, r, form) {
  const p = view.p;
  miniDialog(p, tr('部屋を削除'), (body, foot, confirm) => {
    const original = r.file.path;
    el(body, 'h3', r.name);
    el(
      body,
      'p',
      tr(
        '{0}件の日付と写真{1}枚の記録を含む部屋ノートを、Obsidian の設定に従ってゴミ箱へ移します。',
        r.days.size,
        r.count
      )
    );
    el(
      body,
      'p',
      tr(
        '写真ファイルと共有ホストは保管庫に残ります。戻すときは、ゴミ箱からノートを元の場所に戻してください。'
      ),
      'gj-muted'
    );
    el(body, 'code', original);
    action(foot, tr('キャンセル'), () => confirm.close());
    const del = action(
      foot,
      tr('ゴミ箱へ移す'),
      async () => {
        if (p.recording || p.batchBusy || p.moving || p.reverting || p.review || p.cfg.batch?.pending)
          throw Error(tr('進行中の写真の整理を終えてから削除してください。'));
        del.disabled = true;
        p.batchBusy = true;
        try {
          const file = p.app.vault.getAbstractFileByPath(original);
          if (file !== r.file || (await p.app.vault.read(file)) !== r.body)
            throw Error(tr('部屋が更新されています。開き直して確認してください。'));
          await p.app.fileManager.trashFile(file);
          p.index.delete(original);
          confirm.close();
          form.close();
          await view.go(r.own ? 'マイページ' : '訪れた部屋');
          await p.refresh();
          notify(tr('部屋ノートをゴミ箱へ移しました。'));
        } finally {
          del.disabled = false;
          p.batchBusy = false;
        }
      },
      'gj61-danger'
    );
  });
}
export function movePicker(view, room, items) {
  miniDialog(view.p, tr('移動先の部屋'), (b, f, m) => {
    el(b, 'p', tr('{0} から {1}枚を移動', room.name, items.length));
    const q = input(b, 'search', '', tr('部屋名・ホスト名・ルームID'));
    q.placeholder = tr('部屋名・ホスト名・ルームIDで検索');
    m.modalEl.classList.add('mg-photo-browser');
    const own = roomTabs(b, () => {
      q.value = '';
      paint();
    });
    const list = el(b, 'div', '', 'mg-room-cards');
    let target,
      rooms = [],
      running = false;
    const back = action(f, tr('戻る'), () => m.close());
    const save = action(
      f,
      tr('移動先を選んでください'),
      async () => {
        if (running || !target) return;
        running = true;
        back.disabled = save.disabled = true;
        try {
          await moveSet(view.p, room, target, items);
          m.close();
        } finally {
          running = false;
          back.disabled = false;
          save.disabled = !target;
        }
      },
      'mod-cta'
    );
    b.classList.add('mg-picker');
    const cards = new Map(),
      terms = new Map(),
      termOf = r => {
        if (!terms.has(r))
          terms.set(r, foldHost([r.name, r.meta[K.roomId], hostProfile(view.p, r).name].join(' ')));
        return terms.get(r);
      };
    const paint = () => {
      list.replaceChildren();
      const query = foldHost(q.value.trim()),
        results = rooms.filter(r => (query || !!r.own === own()) && termOf(r).includes(query));
      const mixed = query && results.some(r => r.own) && results.some(r => !r.own);
      for (const flag of mixed ? [true, false] : [null]) {
        if (mixed) el(list, 'h3', flag ? tr('自分の部屋') : tr('訪れた部屋'), 'gd-section');
        for (const r of results.filter(r => flag === null || !!r.own === flag)) {
          let item = cards.get(r);
          if (item) list.append(item);
          else {
            item = roomCard(
              list,
              view.p,
              r,
              () => {
                target = r;
                save.textContent = tr('{0}枚を「{1}」へ移す', items.length, r.name);
                save.disabled = false;
                paint();
              },
              [hostProfile(view.p, r).name, r.meta[K.roomId]].filter(Boolean).join(' · ')
            );
            cards.set(r, item);
          }
          item.ariaPressed = String(target === r);
        }
      }
      if (!list.childElementCount)
        el(
          list,
          'p',
          q.value.trim() ? tr('一致する部屋はありません。') : tr('ほかの部屋はまだありません。'),
          'gj-muted'
        );
    };
    q.oninput = paint;
    save.disabled = true;
    view.p.rooms().then(all => {
      rooms = all.filter(r => r.file.path !== room.file.path);
      paint();
    });
    q.focus();
  });
}
export function roomPhoto(p, room) {
  if (!room) return '';
  return p.src(
    wikilink(room.meta[K.cover]) || [...room.days.values()].find(g => g.links.length)?.links[0],
    room.file.path
  );
}
export function roomPhotoPicker(view, rooms, choose, allowVisited = true, initialRoom = null) {
  miniDialog(view.p, tr('アルバムから選ぶ'), (body, footer, m) => {
    m.modalEl.classList.add('mg-photo-browser');
    const cards = new Map();
    let own = initialRoom ? !!initialRoom.own : rooms.length === 1 && !allowVisited ? rooms[0].own : true,
      selected = initialRoom?.count ? initialRoom : null,
      query = '',
      limit = 36,
      previousScroll = 0,
      previousRoom = '';
    const toolbar = el(body, 'div', '', 'mg-picker-tools');
    const path = el(toolbar, 'div', '', 'mg-picker-path'),
      search = input(toolbar, 'search', '', tr('部屋名・ホスト名・ルームIDで検索'));
    const list = el(body, 'div', '', 'mg-picker-results');
    const update = () => {
      path.replaceChildren();
      path.classList.toggle('mg-in-room', !!selected);
      list.replaceChildren();
      if (!selected) {
        for (const [label, flag] of [
          [tr('自分の部屋'), true],
          [tr('訪れた部屋'), false]
        ]) {
          if (!allowVisited && flag !== own) continue;
          const tab = action(path, label, () => {
            own = flag;
            query = search.value = '';
            update();
          });
          tab.setAttribute('aria-pressed', String(own === flag));
        }
        search.hidden = false;
        search.placeholder = tr('部屋名・ホスト名・ルームIDで検索');
        const matched = rooms.filter(
          r =>
            r.own === own &&
            r.count &&
            foldHost([r.name, hostProfile(view.p, r).name, r.meta[K.roomId]].join(' ')).includes(
              foldHost(query)
            )
        );
        const grid = el(list, 'div', '', 'mg-room-cards');
        for (const r of matched) {
          if (cards.has(r)) {
            grid.append(cards.get(r));
            continue;
          }
          const card = roomCard(
            grid,
            view.p,
            r,
            () => {
              previousScroll = body.scrollTop;
              previousRoom = r.file.path;
              selected = r;
              limit = 36;
              update();
              body.scrollTop = 0;
              path.querySelector('button')?.focus({preventScroll: true});
              motion(list, [
                {opacity: 0.5, transform: 'translateX(12px)'},
                {opacity: 1, transform: 'none'}
              ]);
            },
            [hostProfile(view.p, r).name, tr('{0}枚', r.count)].filter(Boolean).join(' · ')
          );
          card.dataset.room = r.file.path;
          cards.set(r, card);
        }
        if (!matched.length)
          el(
            list,
            'p',
            query ? tr('一致する部屋がありません。') : tr('写真を記録した部屋がありません。'),
            'gj-muted'
          );
      } else {
        action(path, tr('‹ 部屋を選ぶ'), () => {
          selected = null;
          update();
          body.scrollTop = previousScroll;
          (list.querySelector('[data-room="' + CSS.escape(previousRoom) + '"]') || search).focus({
            preventScroll: true
          });
          motion(list, [
            {opacity: 0.5, transform: 'translateX(-12px)'},
            {opacity: 1, transform: 'none'}
          ]);
        });
        el(path, 'strong', selected.name);
        search.hidden = true;
        let shown = 0,
          total = 0;
        for (const [date, g] of [...selected.days].sort(([a], [b]) => b.localeCompare(a))) {
          total += g.links.length;
          if (shown >= limit || !g.links.length) continue;
          el(list, 'h3', date);
          const grid = el(list, 'div', '', 'mg-gallery');
          for (const link of g.links) {
            if (shown >= limit) break;
            const file = view.p.resolve(link, selected.file.path);
            if (!file) continue;
            shown++;
            const btn = action(
              grid,
              '',
              async () => {
                m.close();
                await choose(file);
              },
              'gd-pick-photo'
            );
            quietName(btn, tr('{0}の写真 {1}', date, shown));
            thumb(btn, view.p.src(file.path, ''), file.basename, 's');
          }
        }
        if (total > limit)
          action(list, tr('さらに写真を表示'), () => {
            const pos = body.scrollTop;
            limit += 36;
            update();
            body.scrollTop = pos;
          });
      }
    };
    search.oninput = () => {
      query = search.value;
      update();
    };
    update();
    action(footer, tr('閉じる'), () => m.close());
  });
}
export function photoChoice(view, body, rooms, value, portraitKind = '') {
  const line = el(body, 'div', '', 'mg-photo-choice');
  const status = el(line, 'div', '', 'mg-photo-status'),
    image = el(status, 'img'),
    label = el(status, 'span');
  const buttons = el(line, 'div', '', 'mg-photo-actions');
  if (portraitKind) line.classList.add('mg-icon-choice');
  let chosen = value || '',
    edited = null;
  image.hidden = !chosen;
  if (chosen) image.src = view.p.src(chosen, '');
  label.textContent = chosen ? tr('選択中の写真') : tr('写真未設定');
  const crop = (bytes, name) =>
    namedAvatar(view, {file: {path: '', basename: ''}, name: '', meta: {}}, '', '', false, null, {
      title: tr('アイコンの切り抜き'),
      iconOnly: true,
      bytes,
      commit: async result => {
        edited = result.bytes;
        image.src = result.preview;
        image.hidden = false;
        label.textContent = name;
      }
    });
  if (portraitKind) {
    const pick = input(line, 'file', '', tr('パソコンから選ぶ'));
    pick.hidden = true;
    pick.accept = 'image/png,image/jpeg,image/webp';
    action(buttons, tr('パソコンから選ぶ'), () => pick.click());
    pick.onchange = async () => {
      const file = pick.files[0];
      pick.value = '';
      if (file)
        try {
          crop(await file.arrayBuffer(), file.name);
        } catch (e) {
          notify(tr('画像を開けませんでした。'), {error: true});
        }
    };
  }
  action(buttons, tr('アルバムから選ぶ'), () =>
    roomPhotoPicker(
      view,
      rooms,
      async file => {
        if (portraitKind) {
          crop(await view.p.app.vault.readBinary(file), file.name);
          return;
        }
        chosen = file.path;
        image.src = view.p.src(chosen, '');
        image.hidden = false;
        label.textContent = file.name;
      },
      rooms.length > 1 || !!portraitKind
    )
  );
  return portraitKind
    ? async () => (edited ? storePortrait(view.p, edited, DIR.photos + '/' + portraitKind) : chosen)
    : () => chosen;
}
