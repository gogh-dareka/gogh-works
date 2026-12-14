// npm test：ノートの読み書きに関わる関数の結果を、保存済みの期待値（snapshots/notes.json）と比べる。
// 意図して結果を変えたときは `npm test -- --update` で期待値を更新し、差分をレビューしてからコミットする。
const fs = require('fs'),
  path = require('path');
const load = require('./harness');
const cases = require('./cases');
const T = load(path.join(__dirname, '.build', 'test-bundle.js'));
const snapFile = path.join(__dirname, 'snapshots', 'notes.json');
const results = {};
cases((label, fn) => {
  try {
    results[label] = JSON.stringify(fn(T));
  } catch (e) {
    results[label] = 'THROW ' + e.message;
  }
});
if (process.argv.includes('--update')) {
  fs.mkdirSync(path.dirname(snapFile), {recursive: true});
  fs.writeFileSync(snapFile, JSON.stringify(results, null, 1) + '\n');
  console.log('updated', Object.keys(results).length, 'snapshots');
  process.exit(0);
}
const expected = JSON.parse(fs.readFileSync(snapFile, 'utf8'));
let bad = 0;
for (const k of new Set([...Object.keys(expected), ...Object.keys(results)]))
  if (expected[k] !== results[k]) {
    bad++;
    console.log(
      '✗',
      k,
      '\n  expected:',
      String(expected[k]).slice(0, 300),
      '\n  actual:  ',
      String(results[k]).slice(0, 300)
    );
  }
console.log(bad ? bad + ' failed' : 'notes ✓ ' + Object.keys(results).length + ' passed');
require('./guides.test.js')()

  .then(m => {
    console.log(m);
    return require('./download.test.js')();
  })
  .then(m => {
    console.log(m);
    return require('./inbox.test.js')();
  })
  .then(m => {
    console.log(m);
    return require('./robust.test.js')();
  })
  .then(m => {
    console.log(m);
    return require('./files.test.js')();
  })
  .then(
    m => {
      console.log(m);
      process.exit(bad ? 1 : 0);
    },
    e => {
      console.log('✗', e.stack || e.message);
      process.exit(1);
    }
  );
