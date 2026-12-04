import {Modal} from 'obsidian';
import {dayPattern, formats, inboxDir} from './constants.js';
import {L} from './core.js';
import {captureInfo, day, fs, imageKind, nodePath} from './data.js';
import {tr} from './i18n.js';
import {roomPicker} from './rooms.js';
import {thumbs} from './thumbs.js';
import {
  action,
  dialog,
  el,
  field,
  formatSize,
  highlight,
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
  toast,
  undoLabel
} from './ui.js';

export function sizeEditor(parent, p, changed) {
  const row = el(parent, 'div', '', 'gd-size');
  const value = input(row, 'number', '', tr('写真サイズの注意'));
  value.min = '0';
  value.step = 'any';
  const unit = select(
    row,
    [
      ['KB', 'KB'],
      ['MB', 'MB']
    ],
    p.cfg.sizeUnit || 'MB'
  );
  quietName(unit, tr('写真サイズの単位'));
  const sync = () => {
    value.value = String(Number((p.cfg.mb * (unit.value === 'KB' ? 1000 : 1)).toPrecision(12)));
  };
  value.onchange = async () => {
    if (value.value === '' || !Number.isFinite(value.valueAsNumber) || value.valueAsNumber < 0) {
      sync();
      return;
    }
    p.cfg.mb = value.valueAsNumber / (unit.value === 'KB' ? 1000 : 1);
    await p.persist();
    changed?.();
  };
  unit.onchange = async () => {
    p.cfg.sizeUnit = unit.value;
    sync();
    await p.persist();
  };
  sync();
}
export class Review extends Modal {
  constructor(p, path, resume = false) {
    super(p.app);
    Object.assign(this, {
      p,
      path,
      global: !path,
      resume,
      photos: [],
      urls: [],
      seq: 0,
      closed: false,
      saving: false,
      filter: 'すべて',
      memo: '',
      pending: new Map()
    });
  }
  async onOpen() {
    Object.assign(this, dialog(this, tr('写真を記録')));
    this.modalEl.classList.add('gd-review');
    this.status = el(this.body, 'p', tr('写真を確認中…'));
    try {
      this.rooms = await this.p.rooms();
      this.photos = this.app.vault
        .getFiles()
        .filter(L.queued)
        .map(f => this.row(f, false));
      await this.p.recorded(this.rooms, this.photos);
      if (this.closed) return;
      await this.loadPool();
      if (this.closed) return;
      const cfg = this.p.cfg;
      const match = this.path && cfg.draft?.path !== this.path && cfg.parked.find(d => d.path === this.path);
      if (match && !this.resume) {
        cfg.parked = cfg.parked.filter(d => d !== match);
        if (cfg.draft) cfg.parked.push(cfg.draft);
        cfg.draft = match;
      }
      if (!cfg.draft && cfg.parked.length) cfg.draft = cfg.parked.pop();
      this.excludeParked();
      if (cfg.draft && this.path && cfg.draft.path && cfg.draft.path !== this.path && !this.resume) {
        this.conflict();
        return;
      }
      if (cfg.draft) {
        const requested = this.path;
        await this.restore();
        if (requested && !this.path) {
          this.path = requested;
          this.global = false;
          this.layout();
        }
      } else {
        this.initialize(this.photos);
        this.layout();
      }
    } catch (e) {
      notify(e.message, {error: true});
      this.close();
    }
  }
  async loadPool() {
    const cfg = this.p.cfg;
    for (const draft of [cfg.draft, ...cfg.parked]) {
      for (const r of draft?.rows || []) if (r.external) cfg.loose[r.hash] = {name: r.name, info: r.info};
    }
    const known = new Set(this.photos.map(x => x.hash));
    for (const [hash, r] of Object.entries(cfg.loose)) {
      if (known.has(hash)) continue;
      try {
        if (!/^[a-f0-9]{64}$/.test(hash)) throw Error();
        const bytes = await fs.readFile(nodePath.join(this.p.cacheDir(), hash));
        if (L.hashOf(bytes) !== hash) throw Error();
        const x = this.row(new File([bytes], r.name, {lastModified: r.info.modified}), true);
        x.hash = hash;
        this.photos.push(x);
      } catch {
        notify(tr('下書き画像を読み込めません：{0}', r.name), {kind: 'warning'});
      }
    }
    if (this.photos.some(x => x.external)) await this.p.recorded(this.rooms, this.photos);
    this.p.showInboxCount(this.photos);
  }
  excludeParked() {
    const available = new Set(this.photos.filter(x => this.eligible(x)).map(x => x.hash));
    this.reserved = new Set(
      this.p.cfg.parked.flatMap(d => d.rows.filter(x => x.chosen && available.has(x.hash)).map(x => x.hash))
    );
    this.photos = this.photos.filter(x => !this.reserved.has(x.hash));
  }
  conflict() {
    const d = this.p.cfg.draft,
      room = this.rooms.find(r => r.file.path === d.path)?.name || d.path;
    const dest = this.destination()?.name || tr('この部屋');
    this.offer = true;
    this.body.replaceChildren();
    this.foot.replaceChildren();
    this.titleEl.setText(tr('{0}に記録', dest));
    el(this.body, 'h3', tr('{0}に整理途中の写真があります', room));
    const available = new Set(this.photos.filter(x => this.eligible(x)).map(x => x.hash));
    const rows = d.rows.filter(x => available.has(x.hash));
    el(this.body, 'p', tr('{0}枚中{1}枚を選択中', rows.length, rows.filter(x => x.chosen).length));
    const start = async discard => {
      if (!this.offer) return;
      this.offer = false;
      this.touched = true;
      if (!discard) this.p.cfg.parked.push(d);
      this.p.cfg.draft = null;
      this.excludeParked();
      this.initialize(this.photos);
      if (discard) {
        const released = new Set(d.rows.filter(x => x.chosen).map(x => x.hash));
        for (const x of this.photos) if (released.has(x.hash)) x.chosen = false;
      }
      this.layout();
      this.remember();
      await this.p.persist();
    };
    action(this.foot, tr('{0}に記録する', dest), () => start(false), 'mod-cta');
    action(this.foot, tr('{0}の続きを開く', room), async () => {
      this.foot.inert = true;
      try {
        await this.restore();
      } finally {
        this.foot.inert = false;
      }
    });
    const draftMore = action(this.foot, '⋯', () =>
      miniDialog(this.p, tr('下書きの操作'), (b, f, m) => {
        action(b, tr('{0}の下書きを破棄', room), () => {
          m.close();
          miniDialog(this.p, tr('下書きを破棄しますか'), (body, foot, confirm) => {
            el(
              body,
              'p',
              tr('選択・記録先・修正した日付・ひとことをリセットします。写真は未整理に残ります。')
            );
            action(foot, tr('キャンセル'), () => confirm.close());
            action(
              foot,
              tr('下書きを破棄して{0}を開く', dest),
              () => {
                confirm.close();
                return start(true);
              },
              'gj61-danger'
            );
          });
        });
      })
    );
    tip(draftMore, tr('下書きの操作'));
  }
  row(file, external) {
    const info = captureInfo(file.name, external ? file.lastModified : file.stat.mtime);
    const src = external ? URL.createObjectURL(file) : this.app.vault.getResourcePath(file);
    if (!external) thumbs.files.set(src, file);
    if (external) this.urls.push(src);
    return {
      file,
      external,
      src,
      name: file.name,
      size: external ? file.size : file.stat.size,
      info,
      date: info.date,
      chosen: external,
      manual: external,
      ref: false,
      candidate: ''
    };
  }
  destination() {
    return this.rooms.find(r => r.file.path === this.path);
  }
  target(x) {
    return x.target ? this.rooms.find(r => r.file.path === x.target) : this.destination();
  }
  eligible(x) {
    return !x.hit && !x.duplicate && !x.unreadable;
  }
  initialize(rows) {
    for (const x of rows) x.chosen = this.eligible(x);
  }
  summary(rows = this.photos.filter(x => !x.hit && !x.duplicate)) {
    return {
      version: 63,
      path: this.path,
      global: this.global,
      memo: this.memo,
      rows: rows.map(x => ({
        hash: x.hash,
        external: x.external,
        source: x.external ? '' : x.file.path,
        name: x.name,
        info: x.info,
        date: x.date,
        ref: x.ref,
        chosen: x.chosen,
        manual: x.manual,
        target: x.target || '',
        candidate: x.candidate || ''
      }))
    };
  }
  remember() {
    if (this.closed || this.offer || this.saving || !this.list) return;
    const d = this.summary();
    this.p.cfg.draft = d.rows.length ? d : null;
    this.p.persist().catch(e => notify(e.message, {error: true}));
  }
  async restore() {
    this.touched = true;
    const d = this.p.cfg.draft;
    if (!d) return;
    let missing = 0;
    for (const x of this.photos) x.chosen = false;
    this.path = d.path;
    this.global = d.global;
    this.memo = d.memo || '';
    for (const r of d.rows) {
      if (this.reserved?.has(r.hash) || this.photos.some(a => a.hash === r.hash && a.hit)) continue;
      let x = this.photos.find(a => a.hash === r.hash && !a.hit && !a.duplicate);
      if (!x)
        try {
          if (!/^[a-f0-9]{64}$/.test(r.hash)) throw Error('invalid hash');
          const bytes = await fs.readFile(nodePath.join(this.p.cacheDir(), r.hash));
          if (L.hashOf(bytes) !== r.hash) throw Error('invalid image');
          x = this.row(new File([bytes], r.name, {lastModified: r.info.modified}), true);
          this.photos.push(x);
        } catch {
          missing++;
          continue;
        }
      if (x.external) this.p.cfg.loose[r.hash] = {name: r.name, info: r.info};
      Object.assign(x, {
        info: r.info,
        hash: r.hash,
        date: r.date,
        chosen: r.chosen,
        ref: r.ref,
        manual: true,
        target: d.version === 63 ? r.target : d.path ? '' : r.target || '',
        candidate: ''
      });
    }
    await this.p.recorded(this.rooms, this.photos);
    this.offer = false;
    this.resumed = true;
    this.layout(false);
    if (missing) notify(tr('{0}枚は元ファイルが見つからず復元できませんでした。', missing), {error: true});
  }
  layout(offer = false) {
    const scroll = this.body.scrollTop;
    this.offer = offer;
    this.body.replaceChildren();
    this.foot.replaceChildren();
    const controls = el(this.body, 'div', '', 'gj-controls');
    const label = el(controls, 'div', '', 'gj-field');
    el(label, 'span', tr('記録先'));
    const choose = (this.choose = (fromFooter = false) =>
      roomPicker(this, r => {
        if (r) for (const x of this.photos) if (x.target && !this.target(x)) x.target = '';
        this.path = r?.file.path || '';
        this.global = !r;
        this.touched = true;
        this.layout(false);
        highlight(this.body.querySelector('.gj-controls'));
        this.remember();
        (fromFooter === true ? this.save : this.body.querySelector('.gj-picker-button'))?.focus({
          preventScroll: true
        });
      }));
    const target = action(
      label,
      (this.destination()?.name || tr('記録先の部屋を選ぶ')) + '　⌄',
      choose,
      'gj-picker-button'
    );
    quietName(
      target,
      this.destination() ? tr('{0} · 記録先を変更', this.destination().name) : tr('記録先の部屋を選ぶ')
    );
    this.banner = el(controls, 'div', '', 'gd-arrivals');
    this.banner.setAttribute('aria-live', 'polite');
    if (this.memo) {
      const memo = action(
        controls,
        tr('ひとこと：{0}', this.memo.length > 14 ? this.memo.slice(0, 14) + '…' : this.memo),
        () => this.editMemo(),
        'gd-memo-chip'
      );
      // 見えているのはひとことの頭だけなので、全文をツールチップで出す
      tip(memo, tr('ひとこと：{0}', this.memo));
    }
    const picker = input(controls, 'file', '', tr('写真を選ぶ'));
    picker.hidden = true;
    picker.multiple = true;
    picker.accept = '.jpg,.jpeg,.webp,.png';
    const addTop = action(controls, tr('＋ 写真を追加'), () => picker.click(), 'gd-add');
    const more = action(controls, '⋯', () => this.moreMenu(more), 'gd-more-button');
    tip(more, tr('記録の操作'));
    const drop = el(this.body, 'div', '', 'gj-drop');
    this.drop = drop;
    // 写真が0枚のとき：写真を入れるフォルダとのつながりを書き、そのフォルダを開けるようにする（v7.4.0）
    el(drop, 'strong', tr('記録待ちの写真はありません'));
    el(
      drop,
      'span',
      tr('gogh の写真を「{0}」フォルダに入れると、ここに並びます。', inboxDir().split('/').pop())
    );
    const choices = el(drop, 'div', '', 'gd-drop-actions');
    action(choices, tr('フォルダを開く'), () => this.p.openInbox());
    action(choices, tr('写真を選ぶ'), () => picker.click(), 'mod-cta');
    el(drop, 'small', tr('ここにドロップしても追加できます'));
    this.updateDrop = () => {
      const compact = !!this.photos.length;
      this.modalEl.classList.toggle('mg-empty', !compact);
      drop.hidden = compact;
      addTop.hidden = !compact;
    };
    picker.onchange = () => {
      this.addFiles([...picker.files]).catch(e => notify(e.message, {error: true}));
      picker.value = '';
    };
    const isFile = e => Array.from(e.dataTransfer?.types || []).includes('Files');
    const endDrag = () => {
      this.body.classList.remove('gd-drag');
    };
    this.body.ondragover = e => {
      if (!isFile(e) || this.offer) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      this.body.dataset.dropHint = tr(
        'ドロップして追加 · {0}',
        this.destination()?.name || tr('記録先は後で選べます')
      );
      this.body.classList.add('gd-drag');
    };
    this.body.ondragleave = e => {
      if (!this.body.contains(e.relatedTarget)) endDrag();
    };
    this.body.ondrop = e => {
      if (!isFile(e)) return;
      e.preventDefault();
      endDrag();
      this.addFiles([...e.dataTransfer.files]).catch(e => notify(e.message, {error: true}));
    };
    this.updateFilter = () => {};
    this.status = el(this.body, 'small', '', 'gj-muted');
    this.list = el(this.body, 'div');
    this.savedStatus = el(this.foot, 'div', '', 'mg-saved-status');
    this.savedStatus.setAttribute('role', 'status');
    this.count = el(this.foot, 'span');
    this.save = action(
      this.foot,
      tr('記録'),
      () => (this.needsRoom ? this.choose(true) : this.commit()),
      'mod-cta'
    );
    controls.inert = this.offer;
    drop.inert = this.offer;
    this.list.inert = this.offer;
    this.titleEl.setText(
      this.destination()?.own ? tr('来訪を記録') : this.path ? tr('訪問を記録') : tr('写真を記録')
    );
    this.paint();
    this.banners();
    this.body.scrollTop = scroll;
  }
  moreMenu(anchor) {
    popMenu(
      anchor,
      ({add, separator}) => {
        add(this.memo ? tr('ひとことを編集') : tr('ひとことを書く'), () => this.editMemo());
        const chosen = this.photos.filter(x => x.chosen).length;
        add(
          chosen ? tr('選んだ{0}枚の訪問日を変更', chosen) : tr('訪問日を変更（写真を選ぶと使えます）'),
          () => this.editDate()
        ).disabled = !chosen;
        separator();
        for (const d of this.p.cfg.parked) {
          const room = this.rooms.find(r => r.file.path === d.path);
          add(tr('{0}の下書きを開く', room?.name || tr('記録先未定')), async () => {
            this.remember();
            const current = this.p.cfg.draft;
            this.p.cfg.parked = this.p.cfg.parked.filter(other => other !== d);
            if (current) this.p.cfg.parked.push(current);
            this.p.cfg.draft = d;
            this.finished = true;
            this.close();
            await this.p.persist();
            this.p.openReview(d.path, true);
          });
        }
        add(tr('30分間、通知を休む'), async () => {
          this.p.cfg.pause = Date.now() + 1800000;
          await this.p.persist();
          this.close();
          toast(tr('30分間、写真が入っても記録画面を開きません'), [], {kind: 'info'});
        });
        separator();
        add(
          tr('入力をやり直す'),
          () =>
            miniDialog(this.p, tr('入力をやり直しますか'), (body, foot, confirm) => {
              el(
                body,
                'p',
                tr(
                  '写真は残ります。今回の記録先・日付の修正・ひとことをクリアし、記録できる写真を選び直します。'
                )
              );
              action(foot, tr('キャンセル'), () => confirm.close());
              action(
                foot,
                tr('やり直す'),
                () => {
                  this.path = '';
                  this.global = true;
                  this.memo = '';
                  this.resumed = false;
                  this.receipt = null;
                  for (const x of this.photos) {
                    x.target = '';
                    x.date = x.info.date;
                    x.ref = false;
                    x.candidate = '';
                  }
                  this.initialize(this.photos);
                  confirm.close();
                  this.layout();
                  this.remember();
                },
                'gj61-danger'
              );
            }),
          'gj61-danger'
        );
      },
      tr('記録の操作')
    );
  }
  editMemo() {
    miniDialog(this.p, tr('ひとこと'), (b, f, m) => {
      el(b, 'p', tr('今回記録する日に、ひとことを残します（任意）。'), 'gj-muted');
      const note = multiline(b, tr('ひとこと'), this.memo, 4);
      note.focus();
      action(f, tr('キャンセル'), () => m.close());
      const save = action(
        f,
        tr('保存'),
        () => {
          this.memo = note.value.trim();
          this.remember();
          m.close();
          this.layout(false);
        },
        'mod-cta'
      );
      shortcutSave(b, save);
    });
  }
  editDate() {
    const rows = this.photos.filter(x => x.chosen);
    if (!rows.length) return;
    miniDialog(this.p, tr('訪問日を変更'), (b, f, m) => {
      el(b, 'p', tr('選んだ{0}枚を、この日の記録にまとめます。', rows.length), 'gj-muted');
      const d = field(b, tr('訪問日'), 'date', rows[0].date || day(Date.now()));
      action(f, tr('キャンセル'), () => m.close());
      action(
        f,
        tr('変更'),
        () => {
          if (!dayPattern.test(d.value)) throw Error(tr('日付を選んでください。'));
          for (const x of rows) x.date = d.value;
          this.remember();
          this.paint();
          m.close();
        },
        'mod-cta'
      );
    });
  }
  banners() {
    if (!this.banner) return;
    this.banner.replaceChildren();
    this.savedStatus?.replaceChildren();
    if (this.receipt && this.savedStatus) {
      el(this.savedStatus, 'span', this.receipt);
      action(this.savedStatus, undoLabel(this.p.cfg.undo), () => this.p.undoLast());
      const remaining = this.photos.filter(x => this.eligible(x)).length;
      if (!this.path && remaining) el(this.savedStatus, 'strong', tr('残り{0}枚の記録先を選ぶ', remaining));
    } else if (this.resumed) el(this.banner, 'small', tr('前回の続き'));
    if (!this.offer) {
      const incoming = action(
        this.banner,
        tr('新着{0}枚を表示', this.pending.size),
        () => this.takeArrivals(),
        'gd-incoming'
      );
      incoming.hidden = !this.pending.size;
      this.banner.dataset.quiet = String(!this.pending.size && this.banner.children.length === 1);
    }
  }
  arrived(f) {
    this.pending.set(f.path, f);
    // 何も整理していないときは、届いた写真をそのまま表示（書き込みが終わるのを待ってから）
    if (!this.offer && !this.saving && this.list && !this.photos.some(x => this.eligible(x))) {
      clearTimeout(this.arrivalTimer);
      this.arrivalTimer = setTimeout(
        () => this.takeArrivals(true).catch(e => notify(e.message, {error: true})),
        600
      );
      return;
    }
    this.banners();
  }
  async takeArrivals(settle = false) {
    const sizes = () => [...this.pending.values()].map(f => f.stat?.size).join();
    if (settle)
      for (let i = 0; i < 10; i++) {
        const before = sizes();
        await new Promise(r => setTimeout(r, 400));
        if (this.closed) return;
        if (sizes() === before) break;
      }
    await this.withImport(async () => {
      const files = [...this.pending.values()].filter(
        f =>
          this.app.vault.getAbstractFileByPath(f.path) &&
          !this.photos.some(x => !x.external && x.file.path === f.path)
      );
      await this.ingest(files.map(f => this.row(f, false)));
      for (const x of this.photos) if (!x.external) this.pending.delete(x.file.path);
      this.banners();
    });
  }
  async addFiles(files) {
    if (this.offer) {
      notify(tr('前回の続きの「再開」か「新しく始める」を選んでください。'), {kind: 'warning'});
      return;
    }
    return this.withImport(async () => {
      const rows = [];
      for (const file of files) {
        if (!formats.test(file.name)) {
          notify(tr('PNG・JPEG・WebPを選んでください。'), {kind: 'warning'});
          continue;
        }
        const bytes = await file.arrayBuffer(),
          hash = L.hashOf(bytes);
        await this.p.stage(bytes, hash);
        const x = this.row(file, true);
        x.hash = hash;
        x.unreadable = !imageKind(bytes);
        rows.push(x);
      }
      await this.ingest(rows);
    });
  }
  async withImport(work) {
    if (this.saving || this.loading || (this.p.reverting && !this.resume)) return;
    this.loading = true;
    this.body.inert = true;
    this.total();
    try {
      await work();
    } finally {
      this.loading = false;
      this.body.inert = false;
      this.total();
      if (this.closeAfterImport) this.close();
    }
  }
  async ingest(rows) {
    this.touched = true;
    await this.p.recorded(this.rooms, [...this.photos, ...rows]);
    for (const x of rows) if (x.external && !x.hit) this.p.cfg.loose[x.hash] = {name: x.name, info: x.info};
    rows = rows.filter(x => !this.reserved?.has(x.hash));
    this.photos.push(...rows);
    this.initialize(rows);
    this.paint();
    this.remember();
    this.p.showInboxCount(this.photos, this.reserved);
  }
  visible() {
    return [...this.photos].sort(
      (a, b) =>
        b.date.localeCompare(a.date) || a.info.time.localeCompare(b.info.time) || a.name.localeCompare(b.name)
    );
  }
  paint() {
    if (!this.list) return;
    this.updateFilter();
    this.updateDrop();
    const scroll = this.body.scrollTop;
    const focused = document.activeElement;
    const focusHash = focused?.closest('[data-hash]')?.dataset.hash;
    const visible = this.visible();
    this.list.replaceChildren();
    this.visibleSet = new Set(visible);
    const nodes = new Map(),
      dates = new Map();
    let updateCount = () => {};
    const selectable = visible.filter(x => this.eligible(x));
    if (selectable.length) {
      const count = selectable.filter(x => x.chosen).length;
      const label = el(this.list, 'label', '', 'gj63-all');
      const all = input(label, 'checkbox', '', tr('表示中の写真をすべて選択'));
      all.checked = count === selectable.length;
      all.indeterminate = count > 0 && !all.checked;
      label.append(tr('表示中の{0}枚をすべて{1}', selectable.length, all.checked ? tr('解除') : tr('選択')));
      el(label, 'small', tr('{0} / {1}枚', count, selectable.length));
      updateCount = () => {
        const n = selectable.reduce((sum, row) => sum + Number(row.chosen), 0);
        all.checked = n === selectable.length;
        all.indeterminate = n > 0 && !all.checked;
        all.nextSibling.textContent = tr(
          '表示中の{0}枚をすべて{1}',
          selectable.length,
          all.checked ? tr('解除') : tr('選択')
        );
        label.lastChild.textContent = tr('{0} / {1}枚', n, selectable.length);
      };
      all.onchange = () => {
        for (const x of selectable) {
          x.chosen = all.checked;
          x.manual = true;
        }
        this.paint();
        this.list.querySelector('.gj63-all input')?.focus({preventScroll: true});
        this.remember();
      };
    }
    if (!visible.length && this.photos.length)
      el(this.list, 'p', tr('この条件の写真はありません。'), 'gj-muted');
    for (const d of new Set(visible.map(x => x.date))) {
      const group = visible.filter(x => x.date === d);
      const head = el(this.list, 'div', '', 'gj-day-head');
      el(head, 'h3', d);
      const eligible = group.filter(x => this.eligible(x));
      if (eligible.length)
        action(
          head,
          eligible.length && eligible.every(x => x.chosen) ? tr('この日を解除') : tr('この日を選ぶ'),
          () => {
            const on = !eligible.every(x => x.chosen);
            for (const x of eligible) {
              x.manual = true;
              x.chosen = on;
            }
            this.paint();
            this.remember();
          }
        );
      dates.set(d, () => {
        const btn = head.querySelector('button');
        if (btn) btn.textContent = eligible.every(x => x.chosen) ? tr('この日を解除') : tr('この日を選ぶ');
      });
      const grid = el(this.list, 'div', '', 'gj-grid');
      let drawn = 0,
        more;
      const drawPage = () => {
        const end = Math.min(group.length, drawn + 48);
        for (const x of group.slice(drawn, end)) {
          const card = el(grid, 'div', '', 'gj-photo');
          card.classList.toggle('selected', x.chosen);
          card.tabIndex = 0;
          card.dataset.hash = x.hash;
          const pick = el(card, 'label', '', 'gj-pick');
          thumb(pick, x.src, x.name, 's');
          const check = input(pick, 'checkbox', '', x.name);
          check.checked = x.chosen;
          check.disabled = !this.eligible(x);
          const zoom = () => preview(this.p, visible, visible.indexOf(x), null, card);
          card.onkeydown = e => {
            if (e.key === ' ' && e.target === card) {
              e.preventDefault();
              zoom();
            }
          };
          nodes.set(x, {card, check});
          check.onclick = e => {
            const previous = this.anchor,
              i = visible.indexOf(previous),
              j = visible.indexOf(x);
            const list = e.shiftKey && i >= 0 ? visible.slice(Math.min(i, j), Math.max(i, j) + 1) : [x];
            for (const a of list)
              if (this.eligible(a)) {
                a.chosen = check.checked;
                a.manual = true;
              }
            this.anchor = x;
            for (const row of list) {
              const node = nodes.get(row);
              if (!node) continue;
              node.card.classList.toggle('selected', row.chosen);
              node.check.checked = row.chosen;
            }
            for (const date of new Set(list.map(row => row.date))) dates.get(date)?.();
            updateCount();
            this.total();
            if (list.length === 1) motion(check, [{transform: 'scale(.84)'}, {transform: 'scale(1)'}], 110);
            this.remember();
          };
          const info = el(card, 'div', '', 'gj-info');
          const bar = el(info, 'div', '', 'gj-card-bar');
          if (x.hit)
            // どこに記録済みかは見えていないので、ツールチップで出す
            tip(
              action(bar, tr('記録済み'), async () => {
                this.close();
                await this.p.jump(x.hit.room, x.hit.date);
              }),
              tr('記録済み') + ' · ' + x.hit.date + ' · ' + x.hit.name
            );
          else
            el(
              bar,
              'small',
              x.unreadable
                ? tr('読み込めない写真')
                : x.duplicate
                  ? tr('同じ写真')
                  : x.external
                    ? tr('今回追加')
                    : x.info.time || tr('写真'),
              x.unreadable ? 'gj-warning' : ''
            );
          action(bar, tr('拡大'), zoom);
          tip(
            action(bar, '⋯', () => this.editPhoto(x)),
            tr('写真の操作')
          );
          if (x.target && x.target !== this.path)
            el(info, 'small', tr('記録先：{0}', this.target(x)?.name || tr('部屋を選び直してください')));
          if (x.info.estimated) el(info, 'small', tr('更新日から推定'), 'gj-muted');
          if (this.p.cfg.mb > 0 && x.size > this.p.cfg.mb * 1e6)
            el(info, 'small', '⚠ ' + formatSize(x.size), 'gj-warning');
        }
        drawn = end;
        if (more) {
          more.hidden = drawn >= group.length;
          more.textContent = tr('次の{0}枚を表示', Math.min(48, group.length - drawn));
        }
      };
      drawPage();
      if (drawn < group.length)
        more = action(this.list, tr('次の{0}枚を表示', Math.min(48, group.length - drawn)), drawPage);
    }
    this.total();
    this.body.scrollTop = scroll;
    if (focusHash && focused?.type === 'checkbox')
      this.list.querySelector('[data-hash="' + focusHash + '"] input')?.focus({preventScroll: true});
  }
  editPhoto(x) {
    miniDialog(this.p, tr('写真の情報'), (b, f, m) => {
      el(b, 'strong', x.name);
      el(b, 'p', x.info.date + ' ' + x.info.time + '　·　' + formatSize(x.size));
      const date = field(b, tr('記録する訪問日'), 'date', x.date);
      date.onchange = () => {
        if (dayPattern.test(date.value)) {
          x.date = date.value;
          this.paint();
          this.remember();
        }
      };
      if (this.eligible(x)) {
        const row = action(
          b,
          '',
          () =>
            roomPicker(
              this,
              r => {
                x.target = r.file.path;
                this.paint();
                this.remember();
                m.close();
                highlight(this.list.querySelector('[data-hash="' + x.hash + '"]'));
              },
              true
            ),
          'mg-command gd-row'
        );
        el(row, 'span', tr('この写真の記録先'));
        el(row, 'span', this.target(x)?.name || tr('部屋を選ぶ'), 'gd-row-value');
        require('obsidian').setIcon(el(row, 'span', '', 'gd-row-chevron'), 'chevron-right');
        if (x.target)
          action(b, tr('上部の記録先に戻す'), () => {
            x.target = '';
            this.paint();
            this.remember();
            m.close();
          });
      }
      if (x.hit)
        action(b, tr('{0} · {1} の記録を見る', x.hit.date, x.hit.name), async () => {
          m.close();
          this.close();
          await this.p.jump(x.hit.room, x.hit.date);
        });
      action(f, tr('閉じる'), () => m.close());
    });
  }
  total() {
    const rows = this.photos.filter(x => x.chosen);
    const rooms = [...new Set(rows.map(x => this.target(x)).filter(Boolean))];
    const missing = rows.filter(x => !this.target(x));
    const byRoom = new Map();
    for (const x of rows) {
      const r = this.target(x);
      if (r) byRoom.set(r, (byRoom.get(r) || 0) + 1);
    }
    const visible = this.visibleSet || new Set(this.visible());
    const hidden = rows.filter(x => !visible.has(x)).length;
    this.count.textContent =
      (rooms.length > 1
        ? [...byRoom].map(([r, n]) => tr('{0} {1}枚', r.name, n)).join('・')
        : tr('{0}枚を選択中', rows.length)) + (hidden ? tr('（表示外{0}枚）', hidden) : '');
    this.needsRoom = !!missing.length;
    this.save.textContent = !rows.length
      ? tr('写真を選んでください')
      : missing.length
        ? tr('記録先を選ぶ')
        : tr(
            '{0}{1}枚を記録',
            rooms.length === 1 ? tr('{0}に', rooms[0].name) : tr('{0}部屋に', rooms.length),
            rows.length
          );
    this.save.disabled = this.saving || this.loading || this.offer || !rows.length;
  }
  async commit() {
    if (this.saving || this.loading || this.p.reverting) return;
    const rows = this.photos.filter(x => x.chosen && this.eligible(x));
    this.saving = true;
    this.batchUndo = null;
    this.seq++;
    this.total();
    this.body.inert = true;
    try {
      const groups = new Map();
      for (const x of rows) {
        const room = this.target(x);
        if (!room) throw Error(tr('記録先を選んでください。'));
        if (!groups.has(room)) groups.set(room, []);
        groups.get(room).push(x);
        const bytes = await (x.external ? x.file.arrayBuffer() : this.app.vault.readBinary(x.file));
        if (L.hashOf(bytes) !== x.hash)
          throw Error(tr('写真が更新されました。確認画面を開き直してください。'));
        await this.p.stage(bytes, x.hash);
      }
      const undo = {notes: [], created: [], draft: this.summary()};
      this.batchUndo = undo;
      let n = 0;
      for (const [room, items] of groups) {
        n += await this.p.record(room, items, this.memo, undo);
        this.p.cfg.recent = [room.file.path, ...this.p.cfg.recent.filter(p => p !== room.file.path)].slice(
          0,
          3
        );
      }
      undo.count = n;
      undo.at = Date.now();
      undo.rooms = [...groups].map(([room, items]) => {
        const dates = {};
        for (const x of items) dates[x.date] = (dates[x.date] || 0) + 1;
        return {path: room.file.path, name: room.name, dates};
      });
      undo.newRooms = [...groups.keys()]
        .filter(room => this.createdRooms?.has(room.file.path))
        .map(room => room.file.path);
      if (n) this.p.cfg.undo = undo;
      const saved = new Set(rows.map(x => x.hash));
      for (const other of this.p.cfg.parked) {
        other.rows = other.rows.filter(x => !saved.has(x.hash));
      }
      this.p.cfg.parked = this.p.cfg.parked.filter(d => d.rows.length);
      for (const hash of saved) delete this.p.cfg.loose[hash];
      this.receipt = tr('{0}に{1}枚を記録しました', [...groups.keys()].map(r => r.name).join('・'), n);
      this.resumed = false;
      this.photos = this.photos.filter(x => !rows.includes(x));
      this.path = '';
      this.global = true;
      this.memo = '';
      this.filter = 'すべて';
      this.anchor = null;
      this.rooms = await this.p.rooms();
      await this.p.recorded(this.rooms, this.photos);
      for (const x of this.photos) {
        x.target = '';
        x.candidate = '';
      }
      this.initialize(this.photos);
      const draft = this.summary();
      this.p.cfg.draft = draft.rows.length ? draft : null;
      await this.p.persist();
      this.p.showInboxCount(this.photos, this.reserved);
      if (this.photos.some(x => this.eligible(x)) || this.pending.size) {
        this.touched = true;
        this.layout(false);
        this.body.scrollTop = 0;
      } else {
        this.finished = true;
        this.close();
      }
      await this.p.refresh();
      if (this.closed && n) {
        const acts = [...groups].map(([room, items]) => [
          groups.size === 1 ? tr('アルバムを見る') : tr('{0}を見る', room.name),
          () => this.p.jump(room.file.path, items[0].date)
        ]);
        acts.push([
          undoLabel(undo),
          () =>
            this.p.cfg.undo === undo
              ? this.p.undoLast()
              : toast(tr('取り消し対象が変わりました。'), [], {kind: 'warning'})
        ]);
        toast(tr('{0}枚を記録しました{1}', n, groups.size > 1 ? tr('（{0}部屋）', groups.size) : ''), acts);
      }
    } catch (e) {
      if (this.batchUndo?.notes.length) {
        this.p.cfg.undo = this.batchUndo;
        await this.p.persist();
      }
      this.rooms = await this.p.rooms();
      await this.p.recorded(
        this.rooms,
        this.photos.filter(x => x.external || this.app.vault.getAbstractFileByPath(x.file.path))
      );
      throw e;
    } finally {
      this.saving = false;
      this.body.inert = false;
      if (!this.closed) this.paint();
    }
  }
  close() {
    if (this.loading) {
      this.closeAfterImport = true;
      return;
    }
    if (this.saving && !this.finished) return;
    super.close();
  }
  onClose() {
    if (!this.finished && !this.offer) this.remember();
    this.closed = true;
    this.seq++;
    this.urls.forEach(URL.revokeObjectURL);
    this.p.review = null;
  }
}
