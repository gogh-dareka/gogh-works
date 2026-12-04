// v7.4.1：写真を入れるフォルダの初期値を「圧縮済み」から「記録待ち」に変えたときの移行。
// 今使っている人（設定ファイルがある人）のフォルダは変えない。新しく入れた人でも「圧縮済み」に写真があれば引き継ぐ。
// どの場合もフォルダ名をそのまま保存する（空欄で初期値を表さない。前の版に戻しても同じフォルダを使うため）
const path = require('path'),
  assert = require('assert');
const load = require('./harness');
const T = load(path.join(__dirname, '.build', 'test-bundle.js')).extra;
const plugin = (cfg, legacyFiles) => {
  const saved = [];
  return {
    cfg,
    saved,
    persist: async () => saved.push(JSON.parse(JSON.stringify(cfg))),
    folder: async () => {},
    invalidateCount: () => {},
    app: {
      vault: {
        getFolderByPath: p => {
          assert.strictEqual(p, '圧縮済み');
          return legacyFiles ? {children: legacyFiles.map(name => ({name}))} : null;
        }
      }
    }
  };
};
module.exports = async () => {
  const cases = [
    [
      '今使っている人（初期値のまま＝空欄）は「圧縮済み」で固定',
      {inbox: ''},
      {inbox: ''},
      null,
      '圧縮済み',
      true
    ],
    ['とても古い設定（inbox がない）も「圧縮済み」で固定', {}, {}, null, '圧縮済み', true],
    [
      '自分で選んだフォルダは変えない',
      {inbox: 'gogh/写真箱'},
      {inbox: 'gogh/写真箱'},
      ['a.webp'],
      'gogh/写真箱',
      false
    ],
    ['新しく入れた人は「記録待ち」', {}, null, null, '記録待ち', true],
    [
      '新しく入れた人でも「圧縮済み」に写真があれば引き継ぐ',
      {},
      null,
      ['20261201203000.webp', 'メモ.md'],
      '圧縮済み',
      true
    ],
    ['「圧縮済み」があっても写真がなければ「記録待ち」', {}, null, ['メモ.md'], '記録待ち', true]
  ];
  for (const [label, cfg, saved, legacy, want, writes] of cases) {
    const p = plugin({...cfg}, legacy);
    const wrote = await T.settleInbox(p, saved);
    assert.strictEqual(p.cfg.inbox, want, label);
    assert.strictEqual(wrote, writes, label + '（保存）');
    if (writes) assert.strictEqual(p.saved.at(-1).inbox, want, label + '（保存した値）');
  }
  // 2回目の起動では何もしない
  const again = plugin({inbox: '記録待ち'}, null);
  assert.strictEqual(await T.settleInbox(again, null), false);
  // 設定で初期値と同じフォルダを選んでも、空欄ではなく名前を保存する
  const chosen = plugin({inbox: '圧縮済み'}, null);
  await T.setInbox(chosen, '記録待ち');
  assert.strictEqual(chosen.saved.at(-1).inbox, '記録待ち');
  await T.setInbox(chosen, '');
  assert.strictEqual(chosen.saved.at(-1).inbox, '記録待ち', '空欄で選んだら初期値の名前を保存');
  return 'inbox ✓ ' + (cases.length + 3) + ' cases';
};
