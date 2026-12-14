// 会話ログ・動画（v8.1.0）：写真のほかに、部屋の訪問日に結びつけて残せるファイル。
// - 会話ログ：gogh のチャットログの書き出し（.csv）。表計算ソフトの .tsv や、貼り付けた .txt も読む
// - 動画：gogh の画面を録画したもの（.mp4・.mov・.webm・.m4v）
// 保存先は 写真/<部屋ノートの名前>/会話ログ/<SHA-256>.<拡張子>・…/動画/…（写真と同じく中身のハッシュの名前）。
// 部屋ノートの本文では、日付の見出しの下にリンク（埋め込みではない）と目印を置く。
//   > [!quote]- 会話ログ
//   > [[写真/夜の喫茶室/会話ログ/<SHA-256>.csv|chat_20261212.csv]]
//   > %% gogh-file:<SHA-256>:log %%
// 埋め込み（![[…]]）にしないのは、これまでの版や写真の処理が「埋め込み＝写真」として数えるため。
import {DIR, K, NOTE} from './constants.js';
import {amend, captureInfo, readRoom, wikilink} from './data.js';
import {tr} from './i18n.js';

export const logFormats = /\.(csv|tsv|txt)$/i;
export const videoFormats = /\.(mp4|mov|webm|m4v)$/i;
export const fileFormats = /\.(csv|tsv|txt|mp4|mov|webm|m4v)$/i;
export const fileAccept = '.csv,.tsv,.txt,.mp4,.mov,.webm,.m4v';
export function fileKind(name) {
  return logFormats.test(name || '') ? 'log' : videoFormats.test(name || '') ? 'video' : '';
}
export function kindFolder(room, kind) {
  return DIR.photos + '/' + room.file.basename + '/' + (kind === 'log' ? DIR.logSub : DIR.videoSub);
}
// 「3枚・会話ログ1件・動画1本」のような数の言い方
export function amountLabel(photos, logs = 0, videos = 0) {
  return [
    photos ? tr('{0}枚', photos) : '',
    logs ? tr('会話ログ{0}件', logs) : '',
    videos ? tr('動画{0}本', videos) : ''
  ]
    .filter(Boolean)
    .join(tr('・'));
}

// ───────── 文字の読み取り ─────────
// UTF-8（BOM あり・なし）、UTF-16（BOM あり）、どれでもなければ Shift_JIS（日本語版 Excel で保存した CSV）
export function decodeText(bytes) {
  const u = ArrayBuffer.isView(bytes)
    ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    : new Uint8Array(bytes);
  if (u[0] === 0xff && u[1] === 0xfe) return new TextDecoder('utf-16le').decode(u.subarray(2));
  if (u[0] === 0xfe && u[1] === 0xff) return new TextDecoder('utf-16be').decode(u.subarray(2));
  const body = u[0] === 0xef && u[1] === 0xbb && u[2] === 0xbf ? u.subarray(3) : u;
  try {
    return new TextDecoder('utf-8', {fatal: true}).decode(body);
  } catch {
    try {
      return new TextDecoder('shift_jis').decode(body);
    } catch {
      return new TextDecoder('utf-8').decode(body);
    }
  }
}
// CSV（RFC 4180）を行の配列にする。区切りは , タブ ; のうち、最初の数行でいちばん安定して多いもの
export function splitTable(text, hint = '') {
  text = text.replace(/^﻿/, '');
  const delimiter =
    hint ||
    [',', '\t', ';']
      .map(d => {
        const counts = text
          .split(/\r?\n/)
          .slice(0, 8)
          .filter(Boolean)
          .map(l => l.split(d).length - 1);
        const min = counts.length ? Math.min(...counts) : 0;
        return [d, min];
      })
      .sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [],
    cell = '',
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === delimiter) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}

// ───────── 日時の読み取り ─────────
const pad = n => String(n).padStart(2, '0');
function local(d) {
  return {
    date: d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()),
    time: pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds())
  };
}
// 「2026-12-12T12:03:00Z」「2026/12/12 21:03:05」「12/12/2026 9:03:05 PM」「21:03」「1765540980（UNIX 時刻）」など。
// 時差の付いた時刻はパソコンの時刻に直す。読めなければ null
export function parseStamp(value) {
  const s = String(value ?? '')
    .trim()
    .replace(/[　\s]+/g, ' ');
  if (!s) return null;
  let m;
  if ((m = s.match(/^(\d{10}|\d{13})(?:\.\d+)?$/))) {
    const ms = Number(m[1]) * (m[1].length === 10 ? 1000 : 1);
    const d = new Date(ms);
    return d.getFullYear() >= 2000 && d.getFullYear() < 2100 ? local(d) : null;
  }
  const clock = (h, min, sec, ampm) => {
    h = Number(h);
    if (ampm) {
      const pm = /^(pm|午後)$/i.test(ampm);
      if (h === 12) h = pm ? 12 : 0;
      else if (pm) h += 12;
    }
    if (h > 23 || Number(min) > 59 || Number(sec || 0) > 59) return '';
    return pad(h) + ':' + pad(min) + ':' + pad(sec || 0);
  };
  const real = (y, mo, d) => {
    const key = y + '-' + pad(mo) + '-' + pad(d);
    const t = new Date(key + 'T12:00:00');
    return !isNaN(t) && local(t).date === key ? key : '';
  };
  // 年-月-日（時刻・時差は任意）
  m = s.match(
    /^(\d{4})[-\/.年](\d{1,2})[-\/.月](\d{1,2})日?(?:\s*\([^)]*\))?(?:[ T]*(午前|午後)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?(?:[.,]\d+)?\s*(AM|PM)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/i
  );
  if (m) {
    const date = real(m[1], m[2], m[3]);
    if (!date) return null;
    if (m[9]) {
      const d = new Date(
        date +
          'T' +
          pad(m[5]) +
          ':' +
          m[6] +
          ':' +
          pad(m[7] || 0) +
          (m[9].toUpperCase() === 'Z' ? 'Z' : m[9].replace(/^([+-]\d{2})(\d{2})$/, '$1:$2'))
      );
      return isNaN(d) ? null : local(d);
    }
    const time = m[5] ? clock(m[5], m[6], m[7], m[4] || m[8]) : '';
    return m[5] && !time ? null : {date, time};
  }
  // 月/日/年 時刻（英語版 Windows の書き方）
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i);
  if (m) {
    const date = real(m[3], m[1], m[2]);
    const time = m[4] ? clock(m[4], m[5], m[6], m[7]) : '';
    return date && (!m[4] || time) ? {date, time} : null;
  }
  // 年のない「12/12 21:03」「12月12日 21:03」：日付は分からないので時刻だけ
  m = s.match(
    /^\d{1,2}[\/月]\d{1,2}日?(?:\s*\([^)]*\))?\s+(午前|午後)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i
  );
  if (m) {
    const time = clock(m[2], m[3], m[4], m[1] || m[5]);
    return time ? {date: '', time} : null;
  }
  // 時刻だけ（小数の秒も）
  m = s.match(/^(午前|午後)?\s*(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?\s*(AM|PM)?$/i);
  if (m) {
    const time = clock(m[2], m[3], m[4], m[1] || m[5]);
    return time ? {date: '', time} : null;
  }
  return null;
}

// ───────── 会話ログの読み取り ─────────
// 見出しの名前。gogh の書き出しは「送信者・送信時刻・メッセージ」。
// 「送信時刻」「投稿日時」のように前に言葉が付いても読めるよう、日本語は語尾で見る（v8.1.0）
const ROLE = {
  time: /^(time|date|datetime|timestamp|created|created_?at|sent|sent_?at|posted|.{0,6}(日時|日付|時刻|時間)|タイムスタンプ)$/i,
  name: /^(name|user|user_?name|username|display_?name|nickname|sender|author|from|speaker|player|名前|ユーザー|ユーザー名|ユーザ名|.{0,4}者|表示名|ニックネーム|プレイヤー)$/i,
  text: /^(message|messages|text|content|body|chat|comment|msg|メッセージ|本文|内容|発言|発言内容|コメント|チャット|テキスト)$/i
};
const normalizeHead = h =>
  String(h || '')
    .normalize('NFKC')
    .trim()
    .replace(/[\s_-]+/g, '_')
    .replace(/^_|_$/g, '');
// 見出しの行から、時刻・名前・本文の列を探す
function headerRoles(head) {
  const roles = {times: []};
  head.forEach((h, i) => {
    const key = normalizeHead(h);
    for (const [role, re] of Object.entries(ROLE)) {
      if (!(re.test(key) || re.test(key.replace(/_/g, '')))) continue;
      // 日付と時刻が別の列のこともあるので、日時らしい列はすべて集める
      if (role === 'time') roles.times.push(i);
      if (roles[role] === undefined) roles[role] = i;
    }
  });
  return roles;
}
// 見出しがないとき：中身から推し量る（日時として読める列・長い文の列・短い名前の列）
function guessRoles(rows) {
  const width = Math.max(...rows.map(r => r.length));
  const sample = rows.slice(0, 200);
  const stats = [];
  for (let i = 0; i < width; i++) {
    const cells = sample.map(r => (r[i] ?? '').trim()).filter(Boolean);
    const stamps = cells.filter(c => parseStamp(c)).length;
    const avg = cells.reduce((n, c) => n + [...c].length, 0) / (cells.length || 1);
    stats.push({i, filled: cells.length, stamp: cells.length ? stamps / cells.length : 0, avg});
  }
  const roles = {};
  const times = stats.filter(s => s.stamp >= 0.7).sort((a, b) => b.stamp - a.stamp);
  if (times.length) roles.time = times[0].i;
  roles.times = times.map(s => s.i);
  const rest = stats.filter(s => !roles.times.includes(s.i) && s.filled);
  const text = [...rest].sort((a, b) => b.avg - a.avg)[0];
  if (text) roles.text = text.i;
  const name = rest.filter(s => s.i !== roles.text && s.avg <= 40).sort((a, b) => a.avg - b.avg)[0];
  if (name) roles.name = name.i;
  return roles;
}
// 1行の文「[21:03] ゆき: こんばんは」「2026/12/12 21:03 ゆき：こんばんは」「ゆき: こんばんは」
const LINE =
  /^\s*(?:\[\s*([^\]]{4,40}?)\s*\]|(\d{4}[-\/.]\d{1,2}[-\/.]\d{1,2}[ T]\d{1,2}:\d{2}(?::\d{2})?|\d{1,2}:\d{2}(?::\d{2})?))?\s*(?:<([^>]{1,40})>|([^:：\[\]<>]{1,40}?))\s*[:：]\s?(.*)$/;
function fromLines(text) {
  const messages = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const m = line.match(LINE);
    const stamp = m && (m[1] || m[2]) ? parseStamp(m[1] || m[2]) : null;
    // 時刻のない「名前: 本文」は、名前が短いときだけ発言とみなす（本文の中の「：」と区別する）
    if (m && (stamp || (m[3] || m[4]).length <= 20) && !/^https?$/i.test(m[3] || m[4]))
      messages.push({
        date: stamp?.date || '',
        time: stamp?.time || '',
        name: (m[3] || m[4]).trim(),
        text: m[5]
      });
    else if (messages.length && !stamp) messages.at(-1).text += '\n' + line.trim();
    else {
      const only = line.match(/^\s*\[?\s*([^\]]{4,40}?)\s*\]?\s+(.+)$/);
      const s = only && parseStamp(only[1]);
      messages.push({date: s?.date || '', time: s?.time || '', name: '', text: s ? only[2] : line.trim()});
    }
  }
  return messages;
}
// 会話ログを読む。結果：
//   messages：[{date, time, name, text}]（name が空なら、入室などのお知らせ）
//   table：{head, rows}（表として見るとき用。見出しがなければ head は空）
//   mapped：本文の列が分かったか（分からなければ、表で見せる）
export function parseLog(text, name = '') {
  text = String(text || '').replace(/^﻿/, '');
  const kind = /\.txt$/i.test(name) ? 'txt' : /\.tsv$/i.test(name) ? 'tsv' : 'csv';
  if (kind === 'txt') {
    const messages = fromLines(text);
    return summarize({messages, table: {head: [], rows: text.split(/\r?\n/).map(l => [l])}, mapped: true});
  }
  const rows = splitTable(text, kind === 'tsv' ? '\t' : '');
  if (!rows.length) return summarize({messages: [], table: {head: [], rows: []}, mapped: false});
  let head = [],
    body = rows,
    roles = headerRoles(rows[0]);
  if (roles.text !== undefined || (roles.name !== undefined && roles.time !== undefined)) {
    head = rows[0];
    body = rows.slice(1);
    // 日時の見出しが分からなくても、中身が日時として読める列は日時として使う
    if (!roles.times.length) {
      const guess = guessRoles(body);
      roles.times = guess.times.filter(i => i !== roles.name && i !== roles.text);
      if (roles.times.length) roles.time = roles.times[0];
    }
    // 名前の見出しが分からなければ、残りの列のうち短い文の列を名前とみなす
    if (roles.name === undefined) {
      const guess = guessRoles(body);
      if (guess.name !== undefined && guess.name !== roles.text && !roles.times.includes(guess.name))
        roles.name = guess.name;
    }
    if (roles.text === undefined) {
      const guess = guessRoles(body);
      roles.text = [guess.text, guess.name].find(
        i => i !== undefined && i !== roles.name && !roles.times.includes(i)
      );
    }
  } else if (
    !rows[0].some(c => parseStamp(c)) &&
    rows.length > 1 &&
    guessRoles(rows.slice(1)).time !== undefined
  ) {
    // 1行目は見出しだが、名前が分からない列（日本語でも英語でもない見出しなど）
    head = rows[0];
    body = rows.slice(1);
    roles = guessRoles(body);
  } else roles = guessRoles(rows);
  const width = Math.max(...rows.map(r => r.length));
  // 列が1つだけなら、各行を「名前: 本文」の文として読む
  if (width === 1) {
    const messages = fromLines(body.map(r => r[0]).join('\n'));
    return summarize({messages, table: {head, rows: body}, mapped: true});
  }
  const mapped = roles.text !== undefined;
  const messages = mapped
    ? body.map(r => {
        // 日付と時刻が別の列なら合わせる
        const stamps = (roles.times?.length ? roles.times : roles.time !== undefined ? [roles.time] : [])
          .map(i => parseStamp(r[i]))
          .filter(Boolean);
        return {
          date: stamps.find(x => x.date)?.date || '',
          time: stamps.find(x => x.time)?.time || '',
          name: roles.name !== undefined ? String(r[roles.name] ?? '').trim() : '',
          text: String(r[roles.text] ?? '').replace(/\r\n?/g, '\n')
        };
      })
    : [];
  return summarize({
    messages: messages.filter(m => m.text.trim() || m.name),
    table: {head, rows: body},
    mapped
  });
}
function summarize(log) {
  const speakers = new Map();
  for (const m of log.messages) if (m.name) speakers.set(m.name, (speakers.get(m.name) || 0) + 1);
  const dated = log.messages.filter(m => m.date || m.time);
  const stamp = m => (m.date || '') + ' ' + (m.time || '');
  const first = dated.length ? dated.reduce((a, b) => (stamp(b) < stamp(a) ? b : a)) : null;
  const last = dated.length ? dated.reduce((a, b) => (stamp(b) > stamp(a) ? b : a)) : null;
  return {
    ...log,
    speakers: [...speakers].sort((a, b) => b[1] - a[1]),
    first,
    last,
    date: log.messages.find(m => m.date)?.date || ''
  };
}
// 「21:03〜22:41」（日をまたぐときは「12/12 21:03〜12/13 0:10」）
export function spanLabel(log) {
  if (!log.first?.time) return '';
  const hm = m => m.time.slice(0, 5).replace(/^0(\d)/, '$1');
  const md = m => (m.date ? Number(m.date.slice(5, 7)) + '/' + Number(m.date.slice(8)) + ' ' : '');
  const cross = log.first.date && log.last.date && log.first.date !== log.last.date;
  const a = (cross ? md(log.first) : '') + hm(log.first),
    b = (cross ? md(log.last) : '') + hm(log.last);
  return a === b ? a : a + tr('〜') + b;
}
// 記録する日：会話ログは最初の発言の日、なければファイル名、それもなければ更新日
export function fileDate(kind, name, modified, log) {
  return (kind === 'log' && log?.date) || captureInfo(name, modified).date;
}

// ───────── 部屋ノート ─────────
// 本文で使う名前（リンクの | の後ろ）。リンクを壊す記号は全角に
export function linkAlias(name) {
  return String(name || '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\|/g, '｜')
    .replace(/\[/g, '［')
    .replace(/\]/g, '］');
}
// 部屋ノートの本文の、その日の見出しの下に会話ログ・動画を書き込む（同じ中身がもうあれば何もしない）
// rows：[{hash, path, name, kind}]
export function fileText(text, date, rows) {
  const fresh = rows.filter(r => !text.includes('gogh-file:' + r.hash + ':'));
  if (!fresh.length) return text;
  const block = ['log', 'video']
    .map(kind => {
      const list = fresh.filter(r => r.kind === kind);
      if (!list.length) return '';
      return (
        '\n' +
        (kind === 'log' ? NOTE.logBlock : NOTE.videoBlock) +
        '\n' +
        list
          .map(
            r =>
              '> [[' + r.path + '|' + linkAlias(r.name) + ']]\n> %% gogh-file:' + r.hash + ':' + kind + ' %%'
          )
          .join('\n') +
        '\n\n'
      );
    })
    .join('');
  const fm = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  let body = fm ? text.slice(fm[0].length) : text;
  const own = /^## 来訪履歴\s*$/m.test(body) && !/^## 訪問履歴\s*$/m.test(body);
  const title = own ? '## 来訪履歴' : '## 訪問履歴';
  if (!new RegExp('^' + title + '\\s*$', 'm').test(body)) body += '\n' + title + '\n';
  const section = new RegExp('^' + title + '[^\\S\\n]*\\n([\\s\\S]*?)(?=^#{1,2} |(?![\\s\\S]))', 'm');
  body = body.replace(section, (full, inside) => {
    const day = new RegExp('^### ' + date + '[^\\S\\n]*(?:\\n|$)', 'm');
    return (
      title +
      '\n' +
      (day.test(inside)
        ? inside.replace(day, m => m + block)
        : '\n### ' + date + '\n' + block + '**感想**　\n\n' + inside)
    );
  });
  const next = (fm ? fm[0] : '') + body;
  return amend(next, props => {
    const prev = props[K.lastVisit];
    const prior = prev instanceof Date ? prev.toISOString().slice(0, 10) : String(prev || '');
    props[K.lastVisit] = prior > date ? prior : date;
  });
}
// 本文から1つ外す。空になった「会話ログ」「動画」の見出しと、何も残らない日付の見出しも片付ける
export function detachFile(body, room, date, hash) {
  const lines = body.split(/\r?\n/),
    out = [];
  let section = false,
    inDay = false,
    removed = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^## /.test(line)) {
      section = /^## (訪問履歴|来訪履歴)/.test(line);
      inDay = false;
    }
    if (/^### /.test(line)) inDay = section && line.slice(4).trim() === date;
    if (!removed && inDay && line.includes('gogh-file:' + hash + ':')) {
      removed = true;
      if (/^\s*>?\s*\[\[[^\]]+\]\]\s*$/.test(out.at(-1) || '')) out.pop();
      continue;
    }
    out.push(line);
  }
  if (!removed) throw Error(tr('ファイルの行が変わりました。部屋を開き直してください。'));
  const header = h => new RegExp('^' + h.replace(/[[\]!]/g, '\\$&') + '[^\\S\\n]*$(?!\\n> )\\n?', 'gm');
  let next = out.join('\n').replace(header(NOTE.logBlock), '').replace(header(NOTE.videoBlock), '');
  next = next.replace(/^### ([^\n]+)\n([\s\S]*?)(?=^#{1,3} |(?![\s\S]))/gm, (all, d, content) =>
    d.trim() === date && !content.replace(/\*\*感想\*\*|\s/g, '') ? '' : all
  );
  const rest = readRoom(room.file, next);
  return amend(next, fm => {
    if (fm[K.visitNotes] && !rest.days.has(date)) delete fm[K.visitNotes][date];
    fm[K.lastVisit] = rest.dated.at(-1) || '';
  });
}
// その日の会話ログ・動画（readRoom が集めたもの）
export function dayFiles(group) {
  return (group?.files || []).map(f => ({...f, path: wikilink(f.path)}));
}
