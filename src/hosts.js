import {stringifyYaml} from 'obsidian';
import {DIR, K} from './constants.js';
import {L} from './core.js';
import {displayName, foldHost, freePath, fs, nodePath, safeFileName, txt, wikilink} from './data.js';
import {tr} from './i18n.js';
import {roomPhotoPicker} from './rooms.js';
import {storePortrait} from './transactions.js';
import {
  action,
  chooseFile,
  dropImages,
  el,
  field,
  hasImage,
  keySave,
  miniDialog,
  multiline,
  notify,
  quietName,
  shortcutSave,
  thumb,
  tip
} from './ui.js';

export function hostMeta(p, file) {
  return p.hostIndex?.get(file.path)?.meta || p.app.metadataCache.getFileCache(file)?.frontmatter || {};
}
export function portrait(parent, p, name, src) {
  const node = el(parent, 'span', (Array.from(name)[0] || '・').toLocaleUpperCase(), 'gj-portrait');
  if (src) {
    // 何度読み直しても読めないときだけ、画像を外して頭文字を見せる
    const img = thumb(node, src, name);
    img.addEventListener('gd-giveup', () => img.remove());
  }
  return node;
}
export function hostChooser(p, body, room) {
  const initial = room && hostProfile(p, room);
  const wrap = el(body, 'div'),
    box = field(wrap, tr('ホスト名'), 'text', initial?.name || '');
  const list = el(wrap, 'div', '', 'gj6-options');
  list.id = 'gj-host-' + Math.random().toString(36).slice(2);
  box.setAttribute('role', 'combobox');
  box.setAttribute('aria-controls', list.id);
  box.setAttribute('aria-autocomplete', 'list');
  list.setAttribute('role', 'listbox');
  let selected = initial?.link ? {link: initial.link} : null,
    choices = [],
    cursor = -1,
    records = [];
  const hide = () => {
    list.hidden = true;
    box.setAttribute('aria-expanded', 'false');
    box.removeAttribute('aria-activedescendant');
  };
  const selectItem = item => {
    selected = item;
    box.value = item.name;
    hide();
  };
  const highlight = i => {
    cursor = i;
    Array.from(list.children).forEach((b, j) => b.setAttribute('aria-selected', String(i === j)));
    const node = list.children[i];
    if (node) {
      box.setAttribute('aria-activedescendant', node.id);
      node.scrollIntoView({block: 'nearest'});
    }
  };
  const paint = () => {
    const query = foldHost(box.value);
    choices = records.filter(x => foldHost([x.name, x.sub].join(' ')).includes(query));
    if (box.value.trim()) choices.push({name: box.value.trim(), fresh: true});
    list.replaceChildren();
    cursor = -1;
    box.removeAttribute('aria-activedescendant');
    for (const [i, item] of choices.entries()) {
      const b = action(list, '', () => selectItem(item), 'gj6-option');
      b.tabIndex = -1;
      b.id = list.id + '-' + i;
      b.setAttribute('role', 'option');
      b.onmousedown = e => e.preventDefault();
      if (!item.fresh) portrait(b, p, item.name, item.src);
      const label = el(b, 'span');
      el(label, 'strong', item.fresh ? tr('＋ 新しいホストとして登録') : item.name);
      el(label, 'small', item.fresh ? item.name : item.sub);
    }
    list.hidden = !choices.length;
    box.setAttribute('aria-expanded', String(!!choices.length));
  };
  p.rooms()
    .then(async rooms => {
      const representatives = new Map();
      for (const r of rooms) {
        const file = hostProfile(p, r).file;
        if (file && !representatives.has(file.path)) representatives.set(file.path, r);
      }
      records = await Promise.all(
        p.app.vault
          .getMarkdownFiles()
          .filter(f => f.path.startsWith(DIR.hosts + '/') || representatives.has(f.path))
          .map(async file => {
            const meta = hostMeta(p, file),
              r = representatives.get(file.path);
            const social =
              socialValue(meta, r || {meta: {}}, 'BlueSky') || socialValue(meta, r || {meta: {}}, 'X');
            const cached = p.cfg.socialCache?.[avatarKey({meta}, r || {meta: {}})];
            return {
              name: txt(meta[K.hostName]) || file.basename,
              link: file.path.replace(/\.md$/i, ''),
              sub:
                [social.split('/').filter(Boolean).pop(), r?.name].filter(Boolean).join(' · ') ||
                file.basename,
              src:
                p.src(wikilink(meta[K.hostIcon]), file.path) || (await portraitData(p, {...cached, url: ''}))
            };
          })
      );
      if (document.activeElement === box) paint();
    })
    .catch(e => notify(e.message, {error: true}));
  hide();
  box.oninput = () => {
    selected = null;
    paint();
  };
  box.onfocus = paint;
  box.onblur = hide;
  box.onkeydown = e => {
    if (e.isComposing || e.keyCode === 229) return;
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      if (list.hidden) paint();
      if (choices.length)
        highlight(
          (cursor + (e.key === 'ArrowDown' ? 1 : cursor < 0 ? 0 : -1) + choices.length) % choices.length
        );
    }
    if (e.key === 'Escape' && !list.hidden) {
      e.preventDefault();
      e.stopPropagation();
      hide();
    }
    if (e.key === 'Enter' && !list.hidden) {
      e.preventDefault();
      if (choices[cursor < 0 ? 0 : cursor]) selectItem(choices[cursor < 0 ? 0 : cursor]);
    }
  };
  return {
    wrap,
    async link() {
      if (!box.value.trim()) return '';
      if (!selected) throw Error(tr('候補を選ぶか、「新しいホストとして登録」を選んでください。'));
      if (selected.link) return selected.link;
      const name = displayName(selected.name, tr('ホスト名'));
      await p.folder(DIR.hosts);
      const path = freePath(p.app.vault, DIR.hosts, safeFileName(name), '.md');
      await p.app.vault.create(
        path + '.md',
        '---\n' + stringifyYaml({[K.hostName]: name, X: '', BlueSky: '', [K.hostIcon]: ''}) + '---\n'
      );
      selected.link = path;
      return path;
    }
  };
}
export function profileDialog(view, r) {
  const p = view.p,
    profile = hostProfile(p, r);
  if (!profile.file) return;
  const related = Array.from(p.index.values()).filter(
    x => hostProfile(p, x).file?.path === profile.file.path && p.app.vault.getAbstractFileByPath(x.file.path)
  );
  miniDialog(p, tr('ホストプロフィール'), (body, foot, m) => {
    const top = el(body, 'div', '', 'gj-host-row');
    const icon = portrait(top, p, profile.name, p.src(wikilink(profile.meta[K.hostIcon]), profile.file.path));
    if (!hasImage(icon))
      remoteAvatar(p, profile, r)
        .then(url => {
          if (icon.isConnected && url) thumb(icon, url, profile.name);
        })
        .catch(() => {});
    el(top, 'h2', profile.name);
    const links = el(body, 'div', '', 'gj-socials');
    for (const k of ['X', 'BlueSky']) socialLink(links, k, socialValue(profile.meta, r, k));
    const tools = el(body, 'div', '', 'gj5-row');
    action(tools, tr('プロフィールを編集'), () => {
      miniDialog(p, tr('プロフィールを編集'), (b, f, edit) => {
        el(b, 'p', tr('このホストの{0}部屋に反映されます。', related.length), 'gj-muted');
        const name = field(b, tr('表示名'), 'text', profile.name),
          x = field(b, tr('X のプロフィールURL'), 'url', socialValue(profile.meta, r, 'X')),
          blue = field(b, tr('Bluesky のプロフィールURL'), 'url', socialValue(profile.meta, r, 'BlueSky'));
        const save = action(
          f,
          tr('保存'),
          async () => {
            if (!name.value.trim()) throw Error(tr('表示名を入力してください。'));
            for (const [input, domains] of [
              [x, ['x.com', 'twitter.com']],
              [blue, ['bsky.app']]
            ])
              if (input.value.trim()) {
                const url = new URL(input.value.trim());
                if (url.protocol !== 'https:' || !domains.includes(url.hostname.replace(/^www\./, '')))
                  throw Error(tr('SNSのプロフィールURLを確認してください。'));
              }
            save.disabled = true;
            try {
              await p.app.fileManager.processFrontMatter(profile.file, fm =>
                Object.assign(fm, {
                  [K.hostSocialSet]: true,
                  [K.hostName]: name.value.trim(),
                  X: x.value.trim(),
                  BlueSky: blue.value.trim()
                })
              );
              p.hostIndex.delete(profile.file.path);
              edit.close();
              m.close();
              await view.render();
              profileDialog(view, r);
            } finally {
              save.disabled = false;
            }
          },
          'mod-cta'
        );
        f.prepend(action(f, tr('キャンセル'), () => edit.close()));
        keySave(edit.modalEl, save);
      });
    });
    action(tools, tr('画像を変更'), () => {
      m.close();
      namedAvatar(view, r, profile.meta[K.hostIcon] || '', profile.name, true, () => profileDialog(view, r));
    });
    el(body, 'h3', tr('このホストの部屋 · {0}', related.length));
    for (const room of related.sort((a, b) => (b.dated.at(-1) || '').localeCompare(a.dated.at(-1) || ''))) {
      const current = room.file.path === r.file.path,
        btn = action(
          body,
          '',
          () => {
            m.close();
            if (!current) return view.go('部屋', room.file.path);
          },
          'gj6-option'
        );
      const cover =
        wikilink(room.meta[K.cover]) || [...room.days.values()].find(g => g.links.length)?.links[0];
      if (!thumb(btn, p.src(cover, room.file.path), '', 'xs')) el(btn, 'span', '⌂', 'gj6-placeholder');
      const label = el(btn, 'span');
      el(label, 'strong', room.name);
      el(
        label,
        'small',
        tr('{0}最終訪問 {1}', current ? tr('現在の部屋 · ') : '', room.dated.at(-1) || tr('未記録'))
      );
    }
    action(foot, tr('戻る'), () => m.close());
  });
}
export function hostProfile(p, r) {
  const link = wikilink(r.meta[K.host]);
  const file = link ? p.resolve(link, r.file.path) : null;
  const meta = file ? hostMeta(p, file) : {};
  const name = txt(meta[K.hostName]) || link.split('/').pop()?.replace(/\.md$/i, '') || '';
  return {link, file, meta, name};
}
export function socialLink(parent, key, url) {
  if (!/^https?:\/\//i.test(url)) return;
  const a = el(parent, 'a', '', 'gj-social');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  tip(a, tr('{0}のプロフィールを開く', key));
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  a.append(svg);
  const path = document.createElementNS(ns, 'path');
  svg.append(path);
  path.setAttribute('fill', 'currentColor');
  const shapes = {
    X: 'M18.9 2h3.4l-7.4 8.5L23.6 22h-6.8l-5.3-6.9L5.4 22H2l7.9-9L1.5 2h7l4.8 6.3L18.9 2Zm-1.2 18h1.9L7.5 3.9h-2L17.7 20Z',
    BlueSky:
      'M12 11C10 7 5 2 2.8 2.3.3 2.7 1.4 8.5 2.2 10.6c.8 2.3 3.3 3.2 5.8 3-4 1-4.7 3.4-2.5 5.8 2.9 3.2 5.4.1 6.5-3.5 1.1 3.6 3.6 6.7 6.5 3.5 2.2-2.4 1.5-4.8-2.5-5.8 2.5.2 5-.7 5.8-3 .8-2.1 1.9-7.9-.6-8.3C19 2 14 7 12 11Z'
  };
  path.setAttribute(
    'd',
    shapes[key] || 'M14 3h7v7h-2V6.4l-9.3 9.3-1.4-1.4L17.6 5H14V3ZM4 5h7v2H6v11h11v-5h2v7H4V5Z'
  );
}
export function namedAvatar(view, room, path, displayName, host, back, options = {}) {
  const p = view.p,
    app = p.app,
    profile = hostProfile(p, room);
  const file = host ? profile.file : room.file;
  if (!file) return;
  miniDialog(p, options.title || (host ? tr('ホスト画像を変更') : tr('部屋アバターを編集')), (b, f, m) => {
    const iconOnly = !!options.iconOnly;
    const initialName = host ? profile.name : displayName;
    const current = el(b, 'div', '', 'gj-host-row');
    const icon = portrait(current, p, initialName, p.src(wikilink(path), file.path));
    const caption = el(current, 'span', path && hasImage(icon) ? tr('現在の画像') : tr('現在の頭文字'));
    const name = host || iconOnly ? null : field(b, tr('アバター名'), 'text', displayName || '');
    if (iconOnly) current.hidden = true;
    else
      el(
        b,
        'p',
        host
          ? tr(
              'このホストの{0}部屋に反映されます。',
              [...p.index.values()].filter(
                r => hostProfile(p, r).file === file && p.app.vault.getAbstractFileByPath(r.file.path)
              ).length
            )
          : options.title === '自分のアバターを作成'
            ? tr('マイページに登録します。')
            : tr('{0} に登録します。', room.name),
        'gj-muted'
      );
    const bio =
      host || iconOnly ? null : multiline(b, tr('紹介文'), options.bio ?? room.meta[K.avatarBios]?.[path], 5);
    const picker = chooseFile(b, host ? tr('画像を選ぶ') : tr('パソコンから選ぶ'));
    picker.accept = 'image/png,image/jpeg,image/webp';
    if (iconOnly) picker.parentElement.hidden = true;
    const stage = el(b, 'div', '', 'gj-crop');
    const cv = el(stage, 'canvas');
    cv.width = cv.height = 320;
    cv.tabIndex = 0;
    quietName(cv, tr('切り抜き位置（矢印キーで移動）'));
    const mini = el(stage, 'canvas');
    mini.width = mini.height = 42;
    const zoom = field(b, tr('拡大'), 'range', '1');
    zoom.min = '1';
    zoom.max = '4';
    zoom.step = '.01';
    zoom.value = '1';
    let mode = 'keep',
      pending = false;
    stage.hidden = zoom.closest('label').hidden = true;
    let image = null,
      dx = 0,
      dy = 0,
      drag = null,
      gen = 0;
    const draw = () => {
      if (!image) return;
      const scale = Math.max(320 / image.width, 320 / image.height) * Number(zoom.value),
        w = image.width * scale,
        h = image.height * scale;
      dx = Math.min((w - 320) / 2, Math.max((320 - w) / 2, dx));
      dy = Math.min((h - 320) / 2, Math.max((320 - h) / 2, dy));
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, 320, 320);
      ctx.drawImage(image, (320 - w) / 2 + dx, (320 - h) / 2 + dy, w, h);
      const preview = mini.getContext('2d');
      preview.clearRect(0, 0, 42, 42);
      preview.drawImage(cv, 0, 0, 42, 42);
    };
    zoom.oninput = draw;
    cv.onpointerdown = e => {
      drag = [e.clientX, e.clientY];
      cv.setPointerCapture(e.pointerId);
    };
    cv.onpointermove = e => {
      if (!drag) return;
      const scale = 320 / cv.getBoundingClientRect().width;
      dx += (e.clientX - drag[0]) * scale;
      dy += (e.clientY - drag[1]) * scale;
      drag = [e.clientX, e.clientY];
      draw();
    };
    cv.onpointerup = cv.onpointercancel = () => (drag = null);
    cv.onkeydown = e => {
      const v = {ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4]}[e.key];
      if (v) {
        e.preventDefault();
        dx += v[0];
        dy += v[1];
        draw();
      }
    };
    const load = async blob => {
      const id = ++gen;
      pending = true;
      let bitmap;
      try {
        bitmap = await createImageBitmap(blob);
      } finally {
        if (id === gen) pending = false;
      }
      if (id !== gen) {
        bitmap.close();
        return;
      }
      image?.close();
      image = bitmap;
      dx = dy = 0;
      zoom.value = '1';
      mode = 'manual';
      stage.hidden = zoom.closest('label').hidden = false;
      caption.textContent = tr('現在の画像（下で変更をプレビュー）');
      draw();
    };
    picker.onchange = () => {
      const file = picker.files[0];
      picker.value = '';
      if (file)
        load(file).catch(() =>
          notify(tr('画像を開けませんでした。別の画像を選んでください。'), {error: true})
        );
    };
    if (!host && !iconOnly) {
      action(picker.parentElement, tr('アルバムから選ぶ'), async () => {
        const rooms = await p.rooms();
        roomPhotoPicker(
          view,
          rooms,
          async file => {
            await load(new Blob([await p.app.vault.readBinary(file)]));
          },
          true,
          room
        );
      });
    }
    if (options.source || options.bytes) {
      pending = true;
      Promise.resolve(options.bytes || p.app.vault.readBinary(options.source))
        .then(bytes => load(new Blob([bytes])))
        .catch(() => {
          pending = false;
          notify(tr('画像を読み込めませんでした。'), {kind: 'warning'});
        });
    }
    const refresh = async () => {
      p.index.delete(room.file.path);
      if (host) p.hostIndex.delete(file.path);
      m.close();
      await view.render();
      back?.();
    };
    if (host) {
      const key = avatarKey(profile, room),
        [blue, x] = JSON.parse(key);
      const status = el(b, 'p', '', 'gj-muted'),
        actions = el(b, 'div', '', 'gj5-row');
      const paint = () => {
        const e = p.avatarCache.get(key) || p.cfg.socialCache?.[key];
        status.hidden = !e && !blue && !x;
        status.textContent = tr(
          '取得元 {0} · {1} · 最終取得 {2}',
          e?.source || [blue && 'Bluesky', x && 'X'].filter(Boolean).join('／') || tr('未登録'),
          e?.reason || (e?.success ? tr('取得済み') : tr('未取得')),
          e?.success ? new Date(e.success).toLocaleString('ja-JP') : '—'
        );
      };
      const show = async (force, switching) => {
        const token = ++gen;
        pending = true;
        if (switching) {
          mode = 'sns';
          image?.close();
          image = null;
          stage.hidden = zoom.closest('label').hidden = true;
        }
        status.textContent = tr('SNS画像を確認中…');
        let url;
        try {
          url = await remoteAvatar(p, profile, room, force);
        } finally {
          if (gen === token) pending = false;
        }
        if (gen !== token) return;
        paint();
        if (mode === 'sns' || (!path && mode === 'keep')) {
          dropImages(icon);
          if (url) thumb(icon, url, profile.name);
          caption.textContent =
            (mode === 'sns' ? tr('保存後の表示') : tr('現在の表示')) +
            ' · ' +
            (url ? tr('SNS画像') : tr('頭文字'));
        }
      };
      paint();
      if (path || blue || x) action(actions, tr('SNS・頭文字をプレビュー'), () => show(false, true));
      if (blue || x) {
        action(actions, tr('SNS画像を更新'), () => show(true, true));
        if (!path) show(false, false).catch(() => {});
      }
    }
    action(f, tr('戻る'), () => {
      m.close();
      back?.();
    });
    const save = action(
      f,
      iconOnly ? tr('切り抜きを使う') : tr('保存'),
      async () => {
        save.disabled = true;
        try {
          if (pending) throw Error(tr('画像のプレビューを準備しています。'));
          if (!host && !iconOnly && !name.value.trim()) throw Error(tr('アバター名を入力してください。'));
          let link = path || '',
            bytes;
          if (image) {
            const blob = await new Promise(res => cv.toBlob(res, 'image/png'));
            bytes = await blob.arrayBuffer();
          }
          if ((options.source || iconOnly) && !bytes) throw Error(tr('画像のプレビューを確認してください。'));
          if (options.commit) {
            await options.commit({
              name: name?.value.trim(),
              bio: bio?.value,
              bytes,
              preview: iconOnly ? cv.toDataURL('image/png') : null
            });
            m.close();
            return;
          }
          if (bytes) {
            const dir = host
              ? DIR.photos + '/ホスト画像'
              : DIR.photos + '/' + room.file.basename + '/' + DIR.avatarSub;
            link = '[[' + (await storePortrait(p, bytes, dir)) + ']]';
          }
          if (host && mode === 'sns') link = '';
          await app.fileManager.processFrontMatter(file, fm => {
            if (host) fm[K.hostIcon] = link;
            else {
              const key = link || name.value.trim();
              const items = [].concat(fm[K.avatars] || []);
              const i = items.indexOf(path);
              if (i >= 0) items[i] = key;
              else items.push(key);
              fm[K.avatars] = [...new Set(items)];
              if (path && key !== path && fm[K.avatarOutfits]?.[path]) {
                const outfits = {...fm[K.avatarOutfits]};
                outfits[key] = outfits[path];
                delete outfits[path];
                fm[K.avatarOutfits] = outfits;
              }
              fm[K.avatarNames] = {...fm[K.avatarNames], [key]: name.value.trim()};
              fm[K.avatarBios] = {...fm[K.avatarBios], [key]: bio.value};
            }
          });
          await refresh();
        } finally {
          save.disabled = false;
        }
      },
      'mod-cta'
    );
    keySave(m.modalEl, save);
    shortcutSave(b, save);
    m.onClose = () => {
      gen++;
      image?.close();
    };
  });
}
export function socialValue(meta, room, key) {
  return txt(meta[K.hostSocialSet] ? meta[key] : meta[key] || room.meta[key]);
}
export function avatarKey(profile, room) {
  return JSON.stringify(['BlueSky', 'X'].map(k => socialValue(profile.meta, room, k)));
}
export async function portraitData(p, entry) {
  if (!entry?.file || !/^([a-f0-9]{64})\.(jpeg|png|webp|gif)$/.test(entry.file)) return entry?.url || '';
  try {
    const dir = nodePath.join(nodePath.dirname(p.cacheDir()), 'sns-images');
    const bytes = await fs.readFile(nodePath.join(dir, entry.file));
    return 'data:image/' + entry.file.split('.').pop() + ';base64,' + bytes.toString('base64');
  } catch {
    return entry.url || '';
  }
}
export async function remoteAvatar(p, profile, room, force = false) {
  const key = avatarKey(profile, room),
    [bsky, x] = JSON.parse(key),
    cached = p.avatarCache.get(key) || p.cfg.socialCache?.[key];
  if (!force) return portraitData(p, {...cached, url: ''});
  if (!bsky) return '';
  if (!force && cached && Date.now() - cached.at < 3600000) return portraitData(p, cached);
  const {requestUrl} = require('obsidian');
  let url = '',
    source = '',
    reason = '';
  if (bsky)
    try {
      const u = new URL(bsky);
      const actor = decodeURIComponent(u.pathname.match(/^\/profile\/([^/]+)/)?.[1] || '');
      if (u.hostname === 'bsky.app' && actor) {
        const r = await requestUrl({
          url: 'https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=' + encodeURIComponent(actor)
        });
        const img = new URL(r.json.avatar);
        if (img.protocol === 'https:' && img.hostname.endsWith('.bsky.app')) {
          url = img.href;
          source = 'Bluesky';
        }
      }
    } catch {
      reason = tr('Blueskyの画像を取得できませんでした。');
    }
  if (url) reason = '';
  let file = cached?.file || '';
  if (url)
    try {
      const response = await requestUrl({url});
      const bytes = Buffer.from(response.arrayBuffer);
      const type = Object.entries(response.headers || {})
        .find(([k]) => k.toLowerCase() === 'content-type')?.[1]
        ?.split(';')[0]
        .trim();
      if (
        !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(type) ||
        !bytes.length ||
        bytes.length > 5e6
      )
        throw Error();
      const dir = nodePath.join(nodePath.dirname(p.cacheDir()), 'sns-images');
      await fs.mkdir(dir, {recursive: true});
      const name = L.hashOf(bytes) + '.' + type.slice(6);
      await fs.writeFile(nodePath.join(dir, name), bytes);
      file = name;
    } catch {
      url = '';
      source = '';
      reason = cached?.file
        ? tr('画像を更新できなかったため、前回の画像を表示します。')
        : tr('プロフィール画像を取得できませんでした。');
    }
  const entry = {
    file,
    url: url || cached?.url || '',
    source: source || cached?.source || tr('頭文字'),
    success: url ? Date.now() : cached?.success || 0,
    at: Date.now(),
    reason
  };
  p.avatarCache.set(key, entry);
  if (bsky || x) {
    p.cfg.socialCache = {...p.cfg.socialCache, [key]: entry};
    await p.persist();
  }
  return portraitData(p, entry);
}
export function searchHosts(view, box, profiles, show) {
  const wrap = document.createElement('div');
  wrap.className = 'gj62-search';
  box.before(wrap);
  wrap.append(box);
  const chip = action(
    wrap,
    '',
    () => {
      view.hostFilter = '';
      paintChip();
      box.focus();
      show();
    },
    'gj62-chip'
  );
  const list = el(wrap, 'div', '', 'gj6-options gj62-options'),
    groups = new Map();
  let cursor = -1,
    items = [];
  list.id = 'gj62-' + Math.random().toString(36).slice(2);
  list.setAttribute('role', 'listbox');
  box.setAttribute('role', 'combobox');
  box.setAttribute('aria-autocomplete', 'list');
  box.setAttribute('aria-controls', list.id);
  for (const {profile, r} of profiles) {
    if (!profile.file) continue;
    const id = profile.file.path;
    if (!groups.has(id)) groups.set(id, {profile, r, count: 0, id});
    groups.get(id).count++;
  }
  function paintChip() {
    const host = groups.get(view.hostFilter);
    if (!host) view.hostFilter = '';
    chip.hidden = !host;
    chip.textContent = host ? tr('ホスト：{0} ×', host.profile.name) : '';
  }
  function hide() {
    list.hidden = true;
    cursor = -1;
    box.setAttribute('aria-expanded', 'false');
    box.removeAttribute('aria-activedescendant');
  }
  function choose(item) {
    view.hostFilter = item.id;
    view.query = box.value = '';
    paintChip();
    hide();
    show();
  }
  function suggest() {
    hide();
    const q = foldHost(box.value);
    if (!q) return;
    items = [...groups.values()]
      .filter(x => foldHost(x.profile.name).includes(q))
      .sort(
        (a, b) =>
          Number(foldHost(b.profile.name).startsWith(q)) - Number(foldHost(a.profile.name).startsWith(q)) ||
          a.profile.name.localeCompare(b.profile.name, 'ja')
      )
      .slice(0, 6);
    list.replaceChildren();
    for (const [i, item] of items.entries()) {
      const {profile, r} = item,
        b = action(list, '', () => choose(item), 'gj6-option');
      b.id = list.id + '-' + i;
      b.setAttribute('role', 'option');
      b.tabIndex = -1;
      b.onmousedown = e => e.preventDefault();
      portrait(b, view.p, profile.name, view.p.src(wikilink(profile.meta[K.hostIcon]), profile.file.path));
      const label = el(b, 'span');
      el(label, 'strong', profile.name);
      el(
        label,
        'small',
        tr(
          '{0}部屋 · {1}',
          item.count,
          socialValue(profile.meta, r, 'BlueSky') || socialValue(profile.meta, r, 'X') || r.name
        )
      );
    }
    list.hidden = !items.length;
    box.setAttribute('aria-expanded', String(!!items.length));
  }
  box.oninput = () => {
    view.query = box.value;
    suggest();
    show();
  };
  box.onfocus = suggest;
  box.onblur = hide;
  box.onkeydown = e => {
    if (e.isComposing || e.keyCode === 229 || list.hidden) return;
    if (e.key === 'Escape') hide();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      cursor =
        cursor < 0
          ? e.key === 'ArrowDown'
            ? 0
            : items.length - 1
          : (cursor + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      Array.from(list.children).forEach((b, i) => b.setAttribute('aria-selected', String(i === cursor)));
      box.setAttribute('aria-activedescendant', list.children[cursor].id);
    }
    if (e.key === 'Enter' && cursor >= 0) {
      e.preventDefault();
      choose(items[cursor]);
    }
  };
  paintChip();
  hide();
}
