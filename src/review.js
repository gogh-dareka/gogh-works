import {Modal, setIcon} from 'obsidian';
import {K, dayPattern, formats, inboxDir} from './constants.js';
import {L} from './core.js';
import {captureInfo, day, freePath, fs, imageKind, nodePath, safeFileName} from './data.js';
import {
  amountLabel,
  decodeText,
  fileAccept,
  fileDate,
  fileFormats,
  fileKind,
  parseLog,
  spanLabel
} from './files.js';
import {localUrl, userFolders} from './download.js';
import {logCard, logViewer, moveRecordedFile, videoCard, videoPlayer} from './logview.js';
import {batchNotice, commitBatch, moveSet, undoBatch} from './transactions.js';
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
  pointerPick,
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
      // 会話ログ・動画（v8.1.0）。記録待ちフォルダのファイル。パソコンから追加したものも、そのフォルダにコピーしてから並べる
      files: [],
      ignore: new Set(),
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
    Object.assign(this, dialog(this, tr('記録する')));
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
      this.files = this.app.vault
        .getFiles()
        .filter(L.queuedFile)
        .map(f => this.fileRow(f));
      await this.inspectFiles(this.files);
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
  // 会話ログ・動画の1件（v8.1.0）
  fileRow(file) {
    const kind = fileKind(file.name);
    return {
      file,
      kind,
      name: file.name,
      size: file.stat.size,
      date: captureInfo(file.name, file.stat.mtime).date,
      src: kind === 'video' ? this.app.vault.getResourcePath(file) : '',
      added: !!file.gdAdded,
      chosen: true
    };
  }
  // 中身を読んで、記録する日（会話ログは最初の発言の日）と、もう記録済みかを調べる
  async inspectFiles(rows) {
    const recorded = new Map();
    for (const r of this.rooms)
      for (const [date, g] of r.days)
        for (const f of g.files || []) recorded.set(f.hash, {room: r.file.path, date, name: r.name, f});
    const seen = new Set(this.files.filter(x => !rows.includes(x) && x.hash).map(x => x.hash));
    for (const x of rows) {
      // とても大きな動画は、並べるときには読まない（記録済みかどうかは、記録するときに確かめる）
      if (x.kind === 'video' && x.size > 300e6) {
        x.chosen = true;
        x.autoDate = x.date;
        continue;
      }
      try {
        const bytes = await this.app.vault.readBinary(x.file);
        x.hash = L.hashOf(bytes);
        if (x.kind === 'log') {
          x.log = parseLog(decodeText(bytes), x.name);
          x.date = fileDate('log', x.name, x.file.stat.mtime, x.log);
        }
        x.autoDate = x.date;
      } catch {
        x.unreadable = true;
      }
      x.hit = recorded.get(x.hash);
      x.duplicate = !!x.hash && seen.has(x.hash);
      if (x.hash) seen.add(x.hash);
      x.chosen = this.fileEligible(x);
    }
  }
  fileEligible(x) {
    return !x.hit && !x.duplicate && !x.unreadable;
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
    const picker = input(controls, 'file', '', tr('ファイルを選ぶ'));
    picker.hidden = true;
    picker.multiple = true;
    picker.accept = '.jpg,.jpeg,.webp,.png,' + fileAccept;
    // ＋ 追加：よく使うフォルダから選ぶ（ほかの場所は、その中の「ほかの場所から選ぶ…」。v8.1.0）
    const addTop = action(controls, tr('＋ 追加'), () => this.chooseFiles(picker), 'gd-add');
    const more = action(controls, '⋯', () => this.moreMenu(more), 'gd-more-button');
    tip(more, tr('記録の操作'));
    const drop = el(this.body, 'div', '', 'gj-drop');
    this.drop = drop;
    // 写真が0枚のとき：記録待ちフォルダとのつながりを書き、そのフォルダを開けるようにする（v7.4.0）
    el(drop, 'strong', tr('記録待ちはありません'));
    el(
      drop,
      'span',
      tr('gogh の写真や会話ログを「{0}」フォルダに入れると、ここに並びます。', inboxDir().split('/').pop())
    );
    const choices = el(drop, 'div', '', 'gd-drop-actions');
    action(choices, tr('記録待ちフォルダを開く'), () => this.p.openInbox());
    action(choices, tr('ファイルを選ぶ'), () => this.chooseFiles(picker), 'mod-cta');
    el(drop, 'small', tr('ここにドロップしても追加できます'));
    this.updateDrop = () => {
      const compact = !!(this.photos.length || this.files.length);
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
      this.destination()?.own ? tr('来訪を記録') : this.path ? tr('訪問を記録') : tr('記録する')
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
        // 写真の削除（v8.1.0）：選んだ写真・記録済みや同じ写真をまとめて
        add(
          chosen ? tr('選んだ{0}枚を削除', chosen) : tr('選んだ写真を削除（写真を選ぶと使えます）'),
          () =>
            this.confirmDiscard(
              this.photos.filter(x => x.chosen),
              []
            ),
          'gj61-danger'
        ).disabled = !chosen;
        const done = this.photos.filter(x => x.hit || x.duplicate);
        const doneFiles = this.files.filter(x => x.hit || x.duplicate);
        if (done.length || doneFiles.length)
          add(
            tr('記録済み・同じものを削除（{0}）', amountLabel(done.length, ...this.fileCounts(doneFiles))),
            () => this.confirmDiscard(done, doneFiles, true),
            'gj61-danger'
          );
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
        separator();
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
                  for (const x of this.files) {
                    x.date = x.autoDate || x.date;
                    x.chosen = this.fileEligible(x);
                  }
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
    if (this.ignore.has(f.path)) return;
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
  // 記録待ちフォルダに会話ログ・動画が入ったとき（v8.1.0）。書き込みが落ち着いてから並べる
  arrivedFile(f) {
    if (this.ignore.has(f.path) || this.files.some(x => x.file.path === f.path)) return;
    (this.fileArrivals ||= new Map()).set(f.path, f);
    clearTimeout(this.fileTimer);
    this.fileTimer = setTimeout(async () => {
      const files = [...this.fileArrivals.values()].filter(
        x => this.app.vault.getAbstractFileByPath(x.path) && !this.files.some(y => y.file.path === x.path)
      );
      this.fileArrivals.clear();
      if (!files.length || this.closed || this.offer) return;
      await this.withImport(() => this.ingestFiles(files.map(x => this.fileRow(x)))).catch(e =>
        notify(e.message, {error: true})
      );
    }, 900);
  }
  async ingestFiles(rows) {
    this.touched = true;
    await this.inspectFiles(rows);
    this.files.push(...rows);
    this.paint();
  }
  fileCounts(rows) {
    return [rows.filter(x => x.kind === 'log').length, rows.filter(x => x.kind === 'video').length];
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
      const rows = [],
        attachments = [];
      for (const file of files) {
        // 会話ログ・動画は、記録待ちフォルダにコピーしてから並べる（閉じても残り、記録するとゴミ箱へ移る）
        if (fileFormats.test(file.name)) {
          attachments.push(await this.copyToInbox(file));
          continue;
        }
        if (!formats.test(file.name)) {
          notify(
            tr(
              '写真（PNG・JPEG・WebP）か、会話ログ（CSV・TSV・TXT）・動画（MP4・MOV・WebM）を選んでください。'
            ),
            {
              kind: 'warning'
            }
          );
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
      if (attachments.length) await this.ingestFiles(attachments.map(f => this.fileRow(f)));
      if (rows.length || !attachments.length) await this.ingest(rows);
    });
  }
  // ファイルを選ぶ（v8.1.0）。よく使うフォルダ（ダウンロード・デスクトップ・ピクチャ・ムービー）の写真・会話ログ・動画を、
  // サムネイルつきで新しい順に並べて選ぶ。ほかの場所は「ほかの場所から選ぶ…」（OS のファイル選択）から。
  // 選んだものはパソコンから追加したときと同じ扱い（写真は一覧に、会話ログ・動画は記録待ちフォルダにコピー）。元のファイルは残る
  chooseFiles(picker) {
    const fsx = require('fs').promises;
    const folders = userFolders();
    let current = folders.find(f => f.key === this.p.cfg.pickFolder) || folders[0];
    const chosen = new Map();
    miniDialog(this.p, tr('ファイルを選ぶ'), (b, f, m) => {
      m.modalEl.classList.add('gd-chooser');
      const tabs = el(b, 'div', '', 'gd-tabs gd-chooser-tabs');
      const note = el(b, 'p', '', 'gj-muted gd-chooser-note');
      const list = el(b, 'div', '', 'gd-download-list');
      pointerPick(list);
      const thumbs = new IntersectionObserver(
        es => {
          for (const e of es) {
            if (!e.isIntersecting) continue;
            thumbs.unobserve(e.target);
            e.target.gdLoad?.();
          }
        },
        {root: list, rootMargin: '200px'}
      );
      m.onClose = () => thumbs.disconnect();
      const sync = () => {
        add.textContent = chosen.size ? tr('{0}件を追加', chosen.size) : tr('追加');
        add.disabled = !chosen.size;
      };
      const show = async folder => {
        current = folder;
        this.p.cfg.pickFolder = folder.key;
        for (const b2 of tabs.children) b2.classList.toggle('active', b2.dataset.key === folder.key);
        list.replaceChildren();
        note.textContent = tr('読み込み中…');
        let entries = [];
        try {
          for (const name of await fsx.readdir(folder.path)) {
            if (name.startsWith('.') || !(formats.test(name) || fileFormats.test(name))) continue;
            const full = nodePath.join(folder.path, name);
            const st = await fsx.stat(full).catch(() => null);
            if (st?.isFile()) entries.push({name, full, mtime: st.mtimeMs, size: st.size});
          }
        } catch {
          note.textContent = tr('「{0}」フォルダを読めませんでした。', folder.label);
          return;
        }
        if (current !== folder) return;
        entries = entries.sort((a, b) => b.mtime - a.mtime).slice(0, 300);
        note.textContent = entries.length
          ? tr('新しい順に並べています。元のファイルは「{0}」に残ります。', folder.label)
          : tr('「{0}」に、写真・会話ログ・動画はありません。', folder.label);
        // ダウンロードの、24時間以内の gogh の書き出しは最初から選ぶ（初めて開いたときだけ）
        if (folder.key === 'downloads' && !chosen.size && !this.chooserOpened) {
          const recent = Date.now() - 86400000;
          for (const x of entries) if (x.mtime > recent && /^gogh/i.test(x.name)) chosen.set(x.full, x);
        }
        this.chooserOpened = true;
        for (const x of entries) {
          const row = el(list, 'label', '', 'gd-download-row');
          const check = input(row, 'checkbox', '', x.name);
          check.checked = chosen.has(x.full);
          check.onchange = () => {
            if (check.checked) chosen.set(x.full, x);
            else chosen.delete(x.full);
            sync();
          };
          const kind = fileKind(x.name);
          const thumb = el(row, 'span', '', 'gd-download-thumb');
          thumb.ariaHidden = 'true';
          const icon = () => {
            thumb.replaceChildren();
            thumb.classList.add('icon');
            setIcon(thumb, kind === 'log' ? 'messages-square' : kind === 'video' ? 'film' : 'image');
          };
          const url = kind === 'log' ? '' : localUrl(this.app, x.full);
          const text = el(row, 'span', '', 'gd-download-text');
          el(text, 'span', x.name);
          const meta = el(text, 'small', day(x.mtime) + ' · ' + formatSize(x.size));
          if (kind === 'log') {
            icon();
            // 会話ログは、見えたときに中身を読んで「いつ・何件」を出す（同じ名前が並んでも見分けられるように）
            if (x.size < 5e6) {
              thumb.gdLoad = async () => {
                try {
                  const log = parseLog(decodeText(await fsx.readFile(x.full)), x.name);
                  if (log.messages.length)
                    meta.textContent = [
                      log.first?.date || day(x.mtime),
                      spanLabel(log),
                      tr('{0}件の発言', log.messages.length)
                    ]
                      .filter(Boolean)
                      .join(' · ');
                } catch {}
              };
              thumbs.observe(thumb);
            }
          } else if (!url) icon();
          else {
            thumb.gdLoad = () => {
              const media = el(thumb, kind === 'video' ? 'video' : 'img');
              media.onerror = icon;
              if (kind === 'video') {
                media.muted = true;
                media.preload = 'metadata';
                media.src = url + '#t=0.1';
              } else {
                media.decoding = 'async';
                media.src = url;
              }
            };
            thumbs.observe(thumb);
          }
        }
        sync();
      };
      for (const folder of folders) {
        const t = action(tabs, folder.label, () => show(folder));
        t.dataset.key = folder.key;
      }
      const other = action(
        b,
        tr('ほかの場所から選ぶ…'),
        () => {
          m.close();
          picker.click();
        },
        'gj-sub gd-chooser-other'
      );
      other.title = '';
      action(f, tr('キャンセル'), () => m.close());
      const add = action(
        f,
        tr('追加'),
        async () => {
          add.disabled = true;
          try {
            const files = [];
            for (const x of chosen.values())
              files.push(new File([await fsx.readFile(x.full)], x.name, {lastModified: x.mtime}));
            m.close();
            await this.p.persist();
            await this.addFiles(files);
          } finally {
            add.disabled = false;
          }
        },
        'mod-cta'
      );
      show(current);
    });
  }
  async copyToInbox(file) {
    const v = this.app.vault,
      dir = inboxDir(),
      dot = file.name.lastIndexOf('.'),
      ext = dot > 0 ? file.name.slice(dot).toLowerCase() : '';
    await this.p.folder(dir);
    const path = freePath(v, dir, safeFileName(dot > 0 ? file.name.slice(0, dot) : file.name), ext) + ext;
    this.ignore.add(path);
    setTimeout(() => this.ignore.delete(path), 5000);
    const made = await v.createBinary(path, await file.arrayBuffer());
    made.gdAdded = true;
    return made;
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
    this.paintFiles();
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
          pointerPick(pick);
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
            // Delete・Backspace：この写真を削除（選んでいる写真の上なら、選んだ写真をまとめて）
            if ((e.key === 'Delete' || e.key === 'Backspace') && e.target.closest('.gj-photo') === card) {
              e.preventDefault();
              const chosen = this.photos.filter(row => row.chosen);
              this.confirmDiscard(x.chosen && chosen.length > 1 ? chosen : [x], []);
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
  // 会話ログ・動画の並び（v8.1.0）。写真の一覧の上に、選ぶ印つきのカードで並べる
  paintFiles() {
    if (!this.files.length) return;
    const section = el(this.list, 'section', '', 'gd-review-files');
    const head = el(section, 'div', '', 'gj-day-head');
    el(head, 'h3', tr('会話ログ・動画'));
    const eligible = this.files.filter(x => this.fileEligible(x));
    if (eligible.length > 1)
      action(head, eligible.every(x => x.chosen) ? tr('すべて解除') : tr('すべて選ぶ'), () => {
        const on = !eligible.every(x => x.chosen);
        for (const x of eligible) x.chosen = on;
        this.paint();
      });
    const grid = el(section, 'div', '', 'gd-file-grid');
    const sorted = [...this.files].sort(
      (a, b) => b.date.localeCompare(a.date) || a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name)
    );
    for (const x of sorted) {
      const cell = el(grid, 'div', '', 'gd-file-cell' + (x.chosen ? ' selected' : ''));
      cell.dataset.gdPath = x.file.path;
      const pick = el(cell, 'label', '', 'gd-file-pick');
      pointerPick(pick);
      const check = input(pick, 'checkbox', '', x.name);
      check.checked = x.chosen;
      check.disabled = !this.fileEligible(x);
      check.onchange = () => {
        x.chosen = check.checked;
        cell.classList.toggle('selected', x.chosen);
        this.total();
      };
      const entry = {file: x.file, name: x.name, log: x.log, date: x.date, src: x.src};
      if (x.kind === 'log') logCard(pick, this.p, entry, {compact: true, still: true});
      else videoCard(pick, this.p, entry, {still: true});
      // 押すとカードの中のボタン（ログを開く・再生）が先に動くので、選ぶのは印とカードの余白
      const info = el(cell, 'div', '', 'gj-info');
      const bar = el(info, 'div', '', 'gj-card-bar');
      if (x.hit)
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
            ? tr('読み込めないファイル')
            : x.duplicate
              ? tr('同じファイル')
              : (x.added ? tr('今回追加') + ' · ' : '') + x.date,
          x.unreadable ? 'gj-warning' : ''
        );
      if (x.kind === 'log')
        action(bar, tr('開く'), () =>
          logViewer(this.p, {file: x.file, name: x.name, log: x.log, date: x.date})
        );
      else action(bar, tr('拡大'), () => videoPlayer(this.p, {file: x.file, name: x.name, src: x.src}));
      tip(
        action(bar, '⋯', () => this.editFile(x)),
        x.kind === 'log' ? tr('会話ログの操作') : tr('動画の操作')
      );
    }
  }
  editFile(x) {
    miniDialog(this.p, x.kind === 'log' ? tr('会話ログの情報') : tr('動画の情報'), (b, f, m) => {
      el(b, 'strong', x.name);
      el(
        b,
        'p',
        [x.kind === 'log' && x.log ? tr('{0}件の発言', x.log.messages.length) : '', formatSize(x.size)]
          .filter(Boolean)
          .join('　·　')
      );
      const date = field(b, tr('記録する訪問日'), 'date', x.date);
      date.onchange = () => {
        if (dayPattern.test(date.value)) {
          x.date = date.value;
          this.paint();
        }
      };
      if (x.hit)
        action(b, tr('記録先を変える…'), () => {
          m.close();
          this.moveRecorded(x);
        });
      else el(b, 'small', tr('記録先は、上の「記録先」の部屋です。'), 'gj-muted');
      if (x.kind === 'log')
        action(b, tr('中身を見る'), () => {
          m.close();
          logViewer(this.p, {file: x.file, name: x.name, log: x.log, date: x.date});
        });
      action(
        b,
        x.kind === 'log' ? tr('この会話ログを削除') : tr('この動画を削除'),
        () => {
          m.close();
          this.confirmDiscard([], [x]);
        },
        'gj61-danger'
      );
      action(f, tr('閉じる'), () => m.close());
    });
  }
  // 記録画面の写真・会話ログ・動画を削除する（v8.1.0）。
  // 記録待ちフォルダのファイルは、控えを取ってからゴミ箱へ移す（通知の「元に戻す」で、同じ場所に戻せる）。
  // パソコンから追加した写真は、この一覧から外すだけ（元のファイルはそのまま）
  confirmDiscard(rows, files, recorded = false) {
    if (!rows.length && !files.length) return;
    const label = amountLabel(rows.length, ...this.fileCounts(files));
    miniDialog(this.p, tr('{0}を削除', label), (b, f, m) => {
      el(
        b,
        'p',
        recorded
          ? tr(
              '部屋に記録済みのもの・同じものが2つあるものを、記録待ちフォルダから削除します。部屋の記録はそのまま残ります。'
            )
          : tr('記録せずに削除します。記録待ちフォルダのファイルはゴミ箱へ移します。')
      );
      if (rows.some(x => x.external))
        el(
          b,
          'p',
          tr('パソコンから追加した写真は、この一覧から外します（元のファイルはそのまま残ります）。'),
          'gj-muted'
        );
      el(b, 'p', tr('削除した直後なら、通知の「元に戻す」で戻せます。'), 'gj-muted');
      action(f, tr('キャンセル'), () => m.close());
      const del = action(
        f,
        tr('削除'),
        async () => {
          del.disabled = true;
          try {
            await this.discard(rows, files);
            m.close();
          } finally {
            del.disabled = false;
          }
        },
        'mod-cta gj61-danger'
      );
    });
  }
  async discard(rows, files) {
    const p = this.p,
      v = this.app.vault;
    if (this.saving || this.loading || p.batchBusy || p.recording || p.moving || p.reverting)
      throw Error(tr('ほかの処理を完了してください。'));
    if (p.cfg.batch?.pending) throw Error(tr('直前の整理を取り消してください。'));
    const restore = [],
      externals = rows.filter(x => x.external);
    p.batchBusy = true;
    try {
      for (const x of [...rows, ...files]) {
        if (x.external) continue;
        const file = v.getAbstractFileByPath(x.file.path);
        if (!file) continue;
        const bytes = await v.readBinary(file),
          hash = L.hashOf(bytes);
        await p.stage(bytes, hash);
        restore.push({path: file.path, hash, kind: x.kind || ''});
      }
      // パソコンから追加した写真だけのときは、ほかの「元に戻す」（直前の整理）を上書きしない
      if (restore.length) await commitBatch(p, {notes: [], restore});
      for (const item of restore) {
        const file = v.getAbstractFileByPath(item.path);
        if (file) await p.app.fileManager.trashFile(file);
      }
    } finally {
      p.batchBusy = false;
    }
    for (const x of externals) delete p.cfg.loose[x.hash];
    const gone = new Set([...rows, ...files]);
    this.photos = this.photos.filter(x => !gone.has(x));
    this.files = this.files.filter(x => !gone.has(x));
    if (gone.has(this.anchor)) this.anchor = null;
    this.paint();
    this.remember();
    await p.persist();
    p.showInboxCount(this.photos, this.reserved);
    const batch = restore.length ? p.cfg.batch : null;
    toast(tr('{0}を削除しました', amountLabel(rows.length, ...this.fileCounts(files))), [
      [tr('元に戻す'), () => this.undoDiscard(batch, externals)]
    ]);
  }
  async undoDiscard(batch, externals) {
    const p = this.p,
      v = this.app.vault;
    if (batch && p.cfg.batch !== batch) {
      toast(tr('取り消し対象が変わりました。'), [], {kind: 'warning'});
      return;
    }
    const restored = batch?.restore || [];
    for (const item of restored) this.ignore.add(item.path);
    setTimeout(() => restored.forEach(item => this.ignore.delete(item.path)), 5000);
    if (batch) await undoBatch(p);
    else toast(tr('元に戻しました'));
    for (const x of externals) p.cfg.loose[x.hash] = {name: x.name, info: x.info};
    await p.persist();
    if (this.closed) return;
    const rows = [],
      files = [];
    for (const item of restored) {
      const f = v.getAbstractFileByPath(item.path);
      if (!f) continue;
      this.pending.delete(f.path);
      if (fileKind(f.name)) files.push(this.fileRow(f));
      else rows.push(this.row(f, false));
    }
    await this.withImport(async () => {
      if (files.length) await this.ingestFiles(files);
      await this.ingest([...rows, ...externals]);
    });
  }
  // 記録済みの写真・会話ログ・動画を、選んだ部屋の同じ日へ移す（v8.1.0）。
  // 前の部屋の記録から外れ、元に戻せる（通知の「元に戻す」）。記録待ちフォルダの同じファイルは、移したあとゴミ箱へ
  moveRecorded(x) {
    roomPicker(this, target => this.moveTo(x, target).catch(e => notify(e.message, {error: true})));
  }
  async moveTo(x, target) {
    const p = this.p,
      v = this.app.vault;
    if (target.file.path === x.hit.room) {
      notify(tr('もう「{0}」に記録されています。', target.name), {kind: 'info'});
      return;
    }
    const fresh = async path => {
      p.index.delete(path);
      return (await p.rooms()).find(r => r.file.path === path);
    };
    const room = await fresh(x.hit.room),
      dest = await fresh(target.file.path);
    if (!room || !dest) throw Error(tr('部屋が見つかりません。'));
    if (x.kind) {
      await moveRecordedFile(p, room, dest, x.hit.date, x.hit.f);
      await p.refresh();
      batchNotice(p, tr('{0}を「{1}」へ移しました。', amountLabel(0, ...this.fileCounts([x])), dest.name));
    } else await moveSet(p, room, dest, [{date: x.hit.date, path: x.hit.path}]);
    if (x.external) delete p.cfg.loose[x.hash];
    else {
      const f = v.getAbstractFileByPath(x.file.path);
      if (f) await p.app.fileManager.trashFile(f);
    }
    this.photos = this.photos.filter(y => y !== x);
    this.files = this.files.filter(y => y !== x);
    this.rooms = await p.rooms();
    this.paint();
    this.remember();
    await p.persist();
    p.showInboxCount(this.photos, this.reserved);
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
      if (x.hit) {
        action(b, tr('{0} · {1} の記録を見る', x.hit.date, x.hit.name), async () => {
          m.close();
          this.close();
          await this.p.jump(x.hit.room, x.hit.date);
        });
        // 記録済みの写真を、別の部屋へ移す（v8.1.0。アルバムの「別の部屋へ移す」と同じ）
        action(b, tr('記録先を変える…'), () => {
          m.close();
          this.moveRecorded(x);
        });
      }
      // 写真の削除（v8.1.0）
      action(
        b,
        x.external ? tr('この一覧から外す') : tr('この写真を削除'),
        () => {
          m.close();
          this.confirmDiscard([x], []);
        },
        'gj61-danger'
      );
      action(f, tr('閉じる'), () => m.close());
    });
  }
  total() {
    const rows = this.photos.filter(x => x.chosen);
    const files = this.files.filter(x => x.chosen && this.fileEligible(x));
    const [logs, videos] = this.fileCounts(files);
    const rooms = [...new Set(rows.map(x => this.target(x)).filter(Boolean))];
    const missing = rows.filter(x => !this.target(x));
    const byRoom = new Map();
    for (const x of rows) {
      const r = this.target(x);
      if (r) byRoom.set(r, (byRoom.get(r) || 0) + 1);
    }
    const visible = this.visibleSet || new Set(this.visible());
    const hidden = rows.filter(x => !visible.has(x)).length;
    // 会話ログ・動画は、上の「記録先」の部屋に記録する
    const fileRoom = files.length ? this.destination() : null;
    if (fileRoom && !rooms.includes(fileRoom)) rooms.push(fileRoom);
    this.count.textContent =
      (rooms.length > 1 && !files.length
        ? [...byRoom].map(([r, n]) => tr('{0} {1}枚', r.name, n)).join('・')
        : files.length
          ? tr('{0}を選択中', amountLabel(rows.length, logs, videos))
          : tr('{0}枚を選択中', rows.length)) + (hidden ? tr('（表示外{0}枚）', hidden) : '');
    this.needsRoom = !!missing.length || (!!files.length && !fileRoom);
    const where = rooms.length === 1 ? tr('{0}に', rooms[0].name) : tr('{0}部屋に', rooms.length);
    this.save.textContent =
      !rows.length && !files.length
        ? tr('記録するものを選んでください')
        : this.needsRoom
          ? tr('記録先を選ぶ')
          : files.length
            ? tr('{0}{1}を記録', where, amountLabel(rows.length, logs, videos))
            : tr('{0}{1}枚を記録', where, rows.length);
    this.save.disabled = this.saving || this.loading || this.offer || (!rows.length && !files.length);
  }
  async commit() {
    if (this.saving || this.loading || this.p.reverting) return;
    const rows = this.photos.filter(x => x.chosen && this.eligible(x));
    const files = this.files.filter(x => x.chosen && this.fileEligible(x));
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
      const fileRoom = files.length ? this.destination() : null;
      if (files.length && !fileRoom) throw Error(tr('記録先を選んでください。'));
      const undo = {notes: [], created: [], files: [], draft: this.summary()};
      this.batchUndo = undo;
      let n = 0;
      for (const [room, items] of groups) {
        n += await this.p.record(room, items, this.memo, undo);
        this.p.cfg.recent = [room.file.path, ...this.p.cfg.recent.filter(p => p !== room.file.path)].slice(
          0,
          3
        );
      }
      // 会話ログ・動画（v8.1.0）。写真がなく、ひとことだけあるときも、その日に残す
      let attached = 0;
      if (fileRoom) {
        attached = await this.p.attach(
          fileRoom,
          files.map(x => ({file: x.file, name: x.name, kind: x.kind, date: x.date})),
          undo
        );
        if (this.memo.trim() && !groups.has(fileRoom)) {
          const memo = this.memo.trim();
          await this.app.fileManager.processFrontMatter(fileRoom.file, fm => {
            fm[K.visitNotes] = {...fm[K.visitNotes]};
            for (const x of files) if (!fm[K.visitNotes][x.date]) fm[K.visitNotes][x.date] = memo;
          });
          const prior = undo.notes.find(x => x.path === fileRoom.file.path);
          if (prior) prior.after = await this.app.vault.read(fileRoom.file);
        }
        this.p.cfg.recent = [
          fileRoom.file.path,
          ...this.p.cfg.recent.filter(p => p !== fileRoom.file.path)
        ].slice(0, 3);
        if (!groups.has(fileRoom)) groups.set(fileRoom, []);
      }
      const recordedFiles = files.filter(x => undo.files.some(f => f.source === x.file.path));
      const [logs, videos] = this.fileCounts(recordedFiles);
      undo.count = n;
      undo.at = Date.now();
      undo.rooms = [...groups].map(([room, items]) => {
        const dates = {};
        for (const x of items) dates[x.date] = (dates[x.date] || 0) + 1;
        return {path: room.file.path, name: room.name, dates};
      });
      const firstDate = room => groups.get(room)?.[0]?.date || files[0]?.date;
      undo.newRooms = [...groups.keys()]
        .filter(room => this.createdRooms?.has(room.file.path))
        .map(room => room.file.path);
      if (n || attached) this.p.cfg.undo = undo;
      const saved = new Set(rows.map(x => x.hash));
      for (const other of this.p.cfg.parked) {
        other.rows = other.rows.filter(x => !saved.has(x.hash));
      }
      this.p.cfg.parked = this.p.cfg.parked.filter(d => d.rows.length);
      for (const hash of saved) delete this.p.cfg.loose[hash];
      this.receipt = attached
        ? tr(
            '{0}に{1}を記録しました',
            [...groups.keys()].map(r => r.name).join('・'),
            amountLabel(n, logs, videos)
          )
        : tr('{0}に{1}枚を記録しました', [...groups.keys()].map(r => r.name).join('・'), n);
      this.resumed = false;
      this.photos = this.photos.filter(x => !rows.includes(x));
      this.files = this.files.filter(
        x => !recordedFiles.includes(x) && this.app.vault.getAbstractFileByPath(x.file.path)
      );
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
      await this.inspectFiles(this.files);
      if (
        this.photos.some(x => this.eligible(x)) ||
        this.pending.size ||
        this.files.some(x => this.fileEligible(x))
      ) {
        this.touched = true;
        this.layout(false);
        this.body.scrollTop = 0;
      } else {
        this.finished = true;
        this.close();
      }
      await this.p.refresh();
      if (this.closed && (n || attached)) {
        const acts = [...groups].map(([room]) => [
          groups.size === 1 ? tr('アルバムを見る') : tr('{0}を見る', room.name),
          () => this.p.jump(room.file.path, firstDate(room))
        ]);
        acts.push([
          undoLabel(undo),
          () =>
            this.p.cfg.undo === undo
              ? this.p.undoLast()
              : toast(tr('取り消し対象が変わりました。'), [], {kind: 'warning'})
        ]);
        toast(
          attached
            ? tr(
                '{0}を記録しました{1}',
                amountLabel(n, logs, videos),
                groups.size > 1 ? tr('（{0}部屋）', groups.size) : ''
              )
            : tr('{0}枚を記録しました{1}', n, groups.size > 1 ? tr('（{0}部屋）', groups.size) : ''),
          acts
        );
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
