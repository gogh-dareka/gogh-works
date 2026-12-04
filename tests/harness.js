// Loads a gogh days main.js outside Obsidian with stubs and returns its internal pure functions.
const vm = require('vm'),
  fs = require('fs'),
  path = require('path'),
  YAML = require('yaml');
module.exports = function load(file) {
  class Base {
    constructor() {}
  }
  const obsidian = {
    Plugin: Base,
    ItemView: Base,
    Modal: Base,
    Notice: class {
      constructor(m) {
        (globalThis.__notices ||= []).push(m);
      }
    },
    PluginSettingTab: Base,
    Setting: Base,
    TFile: class {},
    requestUrl: async () => {
      throw Error('offline');
    },
    parseYaml: s => YAML.parse(s),
    normalizePath: p =>
      String(p)
        .replace(/[\\/]+/g, '/')
        .replace(/^\/|\/$/g, '')
        .normalize('NFC') || '/',
    TFolder: class {},
    stringifyYaml: o => YAML.stringify(o),
    setIcon() {},
    apiVersion: '1.9.0',
    requireApiVersion: () => true
  };
  const req = n => (n === 'obsidian' ? obsidian : n === 'electron' ? {shell: {}} : require(n));
  const raw = fs.readFileSync(file, 'utf8');
  const built =
    /__test\b/.test(raw.slice(-4000)) ||
    /export const __test|__test:/.test(raw.slice(0, 20000) + raw.slice(-20000));
  // 古い main.js（テスト用の出入口がないビルド）には、名前で関数を取り出すコードを足す。ないものは undefined
  const names =
    'readRoom amend detach datePlan captureDate captureInfo legacyInfo cleanName foldHost normalizeID ordered favoriteDates setMember dateEvidence findEmbed wikilink metaFor sampleRoom formatSize'.split(
      ' '
    );
  const extra = 'loadEmojiPack emojiUrl emojiPack emojiPattern emojiPackIndex'.split(' ');
  const pick = list => list.map(n => n + ':typeof ' + n + "!=='undefined'?" + n + ':undefined').join(',');
  const code = built
    ? raw
    : raw +
      '\n;module.exports.__test={' +
      pick(names) +
      ",roomText:typeof L!=='undefined'?L.roomText:undefined,extra:{" +
      pick(extra) +
      '}};';
  const module = {exports: {}};
  vm.runInNewContext(
    code,
    {
      module,
      exports: module.exports,
      require: req,
      console,
      Buffer,
      process,
      URL,
      Blob,
      Response,
      DecompressionStream,
      atob,
      setTimeout,
      clearTimeout,
      setImmediate,
      TextEncoder,
      TextDecoder
    },
    {filename: path.basename(file)}
  );
  return module.exports.__test;
};
