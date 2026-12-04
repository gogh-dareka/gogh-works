import {TFolder, normalizePath} from 'obsidian';
import {DIR, LEGACY_INBOX, formats, inboxDir} from './constants.js';
import {tr} from './i18n.js';
import {action, el, miniDialog, notify, quietName} from './ui.js';

// 「写真を入れるフォルダ」に指定できないフォルダ（部屋・ホスト・写真の中）
export function inboxExcluded(path) {
  return [DIR.rooms, DIR.hosts, DIR.photos].some(d => path === d || path.startsWith(d + '/'));
}

// 写真を入れるフォルダを変える。なければ作る。指定できないフォルダならエラー
export async function setInbox(p, raw) {
  // 入力されたパスは Obsidian の normalizePath でそろえる（区切りや前後の / など）
  const typed = String(raw || '').trim();
  const value = (typed && normalizePath(typed).replace(/^\/+|\/+$/g, '')) || DIR.inbox;
  if (inboxExcluded(value)) throw Error(tr('部屋・ホスト・写真のフォルダは指定できません。'));
  await p.folder(value);
  // v7.4.1：初期値と同じでも、空欄ではなくフォルダ名をそのまま保存する（前の版に戻しても同じフォルダを使うため）
  p.cfg.inbox = value;
  await p.persist();
  p.invalidateCount();
  await p.refresh?.();
  return inboxDir();
}

// v7.4.1：写真を入れるフォルダの初期値を「圧縮済み」から「記録待ち」に変えたときの移行（起動時に1回）。
// v7.4.0 までは、初期値のまま使っている人の設定を空欄で保存し、実行時に「圧縮済み」で補っていた。
// - すでに設定がある人で空欄なら、「圧縮済み」のまま固定する
// - 新しく入れた人（設定ファイルが壊れていた人も）でも、保管庫の「圧縮済み」に写真があれば、そちらを使う。
//   保管庫を読み終えてから（onLayoutReady のあとで）呼ぶ
// - どちらでもなければ「記録待ち」。どの場合もフォルダ名をそのまま保存し、以後は空欄で初期値を表さない
// 保存したら true
export async function settleInbox(p, saved) {
  if (p.cfg.inbox) return false;
  const legacy =
    saved != null || !!p.app.vault.getFolderByPath(LEGACY_INBOX)?.children.some(f => formats.test(f.name));
  p.cfg.inbox = legacy ? LEGACY_INBOX : DIR.inbox;
  await p.persist();
  return true;
}

// 保管庫のフォルダの一覧から選ぶ（クリックだけで選べる）。新しいフォルダ名も入力できる。
// 選んだフォルダのパスを返す（新しい名前はまだ作らない）。閉じたら null
export function folderPicker(p, current = inboxDir()) {
  return new Promise(resolve => {
    let chosen = null;
    const m = miniDialog(p, tr('写真を入れるフォルダを選ぶ'), (b, f, m) => {
      m.modalEl.classList.add('gd-folder-picker');
      const filter = el(b, 'input', '', 'gd-folder-filter');
      filter.type = 'search';
      filter.placeholder = tr('フォルダを絞り込む');
      quietName(filter, tr('フォルダを絞り込む'));
      const list = el(b, 'div', '', 'gd-folder-list');
      list.setAttribute('role', 'listbox');
      const folders = p.app.vault
        .getAllLoadedFiles()
        .filter(
          x =>
            x instanceof TFolder &&
            x.path &&
            x.path !== '/' &&
            !x.path.split('/').some(part => part.startsWith('.')) &&
            !inboxExcluded(x.path)
        )
        .sort((a, b) => a.path.localeCompare(b.path));
      const pick = path => {
        chosen = path;
        m.close();
      };
      const draw = () => {
        list.replaceChildren();
        const q = filter.value.trim().toLowerCase();
        const shown = folders.filter(x => !q || x.path.toLowerCase().includes(q));
        for (const folder of shown) {
          const row = action(list, '', () => pick(folder.path), 'mg-command gd-row gd-folder-row');
          row.setAttribute('role', 'option');
          row.setAttribute('aria-selected', String(folder.path === current));
          el(row, 'span', folder.path, 'gd-folder-path');
          const photos = folder.children.filter(x => formats.test(x.name || '')).length;
          el(row, 'span', photos ? tr('{0}枚', photos) : '', 'gd-row-value');
          el(row, 'span', folder.path === current ? '✓' : '', 'gd-folder-check');
        }
        if (!shown.length)
          el(
            list,
            'p',
            folders.length ? tr('一致するフォルダはありません。') : tr('保管庫にまだフォルダがありません。'),
            'gj-muted'
          );
      };
      filter.oninput = draw;
      draw();
      // 新しいフォルダ
      const create = el(b, 'div', '', 'gd-folder-create');
      create.hidden = true;
      const name = el(create, 'input');
      name.type = 'text';
      name.placeholder = tr('新しいフォルダの名前');
      quietName(name, tr('新しいフォルダの名前'));
      const submit = () => {
        const value = name.value.trim().replace(/^\/+|\/+$/g, '');
        if (!value) return name.focus();
        if (inboxExcluded(value))
          return notify(tr('部屋・ホスト・写真のフォルダは指定できません。'), {error: true});
        pick(value);
      };
      name.onkeydown = e => {
        if (e.key === 'Enter' && !e.isComposing) submit();
      };
      action(create, tr('作成'), submit, 'mod-cta');
      const left = el(f, 'div', '', 'gd-welcome-left');
      const toggle = action(
        left,
        tr('＋ 新しいフォルダを作成'),
        () => {
          create.hidden = false;
          toggle.hidden = true;
          name.focus();
        },
        'gj-sub'
      );
      action(f, tr('キャンセル'), () => m.close());
      setTimeout(() => filter.focus(), 0);
    });
    const close = m.onClose?.bind(m);
    m.onClose = () => {
      close?.();
      resolve(chosen);
    };
  });
}
