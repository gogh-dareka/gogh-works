// メンテナンス：データの健全性チェック、診断情報のコピー
import {DIR, formats, inboxDir} from './constants.js';
import {detach, fs, nodePath, personalUses} from './data.js';
import {lang, tr} from './i18n.js';
import {thumbs} from './thumbs.js';
import {commitBatch, undoBatch} from './transactions.js';
import {action, el, miniDialog, notify, reloadDialog, toast} from './ui.js';

// ───────── データの健全性チェック ─────────
// 画像が見つからない写真の記録、どこからも使われていない画像、同じ写真の重複を数える。ノートは変更しない。
export async function scanHealth(p) {
  const vault = p.app.vault,
    rooms = await p.rooms();
  const missing = [],
    used = new Set(),
    byHash = new Map(),
    repeated = [];
  for (const r of rooms) {
    for (const [date, g] of r.days)
      for (const path of g.links) {
        const f = p.resolve(path, r.file.path);
        if (f) used.add(f.path);
        else missing.push({room: r, date, path});
      }
    const seen = new Map();
    for (const m of r.body.matchAll(/gogh-photo:([a-f0-9]{64}):/g)) seen.set(m[1], (seen.get(m[1]) || 0) + 1);
    for (const [hash, n] of seen) {
      if (n > 1) repeated.push({room: r, hash, count: n});
      if (!byHash.has(hash)) byHash.set(hash, new Set());
      byHash.get(hash).add(r);
    }
  }
  const shared = [...byHash]
    .filter(([, set]) => set.size > 1)
    .map(([hash, set]) => ({hash, rooms: [...set]}));
  // 使われていない画像：写真フォルダの画像のうち、どのノートの本文・プロパティにも、設定にも名前が出てこないもの
  const texts = [];
  for (const f of vault.getMarkdownFiles()) texts.push(await vault.cachedRead(f));
  texts.push(JSON.stringify(p.cfg));
  const corpus = texts.join('\n');
  const unused = vault
    .getFiles()
    .filter(
      f =>
        f.path.startsWith(DIR.photos + '/') &&
        formats.test(f.name) &&
        !used.has(f.path) &&
        !personalUses(p, f.path) &&
        ![f.path, f.name, f.basename, encodeURI(f.name), encodeURI(f.path)].some(s => corpus.includes(s))
    );
  // プロパティが読めず、表示から外しているノート（rooms() が見つけたもの）
  const broken = [...(p.broken?.keys() || [])];
  return {rooms: rooms.length, missing, unused, shared, repeated, broken};
}

export function healthDialog(p) {
  return miniDialog(p, tr('データの健全性チェック'), (b, f, m) => {
    m.modalEl.classList.add('gd-health');
    const status = el(b, 'p', tr('確認中…'), 'gj-muted');
    const list = el(b, 'div', '', 'gd-health-list');
    action(f, tr('閉じる'), () => m.close());
    const name = path => path.split('/').pop();
    const row = (title, count, detail, actions = []) => {
      const box = el(list, 'section', '', 'gd-health-row' + (count ? ' gd-health-issue' : ''));
      const head = el(box, 'div', '', 'gd-health-head');
      el(head, 'span', '', 'gd-health-dot');
      el(head, 'strong', title);
      el(head, 'span', count ? tr('{0}件', count) : tr('問題なし'), 'gd-health-count');
      for (const [label, fn, cls] of actions) action(head, label, fn, 'gj-sub' + (cls ? ' ' + cls : ''));
      if (count && detail.length) {
        const more = el(box, 'details');
        el(more, 'summary', tr('内訳を見る'));
        const ul = el(more, 'ul');
        for (const line of detail.slice(0, 100)) el(ul, 'li', line);
        if (detail.length > 100) el(ul, 'li', tr('ほか{0}件', detail.length - 100), 'gj-muted');
      }
      return box;
    };
    const run = async () => {
      list.replaceChildren();
      status.textContent = tr('確認中…');
      status.hidden = false;
      const h = await scanHealth(p);
      if (!m.modalEl.isConnected) return;
      status.hidden = true;
      row(
        tr('プロパティが読めないノート'),
        h.broken.length,
        h.broken,
        h.broken.length
          ? [
              [
                tr('ノートを開く'),
                () => {
                  const file = p.app.vault.getAbstractFileByPath(h.broken[0]);
                  if (file) p.app.workspace.getLeaf('tab').openFile(file);
                  m.close();
                }
              ]
            ]
          : []
      );
      row(
        tr('画像が見つからない写真'),
        h.missing.length,
        h.missing.map(x => x.room.name + ' · ' + x.date + ' · ' + name(x.path)),
        h.missing.length ? [[tr('記録から外す'), () => dropMissing(p, h.missing).then(run)]] : []
      );
      row(
        tr('どこからも使われていない画像'),
        h.unused.length,
        h.unused.map(f => f.path),
        h.unused.length ? [[tr('ゴミ箱へ移す'), () => trashUnused(p, h.unused, run), 'gj61-danger']] : []
      );
      row(
        tr('複数の部屋にある同じ写真'),
        h.shared.length,
        h.shared.map(x => x.rooms.map(r => r.name).join(' ・ '))
      );
      row(
        tr('同じ部屋に重複して記録された写真'),
        h.repeated.length,
        h.repeated.map(x => x.room.name + ' · ' + x.hash.slice(0, 12) + '… ×' + x.count)
      );
      const cache = row(
        tr('サムネイル'),
        0,
        [],
        [
          [
            tr('作り直す'),
            async () => {
              await thumbs.clear();
              await p.refresh?.();
              toast(tr('サムネイルを消去しました。次に表示するときに作り直します。'));
            }
          ]
        ]
      );
      cache.querySelector('.gd-health-count').textContent = tr('表示用の縮小画像');
    };
    run().catch(e => {
      status.textContent = e.message;
    });
  });
}
// 画像のない写真の行を部屋ノートから外す（「設定 → 移行 → 直前の整理を元に戻す」で戻せる）
async function dropMissing(p, items) {
  if (p.batchBusy || p.recording) throw Error(tr('処理中です。'));
  const vault = p.app.vault,
    notes = [],
    byRoom = new Map();
  for (const x of items) {
    if (!byRoom.has(x.room)) byRoom.set(x.room, []);
    byRoom.get(x.room).push(x);
  }
  for (const [r, list] of byRoom) {
    const before = await vault.read(r.file);
    let after = before;
    for (const x of list) after = detach(after, r, x.date, x.path);
    notes.push({path: r.file.path, before, after});
  }
  p.batchBusy = true;
  try {
    await commitBatch(p, {notes, copies: []});
  } finally {
    p.batchBusy = false;
  }
  await p.refresh?.();
  toast(tr('{0}件を記録から外しました', items.length), [[tr('元に戻す'), () => undoBatch(p)]]);
}
function trashUnused(p, files, done) {
  miniDialog(p, tr('{0}枚の画像をゴミ箱へ移す', files.length), (b, f, m) => {
    el(
      b,
      'p',
      tr(
        'どのノートにも使われていない画像を、Obsidian の設定に従ってゴミ箱へ移します。必要になったらゴミ箱から戻せます。'
      )
    );
    action(f, tr('キャンセル'), () => m.close());
    const go = action(
      f,
      tr('ゴミ箱へ移す'),
      async () => {
        go.disabled = true;
        try {
          for (const file of files) await p.app.fileManager.trashFile(file);
          m.close();
          toast(tr('{0}枚をゴミ箱へ移しました', files.length));
          await done();
        } finally {
          go.disabled = false;
        }
      },
      'mod-cta gj61-danger'
    );
  });
}

// ───────── 診断情報 ─────────
// 不具合の報告に貼る情報。部屋名・ホスト名・ファイルの場所・SNSのURLなどの個人的な内容は含めない。
export async function diagnostics(p) {
  const {apiVersion} = require('obsidian');
  const rooms = await p.rooms();
  const c = p.cfg;
  const photos = rooms.reduce((n, r) => n + [...r.days.values()].reduce((m, g) => m + g.links.length, 0), 0);
  const waiting = p.app.vault
    .getFiles()
    .filter(f => f.parent?.path === inboxDir() && formats.test(f.name)).length;
  const h = await scanHealth(p).catch(() => null);
  const lines = [
    'gogh days v' + p.manifest.version + ' (' + p.manifest.id + ')',
    'Obsidian API ' +
      apiVersion +
      ' · ' +
      process.platform +
      ' · UI ' +
      lang() +
      ' (setting: ' +
      (c.language || 'auto') +
      ')',
    'rooms ' +
      rooms.length +
      ' (own ' +
      rooms.filter(r => r.own).length +
      ') · days ' +
      rooms.reduce((n, r) => n + r.dated.length, 0) +
      ' · photos ' +
      photos,
    'waiting ' +
      waiting +
      ' · incoming folder ' +
      (inboxDir() === DIR.inbox ? 'default' : 'custom') +
      ' · popup ' +
      (c.popup ? 'on' : 'off') +
      ' · size warning ' +
      (c.mb || 0) +
      ' MB',
    'draft ' +
      (c.draft?.rows?.length || 0) +
      ' · parked ' +
      (c.parked?.length || 0) +
      ' · undo ' +
      (c.undo ? 'yes' : 'no') +
      ' · batch ' +
      (c.batch ? (c.batch.pending ? 'pending' : 'yes') : 'no'),
    'palette ' +
      (Object.values(c.colors || {}).some(Boolean) ? 'custom' : c.palette || 'theme') +
      ' · emoji ' +
      (c.emojiStyle || 'native') +
      ' · onboarded ' +
      (c.onboarded ? 'yes' : 'no'),
    h
      ? 'health: missing ' +
        h.missing.length +
        ' · unused ' +
        h.unused.length +
        ' · shared ' +
        h.shared.length +
        ' · repeated ' +
        h.repeated.length +
        ' · broken notes ' +
        h.broken.length
      : 'health: (failed)'
  ];
  return lines.join('\n');
}
export async function copyDiagnostics(p) {
  const text = await diagnostics(p);
  await navigator.clipboard.writeText(text);
  toast(tr('診断情報をコピーしました。不具合の報告に貼り付けてください。'));
}
