// ノート操作のテストケース。check(名前, T=>結果) を呼ぶ関数を返す（T はビルドから取り出した内部関数）
module.exports = function cases(check) {
  const file = name => ({
    basename: name,
    path: '部屋/' + name + '.md',
    name: name + '.md',
    extension: 'md',
    parent: {path: '部屋'}
  });
  const notes = {
    basic: `---\nNotion部屋名: "夜の喫茶室: 2F"\nマルチルームID: AB12-CD34\nホスト: "[[ホスト/ユキ]]"\n表紙: "[[写真/夜の喫茶室/aaa.webp]]"\nお気に入り:\n  - 写真/夜の喫茶室/aaa.webp\n判定用写真: []\n判定対象外: []\n訪問メモ:\n  2026-11-28: たのしかった\n写真情報:\n  写真/夜の喫茶室/aaa.webp:\n    name: 20261128143000.webp\n    date: 2026-11-28\n    time: "14:30:00"\n最終訪問日: 2026-11-28\n部屋アバター:\n  - "[[写真/夜の喫茶室/アバター/x.png]]"\nアバター名:\n  "[[写真/夜の喫茶室/アバター/x.png]]": Lulu\n---\n\n## 訪問履歴\n\n### 2026-11-28\n\n> [!example]- 訪問写真\n> ![[写真/夜の喫茶室/aaa.webp]]\n> %% gogh-photo:${'a'.repeat(64)}:ref %%\n> ![[写真/夜の喫茶室/bbb.webp]]\n> %% gogh-photo:${'b'.repeat(64)}:skip %%\n\n**感想**　\n\n### 〜2026/7/19\n\n![[写真/夜の喫茶室/20260712093000.webp]]\n![[写真/夜の喫茶室/IMG_0001.webp]]\n\n## Notion原文\n\nmemo\n`,
    own: `---\n自分の部屋: true\n---\n\n## 来訪履歴\n\n### 2026-10-01\n来訪者：ゆき\n![](写真/my/c%20d.png)\n**感想** ねむい\n`,
    empty: '## 訪問履歴\n'
  };

  const room = (T, k) => {
    const r = T.readRoom(file(k), notes[k]);
    return {...r, days: [...r.days], file: r.file.path, body: r.body.length};
  };
  for (const k in notes) {
    check('readRoom ' + k, T => room(T, k));
    check('roomText ' + k, T =>
      T.roomText(notes[k], '2026-11-29', [
        {hash: 'c'.repeat(64), embed: '![[写真/x/c.webp]]', cover: '[[写真/x/c.webp]]', reference: true}
      ])
    );
    check('roomText same day ' + k, T =>
      T.roomText(notes[k], '2026-11-28', [
        {hash: 'd'.repeat(64), embed: '![[写真/x/d.webp]]', cover: '[[写真/x/d.webp]]', reference: false}
      ])
    );
    check('amend ' + k, T =>
      T.amend(notes[k], fm => {
        T.setMember(fm, 'お気に入り', '写真/z.webp', true);
        T.favoriteDates(fm, ['写真/z.webp'], true);
        fm.表紙 = '[[写真/z.webp]]';
      }).replace(/: \d{13}/g, ': T')
    );
    check('datePlan ' + k, T => {
      const r = T.readRoom(file(k), notes[k]);
      const p = T.datePlan(r);
      return {...p};
    });
    check('sampleRoom ' + k, T => T.sampleRoom(T.readRoom(file(k), notes[k])));
  }
  check('detach', T =>
    T.detach(notes.basic, T.readRoom(file('basic'), notes.basic), '2026-11-28', '写真/夜の喫茶室/aaa.webp')
  );
  check('detach missing', T =>
    T.detach(notes.basic, T.readRoom(file('basic'), notes.basic), '2026-11-28', 'nope.webp')
  );
  check('ordered', T => {
    const r = T.readRoom(file('basic'), notes.basic);
    return T.ordered(r, ['写真/夜の喫茶室/bbb.webp', '写真/夜の喫茶室/aaa.webp']);
  });
  for (const n of [
    '20261128143000.webp',
    'IMG_2026-11-28_14-30-00.png',
    'gogh_20250101.jpg',
    'abc.webp',
    '2026年11月28日 14時30分00秒.png'
  ])
    check('captureInfo ' + n, T => T.captureInfo(n, Date.UTC(2026, 0, 2)));
  for (const n of ['夜の喫茶室', '夜の喫茶室: 2F', 'a/b', 'CON', '.hidden', 'ok ', '#tag'])
    check('cleanName ' + n, T => T.cleanName(n));
  for (const s of ['ユキ', 'ﾕｷ', 'ＡＢＣ：１', '夜の喫茶室: 2F']) check('foldHost ' + s, T => T.foldHost(s));
  check('normalizeID', T => T.normalizeID(' ab12-cd３４ '));
  check('legacyInfo', T => T.legacyInfo('写真/x/' + 'f'.repeat(16) + '-20260101120000.webp'));
  check('formatSize', T => [0, 999, 1000, 1180000000].map(T.formatSize));
  check('findEmbed', T => ['> ![[a/b.png|300]]', '![](<c%20d.png>)', 'text'].map(T.findEmbed));
};
