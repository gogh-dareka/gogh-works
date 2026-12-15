import {Plugin, normalizePath} from 'obsidian';
import {DIR, K, TYPE, dayPattern, formats, inboxDir} from './constants.js';
import {L} from './core.js';
import {
  BrokenNote,
  amend,
  captureInfo,
  detach,
  freePath,
  fs,
  imageKind,
  metaFor,
  nodePath,
  personalUses,
  readRoom,
  safeFileName,
  setMember,
  wikilink
} from './data.js';
import {loadEmojiPack} from './emoji.js';
import {GUIDE_TYPE, GuideView, releaseGuideImages} from './guide.js';
import {resolveLang, setLang, tr} from './i18n.js';
import {Journal} from './journal.js';
import {NotionImport} from './notion.js';
import {healthDialog} from './maintenance.js';
import {Review} from './review.js';
import {fileKind, fileText, kindFolder} from './files.js';
import {Prefs} from './settings.js';
import {setPlugin} from './state.js';
import {welcome} from './welcome.js';
import {settleInbox} from './inbox.js';
import {thumbs} from './thumbs.js';
import {installModalClose, notify, prepareForSnapshot, toast} from './ui.js';

// 設定ファイルを読む。壊れていて読めなければ、同じフォルダに控え（data.broken-日時.json）を残し、
// 初期値で起動する（そのあとの保存で data.json は作り直される）。v8.0.0
async function readSettings(p) {
  try {
    return {saved: await p.loadData(), broken: ''};
  } catch {
    const dir = p.manifest.dir;
    const name = 'data.broken-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
    try {
      await p.app.vault.adapter.copy(normalizePath(dir + '/data.json'), normalizePath(dir + '/' + name));
      return {saved: null, broken: name};
    } catch {
      return {saved: null, broken: 'data.json'};
    }
  }
}

export default class JournalPlugin extends Plugin {
  async onload() {
    // gogh days のダイアログは、× で閉じても薄れて消える（ui.js）
    this.register(installModalClose());
    setPlugin(this);
    this.countEpoch = 0;
    this.avatarCache = new Map();
    this.digests = new Map();
    // 設定ファイル（data.json）がなければ null＝新しく入れた人。壊れていたら控えを残して初期値で起動する（v8.0.0）
    const {saved, broken} = await readSettings(this);
    this.cfg = {
      recent: [],
      parked: [],
      loose: {},
      inbox: '',
      mb: 1,
      popup: true,
      language: 'auto',
      ...saved
    };
    setLang(resolveLang(this.cfg.language));
    // v7.4.1：記録待ちフォルダの初期値（今使っている人のフォルダは変えない）。設定ファイルがある人はここで決める
    if (saved) await settleInbox(this, saved).catch(e => console.warn('gogh days: 記録待ちフォルダ', e));
    this.index = new Map();
    this.cache = new Map();
    await this.sweep().catch(e => notify(tr('下書きの整理を保留しました。{0}', e.message), {error: true}));
    this.registerView(TYPE, leaf => new Journal(leaf, this));
    this.registerView(GUIDE_TYPE, leaf => new GuideView(leaf, this));
    // 終了時に保存される起動スナップショットに、読めない写真（画像切れ）が写らないようにする
    let restoreTimer = 0;
    const beforeSnapshot = () => {
      const restore = prepareForSnapshot(document.body);
      clearTimeout(restoreTimer);
      restoreTimer = window.setTimeout(restore, 5000);
    };
    this.registerEvent(this.app.workspace.on('quit', beforeSnapshot));
    this.registerDomEvent(window, 'beforeunload', beforeSnapshot);
    this.addSettingTab(new Prefs(this));
    this.addRibbonIcon('images', 'gogh days', () => this.home());
    this.addCommand({id: 'home', name: tr('写真日記を開く'), callback: () => this.home()});
    this.addCommand({
      id: 'notion',
      name: tr('Notionの記録を取り込む'),
      callback: () => new NotionImport(this).open()
    });
    this.addCommand({
      id: 'undo',
      name: tr('直前の記録を元に戻す'),
      callback: () => this.undoLast().catch(e => notify(e.message, {error: true}))
    });
    this.addCommand({id: 'review', name: tr('記録画面を開く'), callback: () => this.openReview()});
    this.addCommand({id: 'guide', name: tr('使い方を開く'), callback: () => this.openGuide()});
    this.app.workspace.onLayoutReady(() => {
      // 設定ファイルがない（新しく入れた・壊れていた）ときは、保管庫を読み終えてからフォルダを決める
      const settled = saved
        ? Promise.resolve()
        : settleInbox(this, null).catch(e => console.warn('gogh days: 記録待ちフォルダ', e));
      if (broken)
        toast(
          tr(
            '設定ファイルが読めなかったため、初期設定で起動しました。元のファイルは「{0}」に残しています。',
            broken
          ),
          [],
          {kind: 'warning'}
        );
      const relevant = (f, old = '') =>
        [f?.path, old].some(
          path =>
            typeof path === 'string' &&
            [inboxDir(), DIR.rooms, DIR.photos].some(dir => path.startsWith(dir + '/'))
        );
      for (const event of ['delete', 'modify'])
        this.registerEvent(
          this.app.vault.on(event, f => {
            if (relevant(f)) this.invalidateCount();
          })
        );
      const onFile = (f, old) => {
        if (relevant(f, old)) this.invalidateCount();
        const file = L.queuedFile(f);
        if (!L.queued(f) && !file) return;
        if (this.review) {
          if (file) this.review.arrivedFile(f);
          else this.review.arrived(f);
          return;
        }
        if (!this.cfg.popup || this.cfg.pause > Date.now() || this.quietUntil > Date.now()) return;
        clearTimeout(this.timer);
        this.timer = setTimeout(() => {
          if (!this.review) this.openReview();
        }, 1100);
      };
      for (const event of ['create', 'rename']) this.registerEvent(this.app.vault.on(event, onFile));
      if (this.cfg.emojiStyle === 'twemoji') loadEmojiPack().catch(() => {});
      setTimeout(() => thumbs.prune().catch(() => {}), 60000);
      settled
        .then(() => {
          this.invalidateCount();
          return this.home();
        })
        .then(() => this.firstRun())
        .catch(e => notify(e.message, {error: true}));
    });
  }
  onunload() {
    thumbs.release();
    this.countEpoch++;
    clearTimeout(this.countTimer);
    clearTimeout(this.timer);
    this.review?.close();
    // 読み上げ用の名前の入れ物（ui.js の quietName）を片付ける
    document.querySelectorAll('body > .gd-labels').forEach(x => x.remove());
    releaseGuideImages();
  }
  // 初めて使う人には初回ガイドを開く（部屋がすでにある保管庫では開かない）
  async firstRun() {
    if (this.cfg.onboarded) return;
    if ((await this.rooms()).length) {
      this.cfg.onboarded = true;
      await this.persist();
      return;
    }
    welcome(this, {first: true});
  }
  async home() {
    const w = this.app.workspace;
    let leaf = w.getLeavesOfType(TYPE)[0];
    if (!leaf) {
      leaf = w.getLeaf('tab');
      await leaf.setViewState({type: TYPE, active: true});
    }
    await w.revealLeaf(leaf);
  }
  // 初めての人が初回ガイドを閉じたとき（v7.4.1）：プラグインを有効にした Obsidian の設定画面が裏に残っていたら閉じ、
  // ホーム（「はじめての記録」）を前に出す。app.setting は公開されていない API なので、ない版では何もしない
  async frontHome() {
    // 開いているかは、設定画面の要素がページにあるかで確かめる（v7.4.2：containerEl だけでは実機で判定できなかった）
    const setting = this.app.setting;
    const open =
      setting?.containerEl?.isConnected ||
      setting?.modalEl?.isConnected ||
      !!activeDocument.querySelector('.modal-container .modal.mod-settings');
    if (setting && open) setting.close();
    await this.home();
    const leaf = this.app.workspace.getLeavesOfType(TYPE)[0];
    if (leaf) this.app.workspace.setActiveLeaf(leaf, {focus: true});
  }
  // 「使い方」の専用タブを開く（開いていれば、そのタブに切り替える）。
  // background のときは後ろのタブとして開くだけで、今のタブは変えない（初回に自動で開くとき。v7.4.1）
  async openGuide({background = false} = {}) {
    const w = this.app.workspace;
    let leaf = w.getLeavesOfType(GUIDE_TYPE)[0];
    if (!leaf) {
      leaf = w.getLeaf('tab');
      await leaf.setViewState({type: GUIDE_TYPE, active: !background});
    }
    if (!background) await w.revealLeaf(leaf);
    return leaf;
  }
  async refresh() {
    for (const l of this.app.workspace.getLeavesOfType(TYPE)) await l.view.render();
  }
  // 「＋ 写真を記録」のバッジ：まず届いたフォルダの枚数をすぐ出し、そのあと記録済みの写真を除いた枚数に直す
  async countSmallInbox() {
    const queue = this.app.vault.getFiles().filter(L.queued);
    const known = new Set(Object.keys(this.cfg.loose));
    this.showInboxCount([...queue.map(f => ({hash: 'file:' + f.path})), ...[...known].map(hash => ({hash}))]);
    const epoch = this.countEpoch;
    if (!queue.length || queue.length > 300) return;
    const sizes = new Set(queue.map(f => f.stat.size));
    const rooms = await this.rooms(),
      recorded = new Set();
    for (const room of rooms) {
      for (const m of room.body.matchAll(/gogh-photo:([a-f0-9]{64}):/g)) recorded.add(m[1]);
      for (const group of room.days.values())
        for (const path of group.links) {
          const f = this.resolve(path, room.file.path);
          if (!f?.stat) continue;
          if (/^[a-f0-9]{64}$/.test(f.basename)) recorded.add(f.basename);
          else if (sizes.has(f.stat.size)) {
            const key = f.path + '|' + f.stat.mtime + '|' + f.stat.size;
            let hash = this.digests.get(key);
            if (!hash) {
              if (epoch !== this.countEpoch) return;
              hash = L.hashOf(await this.app.vault.readBinary(f));
              this.digests.set(key, hash);
            }
            recorded.add(hash);
          }
        }
    }
    for (const f of queue) {
      if (epoch !== this.countEpoch || this.review) return;
      const key = f.path + '|' + f.stat.mtime + '|' + f.stat.size;
      let hash = this.digests.get(key);
      if (!hash) {
        hash = L.hashOf(await this.app.vault.readBinary(f));
        this.digests.set(key, hash);
      }
      known.add(hash);
    }
    if (epoch !== this.countEpoch || this.review) return;
    this.showInboxCount([...known].map(hash => ({hash, hit: recorded.has(hash)})));
  }
  invalidateCount() {
    this.countEpoch++;
    clearTimeout(this.countTimer);
    this.countTimer = setTimeout(() => {
      if (!this.review) this.countSmallInbox().catch(() => {});
    }, 450);
  }
  showInboxCount(rows, reserved) {
    this.countEpoch++;
    this.inboxCount = rows
      ? new Set([...rows.filter(x => !x.hit && !x.duplicate).map(x => x.hash), ...(reserved || [])]).size
      : null;
    for (const leaf of this.app.workspace.getLeavesOfType(TYPE)) leaf.view.drawInboxBadge?.();
  }
  openReview(path = '', resume = false) {
    if (this.review) return;
    this.review = new Review(this, path, resume);
    this.review.open();
  }
  async folder(path) {
    let curr = '';
    for (const part of path.split('/')) {
      curr = curr ? curr + '/' + part : part;
      if (!this.app.vault.getAbstractFileByPath(curr)) await this.app.vault.createFolder(curr);
    }
  }
  // 「記録待ちフォルダ」を Finder（Windows はエクスプローラー）で開く。
  // まだ無ければ先に作る（はじめての人がフォルダを探さなくて済むように。v7.4.0）
  async openInbox() {
    const dir = inboxDir();
    try {
      await this.folder(dir);
      const full = nodePath.join(this.app.vault.adapter.getBasePath(), dir);
      const failed = await require('electron').shell.openPath(full);
      if (failed) throw Error(failed);
    } catch (e) {
      notify(tr('フォルダを開けませんでした。{0}', e.message || ''), {error: true});
    }
  }
  resolve(path, source) {
    if (!path) return null;
    return (
      this.app.vault.getAbstractFileByPath(path) || this.app.metadataCache.getFirstLinkpathDest(path, source)
    );
  }
  src(path, source) {
    const f = this.resolve(path, source);
    if (!f || !formats.test(f.name)) return '';
    const url = this.app.vault.getResourcePath(f);
    thumbs.files.set(url, f);
    return url;
  }
  async rooms() {
    const result = [];
    // プロパティ（YAML）が壊れて読めないノート。表示から外し、データの健全性チェックで知らせる（v8.0.0）
    if (!this.broken) this.broken = new Map();
    for (const f of this.app.vault.getMarkdownFiles().filter(f => f.parent?.path === DIR.rooms)) {
      let r = this.index.get(f.path);
      if (!r || r.stamp !== f.stat.mtime || r.size !== f.stat.size) {
        try {
          r = readRoom(f, await this.app.vault.cachedRead(f));
        } catch (e) {
          if (!(e instanceof BrokenNote)) throw e;
          this.index.delete(f.path);
          this.broken.set(f.path, f.stat.mtime);
          continue;
        }
        this.broken.delete(f.path);
        r.stamp = f.stat.mtime;
        r.size = f.stat.size;
        this.index.set(f.path, r);
      }
      result.push(r);
    }
    for (const path of this.broken.keys())
      if (!this.app.vault.getAbstractFileByPath(path)) this.broken.delete(path);
    if (!this.hostIndex) this.hostIndex = new Map();
    const hosts = new Set(this.app.vault.getMarkdownFiles().filter(f => f.path.startsWith(DIR.hosts + '/')));
    for (const r of result) {
      const link = wikilink(r.meta[K.host]);
      const f = link && this.resolve(link, r.file.path);
      if (f) hosts.add(f);
    }
    for (const f of hosts) {
      const cached = this.hostIndex.get(f.path);
      if (cached?.stamp === f.stat.mtime && cached.size === f.stat.size) continue;
      const stamp = f.stat.mtime,
        size = f.stat.size;
      let meta = {};
      try {
        meta = readRoom(f, await this.app.vault.cachedRead(f)).meta;
        this.broken.delete(f.path);
      } catch (e) {
        if (!(e instanceof BrokenNote)) throw e;
        this.broken.set(f.path, f.stat.mtime);
      }
      this.hostIndex.set(f.path, {stamp, size, meta});
    }
    // 読めないノートがあることは、1回の起動につき1度だけ知らせる
    if (this.broken.size && !this.brokenNoticed) {
      this.brokenNoticed = true;
      toast(
        tr('プロパティが読めないノートが{0}件あるため、表示から外しています。', this.broken.size),
        [[tr('確認する'), () => healthDialog(this)]],
        {kind: 'warning'}
      );
    }
    return result.sort((a, b) => a.name.localeCompare(b.name, 'ja'));
  }
  async persist() {
    const snapshot = JSON.parse(JSON.stringify(this.cfg));
    this.writing = (this.writing || Promise.resolve()).catch(() => {}).then(() => super.saveData(snapshot));
    return this.writing;
  }
  saveData() {
    return this.persist();
  }
  cacheDir() {
    return nodePath.join(
      this.app.vault.adapter.getBasePath(),
      this.app.vault.configDir,
      'plugins',
      this.manifest.id,
      'draft-images'
    );
  }
  async stage(bytes, hash) {
    const dir = this.cacheDir();
    await fs.mkdir(dir, {recursive: true});
    const dest = nodePath.join(dir, hash);
    try {
      await fs.writeFile(dest, Buffer.from(bytes), {flag: 'wx'});
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      if (L.hashOf(await fs.readFile(dest)) !== hash)
        throw Error(tr('下書き画像を読み取れません。元の画像を選び直してください。'));
    }
  }
  async sweep() {
    const dir = this.cacheDir();
    const keep = new Set(
      [
        ...Object.keys(this.cfg.loose).map(hash => ({hash})),
        ...this.cfg.parked.flatMap(d => d.rows),
        ...(this.cfg.draft?.rows || []),
        ...(this.cfg.undo?.draft?.rows || []),
        ...(this.cfg.batch?.restore || [])
      ].map(x => x.hash)
    );
    for (const n of await fs.readdir(dir).catch(() => []))
      if (/^[a-f0-9]{64}$/.test(n) && !keep.has(n)) await fs.unlink(nodePath.join(dir, n)).catch(() => {});
  }
  async recorded(rooms, rows) {
    const v = this.app.vault,
      bySize = new Map(),
      byHash = new Map();
    for (const r of rooms)
      for (const [date, g] of r.days)
        for (const path of g.links) {
          const f = this.resolve(path, r.file.path);
          if (!f?.stat) continue;
          const hit = {room: r.file.path, date, name: r.name, path};
          const stem = f.basename || f.name.split('.')[0];
          if (/^[a-f0-9]{64}$/.test(stem)) byHash.set(stem, hit);
          else {
            if (!bySize.has(f.stat.size)) bySize.set(f.stat.size, []);
            bySize.get(f.stat.size).push({f, hit});
          }
        }
    const seen = new Set();
    for (const x of rows) {
      if (!x.hash) {
        const bytes = await (x.external ? x.file.arrayBuffer() : v.readBinary(x.file));
        x.hash = L.hashOf(bytes);
        // 中身が写真の形式でないファイルは「読み込めない写真」として、最初は選ばない（v8.0.0）
        x.unreadable = !imageKind(bytes);
      }
      if (!byHash.has(x.hash))
        for (const {f, hit} of bySize.get(x.size) || []) {
          const key = f.path + '|' + f.stat.mtime + '|' + f.stat.size;
          let h = this.digests.get(key);
          if (!h) {
            h = L.hashOf(await v.readBinary(f));
            this.digests.set(key, h);
          }
          byHash.set(h, hit);
          if (h === x.hash) break;
        }
      x.hit = byHash.get(x.hash);
      x.duplicate = seen.has(x.hash);
      seen.add(x.hash);
      if (x.hit || x.duplicate || x.unreadable) x.chosen = false;
    }
  }
  async jump(path, date) {
    await this.home();
    const view = this.app.workspace.getLeavesOfType(TYPE)[0]?.view;
    if (!view) return;
    await view.go('部屋', path, date);
  }
  async undoLast() {
    if (this.recording || this.review?.saving || this.review?.loading || this.reverting || this.batchBusy)
      throw Error(tr('記録の完了を待ってください。'));
    const u = this.cfg.undo;
    if (!u) throw Error(tr('取り消せる記録はありません。'));
    const v = this.app.vault;
    this.reverting = true;
    try {
      for (const n of u.notes) {
        const f = v.getAbstractFileByPath(n.path);
        const s = f && (await v.read(f));
        if (s !== n.after && s !== n.before)
          throw Error(
            tr('記録後に部屋ノートが編集されたため、取り消しを中止しました。写真メニューから個別に移せます。')
          );
      }
      for (const x of u.draft.rows) {
        if (!x.external && v.getAbstractFileByPath(x.source)) continue;
        if (!/^[a-f0-9]{64}$/.test(x.hash)) throw Error(tr('復元用画像の名前が無効です。'));
        const bytes = await fs.readFile(nodePath.join(this.cacheDir(), x.hash));
        if (L.hashOf(bytes) !== x.hash) throw Error(tr('復元用画像を確認できません。'));
      }
      for (const n of u.notes) {
        await v.process(v.getAbstractFileByPath(n.path), s => {
          if (s === n.before || s === n.after) return n.before;
          throw Error(tr('ノートが更新されました。'));
        });
        this.index.delete(n.path);
      }
      // 会話ログ・動画（v8.1.0）：記録したときにゴミ箱へ移した元のファイルを、記録待ちフォルダへ書き戻す
      for (const x of u.files || []) {
        if (!x.source || v.getAbstractFileByPath(x.source)) continue;
        const f = v.getAbstractFileByPath(x.created);
        if (!f) continue;
        const bytes = await v.readBinary(f);
        const dir = x.source.split('/').slice(0, -1).join('/') || inboxDir(),
          name = x.name || f.name,
          dot = name.lastIndexOf('.');
        this.quietUntil = Date.now() + 3000;
        await this.folder(dir);
        await v.createBinary(
          freePath(
            v,
            dir,
            safeFileName(dot > 0 ? name.slice(0, dot) : name),
            dot > 0 ? name.slice(dot) : ''
          ) + (dot > 0 ? name.slice(dot) : ''),
          bytes
        );
      }
      for (const path of u.created) {
        const f = v.getAbstractFileByPath(path);
        if (f && L.hashOf(await v.readBinary(f)) === f.basename && !(await this.isUsed(path)))
          await this.app.fileManager.trashFile(f);
      }
      const later = this.review?.list && !this.review.offer ? this.review.summary() : this.cfg.draft;
      const different = later?.path && later.path !== u.draft.path;
      if (different) this.cfg.parked.push(later);
      const restored = {...u.draft, rows: [...u.draft.rows]};
      const previous = new Set(restored.rows.map(x => x.hash));
      for (const x of different ? [] : later?.rows || [])
        if (!previous.has(x.hash)) restored.rows.push({...x, chosen: false, target: ''});
      const reopen = !!this.review;
      if (this.review) {
        this.review.finished = true;
        this.review.close();
      }
      // 写真ファイルを、いまの「記録待ちフォルダ」へ書き戻す（記録時にゴミ箱へ移した元ファイルの代わり）
      this.quietUntil = Date.now() + 3000;
      const back = inboxDir();
      for (const x of u.draft.rows) {
        if (x.external || v.getAbstractFileByPath(x.source)) continue;
        const bytes = await fs.readFile(nodePath.join(this.cacheDir(), x.hash));
        const name = x.name || x.hash + '.webp',
          dot = name.lastIndexOf('.');
        const base = dot > 0 ? name.slice(0, dot) : name,
          ext = dot > 0 ? name.slice(dot) : '';
        const same = v.getAbstractFileByPath(back + '/' + name);
        if (same && L.hashOf(await v.readBinary(same)) === x.hash) continue;
        await this.folder(back);
        await v.createBinary(freePath(v, back, safeFileName(base), ext) + ext, bytes);
      }
      this.cfg.draft = restored;
      delete this.cfg.undo;
      await this.persist();
      await this.refresh();
      if (reopen) this.openReview(u.draft.path, true);
      else
        toast(
          u.files?.length && !u.count
            ? tr('記録待ちに戻しました')
            : tr('{0}記録待ちに戻しました', u.count ? tr('{0}枚を', u.count) : tr('写真を')),
          [[tr('記録画面を開く'), () => this.openReview(u.draft.path, true)]]
        );
    } finally {
      this.reverting = false;
    }
  }
  async isUsed(path) {
    if (personalUses(this, path)) return true;
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!file) return false;
    for (const f of this.app.vault.getMarkdownFiles()) {
      const text = await this.app.vault.cachedRead(f);
      if (text.includes(path) || text.includes(file.name) || text.includes(file.basename)) return true;
      if (this.app.metadataCache.resolvedLinks?.[f.path]?.[path] && !f.path.startsWith(DIR.rooms + '/'))
        return true;
    }
    return false;
  }
  async movePhoto(room, date, path, target) {
    if (this.recording || this.moving) throw Error(tr('ほかの記録を完了してください。'));
    this.moving = true;
    try {
      const v = this.app.vault,
        from = this.resolve(path, room.file.path);
      if (!from) throw Error(tr('画像が見つかりません。'));
      const before = await v.read(room.file);
      const next = detach(before, room, date, path);
      const bytes = await v.readBinary(from),
        hash = L.hashOf(bytes);
      const info = metaFor(room, path);
      const actualDate = dayPattern.test(date) ? date : null;
      if (!actualDate) throw Error(tr('期間表記の写真は撮影日を確認してから移してください。'));
      if (
        [...target.days.values()].some(g =>
          g.links.some(p => this.resolve(p, target.file.path)?.path === from.path)
        ) ||
        target.body.includes('gogh-photo:' + hash + ':')
      )
        throw Error(tr('移動先にはすでに同じ写真があります。'));
      const row = {
        name: info.name || from.name,
        date,
        info,
        ref:
          ![].concat(room.meta[K.refExcluded] || []).includes(path) &&
          ([].concat(room.meta[K.refPhotos] || []).includes(path) ||
            room.body.includes('gogh-photo:' + hash + ':ref')),
        fav: [].concat(room.meta[K.favorites] || []).includes(path),
        external: true,
        file: {arrayBuffer: async () => bytes}
      };
      const targetBefore = await v.read(target.file);
      await this.record(target, [row], '');
      const targetAfter = await v.read(target.file);
      try {
        await v.process(room.file, s => {
          if (s !== before) throw Error(tr('移動元が更新されました。もう一度お試しください。'));
          return next;
        });
      } catch (e) {
        await v.process(target.file, s => (s === targetAfter ? targetBefore : s));
        throw e;
      }
      this.index.delete(room.file.path);
      if (from.path.startsWith(DIR.photos + '/') && !(await this.isUsed(from.path)))
        await this.app.fileManager.trashFile(from);
      await this.refresh();
      notify(tr('{0}へ移しました。', target.name));
    } finally {
      this.moving = false;
    }
  }
  // 会話ログ・動画を部屋の記録に加える（v8.1.0）。items：[{name, date, kind, file?（保管庫の TFile）, bytes?}]
  // 写真の記録（record）と同じく、ノートの変更前後を undo に残し、記録待ちフォルダの元ファイルはゴミ箱へ移す
  async attach(room, items, undo) {
    if (this.recording || this.batchBusy) throw Error(tr('記録中です。'));
    this.recording = true;
    const v = this.app.vault;
    let n = 0;
    try {
      for (const item of items) {
        const kind = item.kind || fileKind(item.name);
        if (!kind) throw Error(tr('会話ログ（CSV・TSV・TXT）か動画（MP4・MOV・WebM）を選んでください。'));
        if (item.file && !v.getAbstractFileByPath(item.file.path))
          throw Error(tr('「{0}」が移動されました。記録画面を開き直してください。', item.name));
        const bytes = item.bytes || (await v.readBinary(item.file));
        const hash = L.hashOf(bytes),
          ext = item.name.split('.').pop().toLowerCase();
        const folder = kindFolder(room, kind),
          path = folder + '/' + hash + '.' + ext;
        await this.folder(folder);
        let stored = v.getAbstractFileByPath(path);
        if (!stored) {
          stored = await v.createBinary(path, bytes);
          undo?.created.push(path);
        } else if (L.hashOf(await v.readBinary(stored)) !== hash)
          throw Error(tr('保存先に内容が異なる同名のファイルがあります。元のファイルは残しました。'));
        let added = false,
          noteChange;
        await v.process(room.file, body => {
          if (body.includes('gogh-file:' + hash + ':')) return body;
          const updated = fileText(body, item.date, [{hash, path, name: item.name, kind}]);
          added = updated !== body;
          if (added && undo) {
            const prior = undo.notes.find(x => x.path === room.file.path);
            if (prior && prior.after !== body) throw Error(tr('記録中にノートが編集されました。'));
            noteChange = {path: room.file.path, before: body, after: updated};
          }
          return updated;
        });
        if (noteChange) {
          const prior = undo.notes.find(x => x.path === room.file.path);
          if (prior) prior.after = noteChange.after;
          else undo.notes.push(noteChange);
        }
        if (added) {
          n++;
          undo?.files.push({created: path, name: item.name, kind, source: item.file?.path || ''});
        }
        if (item.file && L.queuedFile(item.file) && L.hashOf(await v.readBinary(item.file)) === hash) {
          const linked = Object.values(this.app.metadataCache.resolvedLinks || {}).some(
            targets => targets[item.file.path]
          );
          if (!linked) await this.app.fileManager.trashFile(item.file);
        }
      }
      return n;
    } finally {
      this.index.delete(room.file.path);
      this.recording = false;
    }
  }
  async record(room, rows, memo, undo) {
    if (this.recording || this.batchBusy) throw Error(tr('記録中です。'));
    this.recording = true;
    const v = this.app.vault;
    let n = 0;
    try {
      const folder = DIR.photos + '/' + room.file.basename;
      await this.folder(folder);
      for (const row of rows) {
        if (!row.external && !v.getAbstractFileByPath(row.file.path))
          throw Error(tr('元画像が移動されました。下書きから確認してください。'));
        const bytes = await (row.external ? row.file.arrayBuffer() : v.readBinary(row.file));
        const hash = L.hashOf(bytes),
          ext = row.name.split('.').pop().toLowerCase();
        const path = folder + '/' + hash + '.' + ext;
        let photo = v.getAbstractFileByPath(path);
        if (!photo) {
          photo = await v.createBinary(path, bytes);
          undo?.created.push(path);
        } else if (L.hashOf(await v.readBinary(photo)) !== hash)
          throw Error(tr('保存先に内容が異なる同名画像があります。元画像は保持しました。'));
        const embed = '![[' + path + ']]';
        let added = false,
          noteChange;
        await v.process(room.file, body => {
          if (body.includes('gogh-photo:' + hash + ':')) return body;
          const fresh = L.roomText(body, row.date, [
            {hash, embed, cover: '[[' + path + ']]', reference: row.ref}
          ]);
          const updated = amend(fresh, fm => {
            if (!fm[K.photoInfo]) fm[K.photoInfo] = {};
            fm[K.photoInfo][path] = row.info || captureInfo(row.name, Date.now());
            if (row.fav) setMember(fm, K.favorites, path, true);
            if (memo?.trim()) {
              if (!fm[K.visitNotes]) fm[K.visitNotes] = {};
              fm[K.visitNotes][row.date] = memo.trim();
            }
          });
          added = updated !== body;
          if (added && undo) {
            const prior = undo.notes.find(n => n.path === room.file.path);
            if (prior && prior.after !== body) throw Error(tr('記録中にノートが編集されました。'));
            noteChange = {path: room.file.path, before: body, after: updated};
          }
          return updated;
        });
        if (noteChange) {
          const prior = undo.notes.find(n => n.path === room.file.path);
          if (prior) prior.after = noteChange.after;
          else undo.notes.push(noteChange);
        }
        if (added) n++;
        if (!row.external && L.queued(row.file) && L.hashOf(await v.readBinary(row.file)) === hash) {
          const linked = Object.values(this.app.metadataCache.resolvedLinks || {}).some(
            targets => targets[row.file.path]
          );
          if (!linked) await this.app.fileManager.trashFile(row.file);
        }
      }
      return n;
    } finally {
      this.index.delete(room.file.path);
      this.recording = false;
    }
  }
}
