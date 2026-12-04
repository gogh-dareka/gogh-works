// ホームの「はじめての記録」（v7.4.0）
// - 記録が1件もないあいだだけ、統計やカレンダーの代わりに出す。最初の記録ができたら、いつものホームに戻る
// - 手順は使い方の「まずはこれだけ」と同じ3つ。写真を入れるフォルダに写真が入ると ① に印が付き、② に記録ボタンが出る
// - 「フォルダを開く」は、フォルダがまだ無ければ作ってから開く
import {inboxDir} from './constants.js';
import {tr} from './i18n.js';
import {NotionImport} from './notion.js';
import {action, el} from './ui.js';

export function startCard(view, main) {
  const p = view.p;
  const card = el(main, 'section', '', 'gd-start');
  el(card, 'h2', tr('はじめての記録'));
  const steps = el(card, 'ol', '', 'gd-start-steps');
  const paint = () => {
    const n = p.inboxCount > 0 ? p.inboxCount : 0;
    steps.replaceChildren();
    const step = (index, label, done = false) => {
      const li = el(steps, 'li', '', done ? 'done' : '');
      const mark = el(li, 'span', done ? '' : String(index), 'gd-start-mark');
      mark.setAttribute('aria-hidden', 'true');
      if (done) require('obsidian').setIcon(mark, 'check');
      const text = el(li, 'div', '', 'gd-start-text');
      el(text, 'span', label);
      return {li, text};
    };
    const first = step(1, tr('gogh の写真を「{0}」フォルダに入れる', inboxDir().split('/').pop()), n > 0);
    if (n > 0) el(first.text, 'small', tr('{0}枚が記録待ちです', n));
    else action(first.li, tr('フォルダを開く'), () => p.openInbox(), 'gj-sub');
    const second = step(2, tr('「＋ 写真を記録」を押す'));
    if (n > 0) action(second.li, tr('写真を記録'), () => p.openReview(), 'mod-cta');
    step(3, tr('部屋を選んで、記録する'));
  };
  paint();
  // 記録待ちの枚数は後から数え終わるので、数が変わったら手順だけ描き直す
  view.drawStartCard = () => (card.isConnected ? paint() : (view.drawStartCard = null));
  const foot = el(card, 'footer', '', 'gd-start-foot');
  action(foot, tr('使い方を読む'), () => p.openGuide(), 'gj-sub');
  action(foot, tr('Notion から取り込む'), () => new NotionImport(p).open(), 'gj-sub');
}
