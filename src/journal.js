import {ItemView, setIcon} from 'obsidian';
import {albumAvatar, albumSelection, changeCover, confirmDelete} from './album.js';
import {monthGrid} from './calendar.js';
import {applyColors} from './colors.js';
import {K, TYPE, dayPattern} from './constants.js';
import {revealLabel, savePhotos} from './download.js';
import {day, foldHost, metaFor, normalizeID, ordered, sampleRoom, txt, wikilink} from './data.js';
import {loadEmojiPack} from './emoji.js';
import {
  hostProfile,
  namedAvatar,
  portrait,
  profileDialog,
  remoteAvatar,
  searchHosts,
  socialLink,
  socialValue
} from './hosts.js';
import {PAGES, dayTitle, pageName, tr} from './i18n.js';
import {avatarDetail, mySpace} from './mypage.js';
import {RoomForm} from './rooms.js';
import {amountLabel, dayFiles} from './files.js';
import {addRoomFiles, dayFilesSection} from './logview.js';
import {startCard} from './start.js';
import {cardsEditor, defaultCards, measures, periods, statistic} from './stats.js';
import {pinFavorite} from './transactions.js';
import {
  action,
  disclose,
  el,
  glideToTop,
  hasImage,
  highlight,
  input,
  keySave,
  miniDialog,
  motion,
  multiline,
  notify,
  popMenu,
  preview,
  quietName,
  revealFile,
  select,
  thumb,
  tip,
  undoLabel
} from './ui.js';

export class Journal extends ItemView {
  constructor(leaf, p) {
    super(leaf);
    this.p = p;
    this.page = 'ホーム';
    this.month = new Date();
    this.selected = '';
    this.serial = 0;
  }
  getViewType() {
    return TYPE;
  }
  getDisplayText() {
    return 'gogh days';
  }
  getIcon() {
    return 'images';
  }
  drawInboxBadge() {
    const badge = this.inboxBadge;
    if (!badge) return;
    const n = this.p.inboxCount,
      value = n > 0 ? String(n) : '';
    if (badge.textContent !== value) badge.textContent = value;
    // ボタンの文字（＋ 写真を記録）にはツールチップを出さない。数字だけでは意味が分からないので、
    // 数字の上に乗せたときだけ「記録待ち 14枚」と出す。読み上げは「＋ 写真を記録 記録待ち 14枚」になる（v7.2.4）
    badge.parentElement.removeAttribute('aria-label');
    badge.parentElement.removeAttribute('aria-description');
    badge.removeAttribute('title');
    if (value) tip(badge, tr('記録待ち {0}枚', value));
    else badge.removeAttribute('aria-label');
    this.drawStartCard?.();
  }
  async onOpen() {
    // ここで onLayoutReady を待つと、Obsidian がワークスペースの読み込みでこのビューを待ち続けて起動が止まる（v7.0.2）。
    // 画像は読めるまで DOM に入れないので、すぐ描いてよい
    await this.render();
  }
  async onClose() {
    this.dismissMenu?.();
    this.bulkObserver?.disconnect();
    this.railObserver?.disconnect();
    this.homeObserver?.disconnect();
  }
  async go(page, path, date) {
    this.autoDay = '';
    this.entryDay = date || '';
    if (page === '部屋' && this.page !== '部屋')
      this.origin = {
        page: this.page,
        month: this.month,
        selected: this.selected,
        scroll: this.contentEl.querySelector('.gj-main')?.scrollTop || 0
      };
    const previous = this.origin;
    const restoring = this.page === '部屋' && previous?.page === page;
    this.page = page;
    this.path = path;
    this.selected = page === '部屋' ? '' : date || (restoring ? previous.selected : '');
    this.month =
      date && dayPattern.test(date) ? new Date(date + 'T12:00:00') : restoring ? previous.month : new Date();
    await this.render();
    if (date) this.focusDay?.(date, false);
    this.entryDay = '';
    if (restoring) {
      const m = this.contentEl.querySelector('.gj-main');
      if (m) m.scrollTop = previous.scroll;
    }
  }
  async render() {
    const token = ++this.serial;
    if (this.p.cfg.emojiStyle === 'twemoji') await loadEmojiPack().catch(() => {});
    let rooms = await this.p.rooms();
    if (token !== this.serial) return;
    const root = this.contentEl;
    applyColors(root, this.p);
    const old = root.querySelector('.gj-main');
    const restore =
      this.page === '部屋' && old?.dataset.room === this.path
        ? {
            scroll: old.scrollTop,
            days: new Set(Array.from(old.querySelectorAll('details[data-day][open]'), e => e.dataset.day))
          }
        : null;
    this.dismissMenu?.();
    this.bulkObserver?.disconnect();
    this.railObserver?.disconnect();
    this.homeObserver?.disconnect();
    let nav = this.navigation;
    if (!nav || nav.parentElement !== root) {
      root.replaceChildren();
      root.classList.add('gj', 'gj-page');
      nav = this.navigation = el(root, 'nav', '', 'gj-nav');
      el(nav, 'strong', 'gogh days');
      const tabs = el(nav, 'div', '', 'gd-tabs');
      // 今いるタブをもう一度押したときは描き直さず、先頭に戻るだけにする
      for (const tab of PAGES)
        action(tabs, pageName(tab), () =>
          this.page === tab && !this.selected && this.month?.getMonth() === new Date().getMonth()
            ? glideToTop(this.contentEl.querySelector('.gj-main'))
            : this.go(tab)
        ).dataset.page = tab;
      const record = action(nav, tr('＋ 写真を記録'), () => this.p.openReview(), 'gd-record');
      this.inboxBadge = el(record, 'small', '', 'gj64-count');
      this.drawInboxBadge();
      const settings = action(
        nav,
        '',
        () => {
          this.app.setting.open();
          this.app.setting.openTabById(this.p.manifest.id);
        },
        'gj64-settings'
      );
      require('obsidian').setIcon(el(settings, 'span'), 'settings');
      tip(settings, tr('写真日記の設定'));
    } else for (const child of [...root.children]) if (child !== nav) child.remove();
    const previous = nav.querySelector('[aria-current="page"]'),
      next = [...nav.querySelectorAll('[data-page]')].find(b => b.dataset.page === this.page);
    if (previous !== next) {
      const pill = this.tabPill || (this.tabPill = document.createElement('span'));
      pill.className = 'mg-nav-pill';
      pill.setAttribute('aria-hidden', 'true');
      const moving = pill.isConnected ? pill.getBoundingClientRect() : null;
      const from = moving?.width ? moving : previous?.getBoundingClientRect();
      this.tabMotion?.cancel();
      previous?.classList.remove('active');
      previous?.removeAttribute('aria-current');
      if (next) {
        next.classList.add('active');
        next.setAttribute('aria-current', 'page');
        next.append(pill);
        const to = next.getBoundingClientRect();
        if (from && to.width)
          this.tabMotion = motion(
            pill,
            [
              {
                transform:
                  'translate(' +
                  (from.x - to.x) +
                  'px,' +
                  (from.y - to.y) +
                  'px) scaleX(' +
                  from.width / to.width +
                  ')'
              },
              {transform: 'none'}
            ],
            155
          );
      } else pill.remove();
    }
    const main = el(root, 'main', '', 'gj-main');
    if (this.page === '部屋') {
      const room = rooms.find(r => r.file.path === this.path);
      if (room) {
        main.dataset.room = this.path;
        this.detail(main, room, restore);
        if (restore) main.scrollTop = restore.scroll;
        return;
      }
    }
    if (this.page === 'マイページ') {
      mySpace(this, main, rooms, true);
      return;
    }
    if (this.page === '訪れた部屋') {
      rooms = rooms.filter(r => !r.own);
      const h = el(main, 'header', '', 'gj-head');
      el(h, 'h1', tr('訪れた部屋'));
      action(h, tr('＋ 訪れた部屋を作成'), () => this.create(), 'mod-cta');
      const search = input(main, 'search', '', tr('部屋名・ルームIDで検索'));
      search.placeholder = tr('部屋名・ルームIDで検索');
      search.className = 'gj-search';
      const sortBar = el(main, 'div', '', 'gj-sortbar');
      const sort = select(
        sortBar,
        [
          ['recent', tr('最終訪問日')],
          ['room', tr('部屋名')],
          ['host', tr('ホスト名')]
        ],
        this.p.cfg.sort || 'recent'
      );
      quietName(sort, tr('部屋の並び順'));
      const sortWrap = el(sortBar, 'div', '', 'gj6-sort');
      sortWrap.append(sort);
      const sortText = el(sortWrap, 'span');
      sortText.setAttribute('aria-hidden', 'true');
      const grid = el(main, 'div', '', 'gj-rooms');
      // まだ1部屋もないときは、空振りする検索と並べ替えを出さず、作り方だけを書く（v7.4.0）
      if (!rooms.length) {
        search.remove();
        sortBar.remove();
        grid.remove();
        const empty = el(main, 'div', '', 'gd-empty-state');
        el(empty, 'strong', tr('まだ部屋がありません'));
        el(empty, 'span', tr('部屋は、写真を記録するときにも作れます。'));
        return;
      }
      const profiles = rooms.map(r => {
        const profile = hostProfile(this.p, r);
        return {r, profile, host: profile.name};
      });
      const show = () => {
        sortText.textContent = sort.selectedOptions[0]?.textContent;
        grid.replaceChildren();
        const q = foldHost(search.value);
        const name = (a, b) => a.r.name.localeCompare(b.r.name, 'ja', {numeric: true});
        const ranked = profiles.filter(
          ({r, host, profile}) =>
            (!this.hostFilter || this.hostFilter === profile.file?.path) &&
            ([r.name, host, r.meta[K.roomId]].some(value => foldHost(value).includes(q)) ||
              (normalizeID(q) && normalizeID(r.meta[K.roomId]).includes(normalizeID(q))))
        );
        ranked.sort((a, b) =>
          sort.value === 'recent'
            ? (b.r.dated.at(-1) || '').localeCompare(a.r.dated.at(-1) || '') || name(a, b)
            : sort.value === 'host'
              ? Number(!a.host) - Number(!b.host) || a.host.localeCompare(b.host, 'ja') || name(a, b)
              : name(a, b)
        );
        if (this.p.cfg.reverse?.[sort.value]) ranked.reverse();
        direction.textContent = (sort.value === 'recent' ? [tr('新しい順'), tr('古い順')] : ['A→Z', 'Z→A'])[
          +!!this.p.cfg.reverse?.[sort.value]
        ];
        for (const {r} of ranked) this.tile(grid, r);
        if (!grid.childElementCount) el(grid, 'p', tr('一致する部屋はありません。'));
      };
      // 並び替えは表示の切り替えなので、控えめな文字ボタン（gd-quiet）。左の「最終訪問日 ⌄」と同じ調子
      const direction = action(
        sortBar,
        '',
        async () => {
          this.p.cfg.reverse = {...this.p.cfg.reverse, [sort.value]: !this.p.cfg.reverse?.[sort.value]};
          show();
          await this.p.persist();
        },
        'gd-quiet'
      );
      search.value = this.query || '';
      sort.onchange = async () => {
        this.p.cfg.sort = sort.value;
        show();
        await this.p.persist();
      };
      search.placeholder = tr('部屋名・ホスト名・ルームIDで検索');
      quietName(search, search.placeholder);
      searchHosts(this, search, profiles, show);
      show();
      return;
    }
    mySpace(
      this,
      main,
      rooms.filter(r => !sampleRoom(r)),
      false
    );
    rooms = rooms.filter(r => !sampleRoom(r));
    // 記録が1件もないあいだは、統計やカレンダーの代わりに「はじめての記録」を出す（v7.4.0）
    if (!rooms.some(r => r.dated.length)) {
      startCard(this, main);
      return;
    }
    const head = el(main, 'header', '', 'gj-head');
    main.classList.add('gj5-home');
    action(head, tr('統計カードを編集'), () => cardsEditor(this, rooms, head, stats), 'gj-sub');
    const visited = rooms.filter(r => !r.own && r.days.size);
    const stats = el(main, 'div', '', 'gj-stats');
    for (const [type, period] of this.p.cfg.cards || defaultCards) {
      const cell = el(stats, 'div');
      el(cell, 'small', (period === 'all' ? '' : periods[period] + ' · ') + measures[type]);
      el(cell, 'strong', statistic(rooms, type, period, undefined, this.p).toLocaleString('ja-JP'));
    }
    const cols = el(main, 'div', '', 'gj-cols');
    // 統計カードが2〜3枚のときは、下の段（カレンダー：最近の記録）をカードの縦のラインにそろえる
    const cardCount = stats.childElementCount;
    if (cardCount === 2 || cardCount === 3) {
      cols.classList.add('gd-home-cols');
      cols.style.setProperty('--gd-stat-cols', String(cardCount));
    }
    const side = el(cols, 'aside', '', 'gj-side');
    this.calendar(side, rooms, () => this.render());
    const panel = el(cols, 'section', '', 'gj-panel');
    el(
      panel,
      'h2',
      this.selected
        ? tr('{0} · {1}部屋', this.selected, rooms.filter(r => r.days.has(this.selected)).length)
        : tr('最近の記録')
    );
    panel.classList.add('gj5-recent');
    const collapse = async () => {
      this.recentCount = 3;
      await this.render();
      this.contentEl.querySelector('.gj5-recent')?.scrollIntoView({block: 'nearest'});
    };
    const latest = rooms
      .flatMap(r => r.dated.filter(d => !this.selected || d === this.selected).map(d => ({r, d})))
      .sort((a, b) => b.d.localeCompare(a.d));
    const appendRecent = (from, to) => {
      for (const {r, d} of latest.slice(from, to)) {
        const card = action(panel, '', () => this.p.jump(r.file.path, d), 'gj-day-card');
        el(card, 'strong', r.name);
        el(card, 'small', d + ' · ' + (r.own ? tr('自分の部屋への来訪') : tr('訪問')));
        if (!this.selected) card.classList.add('compact');
        const strip = el(card, 'span', '', 'gj-strip');
        for (const path of ordered(r, r.days.get(d).links).slice(0, this.selected ? 3 : 1))
          thumb(strip, this.p.src(path, r.file.path), r.name, this.selected ? 's' : 'xs');
      }
    };
    appendRecent(0, this.selected ? latest.length : this.recentCount || 3);
    // 最初の3件のときだけ、カレンダーの高さまでの余りを3行に配る（1〜2件・日付の一覧・展開中は配らない）
    panel.classList.toggle(
      'gd-recent-spread',
      !this.selected && Math.min(latest.length, this.recentCount || 3) === 3
    );
    if (!this.selected) {
      const footer = el(panel, 'div', '', 'gd-recent-foot');
      const more = action(
          footer,
          '',
          () => {
            const pos = main.scrollTop,
              from = this.recentCount || 3;
            this.recentCount = Math.min(latest.length, from + 6);
            appendRecent(from, this.recentCount);
            panel.classList.remove('gd-recent-spread');
            panel.append(footer);
            updateRecent();
            main.scrollTop = pos;
            const first = panel.querySelectorAll('.gj-day-card')[from];
            motion(first, [{opacity: 0.4}, {opacity: 1}]);
            if (more.hidden) less.focus({preventScroll: true});
          },
          'gj-sub'
        ),
        less = action(footer, tr('3件に戻す'), collapse, 'gj-sub');
      const updateRecent = () => {
        const n = this.recentCount || 3;
        more.hidden = n >= latest.length;
        more.textContent = tr('さらに{0}件表示', Math.min(6, Math.max(0, latest.length - n)));
        less.hidden = n <= 3;
      };
      updateRecent();
    }
    if (this.selected)
      action(panel, tr('最近の記録に戻る'), () => {
        this.selected = '';
        return this.render();
      }).classList.add('gd-recent-back');
    if (!latest.length)
      el(
        panel,
        'p',
        this.selected ? tr('この日の記録はまだありません。') : tr('まだ記録がありません。'),
        'gj-muted'
      );
    // よく訪れる部屋：「最近の記録」と同じく、見出しはカードの中に置く
    const often = visited
      .slice()
      .sort((a, b) => b.dated.length - a.dated.length)
      .slice(0, 3);
    if (often.length) {
      const card = el(side, 'section', '', 'gj-panel gd-often');
      el(card, 'h2', tr('よく訪れる部屋'));
      for (const r of often)
        action(card, tr('{0}　{1}日', r.name, r.dated.length), () => this.go('部屋', r.file.path), 'gj-line');
    }
    // 「最近の記録」の最低の高さ＝カレンダーカードの実際の高さ（v7.2.2）。
    // 左の列（カレンダー＋よく訪れる部屋）の大きさが変わるたびに測り直す。左の列は右のカードの高さに影響されないので、
    // 測った値を渡しても測り直しの連鎖は起きない。1列表示のときに効かせないのは CSS 側で決める
    cols.classList.add('gd-home-grid');
    const fit = () => {
      const calendarCard = side.firstElementChild;
      if (calendarCard)
        cols.style.setProperty('--gd-cal-h', calendarCard.getBoundingClientRect().height + 'px');
    };
    fit();
    this.homeObserver = new ResizeObserver(fit);
    this.homeObserver.observe(side);
  }
  create(own = false) {
    const m = new RoomForm(this.p, null, f => this.go('部屋', f.path));
    m.own = own;
    m.open();
  }
  tile(grid, r) {
    // 部屋カードは内容が変わらない限り使い回す（戻る・検索・並べ替えで作り直さない）
    const host = hostProfile(this.p, r),
      sig = [r.stamp, r.size, host.file?.stat.mtime, host.name, this.p.cfg.emojiStyle].join('|');
    const cache = this.tiles || (this.tiles = new Map()),
      cached = cache.get(r.file.path);
    if (cached && cached.sig === sig && cached.r === r) {
      grid.append(cached.node);
      return;
    }
    const b = action(grid, '', () => this.go('部屋', r.file.path), 'gj-tile');
    cache.set(r.file.path, {sig, r, node: b});
    const cov = wikilink(r.meta[K.cover]) || [...r.days.values()].find(g => g.links.length)?.links[0];
    if (!thumb(b, this.p.src(cov, r.file.path), r.name, 's')) el(b, 'div', '⌂', 'gj-empty-cover');
    const cap = el(b, 'span');
    el(cap, 'strong', r.name);
    el(cap, 'small', r.own ? tr('自分の部屋') : host.name || tr('ホスト未登録'));
    if (r.dated.at(-1)) el(cap, 'small', r.dated.at(-1));
  }
  calendar(parent, rooms, pick, redraw, direction = 0) {
    const panel = el(parent, 'section', '', 'gj-panel');
    const bar = el(panel, 'div', '', 'gj-head');
    const year = this.month.getFullYear(),
      month = this.month.getMonth();
    const change = delta => {
      this.month = new Date(year, month + delta, 1);
      const marker = panel.ownerDocument.createComment('month');
      panel.replaceWith(marker);
      this.calendar(parent, rooms, pick, redraw, delta);
      const next = parent.lastElementChild;
      marker.replaceWith(next);
      next
        .querySelector(delta < 0 ? 'button:first-child' : '.gj-head button:last-child')
        ?.focus({preventScroll: true});
    };
    tip(
      action(bar, '‹', () => change(-1)),
      tr('前の月')
    );
    el(bar, 'strong', tr('{0}年 {1}月', year, month + 1));
    tip(
      action(bar, '›', () => change(1)),
      tr('次の月')
    );
    const cal = monthGrid(panel, direction);
    for (let i = 0; i < new Date(year, month, 1).getDay(); i++) el(cal, 'span');
    for (let i = 1; i <= new Date(year, month + 1, 0).getDate(); i++) {
      const d = day(new Date(year, month, i));
      const n = rooms.filter(r => r.days.has(d)).length;
      const b = action(
        cal,
        '',
        () => {
          this.selected = d;
          return pick(d);
        },
        // 日付のマスは独自の見た目（基本のボタンの見た目は付けない）。記録のない日は押せない
        'gd-cal-day' + (n ? ' marked' : '')
      );
      el(b, 'span', String(i));
      b.disabled = !n;
      // 部屋数は見た目（濃さ）だけでは分からないので、記録のある日だけツールチップで出す。記録のない日は押せず、何も出さない
      if (n) tip(b, tr('{0} · {1}部屋', d, n));
      b.style.setProperty('--gj-heat', String(n < 2 ? 0.16 : n === 2 ? 0.36 : n < 5 ? 0.58 : 0.85));
      if (d === day(Date.now())) {
        b.classList.add('today');
        b.setAttribute('aria-current', 'date');
        b.title += tr(' · 今日');
      }
      b.classList.toggle('current', this.selected === d);
    }
    if (this.page === 'ホーム') {
      const legend = el(panel, 'small', '', 'gj-legend');
      for (const [label, heat] of [
        ['0', 0],
        ['1', 0.16],
        ['2', 0.36],
        ['3–4', 0.58],
        ['5+', 0.85]
      ]) {
        const item = el(legend, 'span', label);
        item.style.setProperty('--gj-heat', heat);
      }
      legend.append(tr(' 部屋'));
    }
  }
  menu(room, date, path, start, anchor, done) {
    const f = this.p.resolve(path, room.file.path);
    if (!f) return;
    const info = metaFor(room, path),
      p = this.p;
    popMenu(
      anchor,
      ({add, info: box, separator}) => {
        if ([].concat(room.meta[K.favorites] || []).includes(path)) {
          const key = JSON.stringify([room.file.path, path]);
          add(p.cfg.homeFavorite === key ? tr('ホームの固定を解除') : tr('ホームに飾る'), () =>
            pinFavorite(p, key)
          );
        }
        add(tr('部屋の表紙にする'), async () => {
          await this.app.fileManager.processFrontMatter(room.file, fm => (fm[K.cover] = '[[' + path + ']]'));
          p.index.delete(room.file.path);
          room.meta[K.cover] = '[[' + path + ']]';
          this.contentEl.querySelector('header.gj-head')?.dispatchEvent(new Event('mg-cover-updated'));
        });
        add(tr('アバターに登録'), () => albumAvatar(this, room, f));
        add(tr('この写真から選択'), () => start());
        add(tr('ダウンロードフォルダに保存'), () => savePhotos(p, [f]));
        add(revealLabel(), () => revealFile(p, f));
        add(tr('削除'), () => confirmDelete(this, room, [{date, path}], done), 'gj61-danger');
        separator();
        const about = box();
        el(about, 'strong', info.name || f.name);
        el(
          about,
          'small',
          (room.meta[K.photoInfo]?.[path]
            ? tr('撮影日 {0} {1}', info.date, info.time)
            : tr('訪問日 {0}', date)) +
            ' · ' +
            (f.stat.size / 1e6).toFixed(2) +
            ' MB'
        );
        add(tr('ファイル名をコピー'), async () => {
          await navigator.clipboard.writeText(info.name || f.name);
          notify(tr('ファイル名をコピーしました。'));
        });
      },
      tr('写真の操作')
    );
  }
  detail(main, r, restore) {
    if (this.origin) {
      const back = action(main, '', () => this.go(this.origin.page), 'gj-back');
      require('obsidian').setIcon(el(back, 'span', '', 'gj-back-icon'), 'chevron-left');
      el(back, 'span', tr('{0}に戻る', pageName(this.origin.page)));
    }
    const h = el(main, 'header', '', 'gj-head');
    el(h, 'h1', r.name);
    const headActions = el(h, 'div', '', 'gd-head-actions');
    action(
      headActions,
      r.own ? tr('＋ 来訪を記録') : tr('＋ 訪問を記録'),
      () => this.p.openReview(r.file.path),
      'mod-cta'
    );
    const coverSlot = document.createElement('div');
    coverSlot.className = 'gd-cover-slot';
    const drawCover = () => {
      const old = coverSlot.querySelector('.mg-room-cover img')?.cloneNode();
      coverSlot.querySelector('.mg-room-cover')?.remove();
      const coverPath = wikilink(r.meta[K.cover]),
        coverSrc = coverPath && this.p.src(coverPath, r.file.path);
      if (coverSrc) {
        const framed = action(
          coverSlot,
          '',
          () => preview(this.p, [{src: coverSrc, name: tr('{0}の表紙', r.name)}], 0, null, framed),
          'mg-room-cover'
        );
        quietName(framed, tr('表紙を拡大'));
        const photo = thumb(framed, coverSrc, tr('{0}の表紙', r.name));
        if (old) {
          old.className = 'gd-cover-old';
          framed.append(old);
          const fade = () => {
            motion(photo, [{opacity: 0}, {opacity: 1}]);
            const a = motion(old, [{opacity: 1}, {opacity: 0}]);
            if (a) a.onfinish = () => old.remove();
            else old.remove();
          };
          if (photo.complete && photo.naturalWidth > 0) fade();
          else {
            photo.onload = fade;
            photo.onerror = () => old.remove();
          }
        }
      }
    };
    drawCover();
    h.addEventListener('mg-cover-updated', drawCover);
    if (r.meta[K.roomId]) {
      const id = txt(r.meta[K.roomId]),
        copy = action(
          main,
          '',
          async () => {
            await navigator.clipboard.writeText(id);
            notify(tr('ルームIDをコピーしました。'));
          },
          'gj61-id'
        );
      el(copy, 'small', tr('ルームID'));
      el(copy, 'span', id);
      require('obsidian').setIcon(el(copy, 'span'), 'copy');
      // 見えているのはルームIDだけなので、押すとコピーできることをツールチップで出す
      tip(copy, tr('ルームIDをコピー'));
      copy.setAttribute('aria-description', id);
    }
    if (r.meta[K.description]) {
      const desc = txt(r.meta[K.description]);
      const p = el(main, 'p', desc.length > 96 ? desc.slice(0, 96) + '…' : desc);
      if (desc.length > 96)
        action(main, tr('続きを読む'), () => {
          p.textContent = desc;
        });
    }
    const tools = el(main, 'div', '', 'gj-tools');
    el(tools, 'span', tr('{0}{1}日 · 写真 {2}枚', r.own ? tr('来訪') : tr('訪問'), r.dated.length, r.count));
    const kind = r.own ? tr('訪れた部屋に変更') : tr('自分の部屋に変更');
    const more = action(
      headActions,
      '⋯',
      () =>
        popMenu(
          more,
          ({add, separator}) => {
            add(tr('部屋情報を編集'), () => new RoomForm(this.p, r, () => this.render(), this).open());
            add(tr('表紙を変更'), () => changeCover(this, r));
            add(tr('会話ログ・動画を追加'), () => addRoomFiles(this, r));
            add(kind, () =>
              miniDialog(this.p, kind, (b, f, m) => {
                el(b, 'p', tr('「{0}」の区分を変更します。写真、日付、ホスト情報は引き継がれます。', r.name));
                action(f, tr('キャンセル'), () => m.close());
                action(
                  f,
                  kind,
                  async () => {
                    await this.app.fileManager.processFrontMatter(r.file, fm => (fm[K.own] = !r.own));
                    this.p.index.delete(r.file.path);
                    m.close();
                    this.origin = null;
                    await this.go(r.own ? '訪れた部屋' : 'マイページ');
                    await this.go('部屋', r.file.path);
                  },
                  'mod-cta'
                );
              })
            );
            separator();
            add(tr('部屋ノートを開く'), () => this.app.workspace.getLeaf('tab').openFile(r.file));
          },
          tr('部屋の操作')
        ),
      'gd-more-button'
    );
    tip(more, tr('部屋の操作'));
    main.append(coverSlot);
    if (r.own) {
      const months = el(main, 'details');
      el(months, 'summary', tr('月ごとに見る'));
      const grid = el(months, 'div', '', 'gj-album');
      const seen = new Set();
      for (const d of [...r.dated].reverse()) {
        const m = d.slice(0, 7);
        const path = r.days.get(d).links[0];
        if (seen.has(m) || !path) continue;
        seen.add(m);
        const a = action(grid, '', () => this.p.jump(r.file.path, d), 'gd-month-thumb');
        thumb(a, this.p.src(path, r.file.path), m, 's');
        el(a, 'span', m);
      }
    }
    const cols = el(main, 'div', '', 'gj-cols mg-room-columns');
    let album;
    const side = el(cols, 'aside', '', 'gj-side');
    const calendarSlot = el(side, 'div');
    side.classList.add('gj62-side');
    const nodes = new Map();
    this.focusDay = (d, mark = true) => {
      const target = nodes.get(d);
      if (!target) return;
      if (this.autoDay !== d) {
        const old = nodes.get(this.autoDay);
        if (old) old.open = false;
      }
      this.autoDay = d;
      if (mark) this.selected = d;
      target.open = true;
      target.prepare();
      const header = target.firstElementChild,
        offset = main.getBoundingClientRect().top + main.clientHeight * 0.4;
      main.style.removeProperty('--gj62-tail');
      const desired = main.scrollTop + header.getBoundingClientRect().top - offset;
      const extra = Math.ceil(desired - (main.scrollHeight - main.clientHeight));
      if (extra > 0) main.style.setProperty('--gj62-tail', extra + 'px');
      main.scrollTop = desired;
      highlight(header);
      side
        .querySelectorAll('.gj-calendar button')
        .forEach(b => b.classList.toggle('current', mark && b.title.startsWith(d)));
    };
    const drawCal = () => {
      calendarSlot.replaceChildren();
      this.calendar(calendarSlot, [r], d => this.focusDay(d), drawCal);
    };
    drawCal();
    album = el(cols, 'section', '', 'gj-panel');
    const selection = albumSelection(this, album, r);
    const bar = album.querySelector('.gj6-album-head');
    const albumTitle = bar.querySelector('h2'),
      albumName = albumTitle.textContent;
    action(
      bar,
      tr('日付を選ぶ'),
      () =>
        miniDialog(this.p, tr('日付を選ぶ'), (b, f, m) => {
          const draw = () => {
            b.replaceChildren();
            this.calendar(
              b,
              [r],
              d => {
                m.close();
                drawCal();
                this.focusDay(d);
              },
              draw
            );
          };
          draw();
        }),
      'gj62-cal'
    );
    const rail = el(this.contentEl, 'div', '', 'gj63-rail');
    this.contentEl.insertBefore(rail, this.contentEl.querySelector('.gj6-bulk'));
    const up = action(rail, '↑', () => {}, 'gj62-up');
    // 先頭へ戻る：約 0.26 秒で滑らかに（ui.js の glideToTop）
    up.onclick = () =>
      glideToTop(main, {
        onDone: () => {
          h.tabIndex = -1;
          h.focus({preventScroll: true});
          scroll();
        }
      });
    tip(up, tr('部屋の先頭へ'));
    const months = [];
    const scroll = () => {
      let current = '';
      const boundary = bar.getBoundingClientRect().bottom + 2;
      for (const node of months) {
        if (node.getBoundingClientRect().top > boundary) break;
        current = node.textContent;
      }
      const title =
        h.getBoundingClientRect().bottom < main.getBoundingClientRect().top
          ? [r.name, current].filter(Boolean).join(tr(tr(' ／ ')))
          : albumName;
      if (albumTitle.textContent !== title) albumTitle.textContent = title;
      rail.hidden = up.hidden = main.scrollTop < Math.min(180, main.clientHeight * 0.4);
    };
    scroll();
    const position = () => {
      const pane = this.contentEl.getBoundingClientRect(),
        edge = pane.right - album.getBoundingClientRect().right;
      let inset = Math.max(Math.min(82, pane.width / 4), edge >= 60 ? edge - 52 : edge + 12),
        lift = 0;
      for (const status of this.contentEl.ownerDocument.querySelectorAll('.status-bar')) {
        const rect = status.getBoundingClientRect(),
          bottom = rail.getBoundingClientRect().bottom;
        if (
          !rect.width ||
          rect.top >= bottom ||
          rect.bottom <= bottom - 44 ||
          rect.right < pane.right - inset - 48 ||
          rect.left >= pane.right - inset
        )
          continue;
        if (rect.left - pane.left >= 64) inset = Math.max(inset, pane.right - rect.left + 8);
        else lift = Math.max(lift, bottom - rect.top + 6);
      }
      // 位置は CSS 変数で渡す（v8.0.0）
      const bulk = this.contentEl.querySelector('.gj6-bulk')?.offsetHeight || 0;
      rail.style.setProperty('--gd-rail-right', Math.max(Math.min(82, pane.width / 4), inset) + 'px');
      rail.style.setProperty('--gd-rail-bottom', bulk + 'px');
      rail.style.setProperty('--gd-rail-pad', (bulk ? 16 : 56) + lift + 'px');
      const narrow = pane.width <= 650;
      if (narrow && up.parentElement !== bar) bar.append(up);
      else if (!narrow && up.parentElement !== rail) rail.append(up);
    };
    const observeStatus = () => {
      for (const status of this.contentEl.ownerDocument.querySelectorAll('.status-bar'))
        this.railObserver.observe(status);
    };
    let frame = 0;
    main.addEventListener(
      'scroll',
      () => {
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          scroll();
          if (!rail.hidden) {
            observeStatus();
            position();
          }
        });
      },
      {passive: true}
    );
    this.railObserver = new ResizeObserver(position);
    this.railObserver.observe(album);
    this.railObserver.observe(this.contentEl);
    this.railObserver.observe(this.contentEl.querySelector('.gj6-bulk'));
    for (const status of this.contentEl.ownerDocument.querySelectorAll('.status-bar'))
      this.railObserver.observe(status);
    position();
    const entries = [...r.days.entries()].sort((a, b) => b[0].localeCompare(a[0]));
    const initial =
      this.entryDay ||
      entries.find(([d, g]) => dayPattern.test(d) && g.links.length)?.[0] ||
      entries.find(([, g]) => g.links.length)?.[0];
    let lastMonth = '';
    for (const [i, [date, g]] of entries.entries()) {
      const dated = dayPattern.test(date),
        month = dated ? date.slice(0, 7) : '';
      if (month && month !== lastMonth)
        months.push(
          el(album, 'h3', tr('{0}年{1}月', Number(date.slice(0, 4)), Number(date.slice(5, 7))), 'gj64-month')
        );
      lastMonth = month;
      const details = el(album, 'details');
      details.dataset.day = date;
      const summary = el(details, 'summary');
      const files = dayFiles(g);
      if (g.links.length) {
        const first = this.p.src(g.links[0], r.file.path);
        if (first) {
          const img = thumb(summary, first, '', 'xs');
          img.classList.add('gj64-thumb');
        }
      } else if (files.length) {
        // 写真のない日（会話ログ・動画だけ）は、サムネイルの場所に印を置く（v8.1.0）
        const mark = el(summary, 'span', '', 'gj64-thumb gd-thumb-icon');
        mark.ariaHidden = 'true';
        setIcon(mark, files.some(f => f.kind === 'log') ? 'messages-square' : 'film');
      }
      const heading = el(summary, 'span', '', 'gj64-day');
      let note = r.meta[K.visitNotes]?.[date] ?? g.memo[0] ?? '';
      const title = () => {
        heading.replaceChildren();
        el(heading, 'strong', dated ? dayTitle(date) : date);
        el(
          heading,
          'small',
          files.length
            ? amountLabel(
                g.links.length,
                files.filter(f => f.kind === 'log').length,
                files.filter(f => f.kind === 'video').length
              )
            : tr('{0}枚', g.links.length)
        );
        if (note) el(heading, 'span', note, 'gj6-memo');
      };
      title();
      const arrow = el(summary, 'span', '', 'mg-day-arrow');
      arrow.setAttribute('aria-hidden', 'true');
      selection.date(summary, date);
      let edit;
      const editNote = e => {
        e.preventDefault();
        e.stopPropagation();
        details.open = true;
        fill();
        const body = details.children[1];
        if (body.querySelector('.gj-note')) return;
        const form = document.createElement('div');
        form.className = 'gj-note';
        body.prepend(form);
        edit.hidden = true;
        const x = multiline(form, r.own ? tr('来訪のひとこと') : tr('訪問のひとこと'), note, 3);
        x.focus();
        const close = () => {
          form.remove();
          edit.hidden = false;
          edit.focus();
        };
        const save = action(
          form,
          tr('保存'),
          async () => {
            save.disabled = true;
            try {
              await this.app.fileManager.processFrontMatter(r.file, fm => {
                if (!fm[K.visitNotes]) fm[K.visitNotes] = {};
                fm[K.visitNotes][date] = x.value.trim();
              });
              this.p.index.delete(r.file.path);
              note = x.value.trim();
              title();
              edit.textContent = note ? tr('編集') : tr('＋ ひとこと');
              close();
            } finally {
              save.disabled = false;
            }
          },
          'mod-cta'
        );
        keySave(form, save);
        x.onkeydown = e => {
          if (e.isComposing || e.keyCode === 229) return;
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            save.click();
          }
          if (e.key === 'Escape') close();
        };
        action(form, tr('取消'), close);
      };
      const fill = () => {
        if (details.children.length > 1) return;
        const body = el(details, 'div');
        {
          const u = this.p.cfg.undo,
            room =
              u && Date.now() - (u.at || 0) < 1800000 ? u.rooms?.find(x => x.path === r.file.path) : null,
            count = room?.dates?.[date];
          if (count) {
            const row = el(body, 'div', '', 'gd-undo-row');
            el(
              row,
              'span',
              tr(
                'たった今記録した{0}枚{1}',
                count,
                u.rooms.length > 1 ? tr('（ほかの部屋の分もまとめて戻します）') : ''
              )
            );
            action(
              row,
              undoLabel(u),
              async () => {
                if (this.p.cfg.undo !== u) throw Error(tr('取り消し対象が変わりました。'));
                await this.p.undoLast();
              },
              'gj-sub'
            );
          }
        }
        edit = action(body, note ? tr('編集') : tr('＋ ひとこと'), () => {}, 'gj-sub');
        edit.onclick = editNote;
        if (g.guests.length) el(body, 'p', tr('来訪者　{0}', g.guests.join('、')));
        for (const memo of g.memo.slice(1)) el(body, 'p', memo);
        // 会話ログ・動画（v8.1.0）：写真の下に並べ、最後にこの日へ加えるボタン
        const tail = () => {
          dayFilesSection(body, this, r, date, files);
          action(
            body,
            tr('＋ 会話ログ・動画'),
            () => addRoomFiles(this, r, dated ? date : ''),
            'gj-sub gd-day-add'
          );
        };
        if (!g.links.length) return tail();
        const paths = ordered(r, g.links);
        const items = paths
          .map(path => ({path, src: this.p.src(path, r.file.path), name: metaFor(r, path).name}))
          .filter(x => x.src);
        const grid = el(body, 'div', '', 'gj-album');
        for (const path of paths) {
          const src = this.p.src(path, r.file.path);
          if (src) {
            const cell = el(grid, 'div');
            const a = action(
              cell,
              '',
              () =>
                preview(
                  this.p,
                  items,
                  items.findIndex(x => x.path === path),
                  (foot, x, m) => {
                    const label = () =>
                      selection.liked(x.path) ? tr('お気に入りを解除') : tr('お気に入りに追加');
                    const like = action(foot, label(), async () => {
                      like.disabled = true;
                      try {
                        await selection.favorite(x.path);
                        like.textContent = label();
                        like.ariaPressed = String(selection.liked(x.path));
                      } finally {
                        like.disabled = false;
                      }
                    });
                    like.ariaPressed = String(selection.liked(x.path));
                    const more = action(foot, '⋯', () =>
                      this.menu(
                        r,
                        date,
                        x.path,
                        () => {
                          m.close();
                          this.startPhoto(date, x.path);
                        },
                        more,
                        () => m.close()
                      )
                    );
                    tip(more, tr('写真の操作'));
                  },
                  a
                ),
              'gd-album-photo'
            );
            thumb(a, src, path.split('/').pop(), 's');
            selection.photo(cell, a, date, path);
            {
              // ホバーで出る：保存（⋯ の左）と ⋯（写真の操作）。右クリックでも ⋯ と同じメニューを出す
              const save = action(
                cell,
                '',
                () => savePhotos(this.p, [this.p.resolve(path, r.file.path)]),
                'gd-save'
              );
              setIcon(save, 'download');
              tip(save, tr('ダウンロードフォルダに保存'));
              const more = action(
                cell,
                '⋯',
                () => this.menu(r, date, path, () => selection.start(date, path), more),
                'gj-more'
              );
              tip(more, tr('写真の操作'));
              cell.addEventListener('contextmenu', e => {
                if (cell.closest('.gj5-selecting')) return;
                e.preventDefault();
                more.click();
              });
            }
          } else el(grid, 'small', tr('画像未配置 · {0}', path.split('/').pop()));
        }
        tail();
      };
      nodes.set(date, details);
      details.prepare = fill;
      summary.addEventListener('click', e => {
        if (!e.target.closest('button') && this.autoDay === date) this.autoDay = '';
      });
      disclose(details, fill);
      details.ontoggle = () => {
        if (details.open) fill();
      };
      if (restore && !this.entryDay ? restore.days.has(date) : date === initial) {
        details.open = true;
        fill();
        if (!restore || this.entryDay) this.autoDay = date;
      }
    }
    if (!entries.length) el(album, 'p', tr('最初の写真を記録すると、ここに表示されます。'), 'gj-muted');
    if (!r.own) {
      const {name, link, file, meta} = hostProfile(this.p, r);
      const card = el(side, 'section', '', 'gj-panel gj-host');
      // 見出しは「この部屋のアバター」のカードと同じ形にそろえる
      el(el(card, 'div', '', 'gj-head'), 'strong', tr('ホスト'));
      const profile = hostProfile(this.p, r),
        row = file
          ? action(card, '', () => profileDialog(this, r), 'gj-host-row gj6-profile')
          : el(card, 'div', '', 'gj-host-row');
      const icon = portrait(
        row,
        this.p,
        name,
        this.p.src(wikilink(meta[K.hostIcon]), file?.path || r.file.path)
      );
      el(row, 'strong', name || tr('未登録'));
      if (!hasImage(icon))
        remoteAvatar(this.p, profile, r)
          .then(url => {
            if (url && icon.isConnected) thumb(icon, url, name);
          })
          .catch(() => {});
      const links = el(card, 'div', '', 'gj-socials');
      for (const k of ['X', 'BlueSky', 'SNS'])
        socialLink(links, k, k === 'SNS' ? txt(meta[k] || r.meta[k]) : socialValue(meta, r, k));
    }
    if (![].concat(r.meta[K.avatars] || []).length) {
      action(side, tr('＋ アバターを登録'), () => namedAvatar(this, r, '', '', false), 'gj-sub gj64-avatar');
      return;
    }
    const avatars = el(side, 'section', '', 'gj-panel');
    const heading = el(avatars, 'div', '', 'gj-head');
    el(heading, 'strong', tr('この部屋のアバター'));
    action(heading, tr('＋ 登録'), () => namedAvatar(this, r, '', '', false), 'gj-sub');
    for (const item of [].concat(r.meta[K.avatars] || [])) {
      const label =
        r.meta[K.avatarNames]?.[item] ||
        wikilink(item)
          .split('/')
          .pop()
          .replace(/^[a-f0-9]{12}-/, '')
          .replace(/\.(png|jpe?g|webp)$/i, '');
      const b = action(avatars, '', () => avatarDetail(this, r, item), 'gj-avatar-row');
      thumb(b, this.p.src(wikilink(item), r.file.path), label);
      const names = el(b, 'span');
      names.append(label);
      const outfits = [].concat(r.meta[K.avatarOutfits]?.[item] || []).length;
      if (outfits) el(names, 'small', tr('コーデ {0}', outfits));
      const bio = txt(r.meta[K.avatarBios]?.[item]);
      if (bio) {
        const text = el(avatars, 'p', bio, 'mg-room-bio');
        requestAnimationFrame(() => {
          if (text.isConnected && text.scrollHeight > text.clientHeight + 1) {
            const more = action(
              avatars,
              tr('続きを読む'),
              () => {
                text.classList.toggle('expanded');
                more.textContent = text.classList.contains('expanded') ? tr('折りたたむ') : tr('続きを読む');
              },
              'gj-sub'
            );
          }
        });
      }
    }
  }
}
