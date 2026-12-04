// 「使い方」の専用タブ（v7.3.1）。読むだけの画面で、見え方は1つ（ライブプレビュー／リーディングの切り替えもプロパティ欄もない）。
// 本文は Obsidian の MarkdownRenderer で描くので、コールアウト・表などはテーマどおりの見た目になる。
// 画像はプラグインに埋め込んだものを使い、テーマに合う方（ライト・ダーク）だけを出す。テーマを切り替えたら差し替える。
// 目次などの「[[#見出し]]」は、このタブの中で見出しまでスクロールする
import {ItemView, MarkdownRenderer} from 'obsidian';
import {guides} from './guides.js';
import {lang, tr} from './i18n.js';
import {el} from './ui.js';

export const GUIDE_TYPE = 'gogh-days-guide';
const FIGURE = /^〔画像：([\w-]+)〕$/;
// 画面の言語の版（v8.0.0：英語版あり）
const edition = () => guides[lang() === 'en' ? 'en' : 'ja'];
// 画像の説明（読み上げ用）
const ALT_EN = {
  home: 'Home. 1 Tabs, 2 + Add photos, 3 Calendar, 4 Recent',
  flow: 'How a photo gets logged: take it in gogh, put it in the folder, it waits, choose a room, it appears in the album',
  review: 'The logging screen. 1 Room, 2 Photos, 3 Log button',
  room: 'A room page. 1 Room ID, 2 + Log visit, 3 Calendar, 4 Date rows, 5 Select',
  lightbox: 'Viewing a photo larger. 1 Previous and next, 2 Favorites, 3 Download, 4 More actions',
  mypage: 'My page. 1 Profile, 2 My room, 3 My avatars, 4 Makeovers',
  select: 'Several photos selected. 1 Selected photos, 2 Bottom bar'
};
const ALT = {
  home: 'ホームの画面。1 タブ、2 ＋ 写真を記録、3 カレンダー、4 最近の記録',
  flow: '写真が記録されるまでの流れ：gogh で撮る、フォルダに入れる、記録待ちになる、部屋を選ぶ、アルバムに並ぶ',
  review: '記録する画面。1 記録先、2 写真、3 記録するボタン',
  room: '部屋のページ。1 ルームID、2 ＋ 訪問を記録、3 カレンダー、4 日付の行、5 選択',
  lightbox: '写真を大きく見る画面。1 前へ・次へ、2 お気に入り、3 ダウンロード、4 その他の操作',
  mypage: 'マイページ。1 プロフィール、2 自分の部屋、3 自分のアバター、4 模様替えの記録',
  select: '写真をまとめて選んだところ。1 選んだ写真、2 下のバー'
};
// 画像の URL は1回だけ作り、プラグインを止めるときに手放す
const urls = new Map();
export function guideImageUrl(name, theme, language = lang() === 'en' ? 'en' : 'ja') {
  const key = language + '-' + name + '-' + theme;
  if (!urls.has(key)) {
    const bytes = guides[language]?.images[name]?.[theme];
    if (!bytes) return '';
    urls.set(key, URL.createObjectURL(new Blob([bytes], {type: 'image/webp'})));
  }
  return urls.get(key);
}
export function releaseGuideImages() {
  for (const url of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
}
const themeOf = doc => (doc.body.classList.contains('theme-dark') ? 'dark' : 'light');

export class GuideView extends ItemView {
  constructor(leaf, p) {
    super(leaf);
    this.p = p;
  }
  getViewType() {
    return GUIDE_TYPE;
  }
  getDisplayText() {
    return tr('使い方');
  }
  getIcon() {
    return 'book-open';
  }
  async onOpen() {
    const root = this.contentEl;
    this.themeWatch?.disconnect();
    root.empty();
    root.classList.add('gd-guide-view');
    const page = el(root, 'div', '', 'gd-guide markdown-rendered');
    await MarkdownRenderer.render(this.app, edition().text, page, '', this);
    this.page = page;
    this.figures(page);
    this.links(page);
    // テーマ（body の theme-dark）が変わったら、画像をテーマに合う方に差し替える
    const doc = root.ownerDocument;
    this.themeWatch = new MutationObserver(() => this.paint());
    this.themeWatch.observe(doc.body, {attributes: true, attributeFilter: ['class']});
  }
  async onClose() {
    this.themeWatch?.disconnect();
  }
  // 「〔画像：名前〕」だけの段落を、画像に置き換える
  figures(page) {
    for (const para of [...page.querySelectorAll('p')]) {
      const m = para.textContent.trim().match(FIGURE);
      if (!m || !edition().images[m[1]]) continue;
      const figure = page.ownerDocument.createElement('figure');
      figure.className = 'gd-guide-figure';
      const img = el(figure, 'img');
      img.dataset.gdGuide = m[1];
      img.alt = (lang() === 'en' ? ALT_EN : ALT)[m[1]] || '';
      img.decoding = 'async';
      para.replaceWith(figure);
    }
    this.paint();
  }
  paint() {
    if (!this.page) return;
    const theme = themeOf(this.page.ownerDocument);
    for (const img of this.page.querySelectorAll('img[data-gd-guide]')) {
      const src = guideImageUrl(img.dataset.gdGuide, theme);
      if (img.getAttribute('src') !== src) img.src = src;
      img.dataset.gdTheme = theme;
    }
  }
  // 見出しへのリンクは、このタブの中でスクロールする（ほかのノートを開きに行かない）
  links(page) {
    this.registerDomEvent(
      page,
      'click',
      e => {
        const a = e.target.closest?.('a.internal-link');
        if (!a) return;
        const href = a.dataset.href || a.getAttribute('href') || '';
        if (!href.startsWith('#')) return;
        e.preventDefault();
        e.stopPropagation();
        this.scrollToHeading(href.slice(1));
      },
      true
    );
  }
  scrollToHeading(text) {
    const target = [...this.page.querySelectorAll('h1, h2, h3, h4')].find(
      h => h.textContent.trim() === text.trim()
    );
    if (!target) return false;
    const scroller = this.contentEl;
    const top =
      target.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 16;
    scroller.scrollTo({top, behavior: 'auto'});
    return true;
  }
}
