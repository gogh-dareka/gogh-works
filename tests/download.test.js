// 写真の保存：ファイル名の安全化、ZIP の名前、重なった名前の連番、1枚のコピーと複数枚の ZIP（無圧縮）
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  assert = require('assert'),
  {execFileSync} = require('child_process');
const load = require('./harness');
const T = load(path.join(__dirname, '.build', 'test-bundle.js')).extra;
module.exports = async () => {
  // ファイル名に使えない記号は _ に置き換える
  assert.equal(T.safeFileName('夜の喫茶室: 2F'), '夜の喫茶室_ 2F');
  assert.equal(T.safeFileName('a/b\\c:d*e?f"g<h>i|j'), 'a_b_c_d_e_f_g_h_i_j');
  assert.equal(T.safeFileName('  末尾の点...  '), '末尾の点');
  assert.equal(T.safeFileName('CON'), 'CON_');
  assert.equal(T.safeFileName('///', ''), '___');
  assert.equal(T.safeFileName('', 'fallback'), 'fallback');
  assert.equal([...T.safeFileName('あ'.repeat(200))].length, 80);
  // ZIP の名前
  const now = new Date(2026, 11, 1);
  assert.equal(T.zipName(12, '夜の喫茶室: 2F', now, 'ja'), 'gogh-days_夜の喫茶室_ 2F_12枚.zip');
  assert.equal(T.zipName(12, '', now, 'ja'), 'gogh-days_20261201_12枚.zip');
  assert.equal(T.zipName(3, 'Night Café', now, 'en'), 'gogh-days_Night Café_3photos.zip');
  assert.equal(T.zipName(3, '', now, 'en'), 'gogh-days_20261201_3photos.zip');
  assert.equal(T.zipName(2, '...', now, 'ja'), 'gogh-days_20261201_2枚.zip');
  // ZIP の中で名前が重なったときだけ _2, _3（大文字・小文字の違いも重なりとみなす）
  assert.deepEqual(T.entryNames(['a.webp', 'b.webp', 'a.webp', 'A.webp', 'a_2.webp']), [
    'a.webp',
    'b.webp',
    'a_2.webp',
    'A_3.webp',
    'a_2_2.webp'
  ]);
  // 保存：1枚は元のファイルのまま、同じ名前があれば _2
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gogh-days-save-'));
  const src = path.join(root, 'vault'),
    out = path.join(root, 'Downloads');
  fs.mkdirSync(path.join(src, 'x'), {recursive: true});
  fs.mkdirSync(path.join(src, 'y'), {recursive: true});
  const files = [
    ['x/photo.webp', Buffer.alloc(300000, 1)],
    ['y/photo.webp', Buffer.alloc(200000, 2)],
    ['x/other.jpg', Buffer.from('jpeg-bytes')]
  ].map(([rel, data]) => {
    fs.writeFileSync(path.join(src, rel), data);
    return {name: path.basename(rel), full: path.join(src, rel), mtime: Date.now(), data};
  });
  const one = await T.saveToFolder([files[0]], out);
  assert.equal(path.basename(one), 'photo.webp');
  assert.ok(fs.readFileSync(one).equals(files[0].data), '中身がそのまま');
  const again = await T.saveToFolder([files[0]], out);
  assert.equal(path.basename(again), 'photo_2.webp', '上書きしない');
  // 複数枚：ZIP。名前が重なった写真は _2。中身は元と同じ、無圧縮
  const progress = [];
  const zip = await T.saveToFolder(files, out, 'ひみつの書斎', n => progress.push(n));
  assert.match(path.basename(zip), /^gogh-days_ひみつの書斎_3(枚|photos)\.zip$/);
  assert.ok(!fs.existsSync(zip + '.part'), '書きかけのファイルが残らない');
  const list = execFileSync('unzip', ['-v', zip]).toString();
  assert.match(list, /photo\.webp/);
  assert.match(list, /photo_2\.webp/);
  assert.match(list, /other\.jpg/);
  assert.ok(!/Defl/.test(list), '無圧縮（Stored）');
  const x = path.join(root, 'unzipped');
  execFileSync('unzip', ['-q', zip, '-d', x]);
  assert.ok(fs.readFileSync(path.join(x, 'photo.webp')).equals(files[0].data));
  assert.ok(fs.readFileSync(path.join(x, 'photo_2.webp')).equals(files[1].data));
  assert.ok(fs.readFileSync(path.join(x, 'other.jpg')).equals(files[2].data));
  assert.equal(progress[progress.length - 1], 3);
  // 8.0.1：自前の ZIP（JSZip の代わり）。CRC が正しく（unzip -t）、ほかの道具でも読め、日本語の名前もそのまま
  assert.equal(T.crc32(Buffer.from('123456789')), 0xcbf43926, 'CRC-32 の検査値');
  assert.match(execFileSync('unzip', ['-t', zip]).toString(), /No errors detected/);
  const ja = path.join(src, 'x', '星見の喫茶室_2026-11-29.webp');
  fs.writeFileSync(ja, Buffer.alloc(5000, 7));
  const zipJa = await T.saveToFolder(
    [files[2], {name: path.basename(ja), full: ja, mtime: Date.now()}],
    out,
    ''
  );
  const names = execFileSync('python3', [
    '-c',
    'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);print("\\n".join(i.filename+" "+str(i.compress_type)+" "+str(i.flag_bits) for i in z.infolist()));z.testzip() is None or sys.exit(1)',
    zipJa
  ]).toString();
  assert.match(names, /^other\.jpg 0 2056$/m, '無圧縮・データ記述子・UTF-8 の印');
  assert.match(names, /^星見の喫茶室_2026-11-29\.webp 0 2056$/m, '日本語の名前');
  // 0枚は作らない（呼ぶ側で1枚以上）。空の ZIP でも壊れない
  const empty = path.join(root, 'empty.zip');
  await T.writeZip([], empty);
  assert.equal(fs.statSync(empty).size, 22, '空の ZIP は終わりの記録だけ');
  const zip2 = await T.saveToFolder(files, out, 'ひみつの書斎');
  assert.match(path.basename(zip2), /_2\.zip$/, '同じ名前の ZIP は _2');
  // 通知に出す長い名前は真ん中を省く
  assert.equal(T.shortName('photo.webp'), 'photo.webp');
  const hash = '5ddf6d1627b3c9e8a41f0e2d7c6b5a49380217fe6d5c4b3a2918f7e6290124cd.webp';
  assert.equal(T.shortName(hash), '5ddf6d16…0124cd.webp');
  assert.equal(T.shortName('abcdefghijklmnopqr.jpg'), 'abcdefghijklmnopqr.jpg');
  // OS ごとの「表示」ボタン
  assert.equal(T.revealLabel('darwin'), 'Finderで表示');
  assert.equal(T.revealLabel('win32'), 'エクスプローラーで表示');
  assert.equal(T.revealLabel('linux'), 'ファイルマネージャーで表示');
  fs.rmSync(root, {recursive: true, force: true});
  return 'download ✓';
};
