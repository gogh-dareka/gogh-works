// 会話ログ・動画の表示（v8.1.0）
// - 部屋ページ：日付の中に、会話ログのカード（最初の数行と参加者）と動画のカード
// - 会話ログを開くと、チャットの形で読める画面（検索・参加者・自分の発言は右側・表でも見られる）
import {Modal, setIcon} from 'obsidian';
import {L} from './core.js';
import {dayPattern} from './constants.js';
import {foldHost, personal, readRoom} from './data.js';
import {revealLabel, savePhotos, shortName} from './download.js';
import {decodeText, detachFile, fileText, kindFolder, parseLog, spanLabel} from './files.js';
import {dayTitle, tr} from './i18n.js';
import {batchNotice, clearUnusedCopies, commitBatch} from './transactions.js';
import {
  action,
  dialog,
  el,
  field,
  formatSize,
  input,
  miniDialog,
  popMenu,
  quietName,
  revealFile,
  tip
} from './ui.js';

// 読んだ会話ログ（パス・更新日時・大きさが同じなら読み直さない）
const logCache = new Map();
export async function loadLog(p, file) {
  const key = file.path + '|' + file.stat?.mtime + '|' + file.stat?.size;
  if (logCache.has(key)) return logCache.get(key);
  const log = parseLog(decodeText(await p.app.vault.readBinary(file)), file.name);
  logCache.set(key, log);
  if (logCache.size > 40) logCache.delete(logCache.keys().next().value);
  return log;
}
// 自分の発言（右側に並べる）。マイページの名前と、自分のアバターの名前は自動で自分とみなす。
// 会話ログの画面で名前を押すと切り替えられる（logSelf：自分にした名前／logNotSelf：自動の判定を外した名前）。
// 名前は、全角・半角、ひらがな・カタカナ、大文字・小文字、空白の違いを区別しない
export function selfNames(p) {
  const me = personal(p);
  const auto = new Set([me.name, ...(me.avatars || []).map(a => a.name)].map(foldHost).filter(Boolean));
  const off = new Set((p.cfg.logNotSelf || []).map(foldHost));
  const on = new Set((p.cfg.logSelf || []).map(foldHost));
  return {
    has: name => !off.has(foldHost(name)) && (auto.has(foldHost(name)) || on.has(foldHost(name))),
    auto
  };
}
async function toggleSelf(p, name) {
  const key = foldHost(name),
    mine = selfNames(p);
  const drop = list => (list || []).filter(n => foldHost(n) !== key);
  if (mine.has(name)) {
    p.cfg.logSelf = drop(p.cfg.logSelf);
    if (mine.auto.has(key)) p.cfg.logNotSelf = [...drop(p.cfg.logNotSelf), name];
  } else {
    p.cfg.logNotSelf = drop(p.cfg.logNotSelf);
    if (!mine.auto.has(key)) p.cfg.logSelf = [...drop(p.cfg.logSelf), name];
  }
  await p.persist();
}
// 名前の頭文字（絵文字や結合文字も1文字として）
export function initial(name) {
  const s = String(name || '').trim();
  if (!s) return '';
  try {
    return [...new Intl.Segmenter('ja', {granularity: 'grapheme'}).segment(s)][0].segment.toUpperCase();
  } catch {
    return [...s][0].toUpperCase();
  }
}
function face(parent, name, mine = false) {
  const f = el(parent, 'span', initial(name), 'gd-face' + (mine ? ' mine' : ''));
  f.ariaHidden = 'true';
  return f;
}
const hm = t => (t ? t.slice(0, 5).replace(/^0(\d)/, '$1') : '');
// 「86件 · 21:03〜23:40 · 4人」
export function logMeta(log) {
  return [
    tr('{0}件の発言', log.messages.length),
    spanLabel(log),
    log.speakers.length ? tr('{0}人', log.speakers.length) : ''
  ]
    .filter(Boolean)
    .join(' · ');
}
function iconBadge(parent, icon, cls) {
  const b = el(parent, 'span', '', cls);
  b.ariaHidden = 'true';
  setIcon(b, icon);
  return b;
}

// ───────── カード ─────────
// 会話ログのカード。entry：{file, name}。menu(anchor)：⋯ を押したとき。open()：開いたとき
// still：押せないカード（記録画面。押すと選ぶ印が切り替わる）
export function logCard(parent, p, entry, {menu, compact = false, still = false} = {}) {
  const card = el(parent, 'div', '', 'gd-log-card' + (compact ? ' compact' : ''));
  card.dataset.gdPath = entry.file?.path || '';
  const open = still
    ? el(card, 'span', '', 'gd-log-open')
    : action(card, '', () => logViewer(p, entry), 'gd-log-open');
  if (!still) quietName(open, tr('会話ログ「{0}」を開く', entry.name));
  const head = el(open, 'span', '', 'gd-log-head');
  iconBadge(head, 'messages-square', 'gd-log-icon');
  const title = el(head, 'span', '', 'gd-log-title');
  el(title, 'strong', tr('会話ログ'));
  const meta = el(title, 'small', tr('読み込み中…'));
  const faces = compact ? null : el(head, 'span', '', 'gd-faces');
  const lines = el(open, 'span', '', 'gd-log-lines');
  if (menu) {
    const more = action(card, '⋯', () => menu(more), 'gd-log-more');
    tip(more, tr('会話ログの操作'));
  }
  const fill = log => {
    entry.log = log;
    meta.textContent = log.messages.length ? logMeta(log) : tr('表として見られます');
    if (faces) {
      faces.replaceChildren();
      const mine = selfNames(p);
      for (const [name] of log.speakers.slice(0, 4)) face(faces, name, mine.has(name));
      if (log.speakers.length > 4) el(faces, 'span', '+' + (log.speakers.length - 4), 'gd-face more');
    }
    lines.replaceChildren();
    const sample = log.messages.filter(m => m.text.trim()).slice(0, compact ? 2 : 3);
    for (const m of sample) {
      const row = el(lines, 'span', '', 'gd-log-line' + (m.name ? '' : ' system'));
      if (m.name) el(row, 'b', m.name);
      el(row, 'span', m.text.replace(/\s*\n\s*/g, ' '));
    }
    if (!sample.length) el(lines, 'span', entry.name, 'gd-log-line system');
    const rest = log.messages.length - sample.length;
    if (rest > 0) el(lines, 'span', tr('ほか{0}件', rest), 'gd-log-rest');
  };
  if (entry.log) fill(entry.log);
  else if (entry.file)
    loadLog(p, entry.file)
      .then(fill)
      .catch(() => {
        meta.textContent = tr('読み込めませんでした');
      });
  return card;
}
// 動画のカード。entry：{file, name, src}。still：記録画面（最初は操作の列を出さず、真ん中の ▶ でその場で再生する。
// ▶ を押しても選ぶ印は切り替わらない。カードの余白を押すと切り替わる）
export function videoCard(parent, p, entry, {menu, still = false} = {}) {
  const card = el(parent, 'div', '', 'gd-video-card');
  card.dataset.gdPath = entry.file?.path || '';
  const frame = el(card, 'div', '', 'gd-video-frame');
  const src = entry.src || (entry.file ? p.app.vault.getResourcePath(entry.file) : '');
  if (src) {
    const v = el(frame, 'video');
    v.controls = !still;
    v.preload = 'metadata';
    v.playsInline = true;
    // 最初のこま（0 秒ちょうどは黒いことがある）
    v.src = src.includes('#') ? src : src + '#t=0.1';
    quietName(v, entry.name);
    v.addEventListener('error', () => {
      frame.replaceChildren();
      iconBadge(frame, 'film', 'gd-video-missing');
      el(frame, 'small', tr('この形式は再生できません'), 'gd-video-note');
    });
    if (still) {
      const play = action(
        frame,
        '',
        async () => {
          play.hidden = true;
          v.controls = true;
          try {
            await v.play();
          } catch {}
        },
        'gd-video-play'
      );
      setIcon(play, 'play');
      tip(play, tr('再生'));
      // 押したのがラベルの中でも、選ぶ印は切り替えない
      play.addEventListener('click', e => e.preventDefault());
      v.addEventListener('ended', () => {
        v.controls = false;
        play.hidden = false;
      });
    }
  }
  const info = el(card, 'div', '', 'gd-video-info');
  iconBadge(info, 'film', 'gd-video-icon');
  const text = el(info, 'span', '', 'gd-video-text');
  el(text, 'span', entry.name);
  const size = entry.file?.stat?.size ?? entry.size;
  if (size) el(text, 'small', formatSize(size));
  if (menu) {
    const more = action(info, '⋯', () => menu(more), 'gd-log-more');
    tip(more, tr('動画の操作'));
  }
  return card;
}

// 動画を大きく再生する（記録画面から）
export function videoPlayer(p, entry) {
  const m = new Modal(p.app);
  m.p = p;
  m.onOpen = () => {
    const {body, foot} = dialog(m, entry.name);
    m.modalEl.classList.add('gd-video-modal');
    const frame = el(body, 'div', '', 'gd-video-frame');
    const v = el(frame, 'video');
    v.controls = true;
    v.autoplay = true;
    v.playsInline = true;
    v.src = entry.src || p.app.vault.getResourcePath(entry.file);
    quietName(v, entry.name);
    v.addEventListener('error', () => {
      frame.replaceChildren();
      iconBadge(frame, 'film', 'gd-video-missing');
      el(frame, 'small', tr('この形式は再生できません'), 'gd-video-note');
    });
    action(foot, tr('閉じる'), () => m.close(), 'mod-cta');
  };
  m.onClose = () => m.contentEl.querySelector('video')?.pause();
  m.open();
  return m;
}

// ───────── 会話ログの画面 ─────────
export function logViewer(p, entry) {
  const m = new Modal(p.app);
  m.p = p;
  m.onOpen = async () => {
    const {body, foot} = dialog(m, entry.name);
    m.modalEl.classList.add('gd-log-modal');
    const status = el(body, 'p', tr('読み込み中…'), 'gj-muted');
    let log = entry.log;
    try {
      if (!log) log = entry.log = await loadLog(p, entry.file);
    } catch (e) {
      status.textContent = tr('読み込めませんでした：{0}', e.message);
      action(foot, tr('閉じる'), () => m.close());
      return;
    }
    status.remove();
    draw(m, p, entry, log, body, foot);
  };
  m.open();
  return m;
}
const STEP = 400;
function draw(m, p, entry, log, body, foot) {
  m.titleEl.setText(tr('会話ログ'));
  const top = el(body, 'div', '', 'gd-log-top');
  const summary = el(top, 'div', '', 'gd-log-summary');
  const when = log.first?.date || entry.date;
  el(summary, 'strong', when ? dayTitleLong(when) : entry.name);
  el(summary, 'small', [logMeta(log), when ? entry.name : ''].filter(Boolean).join(' · '));
  // 参加者：押すと「自分の発言」にして右側に並べる
  const people = el(top, 'div', '', 'gd-log-people');
  const drawPeople = () => {
    people.replaceChildren();
    const mine = selfNames(p);
    for (const [name, count] of log.speakers) {
      const chip = action(
        people,
        '',
        async () => {
          await toggleSelf(p, name);
          drawPeople();
          paint();
        },
        'gd-log-person'
      );
      chip.ariaPressed = String(mine.has(name));
      face(chip, name, mine.has(name));
      el(chip, 'span', name);
      el(chip, 'small', String(count));
    }
  };
  if (log.speakers.length) {
    drawPeople();
    el(
      top,
      'small',
      tr(
        'マイページの名前・自分のアバターの名前と同じ人は、自分の発言として右側に並べます。名前を押すと切り替えられます。'
      ),
      'gd-log-hint'
    );
  }
  const tools = el(top, 'div', '', 'gd-log-tools');
  const search = input(tools, 'search', '', tr('会話ログを検索'));
  search.placeholder = tr('検索');
  const found = el(tools, 'small', '', 'gd-log-found');
  let mode = log.mapped && log.messages.length ? 'chat' : 'table';
  const tabs = el(tools, 'div', '', 'gd-tabs gd-log-tabs');
  const tabButtons = [
    ['chat', tr('会話')],
    ['table', tr('表')]
  ].map(([key, label]) => {
    // 2つの切り替えは、どちらを押しても切り替わる（押したのが今のほうなら、もう一方へ。v8.1.0）
    const b = action(tabs, label, () => {
      const other = key === 'chat' ? 'table' : 'chat';
      mode = key === mode && !(other === 'chat' && !log.messages.length) ? other : key;
      paint();
    });
    b.dataset.mode = key;
    if (key === 'chat' && !log.messages.length) b.disabled = true;
    return b;
  });
  // 切り替えの枠の余白を押しても切り替わる
  tabs.addEventListener('click', e => {
    if (e.target === tabs) tabButtons.find(b => b.dataset.mode === mode)?.click();
  });
  const list = el(body, 'div', '', 'gd-log-list');
  // 日付の札は、上の検索などの列のすぐ下に貼り付く
  const fit = () => list.style.setProperty('--gd-log-top', top.offsetHeight + 'px');
  new ResizeObserver(fit).observe(top);
  let limit = STEP;
  const paint = () => {
    for (const b of tabButtons) {
      b.classList.toggle('active', b.dataset.mode === mode);
      b.ariaPressed = String(b.dataset.mode === mode);
    }
    list.replaceChildren();
    list.classList.toggle('gd-log-table', mode === 'table');
    const q = search.value.trim().toLowerCase();
    if (mode === 'table') return table(list, log, q, found);
    chat(
      list,
      p,
      log,
      q,
      found,
      limit,
      () => {
        limit += STEP;
        paint();
      },
      entry
    );
  };
  let timer = 0;
  search.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      limit = STEP;
      paint();
    }, 120);
  });
  search.addEventListener('keydown', e => {
    if (e.key === 'Escape' && search.value) {
      e.stopPropagation();
      search.value = '';
      paint();
    }
  });
  paint();
  if (entry.file) {
    const save = action(foot, tr('ダウンロード'), () => savePhotos(p, [entry.file], '', [entry.name]));
    save.classList.add('gd-log-save');
  }
  action(foot, tr('閉じる'), () => m.close(), 'mod-cta');
}
function dayTitleLong(date) {
  const d = date.split('-');
  return tr('{0}年{1}月{2}', Number(d[0]), Number(d[1]), dayTitle(date));
}
// 文字の中の検索語に印を付ける（innerHTML は使わない）
function marked(parent, tag, text, q, cls = '') {
  const node = el(parent, tag, '', cls);
  if (!q) {
    el(node, 'span', text);
    return node;
  }
  const lower = text.toLowerCase();
  let at = 0;
  for (let i = lower.indexOf(q); i >= 0; i = lower.indexOf(q, at)) {
    if (i > at) el(node, 'span', text.slice(at, i));
    el(node, 'mark', text.slice(i, i + q.length));
    at = i + q.length;
  }
  if (at < text.length) el(node, 'span', text.slice(at));
  return node;
}
// チャットアプリの形（v8.1.0）：
// - 日付ごとに区切り、日付の札は上に貼り付いて、いまどの日を読んでいるか分かる
// - 発言ごとに、吹き出しの横に時刻（同じ人が同じ分に続けて話したときは、最後の1つだけ）
// - 同じ人が5分以内に続けて話したときはまとめ、名前と顔は最初だけ。30分以上あいたら少し間をあける
function chat(list, p, log, q, found, limit, more, entry) {
  const mine = selfNames(p);
  const rows = q
    ? log.messages.filter(m => (m.text + '\n' + m.name).toLowerCase().includes(q))
    : log.messages;
  found.textContent = q ? tr('{0}件', rows.length) : '';
  if (!rows.length) {
    el(list, 'p', q ? tr('「{0}」を含む発言はありません。', q) : tr('発言がありません。'), 'gd-log-empty');
    return;
  }
  const minutes = m => {
    if (!m?.time) return NaN;
    const [h, mi] = m.time.split(':').map(Number);
    return h * 60 + mi;
  };
  // 日付のない発言は、前の発言の日（それもなければ記録した日）として扱う
  let day = '';
  const shown = rows.slice(0, limit).map(m => {
    day = m.date || day || entry?.date || '';
    return {...m, day};
  });
  let prev = null,
    section = null;
  shown.forEach((msg, i) => {
    if (!section || msg.day !== prev?.day) {
      section = el(list, 'section', '', 'gd-log-day');
      if (msg.day) el(section, 'div', dayTitleLong(msg.day), 'gd-log-sep');
      prev = null;
    }
    const gap = prev && minutes(msg) - minutes(prev) >= 30;
    if (!msg.name) {
      const sys = marked(section, 'div', msg.text, q, 'gd-log-system' + (gap ? ' gap' : ''));
      if (msg.time) el(sys, 'small', hm(msg.time));
      prev = msg;
      return;
    }
    const next = shown[i + 1];
    const self = mine.has(msg.name);
    const same =
      !q && prev?.name === msg.name && !gap && (isNaN(minutes(msg)) || minutes(msg) - minutes(prev) < 5);
    // 次も同じ人の同じ分なら、時刻は次に任せる
    const showTime =
      msg.time &&
      (q || !(next && next.day === msg.day && next.name === msg.name && hm(next.time) === hm(msg.time)));
    const row = el(
      section,
      'div',
      '',
      'gd-msg' + (self ? ' mine' : '') + (same ? ' cont' : '') + (gap ? ' gap' : '')
    );
    if (!self) {
      if (same) el(row, 'span', '', 'gd-face spacer').ariaHidden = 'true';
      else face(row, msg.name);
    }
    const col = el(row, 'div', '', 'gd-msg-col');
    if (!same && !self) marked(el(col, 'div', '', 'gd-msg-who'), 'strong', msg.name, q);
    const line = el(col, 'div', '', 'gd-msg-line');
    marked(line, 'div', msg.text, q, 'gd-bubble');
    if (showTime) el(line, 'small', hm(msg.time), 'gd-msg-time');
    prev = msg;
  });
  if (rows.length > limit)
    action(list, tr('さらに{0}件表示', Math.min(STEP, rows.length - limit)), more, 'gj-sub gd-log-more-rows');
}
function table(list, log, q, found) {
  const {head, rows} = log.table;
  const shown = q ? rows.filter(r => r.join('\n').toLowerCase().includes(q)) : rows;
  found.textContent = q ? tr('{0}件', shown.length) : '';
  const wrap = el(list, 'div', '', 'gd-table-wrap');
  const t = el(wrap, 'table');
  const width = Math.max(head.length, ...shown.slice(0, 50).map(r => r.length), 1);
  if (head.length) {
    const tr0 = el(el(t, 'thead'), 'tr');
    for (let i = 0; i < width; i++) el(tr0, 'th', head[i] ?? '');
  }
  const tb = el(t, 'tbody');
  for (const r of shown.slice(0, 2000)) {
    const row = el(tb, 'tr');
    for (let i = 0; i < width; i++) marked(row, 'td', String(r[i] ?? ''), q);
  }
  if (shown.length > 2000) el(list, 'p', tr('最初の2,000行を表示しています。'), 'gj-muted');
  if (!shown.length)
    el(list, 'p', q ? tr('「{0}」を含む行はありません。', q) : tr('中身がありません。'), 'gd-log-empty');
}

// ───────── 部屋ページ ─────────
// その日の会話ログ・動画を並べる（写真の下）
export function dayFilesSection(parent, view, room, date, files) {
  const p = view.p;
  if (!files.length) return;
  const box = el(parent, 'div', '', 'gd-day-files');
  for (const f of files) {
    const file = p.resolve(f.path, room.file.path);
    if (!file) {
      el(box, 'small', tr('ファイル未配置 · {0}', f.name), 'gd-file-missing');
      continue;
    }
    const entry = {file, name: f.name, date, kind: f.kind};
    const menu = anchor => fileMenu(view, room, date, f, file, anchor);
    if (f.kind === 'log') logCard(box, p, entry, {menu});
    else videoCard(box, p, entry, {menu});
  }
}
function fileMenu(view, room, date, f, file, anchor) {
  const p = view.p;
  popMenu(
    anchor,
    ({add, info, separator}) => {
      if (f.kind === 'log') add(tr('会話ログを開く'), () => logViewer(p, {file, name: f.name, date}));
      add(tr('ダウンロードフォルダに保存'), () => savePhotos(p, [file], room.name, [f.name]));
      add(revealLabel(), () => revealFile(p, file));
      add(tr('ほかのアプリで開く'), async () => {
        const failed = await require('electron').shell.openPath(
          require('path').join(p.app.vault.adapter.getBasePath(), file.path)
        );
        if (failed) throw Error(failed);
      });
      add(tr('訪問日を変更'), () => changeFileDate(p, room, date, f, file));
      add(tr('削除'), () => confirmFileDelete(view, room, date, f, file), 'gj61-danger');
      separator();
      const about = info();
      el(about, 'strong', f.name);
      el(about, 'small', tr('訪問日 {0}', date) + ' · ' + formatSize(file.stat?.size || 0));
    },
    f.kind === 'log' ? tr('会話ログの操作') : tr('動画の操作')
  );
}
// 会話ログ・動画を、同じ部屋の別の日へ移す（v8.1.0）。会話ログは、最初の発言の日を候補に出す
function changeFileDate(p, room, date, f, file) {
  miniDialog(p, tr('訪問日を変更'), async (b, foot, m) => {
    el(b, 'strong', f.name);
    const log = f.kind === 'log' ? await loadLog(p, file).catch(() => null) : null;
    const suggest = log?.date && log.date !== date ? log.date : '';
    const value = field(b, tr('訪問日'), 'date', suggest || date);
    if (suggest) el(b, 'small', tr('会話の日付（{0}）を入れてあります。', suggest), 'gj-muted');
    action(foot, tr('キャンセル'), () => m.close());
    const save = action(
      foot,
      tr('変更'),
      async () => {
        const to = value.value;
        if (!dayPattern.test(to) || to === date) return m.close();
        save.disabled = true;
        try {
          await moveFileDate(p, room, date, to, f);
          m.close();
        } finally {
          save.disabled = false;
        }
      },
      'mod-cta'
    );
  });
}
export async function moveFileDate(p, room, from, to, f) {
  const v = p.app.vault;
  if (p.batchBusy || p.recording || p.moving || p.reverting)
    throw Error(tr('ほかの処理を完了してください。'));
  if (p.cfg.batch?.pending) throw Error(tr('直前の整理を取り消してください。'));
  p.batchBusy = true;
  try {
    const before = await v.read(room.file);
    const fresh = readRoom(room.file, before);
    let after = detachFile(before, fresh, from, f.hash);
    after = fileText(after, to, [{hash: f.hash, path: f.path, name: f.name, kind: f.kind}]);
    await commitBatch(p, {notes: [{path: room.file.path, before, after}]});
    p.index.delete(room.file.path);
  } finally {
    p.batchBusy = false;
  }
  await p.refresh();
  batchNotice(p, tr('訪問日を {0} に変更しました', to));
}
function confirmFileDelete(view, room, date, f, file) {
  const p = view.p;
  miniDialog(p, f.kind === 'log' ? tr('会話ログを削除') : tr('動画を削除'), (b, foot, m) => {
    el(b, 'strong', f.name);
    el(
      b,
      'p',
      tr(
        '「{0}」の記録から外し、ほかで使っていなければゴミ箱へ移します。削除した直後なら、通知の「元に戻す」で戻せます。',
        room.name
      )
    );
    action(foot, tr('キャンセル'), () => m.close());
    const del = action(
      foot,
      tr('削除'),
      async () => {
        del.disabled = true;
        try {
          await deleteFile(p, room, date, f, file);
          m.close();
        } finally {
          del.disabled = false;
        }
      },
      'mod-cta gj61-danger'
    );
  });
}
export async function deleteFile(p, room, date, f, file) {
  const v = p.app.vault;
  if (p.batchBusy || p.recording || p.moving || p.reverting)
    throw Error(tr('ほかの処理を完了してください。'));
  if (p.cfg.batch?.pending) throw Error(tr('直前の整理を取り消してください。'));
  p.batchBusy = true;
  try {
    const before = await v.read(room.file);
    const after = detachFile(before, room, date, f.hash);
    const bytes = await v.readBinary(file),
      hash = L.hashOf(bytes);
    await p.stage(bytes, hash);
    await commitBatch(p, {
      notes: [{path: room.file.path, before, after}],
      restore: [{path: file.path, hash}]
    });
    p.index.delete(room.file.path);
    if (!(await p.isUsed(file.path))) await p.app.fileManager.trashFile(file);
  } finally {
    p.batchBusy = false;
  }
  await p.refresh();
  batchNotice(p, tr('「{0}」を削除しました', shortName(f.name)));
}

// 記録済みの会話ログ・動画を、別の部屋の同じ日へ移す（v8.1.0。写真の moveSet と同じく、元に戻せる）
export async function moveRecordedFile(p, room, target, date, f) {
  const v = p.app.vault;
  if (p.batchBusy || p.recording || p.moving || p.reverting)
    throw Error(tr('ほかの処理を完了してください。'));
  if (p.cfg.batch?.pending) throw Error(tr('直前の整理を取り消してください。'));
  p.batchBusy = true;
  try {
    const file = p.resolve(f.path, room.file.path);
    if (!file) throw Error(tr('ファイルが見つかりません。'));
    const before = await v.read(room.file),
      prior = await v.read(target.file);
    if (prior.includes('gogh-file:' + f.hash + ':'))
      throw Error(tr('「{0}」にはもう記録されています。', target.name));
    const source = detachFile(before, room, date, f.hash);
    const to = kindFolder(target, f.kind) + '/' + f.hash + '.' + file.extension;
    const dest = fileText(prior, date, [{hash: f.hash, path: to, name: f.name, kind: f.kind}]);
    const existing = v.getAbstractFileByPath(to);
    await p.folder(kindFolder(target, f.kind));
    if (!existing) await v.createBinary(to, await v.readBinary(file));
    await commitBatch(p, {
      notes: [
        {path: target.file.path, before: prior, after: dest},
        {path: room.file.path, before, after: source}
      ],
      copies: [{from: file.path, to, hash: f.hash, created: !existing}]
    });
    p.index.delete(room.file.path);
    p.index.delete(target.file.path);
    await clearUnusedCopies(p, [{path: file.path, hash: f.hash}]);
  } finally {
    p.batchBusy = false;
  }
}
