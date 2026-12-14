import {daysPlugin} from './state.js';

// ノートとフォルダに保存される言葉。画面の言語を切り替えても翻訳しない（既存ノートとの互換のため値を変えないこと）。
// 本文の書式（「## 訪問履歴」「## 来訪履歴」「### 日付」「**感想**」「来訪者：」「> [!example]- 訪問写真」「%% gogh-photo:… %%」）は正規表現内にあり、NOTE に一覧を置く。
export const K = Object.freeze({
  roomName: 'Notion部屋名',
  roomId: 'マルチルームID',
  description: '説明',
  own: '自分の部屋',
  host: 'ホスト',
  cover: '表紙',
  lastVisit: '最終訪問日',
  photoInfo: '写真情報',
  visitNotes: '訪問メモ',
  favorites: 'お気に入り',
  favoriteDates: 'お気に入り登録日時',
  refPhotos: '判定用写真',
  refExcluded: '判定対象外',
  avatars: '部屋アバター',
  avatarNames: 'アバター名',
  avatarBios: 'アバター紹介',
  sample: '配布見本',
  notionSource: 'Notion移行元',
  hostName: 'Notionホスト名',
  hostIcon: 'アイコン',
  hostSocialSet: 'プロフィールSNS設定済み',
  avatarOutfits: 'アバターコーデ',
  outfitPhoto: '写真',
  outfitName: '名前'
});
export const DIR = Object.freeze({
  rooms: '部屋',
  hosts: 'ホスト',
  photos: '写真',
  // 写真を入れるフォルダの初期値（v7.4.1 から。新しく入れた人だけ。今使っている人は LEGACY_INBOX のまま）
  inbox: '記録待ち',
  avatarSub: 'アバター',
  // 会話ログ・動画（v8.1.0）：写真/<部屋>/会話ログ/・写真/<部屋>/動画/
  logSub: '会話ログ',
  videoSub: '動画'
});
// v7.4.0 までの初期値。v7.4.1 で「記録待ち」に変えたとき、今使っている人のフォルダはこの名前で固定した
export const LEGACY_INBOX = '圧縮済み';
// 写真を入れるフォルダ（設定で変更できる。v7.4.1 からは設定にフォルダ名をそのまま保存する。空なら DIR.inbox）
export function inboxDir() {
  return daysPlugin?.cfg?.inbox || DIR.inbox;
}
export const NOTE = Object.freeze({
  visits: '訪問履歴',
  hostVisits: '来訪履歴',
  memo: '**感想**',
  guests: '来訪者：',
  photoBlock: '> [!example]- 訪問写真',
  photoMark: 'gogh-photo:',
  // 会話ログ・動画（v8.1.0）。リンクの次の行に %% gogh-file:<SHA-256>:log|video %%
  logBlock: '> [!quote]- 会話ログ',
  videoBlock: '> [!example]- 動画',
  fileMark: 'gogh-file:'
});
export const TYPE = 'gogh-journal-home';
export const formats = /\.(png|jpe?g|webp)$/i;
export const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
