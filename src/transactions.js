import {DIR, K, TYPE, dayPattern} from './constants.js';
import {L} from './core.js';
import {
  amend,
  detach,
  favoriteDates,
  fs,
  metaFor,
  nodePath,
  personalUses,
  readRoom,
  setMember
} from './data.js';
import {tr} from './i18n.js';
import {notify, toast} from './ui.js';

// お気に入りの登録・解除（解除後に「元に戻す」で登録日時も含めて戻せる）
export async function setFavorite(p, room, path, on, stamp) {
  await p.app.fileManager.processFrontMatter(room.file, fm => {
    if (on) {
      setMember(fm, K.favorites, path, true);
      fm[K.favoriteDates] = {...fm[K.favoriteDates], [path]: stamp || Date.now()};
    } else {
      favoriteDates(fm, [path], false);
      setMember(fm, K.favorites, path, false);
    }
  });
  p.index.delete(room.file.path);
  if (!on && p.cfg.homeFavorite === JSON.stringify([room.file.path, path])) {
    p.cfg.homeFavorite = '';
    await p.persist();
  }
}
export async function applyNotes(p, transaction, back = false) {
  const vault = p.app.vault,
    notes = back ? [...transaction.notes].reverse() : transaction.notes;
  for (const n of notes) {
    const file = vault.getAbstractFileByPath(n.path);
    if (!file || ![n.before, n.after].includes(await vault.read(file)))
      throw Error(tr('対象ノートが編集されています。内容を確認してください。'));
  }
  for (const n of notes) {
    await vault.process(vault.getAbstractFileByPath(n.path), body => {
      if (body !== n.before && body !== n.after) throw Error(tr('処理中にノートが更新されました。'));
      return back ? n.before : n.after;
    });
    p.index.delete(n.path);
  }
}
export async function commitBatch(p, tx) {
  if (p.cfg.batch?.pending) throw Error(tr('前の処理を「設定 → 移行」から取り消してください。'));
  p.cfg.batch = {...tx, pending: true};
  await p.persist();
  try {
    await applyNotes(p, tx);
    p.cfg.batch.pending = false;
    await p.persist();
  } catch (e) {
    throw Error(
      tr(
        '処理を完了できませんでした。「設定 → 移行」の「直前の整理を元に戻す」で復元できます。 {0}',
        e.message
      )
    );
  }
}
export async function clearUnusedCopies(p, candidates) {
  const vault = p.app.vault;
  const entries = new Map(candidates.filter(c => !personalUses(p, c.path)).map(c => [c.path, c]));
  if (!entries.size) return;
  const byName = new Map();
  for (const path of entries.keys()) {
    const name = path.split('/').pop();
    for (const key of [name, name.replace(/\.[^.]+$/, '')]) {
      if (!byName.has(key)) byName.set(key, []);
      byName.get(key).push(path);
    }
  }
  for (const note of vault.getMarkdownFiles()) {
    const source = await vault.cachedRead(note);
    // Keep exact vault paths wherever they occur, including frontmatter and HTML.
    for (const path of entries.keys())
      if (source.includes(path) || source.includes(encodeURI(path))) entries.delete(path);
    for (const match of source.matchAll(/!?\[\[([^\]|#]+)|!?\[[^\]]*\]\(<?([^)>]+)>?\)/g)) {
      let link = (match[1] || match[2]).trim();
      try {
        link = decodeURIComponent(link);
      } catch {}
      const resolved = p.resolve(link, note.path);
      if (resolved) entries.delete(resolved.path);
      if (!link.includes('/')) for (const path of byName.get(link) || []) entries.delete(path);
    }
    if (!entries.size) return;
  }
  for (const [path, c] of entries) {
    const file = vault.getAbstractFileByPath(path);
    if (file && L.hashOf(await vault.readBinary(file)) === c.hash) await p.app.fileManager.trashFile(file);
  }
}
export async function undoBatch(p) {
  if (p.batchBusy || p.recording) throw Error(tr('処理中です。'));
  const tx = p.cfg.batch;
  if (!tx) return;
  p.batchBusy = true;
  try {
    const vault = p.app.vault;
    for (const copy of tx.copies || []) {
      const original = vault.getAbstractFileByPath(copy.from);
      if (original) {
        if (L.hashOf(await vault.readBinary(original)) !== copy.hash)
          throw Error(tr('元の保存先に別の画像があるため復元を中止しました。'));
        continue;
      }
      const source = vault.getAbstractFileByPath(copy.to);
      if (!source) throw Error(tr('復元元の画像が見つかりません。'));
      const bytes = await vault.readBinary(source);
      if (L.hashOf(bytes) !== copy.hash) throw Error(tr('復元元の画像が変更されています。'));
      await p.folder(copy.from.split('/').slice(0, -1).join('/'));
      await vault.createBinary(copy.from, bytes);
    }
    for (const item of tx.restore || []) {
      if (vault.getAbstractFileByPath(item.path)) continue;
      if (!/^[a-f0-9]{64}$/.test(item.hash)) throw Error(tr('復元用画像の名前が無効です。'));
      const bytes = await fs.readFile(nodePath.join(p.cacheDir(), item.hash));
      if (L.hashOf(bytes) !== item.hash) throw Error(tr('復元用画像を確認できません。'));
      await p.folder(item.path.split('/').slice(0, -1).join('/'));
      await vault.createBinary(item.path, bytes);
    }
    await applyNotes(p, tx, true);
    await clearUnusedCopies(
      p,
      (tx.copies || []).filter(c => c.created).map(c => ({path: c.to, hash: c.hash}))
    );
    delete p.cfg.batch;
    await p.persist();
    await p.refresh();
    toast(tr('元に戻しました'));
  } finally {
    p.batchBusy = false;
  }
}
export function batchNotice(p, label) {
  toast(label, [[tr('元に戻す'), () => undoBatch(p)]]);
}
export async function moveSet(p, room, target, items) {
  if (p.batchBusy || p.recording || p.moving) throw Error(tr('ほかの処理を完了してください。'));
  p.batchBusy = true;
  const v = p.app.vault;
  try {
    if (p.cfg.batch?.pending) throw Error(tr('直前の整理を取り消してください。'));
    let source = await v.read(room.file),
      dest = await v.read(target.file);
    const before = source,
      prior = dest;
    if (source !== room.body || dest !== target.body)
      throw Error(tr('部屋が更新されています。開き直してください。'));
    const folder = DIR.photos + '/' + target.file.basename,
      copies = [],
      seen = new Set(),
      used = new Set();
    for (const group of target.days.values())
      for (const path of group.links) {
        const f = p.resolve(path, target.file.path);
        if (f) used.add(f.path);
      }
    for (const {path, date} of items) {
      const f = p.resolve(path, room.file.path);
      if (!f) throw Error(tr('元画像が見つかりません。'));
      if (!dayPattern.test(date))
        throw Error(tr('期間見出しの写真は先に「過去の写真の日付を整理」で日付を確認してください。'));
      const bytes = await v.readBinary(f),
        hash = L.hashOf(bytes),
        to = folder + '/' + hash + '.' + f.extension;
      if (seen.has(hash) || used.has(f.path) || used.has(to) || dest.includes('gogh-photo:' + hash + ':'))
        throw Error(tr('同じ写真が含まれています。選択を見直してください。'));
      seen.add(hash);
      const info = metaFor(room, path),
        skip = [].concat(room.meta[K.refExcluded] || []).includes(path),
        ref =
          !skip &&
          ([].concat(room.meta[K.refPhotos] || []).includes(path) ||
            room.body.includes('gogh-photo:' + hash + ':ref'));
      const keepMemo = room.meta[K.visitNotes]?.[date];
      source = detach(source, room, date, path);
      if (keepMemo && !readRoom(room.file, source).days.has(date)) {
        source = source.replace(/^## (訪問履歴|来訪履歴)\s*$/m, h => h + '\n\n### ' + date + '\n');
        source = amend(source, fm => {
          fm[K.visitNotes] = {...fm[K.visitNotes], [date]: keepMemo};
          fm[K.lastVisit] = readRoom(room.file, source).dated.at(-1);
        });
      }
      dest = L.roomText(dest, date, [
        {hash, embed: '![[' + to + ']]', cover: '[[' + to + ']]', reference: ref}
      ]);
      dest = amend(dest, fm => {
        fm[K.photoInfo] = {...fm[K.photoInfo], [to]: info};
        if ([].concat(room.meta[K.favorites] || []).includes(path)) setMember(fm, K.favorites, to, true);
        if (skip) setMember(fm, K.refExcluded, to, true);
      });
      const existing = v.getAbstractFileByPath(to);
      if (existing && L.hashOf(await v.readBinary(existing)) !== hash)
        throw Error(tr('保存先に異なる画像があります。'));
      copies.push({from: f.path, to, hash, created: !existing});
    }
    await p.folder(folder);
    const made = [];
    try {
      for (const c of copies)
        if (c.created) {
          const bytes = await v.readBinary(v.getAbstractFileByPath(c.from));
          if (L.hashOf(bytes) !== c.hash) throw Error(tr('元画像が更新されました。'));
          await v.createBinary(c.to, bytes);
          made.push(c);
        }
      await commitBatch(p, {
        notes: [
          {path: target.file.path, before: prior, after: dest},
          {path: room.file.path, before, after: source}
        ],
        copies
      });
    } catch (e) {
      if (!p.cfg.batch?.pending)
        for (const c of made) {
          const f = v.getAbstractFileByPath(c.to);
          if (f && !(await p.isUsed(c.to))) await p.app.fileManager.trashFile(f);
        }
      throw e;
    }
    await clearUnusedCopies(
      p,
      copies.filter(c => c.from.startsWith(DIR.photos + '/')).map(c => ({path: c.from, hash: c.hash}))
    );
    await p.refresh();
    batchNotice(p, tr('{0}枚を「{1}」へ移しました。', items.length, target.name));
  } finally {
    p.batchBusy = false;
  }
}
export async function storePortrait(p, bytes, dir) {
  const path = dir + '/' + L.hashOf(bytes) + '.png';
  await p.folder(dir);
  if (!p.app.vault.getAbstractFileByPath(path)) await p.app.vault.createBinary(path, bytes);
  return path;
}
export async function storeOutfit(p, room, file) {
  const bytes = await file.arrayBuffer(),
    sig = new Uint8Array(bytes);
  const ext =
    sig[0] === 137
      ? 'png'
      : sig[0] === 255
        ? 'jpg'
        : String.fromCharCode(...sig.slice(8, 12)) === 'WEBP'
          ? 'webp'
          : '';
  if (!ext) throw Error(tr('PNG・JPEG・WebPの画像を選んでください。'));
  const folder = DIR.photos + '/' + room.file.basename + '/' + DIR.avatarSub + '/コーデ',
    path = folder + '/' + L.hashOf(bytes) + '.' + ext;
  await p.folder(folder);
  if (!p.app.vault.getAbstractFileByPath(path)) await p.app.vault.createBinary(path, bytes);
  return path;
}
export async function pinFavorite(p, key) {
  const pinned = p.cfg.homeFavorite === key ? '' : key;
  p.cfg.homeFavorite = pinned;
  await p.persist();
  for (const leaf of p.app.workspace.getLeavesOfType(TYPE))
    leaf.view.contentEl.querySelector('.gd-wall')?.dispatchEvent(new Event('gd-pin'));
  notify(pinned ? tr('ホームに飾りました。') : tr('最近のお気に入りをホームに飾ります。'), {
    kind: pinned ? 'success' : 'info'
  });
}
