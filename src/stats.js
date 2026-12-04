import {dayPattern} from './constants.js';
import {day} from './data.js';
import {lang, tr} from './i18n.js';
import {action, el, formatSize, select, tip} from './ui.js';

export const measures = {
  get rooms() {
    return lang() === 'en' ? 'Rooms visited' : '訪れた部屋';
  },
  get days() {
    return tr('訪問した日');
  },
  get first() {
    return tr('初めて訪れた部屋');
  },
  get photos() {
    return tr('記録した写真');
  },
  get bytes() {
    return tr('記録した写真の容量');
  },
  get home() {
    return tr('自室に来訪があった日');
  }
};
export const periods = {
  get all() {
    return tr('全期間');
  },
  get today() {
    return tr('今日');
  },
  get week() {
    return tr('今週');
  },
  get month() {
    return tr('今月');
  },
  get year() {
    return tr('今年');
  },
  get seven() {
    return tr('直近7日');
  },
  get thirty() {
    return tr('直近30日');
  }
};
export const defaultCards = [
  ['rooms', 'all'],
  ['photos', 'all'],
  ['rooms', 'month']
];
export function statistic(rooms, type, period, now = new Date(), plugin) {
  const start = new Date(now);
  const today = day(now);
  if (period === 'week') start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  if (period === 'month') start.setDate(1);
  if (period === 'year') start.setMonth(0, 1);
  if (period === 'seven' || period === 'thirty')
    start.setDate(start.getDate() - (period === 'seven' ? 6 : 29));
  const lower = day(start),
    within = d => period === 'all' || (dayPattern.test(d) && d >= lower && d <= today);
  if (type === 'bytes') {
    const seen = new Set();
    let bytes = 0;
    for (const room of rooms)
      for (const [date, group] of room.days)
        if (within(date))
          for (const link of group.links) {
            const f = plugin.resolve(link, room.file.path);
            if (f?.stat && !seen.has(f.path)) {
              seen.add(f.path);
              bytes += f.stat.size || 0;
            }
          }
    return formatSize(bytes);
  }
  if (type === 'photos')
    return rooms.reduce(
      (n, r) => n + [...r.days].reduce((sum, [d, g]) => sum + (within(d) ? g.links.length : 0), 0),
      0
    );
  const eligible = rooms.filter(r => r.own === (type === 'home'));
  if (type === 'first') return eligible.filter(r => r.dated.length && within(r.dated[0])).length;
  if (type === 'rooms') return eligible.filter(r => [...r.days.keys()].some(within)).length;
  return new Set(eligible.flatMap(r => r.dated.filter(within))).size;
}
export function cardsEditor(view, rooms, head, stats) {
  const draft = (view.p.cfg.cards || defaultCards).map(item => [...item]);
  head.replaceChildren();
  const editor = document.createElement('section');
  editor.className = 'gj61-settings';
  stats.after(editor);
  let current = draft[0],
    dragged = null;
  function move(item, to) {
    const from = draft.indexOf(item);
    if (from < 0 || to < 0 || to >= draft.length || from === to) return;
    draft.splice(from, 1);
    draft.splice(to, 0, item);
    current = item;
    paint();
    stats.querySelector('[aria-pressed=true]')?.focus();
  }
  function paint() {
    stats.replaceChildren();
    editor.replaceChildren();
    for (const item of draft) {
      const cell = el(stats, 'div', '', 'gj61-card'),
        pick = action(
          cell,
          '',
          () => {
            current = item;
            paint();
            stats.querySelector('[aria-pressed=true]')?.focus();
          },
          'gj61-pick'
        );
      pick.setAttribute('aria-pressed', String(current === item));
      const [kind, period] = item;
      el(pick, 'small', (period === 'all' ? '' : periods[period] + ' · ') + measures[kind]);
      el(pick, 'strong', statistic(rooms, kind, period, undefined, view.p).toLocaleString('ja-JP'));
      const handle = el(cell, 'span', '⠿', 'gj61-handle');
      handle.draggable = true;
      tip(handle, tr('ドラッグして並べ替え'));
      handle.ondragstart = e => {
        dragged = item;
        e.dataTransfer.setData('text/plain', 'gogh-card');
        e.dataTransfer.effectAllowed = 'move';
      };
      const clear = () =>
        stats
          .querySelectorAll('.gj61-before,.gj61-after')
          .forEach(c => c.classList.remove('gj61-before', 'gj61-after'));
      handle.ondragend = () => {
        dragged = null;
        clear();
      };
      const after = e => e.clientX > cell.getBoundingClientRect().left + cell.clientWidth / 2;
      cell.ondragover = e => {
        if (!dragged) return;
        e.preventDefault();
        clear();
        cell.classList.add(after(e) ? 'gj61-after' : 'gj61-before');
      };
      cell.ondragleave = e => {
        if (!cell.contains(e.relatedTarget)) clear();
      };
      cell.ondrop = e => {
        if (!dragged) return;
        e.preventDefault();
        const from = draft.indexOf(dragged),
          slot = draft.indexOf(item) + Number(after(e));
        clear();
        move(dragged, slot - Number(from < slot));
        dragged = null;
      };
    }
    if (!current) {
      el(editor, 'p', tr('表示するカードを追加してください。'));
      return;
    }
    const i = draft.indexOf(current);
    for (const [n, options, label] of [
      [0, measures, tr('集計項目')],
      [1, periods, tr('期間')]
    ]) {
      const field = el(editor, 'label', '', 'gj-field');
      el(field, 'span', label);
      const s = select(field, Object.entries(options), current[n]);
      // 名前は包んでいる <label> の文字から決まる（ツールチップは出さない）
      s.dataset.gdField = String(n);
      s.onchange = () => {
        current[n] = s.value;
        paint();
        editor.querySelector('[data-gd-field="' + n + '"]').focus();
      };
    }
    for (const [delta, text, label] of [
      [-1, '←', tr('前へ移動')],
      [1, '→', tr('後ろへ移動')]
    ]) {
      const b = tip(
        action(editor, text, () => move(current, i + delta)),
        label
      );
      b.disabled = !draft[i + delta];
    }
    action(
      editor,
      tr('外す'),
      () => {
        draft.splice(i, 1);
        current = draft[Math.min(i, draft.length - 1)];
        paint();
      },
      'gj-sub'
    );
  }
  action(head, tr('＋ カードを追加'), () => {
    current = ['days', 'month'];
    draft.push(current);
    paint();
  });
  action(head, tr('キャンセル'), () => view.render());
  const save = action(
    head,
    tr('保存'),
    async () => {
      save.disabled = true;
      const previous = view.p.cfg.cards;
      view.p.cfg.cards = draft;
      try {
        await view.p.persist();
      } catch (e) {
        view.p.cfg.cards = previous;
        save.disabled = false;
        throw e;
      }
      await view.render();
    },
    'mod-cta'
  );
  paint();
}
