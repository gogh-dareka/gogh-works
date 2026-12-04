// 無圧縮（Stored）の ZIP を書く小さな処理（8.0.1。JSZip の代わり）。
// - 写真はもともと圧縮されているので圧縮しない。1枚ずつ読みながら書き出し、数百枚でもメモリに溜めない
// - 中身を1回だけ読むため、各写真のあとに「データ記述子」（CRC とサイズ）を置く（ZIP の決まりにある形。JSZip もこの形だった）
// - 名前は UTF-8（日本語のファイル名もそのまま）。合計 4GB までの ZIP（それ以上は ZIP64 が要るので止める）
const fs = require('fs');

const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
// CRC-32（ZIP と同じ）。続きから計算するときは前の値を渡す
export function crc32(bytes, crc = 0) {
  let c = ~crc >>> 0;
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return ~c >>> 0;
}
// 日時を ZIP（MS-DOS）の形に。1980 年より前は 1980-01-01 にする
function dosTime(date) {
  const d = date instanceof Date && !isNaN(date) && date.getFullYear() >= 1980 ? date : new Date(1980, 0, 1);
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    day: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  };
}
// 日本語などの名前には、Info-ZIP の「Unicode の名前」の追加欄（0x7075）も付ける（JSZip と同じ。古い展開ソフト向け）
function unicodeExtra(name) {
  if (!/[^\x20-\x7e]/.test(name.toString('latin1'))) return Buffer.alloc(0);
  const extra = Buffer.alloc(9);
  extra.writeUInt16LE(0x7075, 0);
  extra.writeUInt16LE(5 + name.length, 2);
  extra.writeUInt8(1, 4);
  extra.writeUInt32LE(crc32(name), 5);
  return Buffer.concat([extra, name]);
}
const LIMIT = 0xffffffff;
const FLAGS = 0x0008 | 0x0800; // データ記述子あり・名前は UTF-8

// entries：{name, full, mtime} の配列。dest に ZIP を書く。onProgress(書き始めた写真の番号)
export async function writeStoredZip(entries, dest, onProgress = () => {}) {
  const out = fs.createWriteStream(dest);
  let offset = 0,
    failed = null;
  out.on('error', e => (failed = e));
  const write = buf =>
    new Promise((resolve, reject) => {
      if (failed) return reject(failed);
      offset += buf.length;
      if (out.write(buf)) resolve();
      else out.once('drain', resolve);
    });
  const central = [];
  for (const [i, entry] of entries.entries()) {
    onProgress(i);
    const name = Buffer.from(entry.name, 'utf8'),
      extra = unicodeExtra(name);
    const {time, day} = dosTime(entry.mtime ? new Date(entry.mtime) : new Date());
    const start = offset;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // 必要な版 2.0
    local.writeUInt16LE(FLAGS, 6);
    local.writeUInt16LE(0, 8); // 無圧縮
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(day, 12);
    // CRC とサイズは 0（あとのデータ記述子に書く）
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(extra.length, 28);
    await write(local);
    await write(name);
    await write(extra);
    let crc = 0,
      size = 0;
    for await (const chunk of fs.createReadStream(entry.full)) {
      crc = crc32(chunk, crc);
      size += chunk.length;
      await write(chunk);
    }
    if (size >= LIMIT || offset >= LIMIT) throw Error('ZIP が 4GB を超えるため、まとめられません。');
    const descriptor = Buffer.alloc(16);
    descriptor.writeUInt32LE(0x08074b50, 0);
    descriptor.writeUInt32LE(crc, 4);
    descriptor.writeUInt32LE(size, 8);
    descriptor.writeUInt32LE(size, 12);
    await write(descriptor);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0);
    head.writeUInt16LE(20, 4); // 作った版 2.0（MS-DOS）
    head.writeUInt16LE(20, 6);
    head.writeUInt16LE(FLAGS, 8);
    head.writeUInt16LE(0, 10);
    head.writeUInt16LE(time, 12);
    head.writeUInt16LE(day, 14);
    head.writeUInt32LE(crc, 16);
    head.writeUInt32LE(size, 20);
    head.writeUInt32LE(size, 24);
    head.writeUInt16LE(name.length, 28);
    head.writeUInt16LE(extra.length, 30);
    head.writeUInt32LE(start, 42);
    central.push(head, name, extra);
  }
  const dirStart = offset;
  for (const part of central) await write(part);
  const dirSize = offset - dirStart;
  if (entries.length > 0xffff || offset >= LIMIT) throw Error('ZIP が大きすぎるため、まとめられません。');
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(dirSize, 12);
  end.writeUInt32LE(dirStart, 16);
  await write(end);
  await new Promise((resolve, reject) => {
    if (failed) return reject(failed);
    out.end(resolve);
    out.once('error', reject);
  });
}
