import {day} from './data.js';
import {tr, weekNames} from './i18n.js';
import {action, el, miniDialog, motion, quietName, select, tip} from './ui.js';

export function monthGrid(parent, direction) {
  const grid = el(parent, 'div', '', 'gj-calendar');
  for (const weekday of weekNames(true)) el(grid, 'small', weekday);
  const days = el(grid, 'div', '', 'mg-month-days');
  if (direction)
    motion(days, [
      {transform: 'translateX(' + direction * 14 + 'px)', opacity: 0.65},
      {transform: 'none', opacity: 1}
    ]);
  return days;
}
export function startDatePicker(p, b, value) {
  const wrapper = el(b, 'div', '', 'gj-field');
  el(wrapper, 'span', tr('goghを始めた日'));
  const state = {value: value || ''};
  const trigger = action(wrapper, state.value || tr('日付を選ぶ'), () =>
    miniDialog(p, tr('goghを始めた日'), (body, foot, m) => {
      const today = day(Date.now()),
        initial = new Date((state.value || today) + 'T12:00:00');
      let y = initial.getFullYear(),
        month = initial.getMonth();
      const set = d => {
        state.value = d;
        trigger.textContent = d || tr('日付を選ぶ');
        m.close();
        trigger.focus();
      };
      function draw(direction = 0) {
        body.replaceChildren();
        const header = el(body, 'div', '', 'mg-month-nav');
        const shift = n => {
          const d = new Date(y, month + n, 1);
          y = d.getFullYear();
          month = d.getMonth();
          draw(n);
        };
        tip(
          action(header, '‹', () => shift(-1)),
          tr('前の月')
        );
        const years = Array.from({length: Math.max(101, new Date().getFullYear() - y + 1)}, (_, i) =>
          String(new Date().getFullYear() - i)
        );
        const yr = select(
          header,
          years.map(n => [n, tr('{0}年', n)]),
          String(y)
        );
        quietName(yr, tr('年'));
        const mo = select(
          header,
          Array.from({length: 12}, (_, i) => [String(i), tr('{0}月', i + 1)]),
          String(month)
        );
        quietName(mo, tr('月'));
        yr.onchange = () => {
          y = Number(yr.value);
          draw();
        };
        mo.onchange = () => {
          month = Number(mo.value);
          draw();
        };
        tip(
          action(header, '›', () => shift(1)),
          tr('次の月')
        ).disabled = day(new Date(y, month + 1, 1)) > today;
        const cal = monthGrid(body, direction);
        for (let i = 0; i < new Date(y, month, 1).getDay(); i++) el(cal, 'span');
        for (let i = 1; i <= new Date(y, month + 1, 0).getDate(); i++) {
          const d = day(new Date(y, month, i)),
            btn = action(cal, '', () => set(d), 'gd-cal-day');
          el(btn, 'span', String(i));
          // 日付の数字は見えているので、ツールチップは出さない（読み上げ用に日付だけ持つ）
          quietName(btn, d);
          btn.disabled = d > today;
          btn.classList.toggle('today', d === today);
          btn.classList.toggle('current', d === state.value);
        }
      }
      draw();
      action(foot, tr('クリア'), () => set(''));
      action(foot, tr('今日'), () => set(today));
    })
  );
  return state;
}
