// 画面の言語。ノートやフォルダに保存される言葉（K・DIR・NOTE）は翻訳しない。
import EN_TEXT from './locales/en.js';
// 画面の言語（'ja' | 'en'）。設定の「言語」と Obsidian の言語から決まる
export let LANG = 'ja';
export function setLang(value) {
  LANG = value;
}
export function lang() {
  return LANG;
}
const EN = new Map(Object.entries(EN_TEXT));
// 画面の文字。キーは日本語の原文（gettext方式）。{0} {1} … に値を入れる。英訳がなければ日本語のまま
export function tr(key, ...args) {
  const v = LANG === 'en' ? EN.get(key) : undefined;
  if (typeof v === 'function') return v(...args);
  const s = v === undefined ? key : v;
  return args.length ? s.replace(/\{(\d+)\}/g, (m, i) => '' + args[i]) : s;
}
export function obsidianLanguage() {
  let l = '';
  try {
    l = require('obsidian').getLanguage?.() || '';
  } catch (e) {}
  if (!l)
    try {
      l = window.localStorage.getItem('language') || '';
    } catch (e) {}
  return l || 'en';
}
export function resolveLang(pref) {
  return pref === 'ja' || pref === 'en' ? pref : /^ja/i.test(obsidianLanguage()) ? 'ja' : 'en';
}
export function weekNames(short) {
  return LANG === 'en'
    ? short
      ? ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    : [...'日月火水木金土'];
}
export function dayTitle(date) {
  const d = new Date(date + 'T12:00:00'),
    n = Number(date.slice(8));
  return LANG === 'en' ? weekNames()[d.getDay()] + ' ' + n : n + '日（' + '日月火水木金土'[d.getDay()] + '）';
}
export const PAGES = ['ホーム', 'マイページ', '訪れた部屋'];
export const PAGE_EN = {
  ホーム: 'Home',
  マイページ: 'My page',
  訪れた部屋: 'Rooms',
  部屋: 'Room',
  使い方: 'Guide'
};
export function pageName(p) {
  return LANG === 'en' ? PAGE_EN[p] || p : p;
}
