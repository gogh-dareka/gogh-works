// 2つのビルド（例：前のリリースの main.js と新しいビルド）で同じノート操作を行い、結果を比べる。
// node tests/compare.js 古いmain.js 新しいmain.js   （意図した違いは INTENDED='名前|名前' で除外）
const load = require('./harness');
const cases = require('./cases');
const [, , oldFile, newFile] = process.argv;
const A = load(oldFile),
  B = load(newFile);
const ops = [];
cases((label, fn) => {
  let a, b;
  try {
    a = JSON.stringify(fn(A));
  } catch (e) {
    a = 'THROW ' + e.message;
  }
  try {
    b = JSON.stringify(fn(B));
  } catch (e) {
    b = 'THROW ' + e.message;
  }
  ops.push([label, a === b, a, b]);
});
const intended = new Set((process.env.INTENDED || '').split('|').filter(Boolean));
const bad = ops.filter(o => !o[1] && !intended.has(o[0]));
for (const o of ops.filter(o => !o[1] && intended.has(o[0])))
  console.log('intended change:', o[0], o[2], '→', o[3]);
console.log(ops.length + ' checks, ' + (ops.length - bad.length) + ' identical');
for (const [l, , a, b] of bad)
  console.log('MISMATCH', l, '\n old:', a.slice(0, 300), '\n new:', b.slice(0, 300));
process.exit(bad.length ? 1 : 0);
