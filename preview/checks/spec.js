// 確定した見た目・振る舞い（DEVELOPMENT.md「確定した仕様」）を、各チェックの結果に当てて判定する。
// rules：[仕様の説明, 結果 R を受け取って true／false を返す関数] の配列。外れた仕様を並べ、終了コード 1 にする。
module.exports = function verdict(name, R, rules) {
  const failed = [];
  for (const [label, ok] of rules) {
    let pass = false;
    try {
      pass = !!ok(R);
    } catch {}
    if (!pass) failed.push(label);
  }
  console.log(JSON.stringify(R, null, 1));
  console.log(`${name}: ${rules.length - failed.length}/${rules.length} の仕様を満たしています`);
  for (const f of failed) console.log('  ✗ ' + f);
  if (failed.length) process.exitCode = 1;
  return failed;
};
