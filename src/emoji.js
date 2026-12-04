// Twemoji の画像（CC-BY 4.0 © Twitter, Inc and other contributors）。assets/ の2ファイルをビルド時に埋め込む
import twemojiIndex from '../assets/twemoji-index.json';
import twemojiData from '../assets/twemoji.b64';

export const emojiPackIndex = twemojiIndex;
export const emojiPackData = twemojiData;
export const emojiPattern =
  /(?:\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}[\uFE0E\uFE0F]?\p{Emoji_Modifier}?(?:[\u{E0020}-\u{E007F}]+|(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*))/gu;
// Twemoji：同梱のSVG（emojiPackData）を初回だけ展開し、使った絵文字だけ画像URLにする。
export const emojiPack = {bytes: null, urls: new Map(), loading: null};
export function loadEmojiPack() {
  if (emojiPack.bytes) return Promise.resolve();
  return (
    emojiPack.loading ||
    (emojiPack.loading = (async () => {
      const packed =
        typeof Buffer !== 'undefined'
          ? Buffer.from(emojiPackData, 'base64')
          : Uint8Array.from(atob(emojiPackData), c => c.charCodeAt(0));
      const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      emojiPack.bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    })().catch(e => {
      emojiPack.loading = null;
      throw e;
    }))
  );
}
export function emojiUrl(key) {
  let url = emojiPack.urls.get(key);
  if (url) return url;
  const at = emojiPackIndex[key];
  if (!at || !emojiPack.bytes) return '';
  url = URL.createObjectURL(
    new Blob([emojiPack.bytes.subarray(at[0], at[0] + at[1])], {type: 'image/svg+xml'})
  );
  emojiPack.urls.set(key, url);
  return url;
}
export function emojiText(node, text, enabled) {
  node.textContent = text;
  if (
    !enabled ||
    !emojiPack.bytes ||
    typeof text !== 'string' ||
    !/[\u200d\u2600-\u27ff\ud800-\udfff\ufe0f©®™]/.test(text)
  )
    return;
  const fragment = document.createDocumentFragment();
  let offset = 0;
  for (const match of text.matchAll(emojiPattern)) {
    const chars = match[0];
    if (chars.includes('\uFE0E')) continue;
    const key = Array.from(chars, c => c.codePointAt(0).toString(16)).join('-');
    const url = emojiUrl(key) || emojiUrl(key.replace(/-fe0f/g, ''));
    if (!url) continue;
    fragment.append(text.slice(offset, match.index));
    const icon = document.createElement('span');
    icon.className = 'gd-emoji';
    icon.textContent = chars;
    icon.style.setProperty('--gd-emoji-image', 'url("' + url + '")');
    fragment.append(icon);
    offset = match.index + chars.length;
  }
  if (offset) {
    fragment.append(text.slice(offset));
    node.replaceChildren(fragment);
  }
}
