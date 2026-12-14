import {parseYaml, stringifyYaml} from 'obsidian';
import {K, dayPattern} from './constants.js';
import {L} from './core.js';
import {tr} from './i18n.js';

export const day = L.localDay;
// ノートのプロパティ（YAML）を読む。壊れていて読めなければ、どのノートかが分かる言葉の BrokenNote を投げる（v8.0.0）。
// 1つのノートが壊れていても、ほかの部屋の表示が止まらないように、呼ぶ側で受け止める
export class BrokenNote extends Error {
  constructor(name = '') {
    super(
      name
        ? tr('「{0}」のプロパティが読めません。ノートを開いて直してください。', name)
        : tr('ノートのプロパティが読めません。ノートを開いて直してください。')
    );
    this.name = 'BrokenNote';
  }
}
export function readProps(yaml, name = '') {
  try {
    return parseYaml(yaml) || {};
  } catch {
    throw new BrokenNote(name);
  }
}
// 中身が写真の形式（JPEG・PNG・WebP）かを、ファイルの先頭の数バイトで確かめる（v8.0.0）。
// 拡張子だけ画像で中身が違う・壊れたファイルを、記録する前に見分ける
export function imageKind(bytes) {
  const all = ArrayBuffer.isView(bytes)
    ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    : new Uint8Array(bytes);
  const b = all.subarray(0, 12);
  if (b.length < 12) return '';
  const ascii = (from, to) => String.fromCharCode(...b.slice(from, to));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b[0] === 0x89 && ascii(1, 4) === 'PNG') return 'png';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  return '';
}
export function txt(value) {
  return String(value ?? '').trim();
}
export function cleanName(name) {
  const value = txt(name).normalize('NFC');
  if (
    !value ||
    /[\\/:*?"<>|#^\[\]\x00-\x1f]/.test(value) ||
    /^[.]|[. ]$/.test(value) ||
    /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\.|$)/i.test(value) ||
    value.length > 100
  )
    throw Error(tr('部屋名に使用できない記号があるか、名前が長すぎます。'));
  return value;
}
// 表示名は入力どおりに保存する（「:」などの記号もそのまま）。OSのファイル名に使えない文字は、保存用のファイル名だけ全角に置き換える。
export function displayName(name, what = tr('名前')) {
  const value = txt(name)
    .normalize('NFC')
    .replace(/[\x00-\x1f\x7f]/g, '');
  if (!value) throw Error(tr('{0}を入力してください。', what));
  if (Array.from(value).length > 200) throw Error(tr('{0}が長すぎます（200文字まで）。', what));
  return value;
}
export const fileSafe = {
  '\\': '＼',
  '/': '／',
  ':': '：',
  '*': '＊',
  '?': '？',
  '"': '＂',
  '<': '＜',
  '>': '＞',
  '|': '｜',
  '#': '＃',
  '^': '＾',
  '[': '［',
  ']': '］'
};
export function safeFileName(name) {
  let v = txt(name)
    .normalize('NFC')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/[\\/:*?"<>|#^\[\]]/g, c => fileSafe[c]);
  v = v.replace(/^\.+/, m => '．'.repeat(m.length));
  if (/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\.|$)/i.test(v)) v += '＿';
  v = Array.from(v)
    .slice(0, 100)
    .join('')
    .replace(/[. ]+$/, '');
  return v || '無題';
}
export function freePath(vault, folder, base, ext) {
  let path = folder + '/' + base;
  for (let n = 2; vault.getAbstractFileByPath(path + ext); n++) path = folder + '/' + base + ' (' + n + ')';
  return path;
}
export function captureDate(name, mtime) {
  const m = name.match(/(?:^|[^0-9])(20\d{2})[-_.年]?(\d{2})[-_.月]?(\d{2})(?=\D|\d{4,}|$)/);
  if (m) {
    const d = [m[1], m[2], m[3]].join('-');
    if (day(new Date(d + 'T12:00:00')) === d) return d;
  }
  return day(mtime || Date.now());
}
export function wikilink(v) {
  return txt(v)
    .replace(/^!?\[\[|\]\]$/g, '')
    .split('|')[0];
}
export function readRoom(file, body) {
  const front = body.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const meta = front ? readProps(front[1], file?.basename) : {};
  const days = new Map();
  let group = null,
    active = false,
    lastRef = '';
  for (const line of body.split(/\r?\n/)) {
    if (/^## /.test(line)) {
      active = /^## (訪問履歴|来訪履歴)/.test(line);
      group = null;
    }
    if (!active) continue;
    if (/^### /.test(line)) {
      const date = line.slice(4).trim();
      if (!days.has(date)) days.set(date, {links: [], guests: [], memo: []});
      group = days.get(date);
      lastRef = '';
      continue;
    }
    if (!group) continue;
    // 会話ログ・動画（v8.1.0）：リンクの行と、その次の行の目印 %% gogh-file:<SHA-256>:log|video %%
    const mark = line.match(/gogh-file:([a-f0-9]{64}):(log|video)/);
    if (mark) {
      if (lastRef) {
        const [path, alias] = lastRef.split('|');
        (group.files ||= []).push({
          path: path.trim(),
          name: (alias || path.split('/').pop()).trim(),
          kind: mark[2],
          hash: mark[1]
        });
      }
      lastRef = '';
      continue;
    }
    const ref = line.match(/^\s*>?\s*\[\[([^\]]+)\]\]\s*$/);
    lastRef = ref ? ref[1] : '';
    for (const m of line.matchAll(/!\[\[([^\]]+)\]\]|!\[[^\]]*\]\(<?(.+?)>?\)(?=\s|$)/g)) {
      let path = m[1] || m[2];
      try {
        if (!m[1]) path = decodeURIComponent(path);
      } catch {}
      group.links.push(wikilink(path));
    }
    if (line.startsWith('来訪者：')) group.guests.push(line.slice(4).trim());
    const memo = line.match(/^\*\*感想\*\*\s*(.+)/);
    if (memo?.[1].trim()) group.memo.push(memo[1].trim());
  }
  const dated = [...days.keys()].filter(d => dayPattern.test(d)).sort();
  return {
    file,
    meta,
    days,
    dated,
    name: txt(meta[K.roomName]) || file.basename,
    own: meta[K.own] === true,
    count: [...days.values()].reduce((n, d) => n + d.links.length, 0),
    body
  };
}
export function foldHost(value) {
  // 検索用：全角・半角、カタカナ・ひらがな、大文字・小文字、空白の有無を区別しない
  return txt(value)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96))
    .replace(/\s+/g, '');
}
export const fs = require('fs/promises');
export const nodePath = require('path');
export const normalizeID = id => txt(id).normalize('NFKC').replace(/[\s-]/g, '').toUpperCase();
export function captureInfo(name, modified) {
  const date = captureDate(name, modified);
  const digits = date.replace(/-/g, '');
  const normalized = name.replace(/[-_.年月日時分秒 :]/g, '');
  const position = normalized.indexOf(digits);
  const clock = position < 0 ? '' : normalized.slice(position + 8).match(/^(\d{2})(\d{2})(\d{2})/);
  const time =
    clock && Number(clock[1]) < 24 && Number(clock[2]) < 60 && Number(clock[3]) < 60
      ? clock.slice(1).join(':')
      : '';
  return {name, date, time, estimated: position < 0, modified};
}
export function legacyInfo(path) {
  const name = path.split('/').pop();
  const timestamp = name.replace(/^[a-f0-9]{12,64}[-.]/i, '');
  if (/(?:^|[^0-9])20\d{2}[-_.]?\d{2}[-_.]?\d{2}/.test(timestamp))
    return {...captureInfo(timestamp, 0), name};
  return {name, date: '', time: '', estimated: true, modified: 0};
}
export function metaFor(room, path) {
  return room.meta[K.photoInfo]?.[path] || legacyInfo(path);
}
export function amend(text, change) {
  const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  const props = fm ? readProps(fm[1]) : {};
  change(props);
  return '---\n' + stringifyYaml(props).trimEnd() + '\n---\n' + (fm ? text.slice(fm[0].length) : text);
}
export function setMember(fm, key, path, on) {
  const set = new Set([].concat(fm[key] || []));
  if (on) set.add(path);
  else set.delete(path);
  fm[key] = [...set];
}
export function ordered(room, links) {
  return [...links].sort((a, b) => {
    const stamp = p => {
      const m = metaFor(room, p);
      return m.date + ' ' + (m.time || '99:99:99');
    };
    return stamp(a).localeCompare(stamp(b)) || a.localeCompare(b);
  });
}
export function findEmbed(line) {
  const m = line.match(/^\s*>?\s*!\[\[([^\]]+)\]\]\s*$|^\s*>?\s*!\[[^\]]*\]\(<?(.+?)>?\)\s*$/);
  if (!m) return '';
  if (m[1]) return wikilink(m[1]);
  try {
    return decodeURIComponent(m[2]);
  } catch {
    return m[2];
  }
}
export function detach(body, room, date, path) {
  let section = false,
    inDay = false,
    removed = false;
  const lines = body.split(/\r?\n/),
    out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^## /.test(line)) {
      section = /^## (訪問履歴|来訪履歴)/.test(line);
      inDay = false;
    }
    if (/^### /.test(line)) inDay = section && line.slice(4).trim() === date;
    if (!removed && inDay && findEmbed(line) === path) {
      removed = true;
      if (/gogh-photo:[a-f0-9]{64}:/.test(lines[i + 1] || '')) i++;
      continue;
    }
    out.push(line);
  }
  if (!removed) throw Error(tr('写真の行が変わりました。アルバムを開き直してください。'));
  let next = out.join('\n').replace(/^> \[!example\]- 訪問写真\s*$(?!\n> !)/gm, '');
  next = next.replace(/^### ([^\n]+)\n([\s\S]*?)(?=^#{1,3} |(?![\s\S]))/gm, (all, d, content) =>
    d.trim() === date && !content.replace(/\*\*感想\*\*|\s/g, '') ? '' : all
  );
  const rest = readRoom(room.file, next);
  return amend(next, fm => {
    if (![...rest.days.values()].some(g => g.links.includes(path))) {
      for (const k of [K.favorites, K.refPhotos, K.refExcluded]) if (fm[k]) setMember(fm, k, path, false);
      if (fm[K.photoInfo]) delete fm[K.photoInfo][path];
      if (wikilink(fm[K.cover]) === path) {
        const first = [...rest.days.values()].flatMap(g => g.links)[0];
        fm[K.cover] = first ? '[[' + first + ']]' : '';
      }
    }
    if (fm[K.visitNotes] && !rest.days.has(date)) delete fm[K.visitNotes][date];
    fm[K.lastVisit] = rest.dated.at(-1) || '';
  });
}
export function sampleRoom(r) {
  return (
    r.meta[K.sample] === true ||
    (r.meta[K.sample] !== false &&
      r.file.basename === '冬のアトリエ（見本）' &&
      wikilink(r.meta[K.host]) === 'そら（見本）' &&
      r.count === 0 &&
      r.body.includes('窓辺に青いランプが増えていた。') &&
      r.body.includes('白い机の向こうに雪景色が広がっていた。'))
  );
}
export function realDate(y, m, d) {
  const key = [y, String(m).padStart(2, '0'), String(d).padStart(2, '0')].join('-');
  return day(new Date(key + 'T12:00:00')) === key ? key : '';
}
export function dateEvidence(name) {
  const base = name.split('/').pop();
  const clean = base.replace(/^([a-f\d]{12,64})[-_]/i, (all, id) =>
    /^20\d{12}(?:\d{3})?$/.test(id) ? all : ''
  );
  if (/^[a-f\d]{32,64}\.[a-z]+$/i.test(clean)) return [];
  const matches = [
    ...clean.matchAll(
      /(?:^|[^\d])(20\d{2})(?:[-_.年](\d{1,2})[-_.月](\d{1,2})|(\d{2})(\d{2})(?:\d{6}(?:\d{3})?)?)(?=\D|$)/g
    )
  ];
  return [...new Set(matches.map(m => realDate(m[1], m[2] || m[4], m[3] || m[5])).filter(Boolean))];
}
export function datePlan(r) {
  const changes = [],
    pending = [],
    lines = r.body.split(/\r?\n/),
    buckets = new Map();
  let section = '',
    group = '',
    limit = '';
  for (let i = 0; i < lines.length; i++) {
    if (/^#{1,2} /.test(lines[i])) {
      section = /^## (訪問履歴|来訪履歴)\s*$/.test(lines[i]) ? lines[i] : '';
      limit = '';
    }
    if (/^### /.test(lines[i])) {
      group = lines[i].slice(4).trim();
      const m = group.match(/^[〜～~]\s*(20\d{2})[\/年.-](\d{1,2})[\/月.-](\d{1,2})日?$/);
      limit = m ? realDate(...m.slice(1)) : '';
    }
    if (!section || !limit) continue;
    const path = findEmbed(lines[i]);
    if (!path) {
      for (const match of lines[i].matchAll(/!\[\[([^\]]+)\]\]|!\[[^\]]*\]\(([^)]+)\)/g))
        pending.push({name: match[1] || match[2], group});
      continue;
    }
    const name = r.meta[K.photoInfo]?.[path]?.name || path.split('/').pop(),
      dates = dateEvidence(name);
    if (dates.length !== 1 || dates[0] > limit) {
      pending.push({name, group});
      continue;
    }
    const date = dates[0],
      key = section + '\n' + date;
    const block = [lines[i]];
    lines[i] = null;
    if (/^\s*>?\s*%% gogh-photo:/.test(lines[i + 1] || '')) {
      block.push(lines[++i]);
      lines[i] = null;
    }
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(block.join('\n'));
    changes.push({name, date, group});
  }
  if (!changes.length) return {changes, pending, after: r.body};
  let after = lines.filter(s => s !== null).join('\n');
  for (const [key, entries] of buckets) {
    const [sec, d] = key.split('\n');
    const parts = after.split(/(?=^#{1,2} )/m);
    const idx = parts.findIndex(s => s.split('\n')[0].trim() === sec);
    if (idx < 0) throw Error(tr('訪問履歴を確認できません。'));
    const mark = '### ' + d;
    const block = '\n' + entries.join('\n\n') + '\n\n';
    const heading = new RegExp('^' + mark + '[ \\t]*$', 'm');
    parts[idx] = heading.test(parts[idx])
      ? parts[idx].replace(heading, s => s + '\n' + block)
      : parts[idx].replace(sec, () => sec + '\n\n' + mark + '\n' + block);
    after = parts.join('');
  }
  after = after.replace(/^### [〜～~][^\n]+\n(?:(?!^#{1,3} )[\s\S])*/gm, s =>
    !changes.some(row => '### ' + row.group === s.split('\n')[0].trim()) ||
    r.meta[K.visitNotes]?.[s.split('\n')[0].slice(4).trim()] ||
    s.slice(s.indexOf('\n')).replace(/^>\s*\[!example\]- 訪問写真|^>\s*$|\*\*感想\*\*|\s/gm, '')
      ? s
      : ''
  );
  const latest = readRoom(r.file, after).dated.at(-1);
  after = amend(after, fm => {
    fm[K.lastVisit] = latest;
  });
  return {changes, pending, after};
}
export function personal(p) {
  return (
    p.cfg.myGogh ||
    (p.cfg.myGogh = {name: '', start: '', icon: '', homeRoom: '', avatars: [], changes: [], celebrated: 0})
  );
}
export function personalUses(p, path) {
  const me = p.cfg.myGogh;
  return (
    !!me &&
    (me.icon === path ||
      me.avatars.some(a => a.icon === path || a.photos.includes(path)) ||
      me.changes.some(c => c.photo === path))
  );
}
export function favoriteDates(fm, paths, on) {
  const dates = {...fm[K.favoriteDates]};
  let time = Date.now();
  for (const path of paths) {
    if (on) {
      if (![].concat(fm[K.favorites] || []).includes(path)) dates[path] = time++;
    } else delete dates[path];
  }
  fm[K.favoriteDates] = dates;
}
