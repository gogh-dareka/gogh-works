// プレビュー用の見本の保管庫（すべて架空の部屋・ホスト）を preview/vault.json に作る。node preview/make-vault.js
const YAML = require('yaml');
const fs = require('fs'),
  path = require('path');
process.chdir(__dirname);
const names = [
  '星見の喫茶室',
  'ひだまり温室 ✻',
  'もくもく作業部屋',
  '青い屋根のアトリエ',
  'Lantern Cafe ☕ & 🍷',
  '夏空の古民家',
  'レコードと古書の店 Andante',
  '森にかえる部屋',
  'おさかな食堂 🐟',
  'Temple of Lights',
  '作業する帆船（港）',
  'Above the clouds ☁️',
  '作業する帆船（航海）',
  'きつねの作業座敷',
  'Notturno',
  '魔法使いの屋根裏',
  '🐱ねこカフェ☕',
  'Blanc Studio',
  '海の底の寝室',
  '夕なぎの小部屋🧺',
  'My suite',
  'Silver Lake',
  'ふゆごもり',
  '夜の喫茶室: 2F',
  'とても長い名前の部屋 — 星降る丘の上の小さな図書館と温室カフェ'
];
const hosts = [
  'ゆき',
  'そら',
  'もも',
  'kaze.',
  'なぎ(NAGI)',
  'ものかきうさぎ',
  'ひなた',
  'uu',
  '鳥居のうえ',
  'かのん',
  '白うさぎ',
  'るる',
  'NekoKoharu',
  'ぽんぽん',
  'あさひ',
  'mame',
  'hoshi'
];
const notes = {};
const today = new Date('2026-11-29T12:00:00');
const day = d => {
  const x = new Date(today);
  x.setDate(x.getDate() - d);
  return x.toISOString().slice(0, 10);
};
let img = 0;
const photo = () => `写真/p${String(img++ % 36).padStart(2, '0')}.webp`;
for (const h of hosts)
  notes['ホスト/' + h + '.md'] =
    '---\n' +
    YAML.stringify({
      Notionホスト名: h,
      X: h === 'ゆき' ? 'https://x.com/example' : '',
      BlueSky: h === 'ゆき' ? 'https://bsky.app/profile/example.bsky.social' : '',
      アイコン: ''
    }) +
    '---\n';
names.forEach((name, i) => {
  const days = i === 0 ? 28 : i < 4 ? 8 : 1 + (i % 4);
  const fm = {
    Notion部屋名: name,
    マルチルームID: i % 5 === 3 ? '' : ('DEMO0ROOM0' + String(10 + i)).slice(0, 12),
    説明:
      i === 0
        ? '2025/11/29 オープン（見本）'
        : i === 23
          ? '窓の外は雪。カウンター席とレコードの棚がある、夜だけ開く喫茶室です。\n二階は読書席。'
          : '',
    自分の部屋: false,
    ホスト: '[[' + 'ホスト/' + hosts[i % hosts.length] + ']]',
    最終訪問日: day(i * 3)
  };
  const visits = [];
  const fav = [];
  const memo = {};
  for (let d = 0; d < days; d++) {
    const date = day(i * 3 + d * (i === 0 ? 1 : 7) + (d > 20 ? 3 : 0));
    const n = i === 0 && d === 1 ? 6 : 1 + ((i + d) % 4);
    const ps = [];
    for (let k = 0; k < n; k++) {
      const p = photo();
      ps.push(p);
      if ((i + d + k) % 5 === 0) fav.push(p);
    }
    visits.push([date, ps]);
    if (d % 3 === 0 && i < 6) memo[date] = d === 0 ? '窓辺の光がきれいだった' : 'また来たい';
  }
  fm.表紙 = '[[' + visits[0][1][0] + ']]';
  fm.お気に入り = fav;
  fm.お気に入り登録日時 = Object.fromEntries(fav.map((p, k) => [p, 1764000000000 + i * 100 + k]));
  fm.訪問メモ = memo;
  if (i === 0) {
    fm.部屋アバター = ['[[写真/avatar.png]]'];
    fm.アバター名 = {'[[写真/avatar.png]]': 'ルル'};
    fm.アバター紹介 = {'[[写真/avatar.png]]': '見本のアバター❤️ いつもカウンターの端にいる。'};
  }
  let body = '\n## 訪問履歴\n';
  for (const [date, ps] of visits.sort((a, b) => b[0].localeCompare(a[0])))
    body +=
      '\n### ' +
      date +
      '\n\n> [!example]- 訪問写真\n' +
      ps
        .map(
          (p, k) => '> ![[' + p + ']]\n> %% gogh-photo:' + String(i * 1000 + k).padStart(64, '0') + ':skip %%'
        )
        .join('\n') +
      '\n\n**感想**　\n';
  notes['部屋/' + name.replace(/[:\\/]/g, '＿') + '.md'] = '---\n' + YAML.stringify(fm) + '---\n' + body;
});
notes['部屋/ひみつの書斎.md'] =
  '---\n' +
  YAML.stringify({
    Notion部屋名: 'ひみつの書斎',
    自分の部屋: true,
    表紙: '[[写真/p05.webp]]',
    最終訪問日: day(2)
  }) +
  '---\n\n## 来訪履歴\n\n### ' +
  day(2) +
  '\n来訪者：ゆき\n![[写真/p06.webp]]\n**感想** ゆっくり話せた\n';
const images = fs.readdirSync('vault/写真').map(f => '写真/' + f);
fs.writeFileSync('vault.json', JSON.stringify({notes, images}));
console.log(Object.keys(notes).length, 'notes', images.length, 'images');
