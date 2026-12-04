// v8.0.0：壊れたデータへの備え。
// - プロパティ（YAML）が壊れたノートは、どのノートかが分かる BrokenNote を投げる（呼ぶ側で表示から外す）
// - 中身が写真の形式でないファイルは、先頭の数バイトで見分ける
const path = require('path'),
  assert = require('assert');
const load = require('./harness');
const B = load(path.join(__dirname, '.build', 'test-bundle.js'));
const T = B.extra;
module.exports = async () => {
  const file = {path: '部屋/壊れた部屋.md', basename: '壊れた部屋'};
  const broken = '---\nマルチルームID: [unclosed\n自分の部屋: false\n---\n\n## 訪問履歴\n';
  assert.throws(
    () => B.readRoom(file, broken),
    e => e instanceof T.BrokenNote && e.message.includes('壊れた部屋'),
    '壊れた部屋ノートは BrokenNote（ノート名つき）'
  );
  assert.throws(
    () => B.amend(broken, () => {}),
    e => e instanceof T.BrokenNote,
    '書き換えも止める'
  );
  assert.deepEqual(T.readProps('a: 1'), {a: 1});
  assert.deepEqual(T.readProps(''), {});
  const room = B.readRoom(file, '---\nマルチルームID: X\n---\n\n## 訪問履歴\n');
  assert.equal(room.meta['マルチルームID'], 'X', '壊れていないノートは今までどおり');
  const bytes = arr => new Uint8Array([...arr, ...new Array(16).fill(0)]).buffer;
  const ascii = s => [...s].map(c => c.charCodeAt(0));
  assert.equal(T.imageKind(bytes([0xff, 0xd8, 0xff, 0xe0])), 'jpeg');
  assert.equal(T.imageKind(bytes([0x89, ...ascii('PNG'), 13, 10, 26, 10])), 'png');
  assert.equal(T.imageKind(bytes([...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBP')])), 'webp');
  assert.equal(T.imageKind(bytes(ascii('not an image'))), '', '文字だけのファイル');
  assert.equal(T.imageKind(new Uint8Array([0xff, 0xd8]).buffer), '', '短すぎるファイル');
  assert.equal(
    T.imageKind(Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...new Array(12).fill(0)])),
    'jpeg',
    'Buffer でも'
  );
  return 'robust ✓ 10 cases';
};
