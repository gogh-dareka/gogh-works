import {TYPE} from './constants.js';
import {emojiText, loadEmojiPack} from './emoji.js';
import {tr} from './i18n.js';
import {action, el, floatOut, input, quietName, tip} from './ui.js';

// 「テーマに合わせる」（Obsidian のアクセント色を使う）。設定に保存される名前なので変えない
export const PALETTE0 = 'テーマに合わせる';

export const paletteList = {
  テーマに合わせる: ['#675ba9', '#536ac2', '#6258b4', '#638ac4', '#ff8296'],
  ミストブルー: ['#416995', '#366791', '#416eab', '#6c9ac0', '#ff8296'],
  ラベンダー: ['#736195', '#735c9a', '#765da7', '#9b8db9', '#ff8296'],
  セージ: ['#54745c', '#406d58', '#50785d', '#829c82', '#ff8296'],
  ローズ: ['#a45770', '#984a65', '#a35174', '#c18da3', '#ff8296'],
  アイスブルー: ['#477891', '#3b6b84', '#3e7b95', '#88adba', '#ff8296'],
  ミント: ['#36786c', '#287064', '#317c70', '#75aa99', '#ff8296'],
  桜: ['#a4667e', '#92576e', '#a05b7b', '#d3a2b2', '#ff8296'],
  アプリコット: ['#a36742', '#935631', '#a46242', '#d1a17e', '#ff8296'],
  ハニー: ['#97752e', '#846723', '#8b6b28', '#c5ad72', '#ff8296'],
  モカ: ['#80644f', '#76553e', '#82624b', '#ab937e', '#ff8296'],
  グラファイト: ['#59616c', '#495868', '#596471', '#909aa4', '#ff8296'],
  青空: ['#409bff', '#1967ae', '#1676d5', '#66b7ff', '#ff8497'],
  ソーダ: ['#22ccd1', '#08737c', '#13acae', '#6de4dd', '#ff8d9f'],
  レモン: ['#ffdc54', '#816500', '#e8bb24', '#f6d86a', '#ff91a1'],
  ピーチ: ['#ffac8b', '#a44a37', '#e47c67', '#ffc1aa', '#ff8399'],
  ライラック: ['#b09aff', '#7253ba', '#9679ec', '#c4b4ff', '#ff8fae'],
  若葉: ['#9adb65', '#48752e', '#7cbe45', '#b1e691', '#ff93a6']
};
// 選べるプリセット。外したプリセットも、すでに選んでいる人には同じ色のまま表示する
export const PALETTE_SHOWN = [
  PALETTE0,
  'ミストブルー',
  'ラベンダー',
  'セージ',
  'ローズ',
  'アプリコット',
  'グラファイト'
];
export const paletteKeys = ['button', 'link', 'check', 'heat', 'today'];
export function readable(color) {
  const channels = [1, 3, 5]
    .map(n => parseInt(color.slice(n, n + 2), 16) / 255)
    .map(x => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722 > 0.179 ? '#000000' : '#ffffff';
}
export function lighter(color, amount) {
  return (
    '#' +
    [1, 3, 5]
      .map(n => {
        const c = parseInt(color.slice(n, n + 2), 16);
        return Math.round(c + (255 - c) * amount)
          .toString(16)
          .padStart(2, '0');
      })
      .join('')
  );
}
export function applyColors(root, p) {
  const key = p.cfg.palette || PALETTE0,
    base = paletteList[key] || paletteList[PALETTE0];
  paletteKeys.forEach((k, i) => {
    const custom = p.cfg.colors?.[k],
      manual = /^#[a-f0-9]{6}$/i.test(custom || '');
    const light = manual ? custom : base[i],
      dark = manual ? custom : lighter(light, k === 'link' ? 0.48 : 0.25);
    const auto = !manual && key === 'テーマに合わせる' && i < 4;
    for (const [mode, color] of [
      ['light', light],
      ['dark', dark]
    ]) {
      root.style.setProperty(
        '--mg-' + k + '-' + mode,
        auto ? 'var(--interactive-accent,' + color + ')' : color
      );
      root.style.setProperty(
        '--mg-' + k + '-text-' + mode,
        auto ? 'var(--text-on-accent,white)' : readable(color)
      );
    }
  });
}
// 色の変換（色面・色相バー用）
export const hexToRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
export const rgbToHex = rgb =>
  '#' +
  rgb
    .map(n =>
      Math.round(Math.max(0, Math.min(255, n)))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')
    .toUpperCase();
export function rgbToHsv([r, g, b]) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, max ? d / max : 0, max];
}
export function hsvToRgb(h, s, v) {
  const f = n => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)].map(x => x * 255);
}
export function parseHex(value) {
  const m = String(value)
    .trim()
    .match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return '';
  let d = m[1];
  if (d.length === 3) d = [...d].map(x => x + x).join('');
  return '#' + d.toUpperCase();
}
// 色の編集パネル：色面と色相バー、HEX／RGB の入力。動かしている間は見本だけに反映し、「適用」で確定する。
export function colorEditor(after, initial, {live, apply, cancel}) {
  const panel = document.createElement('div');
  panel.className = 'gd-color-editor';
  after.after(panel);
  let [h, s, v] = rgbToHsv(hexToRgb(initial)),
    mode = 'hex';
  const plane = el(panel, 'div', '', 'gd-sv'),
    knob = el(plane, 'span', '', 'gd-sv-knob');
  const hue = el(panel, 'div', '', 'gd-hue'),
    hueKnob = el(hue, 'span', '', 'gd-hue-knob');
  for (const [node, name] of [
    [plane, tr('彩度と明るさ')],
    [hue, tr('色相')]
  ]) {
    node.tabIndex = 0;
    node.setAttribute('role', 'slider');
    quietName(node, name);
  }
  const inputs = el(panel, 'div', '', 'gd-color-inputs'),
    seg = el(inputs, 'div', '', 'gd-seg');
  const hexWrap = el(inputs, 'label', '', 'gd-hex');
  el(hexWrap, 'span', '#');
  const hexIn = input(hexWrap, 'text', '', tr('カラーコード'));
  hexIn.spellcheck = false;
  hexIn.autocomplete = 'off';
  hexIn.maxLength = 7;
  const rgbWrap = el(inputs, 'div', '', 'gd-rgb'),
    rgbIns = ['R', 'G', 'B'].map(c => {
      const w = el(rgbWrap, 'label');
      el(w, 'span', c);
      const x = input(w, 'number', '', c);
      x.min = '0';
      x.max = '255';
      x.step = '1';
      return x;
    });
  const modes = [
    ['hex', 'HEX'],
    ['rgb', 'RGB']
  ].map(([id, label]) => {
    const b = action(seg, label, () => {
      mode = id;
      sync();
    });
    return [id, b];
  });
  const foot = el(panel, 'div', '', 'gd-color-foot');
  const close = () => {
    floatOut(panel, () => panel.remove());
    after.querySelector('[aria-expanded]')?.setAttribute('aria-expanded', 'false');
  };
  action(foot, tr('キャンセル'), () => {
    close();
    cancel();
  });
  const ok = action(
    foot,
    tr('適用'),
    () => {
      close();
      apply(current());
    },
    'mod-cta'
  );
  const current = () => rgbToHex(hsvToRgb(h, s, v));
  const sync = () => {
    for (const [id, b] of modes) b.setAttribute('aria-pressed', String(id === mode));
    hexWrap.hidden = mode !== 'hex';
    rgbWrap.hidden = mode !== 'rgb';
  };
  const paint = from => {
    const hex = current(),
      rgb = hsvToRgb(h, s, v).map(Math.round);
    plane.style.setProperty('--gd-hue', String(h));
    // つまみの位置と色は CSS 変数で渡す（v8.0.0）
    knob.style.setProperty('--gd-knob-x', s * 100 + '%');
    knob.style.setProperty('--gd-knob-y', (1 - v) * 100 + '%');
    knob.style.setProperty('--gd-knob-color', hex);
    hueKnob.style.setProperty('--gd-knob-x', (h / 360) * 100 + '%');
    plane.setAttribute('aria-valuetext', tr('彩度{0}% 明るさ{1}%', Math.round(s * 100), Math.round(v * 100)));
    hue.setAttribute('aria-valuetext', tr('{0}度', Math.round(h)));
    if (from !== 'hex') hexIn.value = hex.slice(1);
    if (from !== 'rgb') rgbIns.forEach((x, i) => (x.value = String(rgb[i])));
    live(hex);
  };
  const drag = (node, fn) => {
    node.onpointerdown = e => {
      node.setPointerCapture(e.pointerId);
      const move = ev => {
        const r = node.getBoundingClientRect();
        fn(
          Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)),
          Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height))
        );
        paint();
      };
      move(e);
      node.onpointermove = move;
      node.onpointerup = node.onpointercancel = () => {
        node.onpointermove = null;
      };
    };
  };
  drag(plane, (x, y) => {
    s = x;
    v = 1 - y;
  });
  drag(hue, x => {
    h = Math.min(359.9, x * 360);
  });
  plane.onkeydown = e => {
    const d = e.shiftKey ? 0.1 : 0.01,
      m = {ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d]}[e.key];
    if (m) {
      e.preventDefault();
      s = Math.max(0, Math.min(1, s + m[0]));
      v = Math.max(0, Math.min(1, v + m[1]));
      paint();
    }
  };
  hue.onkeydown = e => {
    const d = e.shiftKey ? 10 : 1,
      m = {ArrowLeft: -d, ArrowRight: d, ArrowDown: -d, ArrowUp: d}[e.key];
    if (m !== undefined) {
      e.preventDefault();
      h = (h + m + 360) % 360;
      paint();
    }
  };
  hexIn.oninput = () => {
    const hex = parseHex(hexIn.value);
    hexIn.toggleAttribute('aria-invalid', !hex);
    if (hex) {
      [h, s, v] = rgbToHsv(hexToRgb(hex));
      paint('hex');
    }
  };
  for (const x of rgbIns)
    x.oninput = () => {
      const rgb = rgbIns.map(i => Number(i.value));
      if (rgb.every(n => Number.isFinite(n) && n >= 0 && n <= 255)) {
        [h, s, v] = rgbToHsv(rgb);
        paint('rgb');
      }
    };
  panel.addEventListener('keydown', e => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
      cancel();
    }
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
      e.preventDefault();
      ok.click();
    }
  });
  sync();
  paint();
  requestAnimationFrame(() => {
    plane.focus({preventScroll: true});
    panel.scrollIntoView({
      block: 'nearest',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    });
  });
  return {close, panel};
}
// 外観の設定：アクセント色は1色。ボタン・リンク・チェック・カレンダーの濃淡・今日の印はすべてこの色から作る。
export function paletteSettings(p, root) {
  const area = el(root, 'div', '', 'gj gd-appearance');
  const preview = el(area, 'div', '', 'gj mg-swatches');
  preview.setAttribute('role', 'img');
  quietName(preview, tr('色の見本'));
  el(preview, 'b', tr('記録'));
  el(preview, 'b', '✓');
  el(preview, 'span', '12');
  el(preview, 'span', '28');
  el(preview, 'em', tr('リンク'));
  const group = el(area, 'section', '', 'gd-group');
  const head = el(group, 'div', '', 'gd-group-head');
  el(head, 'h3', tr('アクセント色'));
  const chosen = el(head, 'small');
  const list = el(group, 'div', '', 'mg-palette-list');
  list.setAttribute('role', 'group');
  quietName(list, tr('アクセント色のプリセット'));
  const cards = new Map(),
    probe = el(area, 'i', '', 'mg-color-probe');
  probe.setAttribute('aria-hidden', 'true');
  const context = root.ownerDocument.createElement('canvas').getContext('2d');
  const custom = () =>
    /^#[a-f0-9]{6}$/i.test(p.cfg.colors?.button || '') ? p.cfg.colors.button.toUpperCase() : '';
  const accentNow = () => {
    context.fillStyle = '#000000';
    context.fillStyle = getComputedStyle(probe).backgroundColor;
    return parseHex(context.fillStyle) || '#675BA9';
  };
  for (const [name, colors] of Object.entries(paletteList).filter(
    ([name]) => PALETTE_SHOWN.includes(name) || name === p.cfg.palette
  )) {
    const card = action(
      list,
      '',
      () => {
        p.cfg.palette = name;
        p.cfg.colors = {};
        return save();
      },
      'gd-palette-option'
    );
    const dot = el(card, 'i', '', 'gd-dot');
    dot.style.setProperty('--dot', name === 'テーマに合わせる' ? 'var(--interactive-accent)' : colors[0]);
    el(card, 'span', tr(name));
    cards.set(name, card);
  }
  const row = el(group, 'div', '', 'gd-color-row');
  const label = el(row, 'div', '', 'gd-color-label');
  el(label, 'span', tr('カスタム'));
  const hex = el(label, 'small');
  const swatch = action(row, '', () => open(), 'gd-swatch');
  tip(swatch, tr('アクセント色を細かく選ぶ'));
  swatch.setAttribute('aria-expanded', 'false');
  const reset = action(
    row,
    tr('プリセットに戻す'),
    () => {
      p.cfg.colors = {};
      return save();
    },
    'gj-sub'
  );
  let editor = null;
  function open() {
    if (editor) {
      editor.close();
      editor = null;
      return;
    }
    swatch.setAttribute('aria-expanded', 'true');
    // 選んでいる途中の色を、見本のバッジだけでなく「カスタム」の行（色見本・色の値）と
    // ピッカー（「適用」ボタン）にも映す。決めるまでは保存しない（8.0.1）
    const props = [
      '--mg-button-light',
      '--mg-button-dark',
      '--mg-button-text-light',
      '--mg-button-text-dark'
    ];
    const tint = value => {
      for (const node of [preview, row, editor?.panel].filter(Boolean))
        for (const mode of ['light', 'dark']) {
          node.style.setProperty('--mg-button-' + mode, value);
          node.style.setProperty('--mg-button-text-' + mode, readable(value));
        }
      hex.textContent = value;
    };
    const done = () => {
      editor = null;
      preview.removeAttribute('style');
      for (const k of props) row.style.removeProperty(k);
      hex.textContent = accentNow();
      swatch.focus({preventScroll: true});
    };
    editor = colorEditor(row, accentNow(), {
      live: tint,
      cancel: done,
      apply: value => {
        done();
        p.cfg.colors = {...p.cfg.colors, button: value};
        return save();
      }
    });
  }
  function sync() {
    applyColors(area, p);
    const name = p.cfg.palette || PALETTE0,
      own = custom();
    cards.forEach((card, n) => card.setAttribute('aria-pressed', String(!own && n === name)));
    chosen.textContent = own ? tr('カスタム {0}', own) : tr(name);
    hex.textContent = accentNow();
    swatch.style.setProperty('--dot', 'var(--mg-button-light)');
    reset.hidden = !own;
    row.classList.toggle('is-custom', !!own);
  }
  async function save() {
    sync();
    for (const leaf of p.app.workspace.getLeavesOfType(TYPE)) applyColors(leaf.view.contentEl, p);
    for (const node of root.ownerDocument.querySelectorAll('.gj-modal,.gd-menu,.gd-toast'))
      applyColors(node, p);
    await p.persist();
  }
  const emojiGroup = el(area, 'section', '', 'gd-group gd-emoji-settings');
  el(emojiGroup, 'h3', tr('絵文字スタイル'));
  const options = el(emojiGroup, 'div', '', 'gd-options'),
    samples = [];
  for (const [id, text] of [
    ['native', tr('端末の標準')],
    ['twemoji', 'Twemoji']
  ]) {
    const button = action(
      options,
      '',
      async () => {
        p.cfg.emojiStyle = id;
        await p.persist();
        if (id === 'twemoji') await loadEmojiPack().catch(() => {});
        for (const child of options.children) child.setAttribute('aria-pressed', String(child === button));
        await p.refresh();
      },
      'gd-emoji-option'
    );
    button.setAttribute('aria-pressed', String((p.cfg.emojiStyle || 'native') === id));
    el(button, 'span', text);
    const sample = el(button, 'span');
    samples.push([sample, id === 'twemoji']);
  }
  const drawSamples = () => {
    for (const [node, twemoji] of samples) emojiText(node, '🌸 🐈 🌙', twemoji);
  };
  drawSamples();
  loadEmojiPack()
    .then(drawSamples)
    .catch(() => {});
  sync();
  const observer = new MutationObserver(() => sync());
  observer.observe(root.ownerDocument.body, {attributes: true, attributeFilter: ['class']});
  return () => observer.disconnect();
}
