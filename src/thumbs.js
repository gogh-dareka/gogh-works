import {daysPlugin} from './state.js';

// 一覧用の縮小画像。原寸（1枚6〜7MP）を毎回展開しないよう、端末内（IndexedDB）に保存して使い回す。
// 保管庫には何も書かない。見えている写真から順に作り、作れないときは原寸を表示する。
export const thumbs = {
  sizes: {s: 640, xs: 192},
  files: new Map(),
  urls: new Map(),
  inflight: new Map(),
  pending: new WeakMap(),
  queue: [],
  running: 0,
  db: null,
  key(f, size) {
    return [daysPlugin?.app?.appId || '', f.path, f.stat?.mtime, f.stat?.size, size].join('|');
  },
  open() {
    if (this.db) return this.db;
    return (this.db = new Promise(res => {
      try {
        const r = indexedDB.open('gogh-days-thumbs', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('t');
        r.onsuccess = () => res(r.result);
        r.onerror = () => res(null);
      } catch {
        res(null);
      }
    }));
  },
  async read(key) {
    const db = await this.open();
    if (!db) return null;
    return new Promise(res => {
      try {
        const q = db.transaction('t').objectStore('t').get(key);
        q.onsuccess = () => res(q.result || null);
        q.onerror = () => res(null);
      } catch {
        res(null);
      }
    });
  },
  async write(key, value) {
    const db = await this.open();
    if (!db) return;
    try {
      db.transaction('t', 'readwrite')
        .objectStore('t')
        .put({...value, at: Date.now()}, key);
    } catch {}
  },
  apply(img, src, name) {
    const f = this.files.get(src),
      size = this.sizes[name];
    if (!f || !size || typeof indexedDB === 'undefined' || typeof OffscreenCanvas === 'undefined') {
      img.src = src;
      return;
    }
    const key = this.key(f, size),
      url = this.urls.get(key);
    if (url) {
      img.src = url === 'orig' ? src : url;
      return;
    }
    // 画面に近づいたときに呼ばれる（ui.js の thumb）ので、ここではすぐ作る
    img.dataset.gdThumb = '';
    this.pending.set(img, {f, src, key, size});
    this.load(img);
  },
  async load(img) {
    const job = this.pending.get(img);
    if (!job) return;
    this.pending.delete(img);
    try {
      const url = await this.url(job);
      img.src = url === 'orig' ? job.src : url;
    } catch {
      img.src = job.src;
    }
    img.dataset.gdThumb = 'new';
    setTimeout(() => {
      img.dataset.gdThumb = '';
    }, 300);
  },
  url(job) {
    const ready = this.urls.get(job.key);
    if (ready) return Promise.resolve(ready);
    if (!this.inflight.has(job.key))
      this.inflight.set(
        job.key,
        (async () => {
          // 1. 場所＋更新日時のキー（読み込み不要）→ 2. 中身のハッシュのキー（移動・取り消しで書き直されたファイルも同じ縮小版を使う）→ 3. 作成
          let rec = await this.read(job.key),
            content = rec?.ref || '';
          if (content) {
            const hit = this.urls.get(content);
            if (hit) {
              this.urls.set(job.key, hit);
              return hit;
            }
            rec = await this.read(content);
          }
          if (!rec) ({rec, content} = await this.limit(() => this.build(job)));
          if (content && this.urls.has(content)) {
            const hit = this.urls.get(content);
            this.urls.set(job.key, hit);
            return hit;
          }
          const url = rec.orig ? 'orig' : URL.createObjectURL(rec.blob);
          this.urls.set(job.key, url);
          if (content) this.urls.set(content, url);
          return url;
        })().finally(() => this.inflight.delete(job.key))
      );
    return this.inflight.get(job.key);
  },
  limit(work) {
    return new Promise((res, rej) => {
      this.queue.push({work, res, rej});
      this.pump();
    });
  },
  pump() {
    while (this.running < 2 && this.queue.length) {
      const {work, res, rej} = this.queue.shift();
      this.running++;
      work()
        .then(res, rej)
        .finally(() => {
          this.running--;
          this.pump();
        });
    }
  },
  async build(job) {
    const bytes = await daysPlugin.app.vault.readBinary(job.f);
    let content = '';
    try {
      content =
        'c|' +
        job.size +
        '|' +
        Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b =>
          b.toString(16).padStart(2, '0')
        ).join('');
    } catch {}
    let rec = content ? await this.read(content) : null;
    if (!rec) {
      const blob = await this.make(bytes, job.size);
      rec = blob ? {blob} : {orig: true};
      if (content) this.write(content, rec);
    }
    this.write(job.key, content ? {ref: content} : rec);
    return {rec, content};
  },
  async make(bytes, size) {
    const bitmap = await createImageBitmap(new Blob([bytes]));
    try {
      if (bitmap.width <= size * 1.25) return null;
      const w = size,
        h = Math.max(1, Math.round((bitmap.height * size) / bitmap.width)),
        canvas = new OffscreenCanvas(w, h),
        ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, 0, 0, w, h);
      return await canvas.convertToBlob({type: 'image/webp', quality: 0.82});
    } finally {
      bitmap.close();
    }
  },
  async prune(limit = 12000) {
    const db = await this.open();
    if (!db) return;
    const rows = [];
    await new Promise(res => {
      try {
        const c = db.transaction('t').objectStore('t').openCursor();
        c.onsuccess = () => {
          const cur = c.result;
          if (!cur) return res();
          rows.push([cur.key, cur.value?.at || 0]);
          cur.continue();
        };
        c.onerror = () => res();
      } catch {
        res();
      }
    });
    if (rows.length <= limit) return;
    rows.sort((a, b) => a[1] - b[1]);
    try {
      const store = db.transaction('t', 'readwrite').objectStore('t');
      for (const [key] of rows.slice(0, rows.length - limit)) store.delete(key);
    } catch {}
  },
  // キャッシュを消す（健全性チェックの「サムネイルを作り直す」）。次に表示するときに作り直す
  async clear() {
    this.release();
    this.inflight.clear();
    const db = await this.open();
    if (db)
      await new Promise(res => {
        try {
          const tx = db.transaction('t', 'readwrite');
          tx.objectStore('t').clear();
          tx.oncomplete = res;
          tx.onerror = res;
        } catch {
          res();
        }
      });
  },
  release() {
    for (const url of this.urls.values()) if (url !== 'orig') URL.revokeObjectURL(url);
    this.urls.clear();
    this.queue.length = 0;
  }
};
