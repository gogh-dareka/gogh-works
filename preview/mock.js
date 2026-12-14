// Minimal stand-in for the Obsidian API so main.js can run in a browser.
window.process = {platform: 'darwin'};
(function () {
  window.activeDocument = document;
  const state = (window.__state = {
    notes: {},
    bin: {},
    folders: new Set(['部屋', '写真', 'ホスト', '圧縮済み']),
    files: new Map(),
    leaves: [],
    views: {},
    plugin: null
  });
  HTMLElement.prototype.setText = function (t) {
    this.textContent = t;
  };
  HTMLElement.prototype.empty = function () {
    this.replaceChildren();
  };
  DocumentFragment.prototype.setText = HTMLElement.prototype.setText;
  class TAbstractFile {}
  class TFile extends TAbstractFile {
    constructor(path) {
      super();
      this.path = path;
      this.name = path.split('/').pop();
      this.basename = this.name.replace(/\.[^.]+$/, '');
      this.extension = (this.name.match(/\.([^.]+)$/) || [])[1] || '';
      const dir = path.split('/').slice(0, -1).join('/');
      this.parent = {path: dir};
      this.stat = {mtime: 1, size: (state.notes[path] || '').length || 250000, ctime: 1};
    }
  }
  class TFolder extends TAbstractFile {
    constructor(path) {
      super();
      this.path = path;
      this.name = path.split('/').pop();
    }
    get children() {
      const all = [...Object.keys(state.notes), ...Object.keys(state.bin)];
      return all.filter(x => x.split('/').slice(0, -1).join('/') === this.path).map(file);
    }
  }
  const file = p => {
    if (!state.files.has(p)) state.files.set(p, new TFile(p));
    return state.files.get(p);
  };
  const YAMLp = s => window.YAML.parse(s) || {},
    YAMLs = o => window.YAML.stringify(o);
  const vault = {
    adapter: {
      getBasePath: () => '/vault',
      // 設定ファイルの控えを残す（壊れた data.json のとき）
      copy: async (from, to) => (window.__copied ||= []).push([from, to])
    },
    configDir: '.obsidian',
    getMarkdownFiles: () => Object.keys(state.notes).map(file),
    getAllLoadedFiles: () => {
      const files = [...Object.keys(state.notes), ...Object.keys(state.bin)];
      const dirs = new Set(state.folders);
      for (const f of files) {
        const parts = f.split('/');
        for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'));
      }
      return [...[...dirs].map(d => new TFolder(d)), ...files.map(file)];
    },
    getFiles: () => [...Object.keys(state.notes), ...Object.keys(state.bin)].map(file),
    getFolderByPath: p => (state.folders.has(p) ? new TFolder(p) : null),
    getAbstractFileByPath: p =>
      state.notes[p] !== undefined || state.bin[p] ? file(p) : state.folders.has(p) ? new TFolder(p) : null,
    cachedRead: async f => state.notes[f.path],
    read: async f => state.notes[f.path],
    readBinary: async f => (await fetch(state.bin[f.path])).arrayBuffer(),
    getResourcePath: f => state.bin[f.path] || '',
    create: async (p, t) => {
      state.notes[p] = t;
      const f = file(p);
      f.stat.mtime = Date.now();
      return f;
    },
    process: async (f, fn) => {
      const t = fn(state.notes[f.path]);
      state.notes[f.path] = t;
      f.stat.mtime = Date.now();
      f.stat.size = t.length;
      return t;
    },
    modify: async (f, t) => {
      state.notes[f.path] = t;
      f.stat.mtime = Date.now();
    },
    createBinary: async (p, b) => {
      state.bin[p] = URL.createObjectURL(new Blob([b]));
      state.files.delete(p);
      const f = file(p);
      f.stat = {mtime: Date.now(), size: b.byteLength || b.length || 250000, ctime: Date.now()};
      return f;
    },
    createFolder: async p => state.folders.add(p),
    trash: async f => {
      delete state.notes[f.path];
    },
    on: () => ({})
  };
  const fm = t => {
    const m = t.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!m) return {};
    // Obsidian と同じく、壊れた YAML は投げずに「プロパティなし」として扱う
    try {
      return YAMLp(m[1]);
    } catch {
      return undefined;
    }
  };
  const metadataCache = {
    resolvedLinks: {},
    getFileCache: f => ({frontmatter: fm(state.notes[f.path] || '')}),
    getFirstLinkpathDest: link => {
      link = link.replace(/\.md$/, '');
      for (const p of [...Object.keys(state.notes), ...Object.keys(state.bin)]) {
        if (p === link || p === link + '.md' || p.split('/').pop().replace(/\.md$/, '') === link)
          return file(p);
      }
      return null;
    }
  };
  const fileManager = {
    processFrontMatter: async (f, fn) => {
      let t = state.notes[f.path];
      const m = t.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
      const d = m ? YAMLp(m[1]) : {};
      fn(d);
      t = '---\n' + YAMLs(d) + '---\n' + (m ? t.slice(m[0].length) : t);
      state.notes[f.path] = t;
      f.stat.mtime = Date.now();
    },
    trashFile: async f => {
      delete state.bin[f.path];
      delete state.notes[f.path];
    }
  };
  const workspace = {
    getLeavesOfType: t => state.leaves.filter(l => l.type === t),
    onLayoutReady: cb => setTimeout(cb, 0),
    // どのタブが前にあるか（front）・アクティブか（active）を記録する（v7.4.1 の初回の流れの確認用）
    revealLeaf: async leaf => (state.front = leaf),
    setActiveLeaf: leaf => (state.active = leaf),
    openLinkText: () => {},
    on: () => ({}),
    getLeaf: () => {
      const leaf = {
        type: '',
        async setViewState({type, active}) {
          this.type = type;
          this.openedActive = !!active;
          if (active) state.front = state.active = leaf;
          const host = document.querySelector('.app');
          const v = state.views[type](leaf);
          leaf.view = v;
          host.append(v.containerEl);
          await v.onOpen();
        },
        openFile: async () => {}
      };
      state.leaves.push(leaf);
      return leaf;
    }
  };
  const app = {
    vault,
    metadataCache,
    fileManager,
    workspace,
    // Obsidian の設定画面（公開されていない API）。開くとページに .modal.mod-settings が入る。
    // v7.4.2：実機では containerEl で開いているかを判定できなかったので、ここでも containerEl は当てにならない形にしておく
    setting: {
      containerEl: {isConnected: false},
      open() {
        if (document.querySelector('.modal.mod-settings')) return;
        const wrap = document.createElement('div');
        wrap.className = 'modal-container gd-mock-settings';
        const modal = document.createElement('div');
        modal.className = 'modal mod-settings';
        const content = document.createElement('div');
        content.className = 'vertical-tab-content';
        modal.append(content);
        wrap.append(modal);
        document.body.append(wrap);
      },
      openTabById() {},
      close() {
        document.querySelectorAll('.gd-mock-settings').forEach(x => x.remove());
      }
    },
    plugins: {plugins: {}}
  };
  class Component {
    registerEvent() {}
    registerDomEvent(t, n, f) {
      t.addEventListener(n, f);
    }
    register() {}
  }
  class Plugin extends Component {
    constructor(a, m) {
      super();
      this.app = a;
      this.manifest = {dir: '.obsidian/plugins/gogh-days', ...m};
    }
    async loadData() {
      // fresh：設定ファイル（data.json）がない＝新しく入れた人。corrupt：data.json が壊れている
      if (window.__cfg?.corrupt) throw new SyntaxError('Unexpected token in JSON');
      return window.__cfg?.fresh ? null : window.__cfg || {};
    }
    async saveData() {}
    registerView(t, f) {
      state.views[t] = f;
    }
    addSettingTab(t) {
      window.__tab = t;
    }
    addRibbonIcon() {}
    addCommand(c) {
      (window.__cmds || (window.__cmds = {}))[c.id] = c;
    }
  }
  class ItemView extends Component {
    constructor(leaf) {
      super();
      this.leaf = leaf;
      this.app = app;
      this.containerEl = document.createElement('div');
      this.containerEl.className = 'workspace-leaf-content';
      const h = document.createElement('div');
      h.className = 'view-header';
      this.contentEl = document.createElement('div');
      this.contentEl.className = 'view-content';
      this.containerEl.append(h, this.contentEl);
    }
  }
  class Modal {
    constructor(a) {
      this.app = a;
      this.containerEl = document.createElement('div');
      this.containerEl.className = 'modal-container';
      const bg = document.createElement('div');
      bg.className = 'modal-bg';
      this.modalEl = document.createElement('div');
      this.modalEl.className = 'modal';
      const close = document.createElement('div');
      close.className = 'modal-close-button';
      close.onclick = () => this.close();
      this.titleEl = document.createElement('div');
      this.titleEl.className = 'modal-title';
      this.contentEl = document.createElement('div');
      this.contentEl.className = 'modal-content';
      this.modalEl.append(close, this.titleEl, this.contentEl);
      this.containerEl.append(bg, this.modalEl);
      this.scope = {register() {}};
    }
    open() {
      document.body.append(this.containerEl);
      this.onOpen && this.onOpen();
    }
    close() {
      this.containerEl.remove();
      this.onClose && this.onClose();
    }
  }
  class Notice {
    constructor(m, d = 4000) {
      let c = document.querySelector('.notice-container');
      if (!c) {
        c = document.createElement('div');
        c.className = 'notice-container';
        document.body.append(c);
      }
      this.noticeEl = document.createElement('div');
      this.noticeEl.className = 'notice';
      if (typeof m === 'string') this.noticeEl.textContent = m;
      else this.noticeEl.append(m);
      c.append(this.noticeEl);
      if (d) setTimeout(() => this.hide(), d);
    }
    hide() {
      this.noticeEl.remove();
    }
    setMessage(m) {
      this.noticeEl.textContent = m;
    }
  }
  class Setting {
    constructor(c) {
      this.settingEl = document.createElement('div');
      this.settingEl.className = 'setting-item';
      this.controlEl = document.createElement('div');
      this.controlEl.className = 'setting-item-control';
      this.nameEl = document.createElement('div');
      this.settingEl.append(this.nameEl, this.controlEl);
      c.append(this.settingEl);
    }
    setName(n) {
      this.nameEl.textContent = n;
      return this;
    }
    setDesc() {
      return this;
    }
    setHeading() {
      this.settingEl.classList.add('setting-item-heading');
      return this;
    }
    addButton(cb) {
      const b = document.createElement('button');
      this.controlEl.append(b);
      cb({
        setButtonText(t) {
          b.textContent = t;
          return this;
        },
        onClick(f) {
          b.onclick = f;
          return this;
        },
        buttonEl: b
      });
      return this;
    }
    addDropdown(cb) {
      const s = document.createElement('select');
      this.controlEl.append(s);
      cb({
        addOptions(o) {
          for (const [k, v] of Object.entries(o)) {
            const e = document.createElement('option');
            e.value = k;
            e.textContent = v;
            s.append(e);
          }
          return this;
        },
        setValue(v) {
          s.value = v;
          return this;
        },
        onChange(f) {
          s.onchange = () => f(s.value);
          return this;
        }
      });
      return this;
    }
    addText(cb) {
      const i = document.createElement('input');
      this.controlEl.append(i);
      const t = {
        inputEl: i,
        setPlaceholder(v) {
          i.placeholder = v;
          return t;
        },
        setValue(v) {
          i.value = v;
          return t;
        },
        getValue() {
          return i.value;
        },
        onChange(f) {
          i.addEventListener('input', () => f(i.value));
          return t;
        }
      };
      cb(t);
      return this;
    }
    addToggle(cb) {
      cb({
        setValue() {
          return this;
        },
        onChange() {
          return this;
        }
      });
      return this;
    }
  }
  class PluginSettingTab {
    constructor(a, p) {
      this.app = a;
      this.containerEl = document.createElement('div');
    }
  }
  const icons = {
    check:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    languages:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>',
    'folder-input':
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-1"/><path d="M2 13h10"/><path d="m9 16 3-3-3-3"/></svg>',
    'calendar-heart':
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10h18V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h7"/><path d="M8 2v4"/><path d="M16 2v4"/><path d="M21.29 14.7a2.43 2.43 0 0 0-2.65-.52c-.3.12-.57.3-.8.53l-.34.34-.35-.34a2.43 2.43 0 0 0-2.65-.53c-.3.12-.56.3-.79.53-.95.94-1 2.53.2 3.74L17.5 22l3.6-3.55c1.2-1.21 1.14-2.8.19-3.74Z"/></svg>',
    history:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="7" r="4"/><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/></svg>',
    download:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/></svg>',
    settings:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    'chevron-left':
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
    'chevron-right':
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'
  };
  // MarkdownRenderer の代わり：markdown-it（チェックが読み込む）で描き、Obsidian と同じ形のコールアウトと見出しへのリンクにする
  const MarkdownRenderer = {
    async render(app, md, el) {
      md = md.replace(
        /\[\[#([^\]|]+)\]\]/g,
        (_, h) => '<a class="internal-link" data-href="#' + h + '" href="#' + h + '">' + h + '</a>'
      );
      let html = window.markdownit ? window.markdownit({html: true}).render(md) : '<pre>' + md + '</pre>';
      html = html.replace(
        /<blockquote>\s*<p>\[!(\w+)\]-?\s*([^\n<]*)\n?([\s\S]*?)<\/blockquote>/g,
        (_, kind, title, rest) =>
          '<div class="callout" data-callout="' +
          kind +
          '"><div class="callout-title"><div class="callout-title-inner">' +
          (title || kind) +
          '</div></div><div class="callout-content"><p>' +
          rest +
          '</div></div>'
      );
      el.insertAdjacentHTML('beforeend', html);
    }
  };
  window.obsidianModule = {
    MarkdownRenderer,
    Plugin,
    ItemView,
    Modal,
    Notice,
    PluginSettingTab,
    Setting,
    TFile,
    TFolder,
    requestUrl: async () => {
      throw Error('offline');
    },
    parseYaml: YAMLp,
    normalizePath: p =>
      String(p)
        .replace(/[\\/]+/g, '/')
        .replace(/^\/|\/$/g, '')
        .normalize('NFC') || '/',
    stringifyYaml: YAMLs,
    setIcon: (el, n) => {
      el.innerHTML =
        icons[n] || '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6" fill="currentColor"/></svg>';
    },
    apiVersion: '1.9.0',
    requireApiVersion: () => true,
    getLanguage: () => 'ja'
  };
  window.app = app;
  async function sha256(buf) {
    const h = await crypto.subtle.digest('SHA-256', buf);
    return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  window.requireStub = n =>
    ({
      obsidian: window.obsidianModule,
      crypto: {
        createHash: () => ({
          update(b) {
            this.b = b;
            return this;
          },
          digest() {
            let h = 0;
            const u = new Uint8Array(this.b.buffer ? this.b.buffer : this.b);
            for (let i = 0; i < u.length; i += 97) h = (h * 31 + u[i]) >>> 0;
            return h.toString(16).padStart(64, '0');
          }
        })
      },
      'fs/promises': {
        readFile: async p => {
          if (!__mem.has(p)) throw Error('ENOENT ' + p);
          return __mem.get(p);
        },
        writeFile: async (p, d, o) => {
          if (o && o.flag === 'wx' && __mem.has(p)) {
            const e = Error('exists');
            e.code = 'EEXIST';
            throw e;
          }
          __mem.set(p, d);
        },
        mkdir: async () => {},
        readdir: async () => [],
        unlink: async p => {
          __mem.delete(p);
        },
        copyFile: async () => {},
        rename: async () => {},
        mkdtemp: async p => p
      },
      path: {
        join: (...a) => a.join('/'),
        dirname: p => p.split('/').slice(0, -1).join('/'),
        basename: p => p.split('/').pop(),
        sep: '/',
        relative: (from, to) => {
          const a = from.split('/').filter(Boolean),
            b = to.split('/').filter(Boolean);
          let i = 0;
          while (i < a.length && a[i] === b[i]) i++;
          return [...a.slice(i).map(() => '..'), ...b.slice(i)].join('/');
        }
      },
      electron: {
        shell: {
          showItemInFolder: p => (window.__revealed = p),
          openPath: async p => ((window.__opened ||= []).push(p), '')
        },
        remote: {app: {getPath: () => '/Users/demo/Downloads'}}
      },
      os: {homedir: () => '/Users/demo'},
      // 写真の保存（download.js）：書き込みは window.__saved に記録するだけ
      fs: {
        constants: {COPYFILE_EXCL: 1},
        existsSync: () => true,
        readdirSync: () => (window.__saved || []).map(x => x.dest.split('/').pop()),
        createReadStream: () => null,
        promises: {
          mkdir: async () => {},
          copyFile: async (from, dest) => (window.__saved ||= []).push({kind: 'copy', from, dest}),
          // ダウンロードフォルダ（v8.1.0「ダウンロードから選ぶ」）：window.__downloads = [{name, data, mtime}]
          readdir: async () => (window.__downloads || []).map(x => x.name),
          stat: async full => {
            const x = (window.__downloads || []).find(d => full.endsWith('/' + d.name));
            if (!x) throw Error('ENOENT');
            return {isFile: () => true, mtimeMs: x.mtime, size: x.data.length};
          },
          readFile: async full =>
            (window.__downloads || []).find(d => full.endsWith('/' + d.name))?.data ||
            new Uint8Array([1, 2, 3]),
          writeFile: async (dest, data) =>
            (window.__saved ||= []).push({kind: 'zip-part', dest, size: data?.length}),
          rename: async (from, dest) => (window.__saved ||= []).push({kind: 'zip', dest}),
          rm: async () => {}
        }
      }
    })[n];
  window.Buffer = {from: x => x};
  window.__mem = new Map();
})();
