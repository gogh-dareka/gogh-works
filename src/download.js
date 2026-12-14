// 写真をパソコンに保存する（ダウンロードフォルダへ直接。ダイアログは出さない）
// - 1枚：元のファイルを、名前も中身もそのままコピーする
// - 複数枚：1つの ZIP にまとめる。写真はもともと圧縮されているので無圧縮で、1枚ずつ流し込む（数百枚でもメモリを使わない）
// - 保存先に同じ名前があるとき・ZIP の中で名前が重なるときは、末尾に _2, _3 … を付ける（上書きしない）
import {lang, tr} from './i18n.js';
import {notify, toast} from './ui.js';
import {writeStoredZip} from './zip.js';

const fs = require('fs'),
  nodePath = require('path'),
  os = require('os');

export function downloadsFolder() {
  try {
    const dir = require('electron').remote?.app?.getPath('downloads');
    if (dir) return dir;
  } catch {}
  return nodePath.join(os.homedir(), 'Downloads');
}
// ファイルを選ぶ画面で並べる、よく使うフォルダ（v8.1.0）。ないフォルダは並べない
export function userFolders(platform = process.platform) {
  const home = os.homedir();
  const at = (key, fallback) => {
    try {
      const dir = require('electron').remote?.app?.getPath(key);
      if (dir) return dir;
    } catch {}
    return nodePath.join(home, fallback);
  };
  const mac = platform === 'darwin';
  const list = [
    {key: 'downloads', label: lang() === 'en' ? 'Downloads' : 'ダウンロード', path: downloadsFolder()},
    {key: 'desktop', label: tr('デスクトップ'), path: at('desktop', 'Desktop')},
    {key: 'pictures', label: mac ? tr('ピクチャ') : tr('画像'), path: at('pictures', 'Pictures')},
    {key: 'videos', label: mac ? tr('ムービー') : tr('ビデオ'), path: at('videos', mac ? 'Movies' : 'Videos')}
  ];
  return list.filter((f, i) => {
    if (i === 0) return true;
    try {
      return fs.existsSync?.(f.path) ?? true;
    } catch {
      return false;
    }
  });
}
// 保管庫の外のファイルを、画面に出せる URL にする（サムネイル用）。
// Obsidian の保管庫のファイルの URL（app://…/保管庫/…）から、保管庫の場所を基準にたどる。作れなければ ''
export function localUrl(app, full) {
  try {
    const a = app.vault.adapter,
      base = a.getBasePath?.();
    if (!base || !a.getResourcePath) return '';
    const probe = a.getResourcePath('gd-probe').split('?')[0];
    if (!probe.endsWith('gd-probe')) return '';
    const rel = nodePath
      .relative(base, full)
      .split(nodePath.sep)
      .map(seg => (seg === '..' ? seg : encodeURIComponent(seg)))
      .join('/');
    return new URL(rel, probe.slice(0, -'gd-probe'.length)).href;
  } catch {
    return '';
  }
}
// 保存したファイルを OS のファイル管理アプリで見せるボタンの名前
export function revealLabel(platform = process.platform) {
  if (platform === 'darwin') return tr('Finderで表示');
  if (platform === 'win32') return tr('エクスプローラーで表示');
  return tr('ファイルマネージャーで表示');
}
export function reveal(full) {
  require('electron').shell.showItemInFolder(full);
}
// ファイル名に使えない文字を置き換える（Windows・macOS・Linux のどれでも保存できる名前にする）
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
export function safeFileName(name, fallback = 'gogh-days') {
  let s = String(name ?? '')
    .normalize('NFC')
    .replace(/[\/\\:*?"<>|\u0000-\u001f\u007f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '');
  s = [...s].slice(0, 80).join('').trim();
  if (RESERVED.test(s)) s += '_';
  return s || fallback;
}
// 「名前_2.拡張子」の形で、まだ使われていない名前を返す（大文字・小文字の違いは同じ名前とみなす）
export function uniqueName(name, taken) {
  const dot = name.lastIndexOf('.'),
    base = dot > 0 ? name.slice(0, dot) : name,
    ext = dot > 0 ? name.slice(dot) : '';
  let candidate = name;
  for (let i = 2; taken(candidate.toLowerCase()); i++) candidate = base + '_' + i + ext;
  return candidate;
}
// 通知に出す名前：長い名前（ハッシュなど）は、前 8 文字と後ろ 6 文字だけ残して「…」でつなぐ。拡張子は残す
export function shortName(name, head = 8, tail = 6) {
  const dot = name.lastIndexOf('.'),
    base = [...(dot > 0 ? name.slice(0, dot) : name)],
    ext = dot > 0 ? name.slice(dot) : '';
  if (base.length <= head + tail + 4) return name;
  return base.slice(0, head).join('') + '…' + base.slice(-tail).join('') + ext;
}
const two = n => String(n).padStart(2, '0');
// gogh-days_部屋名_12枚.zip ／ 部屋がないときは gogh-days_YYYYMMDD_12枚.zip（英語表示では 12photos）
export function zipName(count, room, now = new Date(), language = lang()) {
  const unit = language === 'en' ? count + 'photos' : count + '枚';
  const stamp = '' + now.getFullYear() + two(now.getMonth() + 1) + two(now.getDate());
  return 'gogh-days_' + ((room && safeFileName(room, '')) || stamp) + '_' + unit + '.zip';
}
// ZIP に入れる名前の一覧（並び順はそのまま、重なった名前だけ _2 …）
export function entryNames(names) {
  const used = new Set();
  return names.map(n => {
    const name = uniqueName(safeFileName(n, 'photo'), x => used.has(x));
    used.add(name.toLowerCase());
    return name;
  });
}
function freePath(dir, name) {
  const lower = new Set(fs.existsSync(dir) ? fs.readdirSync(dir).map(n => n.toLowerCase()) : []);
  return nodePath.join(
    dir,
    uniqueName(name, x => lower.has(x))
  );
}
// 複数のファイルを無圧縮の ZIP にして dest に書く（書き終わるまでは dest.part）。onProgress(終わった枚数)
export async function writeZip(files, dest, onProgress = () => {}) {
  const names = entryNames(files.map(f => f.name));
  const part = dest + '.part';
  try {
    await writeStoredZip(
      files.map((f, i) => ({name: names[i], full: f.full, mtime: f.mtime})),
      part,
      onProgress
    );
    await fs.promises.rename(part, dest);
  } catch (e) {
    await fs.promises.rm(part, {force: true}).catch(() => {});
    throw e;
  }
  onProgress(files.length);
  return names;
}
// items：{name, full, mtime} の配列を dir に保存し、保存したパスを返す（1枚ならコピー、2枚以上なら ZIP）
export async function saveToFolder(items, dir, room = '', onProgress = () => {}) {
  await fs.promises.mkdir(dir, {recursive: true});
  if (items.length === 1) {
    const dest = freePath(dir, safeFileName(items[0].name, 'photo'));
    await fs.promises.copyFile(items[0].full, dest, fs.constants.COPYFILE_EXCL);
    return dest;
  }
  const dest = freePath(dir, zipName(items.length, room));
  await writeZip(items, dest, onProgress);
  return dest;
}
let saving = false;
// files：保管庫の TFile の配列。room：部屋の名前（ZIP の名前に使う。ないときは日付）
// names：保存するときの名前（会話ログ・動画は、ハッシュの名前ではなく元の名前で。v8.1.0）
export async function savePhotos(p, files, room = '', names = []) {
  names = names.filter((n, i) => files[i]);
  files = files.filter(Boolean);
  if (!files.length) return notify(tr('保存できる写真がありません。'), {error: true});
  if (saving) return notify(tr('保存中です。終わるまでお待ちください。'), {kind: 'warning'});
  saving = true;
  const base = p.app.vault.adapter.getBasePath(),
    items = files.map((f, i) => ({
      name: names[i] || f.name,
      full: nodePath.join(base, f.path),
      mtime: f.stat?.mtime
    }));
  let progress = null,
    text = null;
  try {
    if (items.length > 1) {
      progress = toast(tr('ZIPにまとめています… {0} / {1}枚', 0, items.length), [], {kind: 'progress'});
      text = progress.box.querySelector('.gd-toast-text');
    }
    const dest = await saveToFolder(items, downloadsFolder(), room, done => {
      if (text) text.textContent = tr('ZIPにまとめています… {0} / {1}枚', done, items.length);
    });
    progress?.close();
    toast(
      items.length === 1
        ? tr('「{0}」を保存しました', shortName(nodePath.basename(dest)))
        : tr('{0}枚をZIPにまとめて保存しました', items.length),
      [[revealLabel(), () => reveal(dest)]]
    );
    return dest;
  } catch (e) {
    progress?.close();
    console.error(e);
    notify(tr('保存できませんでした：{0}', e.message), {error: true});
  } finally {
    saving = false;
  }
}
