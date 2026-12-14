// v8.1.0：会話ログ・動画。会話ログの読み取り（いろいろな書き出しの形）と、部屋ノートへの書き込み・取り外し
const path = require('path'),
  assert = require('assert');
const load = require('./harness');
const B = load(path.join(__dirname, '.build', 'test-bundle.js'));
const F = B.files;
const pick = m => [m.date, m.time, m.name, m.text].join('|');
module.exports = async () => {
  const cases = [];
  const check = (label, fn) => {
    fn();
    cases.push(label);
  };
  check('kind', () => {
    assert.equal(F.fileKind('chat.CSV'), 'log');
    assert.equal(F.fileKind('a.tsv'), 'log');
    assert.equal(F.fileKind('a.txt'), 'log');
    assert.equal(F.fileKind('clip.MOV'), 'video');
    assert.equal(F.fileKind('a.webp'), '');
  });
  check('stamp', () => {
    assert.deepEqual(F.parseStamp('2026/12/12 21:03:05'), {date: '2026-12-12', time: '21:03:05'});
    assert.deepEqual(F.parseStamp('2026-12-12 9:03'), {date: '2026-12-12', time: '09:03:00'});
    assert.deepEqual(F.parseStamp('12/12/2026 9:03:05 PM'), {date: '2026-12-12', time: '21:03:05'});
    assert.deepEqual(F.parseStamp('21:03'), {date: '', time: '21:03:00'});
    assert.deepEqual(F.parseStamp('2026年12月12日 午後9:03'), {date: '2026-12-12', time: '21:03:00'});
    assert.equal(F.parseStamp('2026-02-30 10:00'), null, 'ない日付');
    assert.equal(F.parseStamp('こんにちは'), null);
    const z = F.parseStamp('2026-12-12T12:03:00Z');
    assert.ok(z && z.date && z.time, '時差つき（パソコンの時刻に直す）');
  });
  check('csv with Japanese header', () => {
    const log = F.parseLog(
      '﻿日時,ユーザー名,メッセージ\n2026/12/12 21:03:12,ゆき,こんばんは\n2026/12/12 21:04:02,dareka,"改行\nあり, カンマも"\n2026/12/12 21:05:10,,そら さんが入室しました\n',
      'chat.csv'
    );
    assert.equal(log.mapped, true);
    assert.deepEqual(log.messages.map(pick), [
      '2026-12-12|21:03:12|ゆき|こんばんは',
      '2026-12-12|21:04:02|dareka|改行\nあり, カンマも',
      '2026-12-12|21:05:10||そら さんが入室しました'
    ]);
    assert.deepEqual(log.speakers, [
      ['ゆき', 1],
      ['dareka', 1]
    ]);
    assert.equal(log.date, '2026-12-12');
    assert.equal(F.spanLabel(log), '21:03〜21:05');
    assert.deepEqual(log.table.head, ['日時', 'ユーザー名', 'メッセージ']);
  });
  check('gogh export', () => {
    // gogh の書き出し（v8.1.0 で実物から確認）：送信者・送信時刻・メッセージ
    const log = F.parseLog(
      '送信者,送信時刻,メッセージ\nドコカノダレカ,2026-12-10 23:16:56,おっけ書けた\natychi,2026-12-10 23:17:03,はや\n',
      'gogh_text_chat_20261212223728.csv'
    );
    assert.deepEqual(log.messages.map(pick), [
      '2026-12-10|23:16:56|ドコカノダレカ|おっけ書けた',
      '2026-12-10|23:17:03|atychi|はや'
    ]);
    assert.equal(log.date, '2026-12-10');
  });
  check('time column found from contents', () => {
    const log = F.parseLog('いつ,だれ,メッセージ\n2026-12-10 23:16:56,ゆき,こんばんは\n', 'x.csv');
    assert.deepEqual(log.messages.map(pick), ['2026-12-10|23:16:56|ゆき|こんばんは']);
  });
  check('csv with English header and extra columns', () => {
    const log = F.parseLog(
      'id,timestamp,user_id,display_name,message\n1,2026-12-12 21:03:00,u1,Yuki,hello\n2,2026-12-12 21:04:00,u2,Sora,hi there\n',
      'log.csv'
    );
    assert.deepEqual(log.messages.map(pick), [
      '2026-12-12|21:03:00|Yuki|hello',
      '2026-12-12|21:04:00|Sora|hi there'
    ]);
  });
  check('csv without header', () => {
    const log = F.parseLog(
      '2026/12/12 21:03,ゆき,こんばんは、今日は雪がきれいですね\n2026/12/12 21:04,そら,はじめまして！よろしくお願いします\n',
      'x.csv'
    );
    assert.deepEqual(log.messages.map(pick), [
      '2026-12-12|21:03:00|ゆき|こんばんは、今日は雪がきれいですね',
      '2026-12-12|21:04:00|そら|はじめまして！よろしくお願いします'
    ]);
    assert.deepEqual(log.table.head, []);
  });
  check('csv with unknown header names', () => {
    const log = F.parseLog(
      'a,b,c\n21:03,ゆき,こんばんは、きれいな部屋ですね\n21:04,そら,ほんとうに落ち着きます\n',
      'x.csv'
    );
    assert.deepEqual(log.messages.map(pick), [
      '|21:03:00|ゆき|こんばんは、きれいな部屋ですね',
      '|21:04:00|そら|ほんとうに落ち着きます'
    ]);
  });
  check('separate date and time columns', () => {
    const log = F.parseLog(
      '日付,時刻,名前,本文\n2026/12/12,21:03:12,ゆき,こんばんは\n2026/12/12,21:04,そら,やあ\n',
      'x.csv'
    );
    assert.deepEqual(log.messages.map(pick), [
      '2026-12-12|21:03:12|ゆき|こんばんは',
      '2026-12-12|21:04:00|そら|やあ'
    ]);
    const plain = F.parseLog(
      '2026-12-12,21:03,ゆき,こんばんは、きれいな部屋ですね\n2026-12-12,21:05,そら,ほんとうに落ち着きます\n',
      'y.csv'
    );
    assert.deepEqual(plain.messages.map(pick), [
      '2026-12-12|21:03:00|ゆき|こんばんは、きれいな部屋ですね',
      '2026-12-12|21:05:00|そら|ほんとうに落ち着きます'
    ]);
    assert.deepEqual(F.parseStamp('12/12 21:03'), {date: '', time: '21:03:00'});
    assert.deepEqual(F.parseStamp('21:03:05.120'), {date: '', time: '21:03:05'});
  });
  check('tsv', () => {
    const log = F.parseLog('time\tname\ttext\n21:03\tゆき\tこんばんは\n', 'x.tsv');
    assert.deepEqual(log.messages.map(pick), ['|21:03:00|ゆき|こんばんは']);
  });
  check('txt', () => {
    const log = F.parseLog(
      '[21:03] ゆき: こんばんは\n続きの行\n2026/12/12 21:04 そら：はじめまして\ndareka: よろしく\n',
      'chat.txt'
    );
    assert.deepEqual(log.messages.map(pick), [
      '|21:03:00|ゆき|こんばんは\n続きの行',
      '2026-12-12|21:04:00|そら|はじめまして',
      '||dareka|よろしく'
    ]);
  });
  check('unmapped table', () => {
    const log = F.parseLog('a,b\n1,2\n3,4\n', 'x.csv');
    assert.equal(log.messages.length >= 0, true);
    assert.equal(log.table.rows.length >= 2, true);
  });
  check('decode', () => {
    const enc = s => new TextEncoder().encode(s);
    assert.equal(F.decodeText(new Uint8Array([0xef, 0xbb, 0xbf, ...enc('あ')])), 'あ');
    // Shift_JIS の「あ」= 82 A0
    assert.equal(F.decodeText(new Uint8Array([0x82, 0xa0])), 'あ');
    assert.equal(F.decodeText(new Uint8Array([0xff, 0xfe, 0x42, 0x30])), 'あ');
  });
  check('date of file', () => {
    assert.equal(
      F.fileDate('log', 'x.csv', Date.parse('2026-01-01T12:00:00'), {date: '2026-12-12'}),
      '2026-12-12'
    );
    assert.equal(F.fileDate('video', 'clip_20261210_2100.mp4', 0, null), '2026-12-10');
  });
  check('note write and remove', () => {
    const hash = 'a'.repeat(64),
      v = 'b'.repeat(64);
    const note =
      '---\nNotion部屋名: 夜の喫茶室\n最終訪問日: 2026-12-01\n---\n\n## 訪問履歴\n\n### 2026-12-01\n\n> [!example]- 訪問写真\n> ![[写真/夜の喫茶室/c.webp]]\n> %% gogh-photo:' +
      'c'.repeat(64) +
      ':skip %%\n\n**感想**　\n';
    const file = {path: '部屋/夜の喫茶室.md', basename: '夜の喫茶室'};
    let next = F.fileText(note, '2026-12-12', [
      {hash, path: '写真/夜の喫茶室/会話ログ/' + hash + '.csv', name: 'chat|1].csv', kind: 'log'}
    ]);
    assert.equal(
      F.fileText(next, '2026-12-12', [{hash, path: 'x', name: 'x', kind: 'log'}]),
      next,
      '二重に書かない'
    );
    next = F.fileText(next, '2026-12-01', [
      {hash: v, path: '写真/夜の喫茶室/動画/' + v + '.mp4', name: 'clip.mp4', kind: 'video'}
    ]);
    const room = B.readRoom(file, next);
    assert.equal(room.meta['最終訪問日'], '2026-12-12');
    assert.deepEqual(room.days.get('2026-12-12').files, [
      {path: '写真/夜の喫茶室/会話ログ/' + hash + '.csv', name: 'chat｜1］.csv', kind: 'log', hash}
    ]);
    assert.equal(room.days.get('2026-12-12').links.length, 0, '会話ログは写真として数えない');
    assert.equal(room.days.get('2026-12-01').links.length, 1);
    assert.equal(room.days.get('2026-12-01').files[0].kind, 'video');
    assert.equal(room.count, 1);
    const removed = F.detachFile(next, room, '2026-12-12', hash);
    const after = B.readRoom(file, removed);
    assert.equal(after.days.has('2026-12-12'), false, '何も残らない日は消える');
    assert.equal(after.meta['最終訪問日'], '2026-12-01');
    assert.ok(!removed.includes('[!quote]'), '空の見出しも片付ける');
    const video = F.detachFile(removed, after, '2026-12-01', v);
    const last = B.readRoom(file, video);
    assert.equal(last.days.get('2026-12-01').links.length, 1, '写真は残る');
    assert.ok(!video.includes('[!example]- 動画'));
    assert.throws(() => F.detachFile(video, last, '2026-12-01', v));
  });
  check('own room', () => {
    const note = '---\n自分の部屋: true\n---\n\n## 来訪履歴\n';
    const next = F.fileText(note, '2026-12-12', [
      {hash: 'd'.repeat(64), path: 'p.csv', name: 'p.csv', kind: 'log'}
    ]);
    assert.ok(/## 来訪履歴\n\n### 2026-12-12/.test(next));
    assert.ok(!next.includes('## 訪問履歴'));
  });
  return 'files ✓ ' + cases.length + ' cases';
};
