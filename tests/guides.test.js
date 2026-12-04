// 「使い方」（v7.3.1 から専用タブ）：本文と画像の対応
const path = require('path'),
  assert = require('assert');
const load = require('./harness');
const T = load(path.join(__dirname, '.build', 'test-bundle.js')).extra;
module.exports = async () => {
  // 本文の「〔画像：名前〕」と、同梱の画像（ライト・ダークの対）が対応している
  const used = [...T.guideText.matchAll(/〔画像：([\w-]+)〕/g)].map(m => m[1]);
  assert.deepEqual([...new Set(used)].sort(), Object.keys(T.guideImages).sort(), '本文と画像の対応');
  for (const [name, pair] of Object.entries(T.guideImages))
    assert.ok(pair.light?.length > 1000 && pair.dark?.length > 1000, name + ' はライト・ダークの対');
  assert.ok(
    !/^---/.test(T.guideText) && !/!\[\[/.test(T.guideText),
    '本文にプロパティ欄と保管庫の画像の埋め込みがない'
  );
  // 英語版（v8.0.0）：日本語版と同じ画像の名前・同じ数の見出し、英語の本文
  const en = T.guides.en;
  const enUsed = [...en.text.matchAll(/〔画像：([\w-]+)〕/g)].map(m => m[1]);
  assert.deepEqual(enUsed, used, '英語版も同じ画像を同じ順に使う');
  for (const [name, pair] of Object.entries(en.images))
    assert.ok(pair.light?.length > 1000 && pair.dark?.length > 1000, 'en ' + name + ' はライト・ダークの対');
  assert.notStrictEqual(en.images.home.light, T.guides.ja.images.home.light, '英語版は英語の画面の画像');
  const heads = t => [...t.matchAll(/^(#{1,3}) /gm)].map(m => m[1]);
  assert.deepEqual(heads(en.text), heads(T.guideText), '見出しの構成が同じ');
  assert.ok(
    !/[ぁ-んァ-ヶ一-龥]/.test(
      en.text.replace(/“(記録待ち|圧縮済み)”|`(部屋|写真|ホスト)`|〔画像：[\w-]+〕/g, '')
    ),
    '英語版の本文に日本語が混ざらない（フォルダ名を除く）'
  );
  // 目次などの見出しへのリンクは、どれも本文の見出しにある
  for (const t of [T.guideText, en.text]) {
    const hs = new Set([...t.matchAll(/^#+ (.+)$/gm)].map(m => m[1]));
    for (const m of t.matchAll(/\[\[#([^\]]+)\]\]/g)) assert.ok(hs.has(m[1]), 'リンク先の見出し：' + m[1]);
  }
  return 'guides ✓';
};
