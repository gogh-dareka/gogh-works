// 「使い方」の本文と画像（v7.3.1）。本文と画像は assets/guides/ からビルド時に埋め込み、専用タブ（guide.js）で表示する。
// 保管庫には置かない。v8.0.0 から英語版（guide.en.md と images/en/）もあり、画面の言語で切り替える
import jaText from '../assets/guides/使い方.md';
import enText from '../assets/guides/guide.en.md';
import homeLight from '../assets/guides/images/home-light.webp';
import homeDark from '../assets/guides/images/home-dark.webp';
import flowLight from '../assets/guides/images/flow-light.webp';
import flowDark from '../assets/guides/images/flow-dark.webp';
import reviewLight from '../assets/guides/images/review-light.webp';
import reviewDark from '../assets/guides/images/review-dark.webp';
import roomLight from '../assets/guides/images/room-light.webp';
import roomDark from '../assets/guides/images/room-dark.webp';
import lightboxLight from '../assets/guides/images/lightbox-light.webp';
import lightboxDark from '../assets/guides/images/lightbox-dark.webp';
import selectLight from '../assets/guides/images/select-light.webp';
import selectDark from '../assets/guides/images/select-dark.webp';
import mypageLight from '../assets/guides/images/mypage-light.webp';
import mypageDark from '../assets/guides/images/mypage-dark.webp';
import enHomeLight from '../assets/guides/images/en/home-light.webp';
import enHomeDark from '../assets/guides/images/en/home-dark.webp';
import enFlowLight from '../assets/guides/images/en/flow-light.webp';
import enFlowDark from '../assets/guides/images/en/flow-dark.webp';
import enReviewLight from '../assets/guides/images/en/review-light.webp';
import enReviewDark from '../assets/guides/images/en/review-dark.webp';
import enRoomLight from '../assets/guides/images/en/room-light.webp';
import enRoomDark from '../assets/guides/images/en/room-dark.webp';
import enLightboxLight from '../assets/guides/images/en/lightbox-light.webp';
import enLightboxDark from '../assets/guides/images/en/lightbox-dark.webp';
import enSelectLight from '../assets/guides/images/en/select-light.webp';
import enSelectDark from '../assets/guides/images/en/select-dark.webp';
import enMypageLight from '../assets/guides/images/en/mypage-light.webp';
import enMypageDark from '../assets/guides/images/en/mypage-dark.webp';

// 画像はライト・ダークの対。名前は本文の「〔画像：名前〕」と対応する
const jaImages = {
  home: {light: homeLight, dark: homeDark},
  flow: {light: flowLight, dark: flowDark},
  review: {light: reviewLight, dark: reviewDark},
  room: {light: roomLight, dark: roomDark},
  lightbox: {light: lightboxLight, dark: lightboxDark},
  select: {light: selectLight, dark: selectDark},
  mypage: {light: mypageLight, dark: mypageDark}
};
const enImages = {
  home: {light: enHomeLight, dark: enHomeDark},
  flow: {light: enFlowLight, dark: enFlowDark},
  review: {light: enReviewLight, dark: enReviewDark},
  room: {light: enRoomLight, dark: enRoomDark},
  lightbox: {light: enLightboxLight, dark: enLightboxDark},
  select: {light: enSelectLight, dark: enSelectDark},
  mypage: {light: enMypageLight, dark: enMypageDark}
};
export const guides = {ja: {text: jaText, images: jaImages}, en: {text: enText, images: enImages}};
// 日本語版（テストと、言語が決まる前の既定）
export const guideText = jaText;
export const guideImages = jaImages;
