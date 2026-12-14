// テスト用の入口：プラグイン内部の関数を module.exports.__test に並べる（tests/harness.js が読む）
import {
  readRoom,
  amend,
  detach,
  datePlan,
  captureDate,
  captureInfo,
  legacyInfo,
  cleanName,
  foldHost,
  normalizeID,
  ordered,
  favoriteDates,
  setMember,
  dateEvidence,
  findEmbed,
  wikilink,
  metaFor,
  sampleRoom
} from '../src/data.js';
import {L} from '../src/core.js';
import {formatSize} from '../src/ui.js';
import {loadEmojiPack, emojiUrl, emojiPack, emojiPattern, emojiPackIndex} from '../src/emoji.js';
import {guideImages, guideText, guides} from '../src/guides.js';
import {
  safeFileName,
  zipName,
  entryNames,
  saveToFolder,
  writeZip,
  revealLabel,
  shortName
} from '../src/download.js';
import {settleInbox, setInbox} from '../src/inbox.js';
import {crc32} from '../src/zip.js';
import {BrokenNote, imageKind, readProps} from '../src/data.js';
import {
  decodeText,
  detachFile,
  fileDate,
  fileKind,
  fileText,
  parseLog,
  parseStamp,
  spanLabel
} from '../src/files.js';
export const __test = {
  readRoom,
  roomText: L.roomText,
  amend,
  detach,
  datePlan,
  captureDate,
  captureInfo,
  legacyInfo,
  cleanName,
  foldHost,
  normalizeID,
  ordered,
  favoriteDates,
  setMember,
  dateEvidence,
  findEmbed,
  wikilink,
  metaFor,
  sampleRoom,
  formatSize,
  files: {decodeText, detachFile, fileDate, fileKind, fileText, parseLog, parseStamp, spanLabel},
  extra: {
    settleInbox,
    crc32,
    BrokenNote,
    imageKind,
    readProps,
    setInbox,
    loadEmojiPack,
    emojiUrl,
    emojiPack,
    emojiPattern,
    emojiPackIndex,
    guideImages,
    guides,
    guideText,
    safeFileName,
    zipName,
    entryNames,
    saveToFolder,
    writeZip,
    revealLabel,
    shortName
  }
};
