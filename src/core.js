import {K, inboxDir} from './constants.js';
import {tr} from './i18n.js';

export const L = (() => {
  const {
    Plugin,
    Modal,
    Notice,
    PluginSettingTab,
    Setting,
    TFile,
    requestUrl,
    parseYaml,
    stringifyYaml
  } = require('obsidian');
  const {createHash} = require('crypto');

  const imageFile = f => f instanceof TFile && /^(png|jpe?g|webp)$/i.test(f.extension);
  const queued = f => imageFile(f) && f.parent?.path === inboxDir();
  // 写真を入れるフォルダに入った会話ログ・動画（v8.1.0）
  const queuedFile = f =>
    f instanceof TFile &&
    /^(csv|tsv|txt|mp4|mov|webm|m4v)$/i.test(f.extension) &&
    f.parent?.path === inboxDir();
  function localDay(ms) {
    const d = new Date(ms);
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0')
    ].join('-');
  }
  const hashOf = buf => createHash('sha256').update(Buffer.from(buf)).digest('hex');
  function roomText(text, date, rows) {
    const fm = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
    let props = {};
    if (fm)
      try {
        props = parseYaml(fm[1]) || {};
      } catch {
        throw Error(tr('ノートのプロパティが読めません。ノートを開いて直してください。'));
      }
    let body = fm ? text.slice(fm[0].length) : text;
    const fresh = rows.filter(r => !text.includes('gogh-photo:' + r.hash + ':'));
    if (!fresh.length) return text;
    const prev = props[K.lastVisit];
    const prior = prev instanceof Date ? prev.toISOString().slice(0, 10) : String(prev || '');
    props[K.lastVisit] = prior > date ? prior : date;
    if (!props[K.cover]) props[K.cover] = fresh[0].cover;
    let block =
      '\n> [!example]- 訪問写真\n' +
      fresh
        .map(
          r => '> ' + r.embed + '\n> %% gogh-photo:' + r.hash + ':' + (r.reference ? 'ref' : 'skip') + ' %%'
        )
        .join('\n') +
      '\n\n';
    if (!/^## 訪問履歴\s*$/m.test(body)) body += '\n## 訪問履歴\n';
    const section = /^## 訪問履歴[^\S\n]*\n([\s\S]*?)(?=^#{1,2} |(?![\s\S]))/m;
    body = body.replace(section, (full, inside) => {
      const day = new RegExp('^### ' + date + '[^\\S\\n]*(?:\\n|$)', 'm');
      return (
        '## 訪問履歴\n' +
        (day.test(inside)
          ? inside.replace(day, m => m + block)
          : '\n### ' + date + '\n' + block + '**感想**　\n\n' + inside)
      );
    });
    return '---\n' + stringifyYaml(props).trimEnd() + '\n---\n' + body;
  }
  return {roomText, hashOf, localDay, imageFile, queued, queuedFile};
})();
