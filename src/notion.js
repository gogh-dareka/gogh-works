import {Modal, stringifyYaml} from 'obsidian';
import {DIR, K, dayPattern, formats} from './constants.js';
import {L} from './core.js';
import {captureDate, captureInfo, safeFileName} from './data.js';
import {tr} from './i18n.js';
import {action, chooseFile, dialog, el, input} from './ui.js';

export class NotionImport extends Modal {
  // onDone：取り込みを終えるか閉じたときに呼ぶ（初回ガイドから開いたときは、このあと「使い方」を開く）
  constructor(p, {onDone} = {}) {
    super(p.app);
    this.p = p;
    this.onDone = onDone;
  }
  onClose() {
    this.onDone?.();
  }
  onOpen() {
    const {body, foot} = dialog(this, tr('Notionの記録を取り込む'));
    el(
      body,
      'p',
      tr('「MarkdownとCSV」で書き出したZIPを展開し、画像と部屋ページを含む外側のフォルダを選んでください。')
    );
    this.modalEl.classList.add('gj5-import');
    const picker = chooseFile(body, tr('展開したフォルダを選ぶ'), true);
    const status = el(body, 'p', tr('部屋IDの項目があるページを検索します。'));
    const list = el(body, 'div');
    const rows = [],
      files = new Map();
    const key = s => s.normalize('NFC');
    const submit = action(
      foot,
      tr('選んだ部屋を取り込む'),
      async () => {
        submit.disabled = true;
        picker.disabled = true;
        let saved = 0,
          missing = 0;
        try {
          for (const row of rows.filter(r => r.ck.checked)) {
            const v = this.app.vault;
            const title = Array.from(safeFileName(row.title)).slice(0, 80).join('');
            const folder = DIR.photos + '/Notion/' + row.sourceId;
            let path = DIR.rooms + '/' + title + '.md';
            if (v.getAbstractFileByPath(path)) path = DIR.rooms + '/' + title + '（' + row.sourceId + '）.md';
            if (
              v.getAbstractFileByPath(path) ||
              (await this.p.rooms()).some(r => r.meta[K.notionSource] === row.sourceId)
            )
              continue;
            let section = '',
              groups = new Map();
            const metadata = {[K.roomName]: row.title, [K.roomId]: row.id, [K.notionSource]: row.sourceId};
            const description = row.text.match(/^(?:説明|ルーム説明|部屋の説明)[:：]\s*(.+)$/m);
            if (description) metadata[K.description] = description[1];
            for (const line of row.text.split(/\r?\n/)) {
              if (/^#{1,6}\s/.test(line)) {
                section = '';
                const h = line.replace(/^#+\s*/, '').trim();
                const date = h.match(/(20\d{2})[年/.-](\d{1,2})[月/.-](\d{1,2})/);
                if (date)
                  section = /[〜～~]/.test(h)
                    ? h
                    : date[1] + '-' + date[2].padStart(2, '0') + '-' + date[3].padStart(2, '0');
              }
              for (const m of line.matchAll(/!\[[^\]]*\]\(<?([^)>]+)>?\)/g)) {
                let rel = m[1];
                try {
                  rel = decodeURIComponent(rel);
                } catch {}
                const parts = row.file.webkitRelativePath.split('/').slice(0, -1);
                for (const part of rel.split('/')) {
                  if (part === '..') parts.pop();
                  else if (part && part !== '.') parts.push(part);
                }
                const f = files.get(key(parts.join('/')));
                if (!f || !formats.test(f.name)) {
                  missing++;
                  continue;
                }
                const bytes = await f.arrayBuffer();
                const hash = L.hashOf(bytes);
                await this.p.folder(folder);
                const dest = folder + '/' + hash + '.' + f.name.split('.').pop().toLowerCase();
                if (!v.getAbstractFileByPath(dest)) await v.createBinary(dest, bytes);
                const ranged = /[〜～~]/.test(section),
                  dated = /20\d{6}/.test(f.name);
                const d =
                  (!ranged && section) ||
                  (dated ? captureDate(f.name, f.lastModified) : section || tr('日付未確認'));
                if (!metadata[K.photoInfo]) metadata[K.photoInfo] = {};
                metadata[K.photoInfo][dest] = captureInfo(f.name, f.lastModified);
                if (!groups.has(d)) groups.set(d, new Set());
                groups.get(d).add(dest);
                if (metadata[K.cover] == null) metadata[K.cover] = '[[' + dest + ']]';
              }
            }
            const latest = [...groups.keys()]
              .filter(d => dayPattern.test(d))
              .sort()
              .at(-1);
            if (latest) metadata[K.lastVisit] = latest;
            const content = [...groups]
              .map(([d, paths]) => '### ' + d + '\n\n' + [...paths].map(s => '![[' + s + ']]').join('\n\n'))
              .join('\n\n');
            await this.p.folder(DIR.rooms);
            await v.create(
              path,
              '---\n' +
                stringifyYaml(metadata) +
                '---\n\n## 訪問履歴\n\n' +
                content +
                '\n\n## Notion原文\n\n' +
                row.text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '$1') +
                '\n'
            );
            saved++;
          }
          status.textContent = tr('{0}部屋を追加しました。未解決の画像は{1}件です。', saved, missing);
          await this.p.refresh();
        } finally {
          picker.disabled = false;
          submit.disabled = false;
        }
      },
      'mod-cta'
    );
    submit.disabled = true;
    picker.onchange = async () => {
      submit.disabled = true;
      rows.length = 0;
      files.clear();
      list.replaceChildren();
      try {
        for (const f of picker.files) files.set(key(f.webkitRelativePath), f);
        const existing = new Set((await this.p.rooms()).map(r => r.meta[K.notionSource]));
        for (const f of files.values()) {
          if (!/\.md$/i.test(f.name)) continue;
          const text = await f.text();
          const id = text.match(
            /^(?:マルチルーム\s*ID|ルーム\s*ID|部屋\s*ID|Room\s*ID)\s*[:：][ \t]*(.*)$/im
          );
          if (!id) continue;
          const title = text.match(/^#\s+(.+)$/m)?.[1]?.trim() || f.name.replace(/\.md$/i, '');
          const sourceId =
            f.name.match(/([0-9a-f]{32})\.md$/i)?.[1] ||
            L.hashOf(Buffer.from(f.webkitRelativePath)).slice(0, 24);
          if (existing.has(sourceId)) continue;
          const label = el(list, 'label', '', 'gj-import-row');
          const ck = input(label, 'checkbox', '', title);
          ck.checked = true;
          label.append(title);
          rows.push({file: f, title, text, id: id[1].trim(), sourceId, ck});
        }
        const buttons = el(list, 'div', '', 'gj5-row');
        list.prepend(buttons);
        const update = () => {
          const n = rows.filter(r => r.ck.checked).length;
          submit.textContent = tr('選んだ{0}部屋を取り込む', n);
          submit.disabled = !n;
        };
        action(buttons, tr('全{0}件を選択', rows.length), () => {
          for (const r of rows) r.ck.checked = true;
          update();
        });
        action(buttons, tr('すべて解除'), () => {
          for (const r of rows) r.ck.checked = false;
          update();
        });
        for (const r of rows) r.ck.onchange = update;
        update();
        status.textContent = tr(
          '{0}件の部屋候補。チェックした部屋と本文中の画像をコピーします。',
          rows.length
        );
        submit.disabled = !rows.length;
      } catch (e) {
        status.textContent = e.message;
      }
    };
  }
}
