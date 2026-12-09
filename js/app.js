/* ==========================================================================
   dareka / gogh works
   Static site script for GitHub Pages (no build step). Content lives in data/*.json.
   Data: ./data/site.json, ./data/rooms.json, ./data/outfits.json, ./data/projects.json
   ========================================================================== */
(() => {
  "use strict";

  /* Loader: only if the first photo is slow. It appears after 0.6 s and leaves the moment the
     photo (or its placeholder) is ready — never later than 6 s, whatever happens. */
  const loaderEl = document.getElementById("loader");
  const loaderTimer = setTimeout(() => loaderEl && loaderEl.classList.add("is-on"), 600);
  const loaderGiveUp = setTimeout(() => heroReady(), 6000);
  function heroReady() {
    clearTimeout(loaderTimer);
    clearTimeout(loaderGiveUp);
    if (loaderEl) loaderEl.classList.remove("is-on");
  }
  /* Photo corners on iPhones: browsers can't read the screen's corner shape, but each iPhone size
     has a known one (in points, as listed for the models of that size). The photo, set in by the
     12px paper margin, gets the same curve minus that margin, so the two curves run parallel.
     Other phones keep the CSS default. */
  (function deviceCorner() {
    if (!/iPhone/.test(navigator.userAgent)) return;
    const w = Math.min(screen.width, screen.height);
    const h = Math.max(screen.width, screen.height);
    const R = {
      "375x812": 41, // X, XS, 11 Pro (39) / 12 mini, 13 mini (44)
      "414x896": 40, // XR, 11 (41.5) / XS Max, 11 Pro Max (39)
      "390x844": 47.33, // 12, 12 Pro, 13, 13 Pro, 14
      "428x926": 53.33, // 12 Pro Max, 13 Pro Max, 14 Plus
      "393x852": 55, // 14 Pro, 15, 15 Pro, 16
      "430x932": 55, // 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
      "402x874": 62, // 16 Pro and later of this size
      "440x956": 62, // 16 Pro Max and later of this size
      "420x912": 62, // Air
    }[`${w}x${h}`];
    if (R) {
      document.documentElement.style.setProperty("--device-corner", `${Math.round(R - 12)}px`);
      window.__deviceCorner = R - 12;
    }
  })();

  /* Continuous ("squircle") corners, the kind Apple draws: the curve eases out of the straight
     edge instead of switching to a circle at one point, so there is no visible "corner start".
     Safari has no CSS for it yet (corner-shape), so on phones the photo is clipped with a path.
     The constants are those of the iOS continuous rounded rectangle; r is its corner radius. */
  function squirclePath(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, Math.min(w, h) / 2 / 1.52866483));
    const R = x + w, B = y + h;
    const f = (n) => Math.round(n * 100) / 100;
    const p = [];
    p.push(`M${f(x + 1.52866483 * r)} ${f(y)}`);
    // top right
    p.push(`L${f(R - 1.52866483 * r)} ${f(y)}`);
    p.push(`C${f(R - 1.08849323 * r)} ${f(y)} ${f(R - 0.86840689 * r)} ${f(y)} ${f(R - 0.66993427 * r)} ${f(y + 0.065496 * r)}`);
    p.push(`L${f(R - 0.63149399 * r)} ${f(y + 0.074911 * r)}`);
    p.push(`C${f(R - 0.37282392 * r)} ${f(y + 0.16905899 * r)} ${f(R - 0.16906013 * r)} ${f(y + 0.37282401 * r)} ${f(R - 0.07491176 * r)} ${f(y + 0.63149399 * r)}`);
    p.push(`L${f(R - 0.06549569 * r)} ${f(y + 0.66993493 * r)}`);
    p.push(`C${f(R)} ${f(y + 0.86840701 * r)} ${f(R)} ${f(y + 1.08849299 * r)} ${f(R)} ${f(y + 1.52866483 * r)}`);
    // bottom right
    p.push(`L${f(R)} ${f(B - 1.52866483 * r)}`);
    p.push(`C${f(R)} ${f(B - 1.08849323 * r)} ${f(R)} ${f(B - 0.86840689 * r)} ${f(R - 0.065496 * r)} ${f(B - 0.66993427 * r)}`);
    p.push(`L${f(R - 0.074911 * r)} ${f(B - 0.63149399 * r)}`);
    p.push(`C${f(R - 0.16905899 * r)} ${f(B - 0.37282392 * r)} ${f(R - 0.37282401 * r)} ${f(B - 0.16906013 * r)} ${f(R - 0.63149399 * r)} ${f(B - 0.07491176 * r)}`);
    p.push(`L${f(R - 0.66993493 * r)} ${f(B - 0.06549569 * r)}`);
    p.push(`C${f(R - 0.86840701 * r)} ${f(B)} ${f(R - 1.08849299 * r)} ${f(B)} ${f(R - 1.52866483 * r)} ${f(B)}`);
    // bottom left
    p.push(`L${f(x + 1.52866483 * r)} ${f(B)}`);
    p.push(`C${f(x + 1.08849323 * r)} ${f(B)} ${f(x + 0.86840689 * r)} ${f(B)} ${f(x + 0.66993427 * r)} ${f(B - 0.065496 * r)}`);
    p.push(`L${f(x + 0.63149399 * r)} ${f(B - 0.074911 * r)}`);
    p.push(`C${f(x + 0.37282392 * r)} ${f(B - 0.16905899 * r)} ${f(x + 0.16906013 * r)} ${f(B - 0.37282401 * r)} ${f(x + 0.07491176 * r)} ${f(B - 0.63149399 * r)}`);
    p.push(`L${f(x + 0.06549569 * r)} ${f(B - 0.66993493 * r)}`);
    p.push(`C${f(x)} ${f(B - 0.86840701 * r)} ${f(x)} ${f(B - 1.08849299 * r)} ${f(x)} ${f(B - 1.52866483 * r)}`);
    // top left
    p.push(`L${f(x)} ${f(y + 1.52866483 * r)}`);
    p.push(`C${f(x)} ${f(y + 1.08849323 * r)} ${f(x)} ${f(y + 0.86840689 * r)} ${f(x + 0.065496 * r)} ${f(y + 0.66993427 * r)}`);
    p.push(`L${f(x + 0.074911 * r)} ${f(y + 0.63149399 * r)}`);
    p.push(`C${f(x + 0.16905899 * r)} ${f(y + 0.37282392 * r)} ${f(x + 0.37282401 * r)} ${f(y + 0.16906013 * r)} ${f(x + 0.63149399 * r)} ${f(y + 0.07491176 * r)}`);
    p.push(`L${f(x + 0.66993493 * r)} ${f(y + 0.06549569 * r)}`);
    p.push(`C${f(x + 0.86840701 * r)} ${f(y)} ${f(x + 1.08849299 * r)} ${f(y)} ${f(x + 1.52866483 * r)} ${f(y)}`);
    p.push("Z");
    return p.join(" ");
  }

  /** Phones: clip the first photo and each room to a continuous-corner shape inside the paper margin. */
  function applySquircles() {
    const root = document.documentElement;
    const on = window.matchMedia("(max-width: 600px)").matches && typeof CSS !== "undefined" && CSS.supports("clip-path", 'path("M0 0")');
    root.classList.toggle("has-squircle", on);
    if (!on) return;
    const frame = 12;
    const vw = window.innerWidth;
    const r = window.__deviceCorner || Math.min(46, Math.max(30, vw * 0.11));
    // Paper frames with a rounded hole, laid over the first photo and over the rooms. They are
    // still pictures made once per screen size (clipping the photo itself made Safari drop the
    // picture for a moment while its toolbars moved); the browser simply scrolls them.
    // holeH: the height of the part that shows a photo (rooms: less than the frame itself, which
    // also covers the strip Safari's shrinking toolbar can uncover)
    const windowMask = (el, holeH = el.offsetHeight) => {
      const w = el.offsetWidth, h = el.offsetHeight;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path fill="#000" fill-rule="evenodd" d="M0 0H${w}V${h}H0Z ${squirclePath(frame, frame, w - frame * 2, holeH - frame * 2, r)}"/></svg>`;
      return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
    };
    const hero = document.getElementById("hero");
    if (hero && hero.offsetWidth && hero.offsetHeight) root.style.setProperty("--squircle-hero-window", windowMask(hero));
    // The rooms' window: paper everywhere except a rounded hole where the photo shows. It is a
    // still picture made once per screen size; the browser moves it while scrolling, no script runs
    const room = document.querySelector("#roomsList .room");
    if (room && room.offsetWidth && room.offsetHeight) {
      const link = room.querySelector(".room-link");
      root.style.setProperty("--squircle-window", windowMask(room, link ? link.offsetHeight : room.offsetHeight));
    }
  }

  /** Call once the hero's first picture is in the page: waits for it to decode (or fail). */
  function whenHeroPictureReady() {
    const img = document.querySelector("#heroStage .hero-slide.is-active img");
    if (!img || (img.complete && img.naturalWidth > 0)) return heroReady();
    img.addEventListener("load", heroReady, { once: true });
    img.addEventListener("error", heroReady, { once: true });
  }

  /* ------------------------------------------------------------------------
     Copy for interface text (edit here if you want to change UI wording)
     ------------------------------------------------------------------------ */
  const I18N = {
    jp: {
      skip: "本文へ移動",
      navRooms: "ルーム",
      navOutfits: "コーデ",
      ariaHeroIndex: "サイトの内容",
      navProjects: "ツール・企画",
      navProfile: "プロフィール",
      menuOpen: "メニューを開く",
      close: "閉じる",
      roomsTitle: "ルーム",
      roomsNote: "写真を選ぶと、​詳細とIDを​表示します​（公開順）",
      outfitsTitle: "コーデ",
      outfitsNote: "配布コードを gogh で​入力すると、​アバターの衣装を​受け取れます",
      outfitItems: "お品書き",
      outfitHowto: "配布コードを gogh で入力すると受け取れます",
      viewLabels: ["正面", "横", "背面"],
      viewN: (n) => `写真${n}`,
      itemsShared: (n, total) => (n ? (n === total ? `${n}点 配布中` : `${n}点 配布中（全${total}点）`) : "配布準備中"),
      notShared: "着用のみ（配布なし）",
      codeSoon: "コード準備中",
      noOutfits: "まだコーデがありません",
      ariaViews: "写真の向き",
      projectsTitle: "ツール・企画",
      projectsNote: "Obsidianプラグイン、​プレイリスト、​テンプレート",
      profileTitle: "プロフィール",
      backToTop: "ページ上部へ",
      viewDetails: "詳細を見る",
      pause: "スライドを一時停止",
      play: "スライドを再生",
      pauseVideo: "動画を一時停止",
      playVideo: "動画を再生",
      prevSlide: "前のスライド",
      nextSlide: "次のスライド",
      enlarge: "拡大",
      prevRoom: "前のルーム",
      nextRoom: "次のルーム",
      prevImage: "前の画像",
      nextImage: "次の画像",
      image: "画像",
      comingSoon: "準備中",
      roomId: "ルームID",
      workshopId: "Workshop ID",
      workshop: "Steam Workshop",
      playlist: "BGMプレイリスト",
      copy: "コピー",
      copied: "コピー済み",
      copiedToast: (label, v) => `${label}をコピーしました（${v}）`,
      copyFailed: "コピーできませんでした。IDを選択状態にしたので、長押し（PCは Ctrl / ⌘ + C）でコピーしてください。",
      backToDetails: "詳細に戻る",
      open: "開く",
      noRooms: "まだルームがありません",
      noProjects: "まだ項目がありません",
      loadError: "データを読み込めませんでした。ローカルで確認する場合は README の「手元で確認する」の手順でサーバーを起動してください。",
      untitled: "名称未設定",
      ariaMain: "メインメニュー",
      ariaMenu: "メニュー",
      ariaHero: "注目のルーム",
      ariaIntro: "サイト紹介",
      ariaPager: "ルームの移動",
      ariaViewer: "画像の拡大表示",
      ariaLang: "言語を切り替える（JP / EN）"
    },
    en: {
      skip: "Skip to content",
      navRooms: "Rooms",
      navOutfits: "Outfits",
      ariaHeroIndex: "Contents",
      navProjects: "Tools",
      navProfile: "Profile",
      menuOpen: "Open menu",
      close: "Close",
      roomsTitle: "Rooms",
      roomsNote: "Select a room for details and IDs (in order of release)",
      outfitsTitle: "Outfits",
      outfitsNote: "Enter a share code in gogh to get an outfit for your avatar",
      outfitItems: "Items",
      outfitHowto: "Enter a share code in gogh to get the item",
      viewLabels: ["Front", "Side", "Back"],
      viewN: (n) => `Photo ${n}`,
      itemsShared: (n, total) => (n ? (n === total ? `${n} item${n > 1 ? "s" : ""} shared` : `${n} of ${total} items shared`) : "Coming soon"),
      notShared: "Worn only (not shared)",
      codeSoon: "Code coming soon",
      noOutfits: "No outfits yet",
      ariaViews: "Photo angle",
      projectsTitle: "Tools & Projects",
      projectsNote: "Obsidian plugin, playlists and templates",
      profileTitle: "Profile",
      backToTop: "Back to top",
      viewDetails: "View details",
      pause: "Pause slideshow",
      play: "Play slideshow",
      pauseVideo: "Pause video",
      playVideo: "Play video",
      prevSlide: "Previous slide",
      nextSlide: "Next slide",
      enlarge: "Enlarge",
      prevRoom: "Previous room",
      nextRoom: "Next room",
      prevImage: "Previous image",
      nextImage: "Next image",
      image: "Image",
      comingSoon: "Coming soon",
      roomId: "Room ID",
      workshopId: "Workshop ID",
      workshop: "Steam Workshop",
      playlist: "Room playlist",
      copy: "Copy",
      copied: "Copied",
      copiedToast: (label, v) => `${label} copied: ${v}`,
      copyFailed: "Couldn't copy automatically. The ID is now selected — press and hold (or Ctrl / ⌘ + C) to copy it.",
      backToDetails: "Back to details",
      open: "Open",
      noRooms: "No rooms yet",
      noProjects: "Nothing here yet",
      loadError: "Couldn't load the data files. To preview locally, start a server as described in README.",
      untitled: "Untitled",
      ariaMain: "Main menu",
      ariaMenu: "Menu",
      ariaHero: "Featured rooms",
      ariaIntro: "About this site",
      ariaPager: "Browse rooms",
      ariaViewer: "Image viewer",
      ariaLang: "Switch language (JP / EN)"
    }
  };

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const TONES = ["night", "breeze", "dawn", "mist"];
  const POSITIONS = { center: "50% 50%", top: "50% 18%", bottom: "50% 82%", left: "22% 50%", right: "78% 50%" };
  const SLIDE_MS = 7000; // time each slide stays
  const FADE_MS = 1800; // crossfade
  const ZOOM_MS = 11000; // > SLIDE_MS + FADE_MS, so the zoom never comes to rest on screen
  const LANG_KEY = "gogh-works-lang";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const phonePaging = window.matchMedia("(max-width: 600px) and (pointer: coarse)");
  // Phones and tablets: the browser scrolls on its own thread and its toolbars resize the
  // viewport mid-scroll, so photos moved from script would lag a frame and jump. No parallax there.
  const touchScreen = window.matchMedia("(hover: none) and (pointer: coarse)");
  const parallaxOff = () => reduceMotion.matches || touchScreen.matches;

  const state = {
    lang: "jp",
    site: {},
    rooms: [],
    outfits: [],
    projects: [],
    loadError: false,
    hero: { slides: [], index: 0, userPaused: false, visible: true },
    revealed: new Set(),
    dialog: { index: -1, images: [], imageIndex: 0, pushed: false, returnFocus: null },
    outfit: { index: -1, view: 0, returnFocus: null },
    io: null, // reveals the room photo
    captionIO: null, // reveals the room caption
    parallaxEls: []
  };

  /* ------------------------------------------------------------------------
     Utilities
     ------------------------------------------------------------------------ */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const L = () => I18N[state.lang];

  const str = (v) => (v === null || v === undefined ? "" : String(v).trim());
  const pad2 = (n) => String(n).padStart(2, "0");
  const esc = (v) =>
    str(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  /** Localised field: pick(room, "title") -> titleJp / titleEn with fallback to the other language */
  function pick(obj, base) {
    const jp = str(obj[base + "Jp"]);
    const en = str(obj[base + "En"]);
    return state.lang === "en" ? en || jp : jp || en;
  }

  /** "Feb 2026", "2026-02", "2026/2", "2026.02", "2026年2月" → "Feb 2026". Empty → 準備中 / Coming soon. */
  function formatDate(raw) {
    const s = str(raw);
    if (!s) return L().comingSoon;
    let m = s.match(/^(\d{4})\s*[-/.年]\s*(\d{1,2})/);
    if (m && +m[2] >= 1 && +m[2] <= 12) return `${MONTHS[+m[2] - 1]} ${m[1]}`;
    m = s.match(/^([A-Za-z]{3})[A-Za-z]*\.?,?\s+(\d{4})$/);
    if (m) {
      const idx = MONTHS.findIndex((mo) => mo.toLowerCase() === m[1].toLowerCase());
      if (idx >= 0) return `${MONTHS[idx]} ${m[2]}`;
    }
    return s;
  }

  /** Image path that works under https://user.github.io/repo/ — "/assets/x.jpg" and "assets/x.jpg" both become "./assets/x.jpg" */
  function assetUrl(src) {
    const s = str(src);
    if (!s) return "";
    if (/^(https?:)?\/\//i.test(s) || /^(data|blob):/i.test(s)) return s;
    const rel = "./" + s.replace(/^(\.\/)+/, "").replace(/^\/+/, "");
    try {
      return encodeURI(decodeURI(rel));
    } catch {
      return rel;
    }
  }

  /** Only http(s)/mailto links. "x.com/abc" (no scheme) becomes "https://x.com/abc". */
  function safeUrl(u) {
    const s = str(u)
      .replace(/^[<"'「『（(]+|[>"'」』）)]+$/g, "") // stray brackets / quotes from copy-paste
      .replace(/\s+/g, "")
      .replace(/^(https?)(?::|：)?\/\/?/i, "$1://") // "https//", "https:/", full-width colon
      .replace(/^ttps?:\/\//i, (m) => "h" + m);
    if (!s) return "";
    if (/^https?:\/\//i.test(s) || /^mailto:/i.test(s)) return s;
    if (/^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(s)) return "https://" + s;
    return "";
  }

  /** SNS field: a full URL, a bare domain URL, or just "@handle" (turned into a profile URL). */
  function socialUrl(value, base) {
    const v = str(value);
    if (!v) return "";
    if (/^@[\w.-]+$/.test(v)) return base + v.slice(1);
    return safeUrl(v);
  }

  /** "https://github.com/gogh-dareka" → "@gogh-dareka" (used when the display name is empty) */
  function handleFromUrl(u) {
    try {
      const url = new URL(u);
      const last = url.pathname.split("/").filter(Boolean).pop();
      return last ? `@${decodeURIComponent(last).replace(/^@/, "")}` : url.hostname.replace(/^www\./, "");
    } catch {
      return u;
    }
  }

  function hostOf(u) {
    try {
      return new URL(u).hostname.replace(/^www\./, "");
    } catch {
      return u;
    }
  }

  function slugify(v) {
    return str(v)
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function toList(v) {
    if (Array.isArray(v)) {
      return v
        .map((item) => (item && typeof item === "object" ? item.image || item.src || item.value || "" : item))
        .map(str)
        .filter(Boolean);
    }
    const s = str(v);
    return s ? [s] : [];
  }

  const toBool = (v, fallback) => (v === undefined || v === null || v === "" ? fallback : v === true || v === "true");

  /** Image (or quiet placeholder if empty). Broken images are swapped for the placeholder automatically. */
  /** Phones held upright get the portrait photo, when there is one (rooms and the first photo). */
  const MOBILE_MEDIA = "(max-width: 600px) and (orientation: portrait)";

  /** A name for display: a bracketed part such as "（仮）" never splits from itself. */
  function nameHTML(text) {
    return esc(text).replace(/([（(][^（）()]*[）)])/g, '<span class="nb">$1</span>');
  }

  function visual(src, { alt = "", tone = "mist", position = "center", eager = false, mobile = "" } = {}) {
    const safeTone = TONES.includes(tone) ? tone : "mist";
    const url = assetUrl(src);
    const mobileUrl = assetUrl(mobile);
    if (!url && !mobileUrl) return `<span class="ph ph--${safeTone}" aria-hidden="true"></span>`;
    const pos = POSITIONS[position] || POSITIONS.center;
    const img = `<img src="${esc(url || mobileUrl)}" alt="${esc(alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" data-fade data-tone="${safeTone}" style="object-position:${pos}" />`;
    if (!mobileUrl || !url) return img;
    // the portrait photo is made for the phone, so it is shown from its centre
    return `<picture class="visual-picture"><source media="${MOBILE_MEDIA}" srcset="${esc(mobileUrl)}" />${img}</picture>`;
  }

  function markLoaded(root = document) {
    $$("img[data-fade]", root).forEach((img) => {
      if (img.complete && img.naturalWidth > 0) img.classList.add("is-loaded");
    });
  }

  document.addEventListener(
    "load",
    (e) => {
      if (e.target instanceof HTMLImageElement && e.target.hasAttribute("data-fade")) e.target.classList.add("is-loaded");
    },
    true
  );
  document.addEventListener(
    "error",
    (e) => {
      const img = e.target;
      if (!(img instanceof HTMLImageElement) || !img.dataset.tone) return;
      const ph = document.createElement("span");
      ph.className = `ph ph--${img.dataset.tone}`;
      ph.setAttribute("aria-hidden", "true");
      img.replaceWith(ph);
      console.warn("[gogh works] image not found:", img.getAttribute("src"));
    },
    true
  );

  /* ------------------------------------------------------------------------
     Data
     ------------------------------------------------------------------------ */
  async function loadJson(path) {
    const res = await fetch(path, { cache: "no-cache" });
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    return res.json();
  }

  function itemsOf(json) {
    if (Array.isArray(json)) return json;
    if (json && Array.isArray(json.items)) return json.items;
    return [];
  }

  function uniqueId(base, used, fallback) {
    let id = slugify(base) || fallback;
    let n = 2;
    while (used.has(id)) id = `${slugify(base) || fallback}-${n++}`;
    used.add(id);
    return id;
  }

  /** Items marked "published": false (drafts) never reach the page. */
  const isPublished = (item) => toBool(item.published, true);

  function normalizeRooms(list) {
    const used = new Set();
    return list
      .filter((r) => r && typeof r === "object" && (str(r.titleJp) || str(r.titleEn)) && isPublished(r))
      .map((r, i) => {
        const workshopId = str(r.workshopId);
        return {
          id: uniqueId(r.id, used, `room-${i + 1}`),
          showInHero: toBool(r.showInHero, true),
          date: str(r.date),
          titleJp: str(r.titleJp),
          titleEn: str(r.titleEn),
          summaryJp: str(r.summaryJp),
          summaryEn: str(r.summaryEn),
          descriptionJp: str(r.descriptionJp),
          descriptionEn: str(r.descriptionEn),
          coverImage: str(r.coverImage),
          coverImageMobile: str(r.coverImageMobile),
          coverPosition: str(r.coverPosition) || "center",
          gallery: toList(r.gallery),
          roomId: str(r.roomId),
          workshopId,
          workshopUrl:
            safeUrl(r.workshopUrl) ||
            (/^\d+$/.test(workshopId) ? `https://steamcommunity.com/sharedfiles/filedetails/?id=${workshopId}` : ""),
          playlistUrl: safeUrl(r.playlistUrl),
          specs: toList(r.specs),
          tone: TONES.includes(str(r.tone)) ? str(r.tone) : "mist"
        };
      });
  }

  function normalizeProjects(list) {
    const used = new Set();
    return list
      .filter((p) => p && typeof p === "object" && (str(p.titleJp) || str(p.titleEn)) && isPublished(p))
      .map((p, i) => ({
        id: uniqueId(p.id, used, `project-${i + 1}`),
        featured: toBool(p.featured, false),
        category: str(p.category),
        status: str(p.status),
        titleJp: str(p.titleJp),
        titleEn: str(p.titleEn),
        summaryJp: str(p.summaryJp),
        summaryEn: str(p.summaryEn),
        image: str(p.image),
        tone: TONES.includes(str(p.tone)) ? str(p.tone) : "night",
        url: safeUrl(p.url),
        linkLabelJp: str(p.linkLabelJp),
        linkLabelEn: str(p.linkLabelEn)
      }));
  }

  /** Outfits: photos in the order 正面 / 横 / 背面 (more are allowed), and the items that make it up.
      Each item is shared with its own code; items marked distributed: false are worn only. */
  function normalizeOutfits(list) {
    const used = new Set();
    return list
      .filter((o) => o && typeof o === "object" && (str(o.titleJp) || str(o.titleEn)) && isPublished(o))
      .map((o, i) => ({
        id: uniqueId(o.id, used, `outfit-${i + 1}`),
        date: str(o.date),
        titleJp: str(o.titleJp),
        titleEn: str(o.titleEn),
        descriptionJp: str(o.descriptionJp),
        descriptionEn: str(o.descriptionEn),
        images: toList(o.images),
        items: (Array.isArray(o.items) ? o.items : [])
          .filter((it) => it && typeof it === "object")
          .map((it) => ({
            categoryJp: str(it.categoryJp),
            categoryEn: str(it.categoryEn),
            nameJp: str(it.nameJp),
            nameEn: str(it.nameEn),
            code: str(it.code),
            distributed: toBool(it.distributed, true)
          }))
          .filter((it) => it.categoryJp || it.categoryEn || it.nameJp || it.nameEn || it.code)
      }));
  }

  const roomTitle = (room) => pick(room, "title") || L().untitled;
  /** Meta line under each room: the date only (a trailing "/ 01" read like a day of the month). */
  const roomStamp = (room) => formatDate(room.date);

  /* ------------------------------------------------------------------------
     Language
     ------------------------------------------------------------------------ */
  function initialLang() {
    const q = new URLSearchParams(location.search).get("lang");
    if (q === "en" || q === "jp" || q === "ja") return q === "en" ? "en" : "jp";
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved === "en" || saved === "jp") return saved;
    } catch {
      /* storage unavailable */
    }
    return (navigator.language || "ja").toLowerCase().startsWith("ja") ? "jp" : "en";
  }

  function applyStaticText() {
    const t = L();
    const s = state.site;
    document.documentElement.lang = state.lang === "en" ? "en" : "ja";
    document.title = s.siteTitle || "dareka / gogh works";

    $$("[data-i18n]").forEach((el) => {
      const v = t[el.dataset.i18n];
      if (typeof v === "string") el.textContent = v;
    });
    $$("[data-i18n-label]").forEach((el) => {
      const v = t[el.dataset.i18nLabel];
      if (typeof v === "string") el.setAttribute("aria-label", v);
    });
    $$("[data-site]").forEach((el) => {
      el.textContent = str(s[el.dataset.site]) || el.textContent;
    });
    $$("[data-site-i18n]").forEach((el) => {
      el.textContent = pick(s, el.dataset.siteI18n);
    });
    $$("[data-count='rooms']").forEach((el) => (el.textContent = pad2(state.rooms.length)));
    $$("[data-count='projects']").forEach((el) => (el.textContent = pad2(state.projects.length)));
    $$("[data-count='outfits']").forEach((el) => (el.textContent = pad2(state.outfits.length)));
    $$("[data-needs='outfits']").forEach((el) => (el.hidden = !state.outfits.length));
    $$("[data-lang-opt]").forEach((el) => el.classList.toggle("is-active", el.dataset.langOpt === state.lang));
    $("#footerYear").textContent = String(new Date().getFullYear());
    renderAvatar();
    updatePauseButton();
  }

  /** Profile icon: shown only when an image is set; otherwise the frame is removed entirely. */
  function renderAvatar() {
    const box = $("#profileAvatar");
    const url = assetUrl(state.site.avatar);
    if (!url) {
      box.hidden = true;
      box.innerHTML = "";
      return;
    }
    if (box.dataset.src === url) return;
    box.dataset.src = url;
    const img = new Image();
    img.alt = str(state.site.creatorName) || "";
    img.decoding = "async";
    img.onload = () => {
      box.innerHTML = "";
      box.appendChild(img);
      box.hidden = false;
    };
    img.onerror = () => {
      box.hidden = true;
      console.warn("[gogh works] avatar not found:", url);
    };
    img.src = url;
  }

  /** Switch JP / EN without touching any photo: only text nodes change, in place.
      The element at the top of the screen is used as an anchor so nothing on screen moves,
      even when text above it gets longer or shorter. */
  function setLang(lang) {
    state.lang = lang;
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      /* ignore */
    }
    const anchor = findScrollAnchor();
    const anchorTop = anchor ? anchor.getBoundingClientRect().top : 0;
    document.documentElement.classList.add("no-anchor"); // we hold the position ourselves

    applyStaticText();
    renderSocial();
    updateHeroText(false);
    updateRoomsText();
    updateOutfitsText();
    updateProjectsText();
    if ($("#outfitDialog").open) renderOutfitDialog();
    if ($("#roomDialog").open) {
      renderDialog();
      sizeDialogPanel();
    }
    if ($("#lightbox").open) renderLightbox();

    if (anchor) {
      const shift = anchor.getBoundingClientRect().top - anchorTop;
      if (Math.abs(shift) >= 0.5) window.scrollTo({ top: window.scrollY + shift, behavior: "instant" });
    }
    measureScroll(); // positions may have moved by a few px: re-measure before the next paint
    requestAnimationFrame(() => document.documentElement.classList.remove("no-anchor"));
  }

  /** First element (in reading order) whose top edge is visible under the header. */
  function findScrollAnchor() {
    const headerH = $("#siteHeader").offsetHeight;
    const candidates = $$(".room-figure, .room-caption, .section-head, .outfit-card, .project-featured, .project-row, .profile, .site-footer");
    let best = null;
    let bestTop = Infinity;
    for (const el of candidates) {
      const r = el.getBoundingClientRect();
      if (r.bottom > headerH && r.top < window.innerHeight && r.top < bestTop) {
        best = el;
        bestTop = r.top;
      }
    }
    return best;
  }

  /** Every text block whose length differs between JP and EN reserves the height of its
      longer language, so switching never changes the page height: nothing below it moves,
      and nothing jumps when the switch happens at the very bottom of the page.
      Measured synchronously (both languages are laid out and restored before the browser paints). */
  const LOCKED_TEXT = ".intro-text, .section-head, .room-caption, .outfit-caption, .project-featured-body, .project-row, .profile-head, .profile-text, .footer-note";

  function applyLangText() {
    applyStaticText();
    updateRoomsText();
    updateOutfitsText();
    updateProjectsText();
  }

  function lockTextHeights() {
    const targets = $$(LOCKED_TEXT);
    if (!targets.length) return;
    targets.forEach((el) => (el.style.minHeight = ""));
    const height = (el) => Math.ceil(el.getBoundingClientRect().height); // whole pixels: no sub-pixel drift between languages
    const own = targets.map(height);
    const current = state.lang;
    state.lang = current === "jp" ? "en" : "jp";
    applyLangText();
    const other = targets.map(height);
    state.lang = current;
    applyLangText();
    targets.forEach((el, i) => (el.style.minHeight = `${Math.max(own[i], other[i])}px`));
  }

  function setText(el, text) {
    if (el && el.textContent !== text) el.textContent = text;
  }

  /** Language switch for the room list: same elements, new words. */
  function updateRoomsText() {
    const list = $("#roomsList");
    if (!state.rooms.length) return renderRooms();
    const t = L();
    $$(".room", list).forEach((el) => {
      const idx = state.rooms.findIndex((r) => r.id === el.dataset.id);
      const room = state.rooms[idx];
      if (!room) return;
      const title = roomTitle(room);
      setText($(".room-date", el), roomStamp(room));
      setText($(".room-name", el), title);
      const alt = $(".room-alt", el);
      setText(alt, altTitle(room));
      alt.lang = state.lang === "en" ? "ja" : "en";
      setText($(".room-summary", el), pick(room, "summary"));
      setText($(".room-cta > span:first-child", el), t.viewDetails);
      const img = $(".room-scale img", el);
      if (img) img.alt = title;
    });
  }

  /** Language switch for tools / projects: same elements, new words. */
  function updateProjectsText() {
    if (!state.projects.length) return renderProjects();
    $$("[data-project]").forEach((el) => {
      const p = state.projects.find((x) => x.id === el.dataset.project);
      if (!p) return;
      setText($("[data-field='title']", el), pick(p, "title"));
      setText($("[data-field='summary']", el), pick(p, "summary"));
      setText($(".project-action .label", el), pick(p, "linkLabel") || L().open);
      const img = $(".project-featured-figure img", el);
      if (img) img.alt = pick(p, "title");
    });
  }

  /* ------------------------------------------------------------------------
     Hero — the first screen. site.json "heroMode" chooses what it shows:
       "image"  one still photo (heroImage), no words but the logo          — default
       "video"  a short silent loop (heroVideo) over that photo; the photo stays for
                reduced motion, for slow connections and until the video can play
       "rooms"  the slideshow of rooms with captions (the earlier design)
     Without heroImage, the main photo of the first room marked for the top is used.
     ------------------------------------------------------------------------ */
  const heroEl = () => $("#hero");
  const HERO_MODES = ["image", "video", "rooms"];
  const heroMode = () => (HERO_MODES.includes(str(state.site.heroMode)) ? str(state.site.heroMode) : "image");
  const heroVideoEl = () => $(".hero-video", heroEl());

  function renderHero() {
    const hero = heroEl();
    const mode = heroMode();
    hero.dataset.mode = mode;
    hero.classList.remove("has-video");
    $("#heroCaption").hidden = mode !== "rooms";
    const featured = state.rooms.filter((r) => r.showInHero);
    if (mode !== "rooms") return renderHeroStill(mode, featured[0] || state.rooms[0]);
    state.hero.slides = featured.length ? featured : state.rooms.slice(0, 3);
    state.hero.index = 0;
    hero.dataset.count = String(state.hero.slides.length);
    hero.style.setProperty("--fade-ms", `${FADE_MS}ms`);
    hero.style.setProperty("--zoom-ms", `${ZOOM_MS}ms`);

    const slides = state.hero.slides.length ? state.hero.slides : [{ tone: "mist", coverImage: "" }];
    $("#heroStage").innerHTML = slides
      .map(
        (room, i) =>
          `<div class="hero-slide${i === 0 ? " is-active" : ""}" aria-hidden="${i === 0 ? "false" : "true"}">
            <div class="hero-slide-inner">${visual(room.coverImage, { tone: room.tone, position: room.coverPosition, eager: i === 0, mobile: room.coverImageMobile })}</div>
          </div>`
      )
      .join("");
    markLoaded(hero);
    whenHeroPictureReady();
    startZoom($(".hero-slide", hero));

    if (!reduceMotion.matches) {
      hero.classList.add("is-intro");
      setTimeout(() => hero.classList.remove("is-intro"), 2000);
    }
    state.hero.userPaused = reduceMotion.matches;
    updateHeroText(false);
    resetProgress();
    updatePauseState();
  }

  /** One still photo (and, in "video" mode, a silent loop that fades in over it once it can play). */
  function renderHeroStill(mode, room) {
    const hero = heroEl();
    const site = state.site;
    const still = str(site.heroImage)
      ? { coverImage: site.heroImage, coverImageMobile: str(site.heroImageMobile), coverPosition: str(site.heroPosition) || "center", tone: "night" }
      : room || { coverImage: "", tone: "night" };
    state.hero.slides = [];
    state.hero.index = 0;
    hero.dataset.count = "0";
    hero.style.setProperty("--zoom-ms", `${ZOOM_MS * 2}ms`);
    const videoUrl = mode === "video" && !reduceMotion.matches ? assetUrl(site.heroVideo) : "";
    const pos = POSITIONS[still.coverPosition] || POSITIONS.center;
    const video = videoUrl
      ? `<video class="hero-video" muted loop playsinline preload="auto" aria-hidden="true" tabindex="-1" style="object-position:${pos}" src="${esc(videoUrl)}"></video>`
      : "";
    $("#heroStage").innerHTML = `<div class="hero-slide is-active" aria-hidden="true">
        <div class="hero-slide-inner">${visual(still.coverImage, { tone: still.tone, position: still.coverPosition, eager: true, mobile: still.coverImageMobile })}${video}</div>
      </div>`;
    markLoaded(hero);
    whenHeroPictureReady();
    const v = heroVideoEl();
    if (v) {
      v.muted = true; // some browsers only autoplay when muted is set as a property too
      hero.classList.add("has-video");
      v.addEventListener("playing", () => v.classList.add("is-ready"), { once: true });
      // a missing or unplayable file: the photo simply stays
      v.addEventListener("error", () => { hero.classList.remove("has-video"); v.remove(); }, { once: true });
    } else {
      startZoom($(".hero-slide", hero)); // the still settles very slowly, once
    }
    if (!reduceMotion.matches) {
      hero.classList.add("is-intro");
      setTimeout(() => hero.classList.remove("is-intro"), 2000);
    }
    state.hero.userPaused = false;
    updateHeroText(false);
    resetProgress();
    updatePauseState();
  }

  /** Restart the slow 1.00 → 1.04 zoom on a slide. The zoom lasts longer than the slide is visible
      (SLIDE_MS + FADE_MS < ZOOM_MS), so the outgoing image keeps moving while it fades out. */
  function startZoom(slide) {
    if (!slide || reduceMotion.matches) return;
    clearTimeout(slide._zoomTimer);
    slide.classList.remove("is-zoom");
    void slide.offsetWidth;
    slide.classList.add("is-zoom");
  }

  function stopZoomLater(slide) {
    if (!slide) return;
    clearTimeout(slide._zoomTimer);
    slide._zoomTimer = setTimeout(() => {
      if (!slide.classList.contains("is-active")) slide.classList.remove("is-zoom");
    }, FADE_MS + 200);
  }

  /* ---- Caption ---------------------------------------------------------------
     The same structure in JP and EN: date / title / one-line summary / "詳細を見る".
     Each line has a fixed height (CSS), so nothing moves when slides or languages change. */
  function captionLayer(room) {
    const layer = document.createElement("span");
    layer.className = "hero-text-layer";
    const title = room ? roomTitle(room) : state.site.siteTitle || "dareka / gogh works";
    const stamp = room ? roomStamp(room) : "";
    const summary = room ? pick(room, "summary") : pick(state.site, "intro");
    layer.innerHTML =
      `<span class="hero-stamp">${esc(stamp)}</span>` +
      `<span class="hero-title" title="${esc(title)}">${esc(title)}</span>` +
      `<span class="hero-summary">${esc(summary)}</span>`;
    return layer;
  }

  /** Title rules — decided from BOTH the JP and EN title of the room, so switching language never
      changes the size or the number of lines:
        1. one line at the base size
        2. one line, shrunk down to 72% of the base size (never below 18px)
        3. two balanced lines, from that size down to 18px (16px on phones) if needed (long English words are
           hyphenated; the block grows upward; the bottom row never moves)
        4. still too long: two lines ending with "…" (the full title is in the tooltip) */
  function fitTitle(layer) {
    const t = layer && $(".hero-title", layer);
    if (!t) return;
    t.classList.remove("is-two");
    t.style.removeProperty("--fit-size");
    const avail = t.clientWidth;
    if (!avail) return;
    const room = state.hero.slides[state.hero.index];
    const shown = t.textContent;
    const variants = room ? [room.titleJp || room.titleEn, room.titleEn || room.titleJp] : [shown];
    const widthOf = (text) => {
      t.textContent = text;
      return t.scrollWidth;
    };
    const widest = Math.max(...variants.map(widthOf));
    t.textContent = shown; // measured and restored before the browser paints
    if (widest <= avail) return; // rule 1

    const base = parseFloat(getComputedStyle(t).fontSize);
    const min = Math.max(18, Math.round(base * 0.72 * 10) / 10);
    const shrunk = Math.floor(((base * avail) / widest) * 10) / 10 - 0.2;
    if (shrunk >= min) {
      t.style.setProperty("--fit-size", `${shrunk}px`); // rule 2
      return;
    }
    // rules 3–4: two balanced lines. Start at the minimum size; if either language still needs a
    // third line, step down (never below 18px). Anything left over is clamped with "…".
    const FLOOR = window.innerWidth <= 600 ? 16 : 18; // phones may go a little smaller to keep the whole name
    let size = min;
    t.classList.add("is-two", "is-measuring");
    const fitsTwoLines = () =>
      variants.every((text) => {
        t.textContent = text;
        const cs = getComputedStyle(t);
        const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
        return t.scrollHeight <= parseFloat(cs.lineHeight) * 2 + pad + 1;
      });
    t.style.setProperty("--fit-size", `${size}px`);
    while (!fitsTwoLines() && size > FLOOR) {
      size = Math.max(FLOOR, Math.round((size - 1) * 10) / 10);
      t.style.setProperty("--fit-size", `${size}px`);
    }
    t.textContent = shown;
    t.classList.remove("is-measuring");
  }

  function refitHero() {
    fitTitle($$("#heroText .hero-text-layer:not(.is-leave)").pop());
  }

  /** Replace the caption text. animate=true cross-fades old → new starting on this very frame. */
  function updateHeroText(animate = true) {
    const room = state.hero.slides[state.hero.index];
    const holder = $("#heroText");
    const crossfade = animate && !reduceMotion.matches && holder.children.length > 0;
    $$(".hero-text-layer", holder).forEach((old) => {
      if (!crossfade) return old.remove();
      if (old.classList.contains("is-leave")) return;
      old.classList.remove("is-enter");
      old.classList.add("is-leave");
      old.setAttribute("aria-hidden", "true");
      setTimeout(() => old.remove(), 700);
    });
    const layer = captionLayer(room);
    if (crossfade) layer.classList.add("is-enter");
    holder.appendChild(layer);
    fitTitle(layer);

    const caption = $("#heroCaption");
    $("#heroCta").hidden = !room;
    if (room) {
      caption.href = `#room-${room.id}`;
      caption.dataset.room = room.id;
      caption.setAttribute("aria-label", `${roomTitle(room)} — ${L().viewDetails}`);
    } else {
      caption.href = "#rooms";
      delete caption.dataset.room;
      caption.removeAttribute("aria-label");
    }
    setCounter(animate);
  }

  /** "01 / 03": the current number cross-fades in place (old and new digits share one grid cell). */
  function setCounter(animate) {
    const n = state.hero.slides.length;
    const box = $("#heroIndex");
    $("#heroTotal").textContent = n ? ` / ${pad2(n)}` : "";
    const next = document.createElement("span");
    next.textContent = n ? pad2(state.hero.index + 1) : "";
    if (animate && !reduceMotion.matches && box.children.length) {
      $$("span", box).forEach((old) => {
        if (old.classList.contains("is-leave")) return;
        old.classList.remove("is-enter");
        old.classList.add("is-leave");
        setTimeout(() => old.remove(), 500);
      });
      next.classList.add("is-enter");
    } else {
      box.textContent = "";
    }
    box.appendChild(next);
  }

  function goToSlide(i, { announce = false } = {}) {
    const n = state.hero.slides.length;
    if (n < 2) return;
    state.hero.index = (i + n) % n;
    // Everything below happens in one frame: slide fade, zoom, caption, number, progress bar.
    $$(".hero-slide").forEach((el, k) => {
      const active = k === state.hero.index;
      const wasActive = el.classList.contains("is-active");
      el.classList.toggle("is-active", active);
      el.setAttribute("aria-hidden", active ? "false" : "true");
      if (active) startZoom(el);
      else if (wasActive) stopZoomLater(el);
    });
    updateHeroText(true);
    resetProgress();
    if (announce) $("#heroStatus").textContent = `${state.hero.index + 1} / ${n}`;
  }

  /* ---- Progress ----------------------------------------------------------------
     One requestAnimationFrame loop draws the bar. On the frame the bar reaches 100%,
     the same loop switches the slide — there is no gap between "bar full" and "next". */
  const progress = { elapsed: 0, last: 0, raf: 0 };

  function tick(now) {
    progress.raf = 0;
    if (heroEl().classList.contains("is-paused") || state.hero.slides.length < 2) {
      progress.last = 0;
      return;
    }
    if (progress.last) progress.elapsed += Math.min(100, now - progress.last);
    progress.last = now;
    if (progress.elapsed >= SLIDE_MS) {
      goToSlide(state.hero.index + 1);
    } else {
      $("#heroProgress").style.transform = `scaleX(${(progress.elapsed / SLIDE_MS).toFixed(4)})`;
    }
    progress.raf = requestAnimationFrame(tick);
  }

  function resetProgress() {
    progress.elapsed = 0;
    $("#heroProgress").style.transform = "scaleX(0)";
  }

  function runProgress() {
    if (progress.raf || heroEl().classList.contains("is-paused") || state.hero.slides.length < 2) return;
    progress.last = 0;
    progress.raf = requestAnimationFrame(tick);
  }

  function updatePauseState() {
    const paused =
      state.hero.userPaused || !state.hero.visible || document.hidden || $("#roomDialog").open || $("#outfitDialog").open || $("#menu").open;
    heroEl().classList.toggle("is-paused", paused);
    const v = heroVideoEl();
    if (v) {
      if (paused) v.pause();
      else {
        const p = v.play();
        if (p && p.catch) p.catch(() => {}); // autoplay refused: the photo stays
      }
    }
    updatePauseButton();
    runProgress();
  }

  function updatePauseButton() {
    const btn = $("#heroPause");
    if (!btn) return;
    const t = L();
    const video = heroMode() === "video";
    btn.setAttribute("aria-pressed", String(state.hero.userPaused));
    $(".visually-hidden", btn).textContent = state.hero.userPaused ? (video ? t.playVideo : t.play) : video ? t.pauseVideo : t.pause;
  }

  function bindHero() {
    $("#heroPrev").addEventListener("click", () => goToSlide(state.hero.index - 1, { announce: true }));
    $("#heroNext").addEventListener("click", () => goToSlide(state.hero.index + 1, { announce: true }));
    $("#heroPause").addEventListener("click", () => {
      state.hero.userPaused = !state.hero.userPaused;
      updatePauseState();
    });
    $("#heroCaption").addEventListener("click", (e) => {
      const id = e.currentTarget.dataset.room;
      if (!id || !state.hero.slides.length || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      openRoom(id, { push: true });
    });

    // swipe
    let sx = 0;
    let sy = 0;
    const hero = heroEl();
    hero.addEventListener("touchstart", (e) => {
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
    }, { passive: true });
    hero.addEventListener("touchend", (e) => {
      const dx = e.changedTouches[0].clientX - sx;
      const dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dy) < 60) goToSlide(state.hero.index + (dx < 0 ? 1 : -1), { announce: true });
    }, { passive: true });

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([entry]) => {
        state.hero.visible = entry.isIntersecting;
        hero.classList.toggle("is-offscreen", !entry.isIntersecting);
        updatePauseState();
      }, { threshold: 0.15 }).observe(hero);
    }
    document.addEventListener("visibilitychange", updatePauseState);
  }

  /* ------------------------------------------------------------------------
     Rooms
     ------------------------------------------------------------------------ */
  function renderRooms() {
    const list = $("#roomsList");
    const t = L();
    if (!state.rooms.length) {
      list.innerHTML = `<p class="section-note">${esc(state.loadError ? t.loadError : t.noRooms)}</p>`;
      return;
    }
    const total = pad2(state.rooms.length);
    // (phones: a paper frame with a rounded window, stuck in place over the rooms — see CSS)
    list.innerHTML = `<div class="rooms-window-track" aria-hidden="true"><div class="rooms-window"></div></div>` + state.rooms
      .map((room, idx) => {
        const title = roomTitle(room);
        const seen = state.revealed.has(room.id) ? " is-in is-settled" : "";
        return `
        <article class="room${seen}${str(room.date) ? "" : " is-upcoming"}" data-id="${esc(room.id)}">
          <a class="room-link" href="#room-${esc(room.id)}" data-room="${esc(room.id)}">
            <div class="room-figure"><div class="room-parallax"><div class="room-scale">
              ${visual(room.coverImage, { alt: title, tone: room.tone, position: room.coverPosition, mobile: room.coverImageMobile })}
            </div></div></div>
            <span class="room-dim" aria-hidden="true"></span>
            <div class="room-caption-wrap"><div class="room-caption">
              <span class="room-stamp"><span class="room-count">${pad2(idx + 1)} / ${total}</span><span class="room-date">${esc(roomStamp(room))}</span></span>
              <h3 class="room-name">${esc(title)}</h3>
              <p class="room-alt" lang="${state.lang === "en" ? "ja" : "en"}">${esc(altTitle(room))}</p>
              <p class="room-summary">${esc(pick(room, "summary"))}</p>
              <span class="room-cta"><span>${esc(t.viewDetails)}</span><span class="cta-line" aria-hidden="true"></span></span>
            </div></div>
          </a>
        </article>`;
      })
      .join("") +
      `<div class="rooms-tail" aria-hidden="true"></div>` +
      // rest points for scrolling (placed by measureScroll): where each room arrives and, except the last, where it starts to be covered
      state.rooms.map((_, idx) => `<span class="room-snap is-arrive" aria-hidden="true"></span>` + (idx < state.rooms.length - 1 ? `<span class="room-snap is-end" aria-hidden="true"></span>` : "")).join("") +
      // phones: the resting places above the rooms while paging (the first photo, the intro; placed by measureScroll)
      `<span class="room-snap is-exit" aria-hidden="true"></span>`.repeat(3);

    markLoaded(list);
    observeRooms();
    state.parallaxEls = []; // rooms now stay in place (sticky) while the next one slides over: no parallax inside them
    setupParallax();
  }

  /** The room name in the other language, shown small under the title (empty when the same or missing). */
  function altTitle(room) {
    const other = state.lang === "en" ? room.titleJp : room.titleEn;
    return other && other !== roomTitle(room) ? other : "";
  }

  /** Reveal a room with no animation (used for rooms passed or landed on by a nav jump). */
  function revealNow(room) {
    room.classList.add("is-direct", "is-in", "is-settled");
    // only for this jump: afterwards the room's words move again when it is scrolled to
    clearTimeout(room._directTimer);
    room._directTimer = setTimeout(() => room.classList.remove("is-direct"), 1600);
    $(".room-caption", room).classList.add("is-shown");
    state.revealed.add(room.dataset.id);
    if (state.io) state.io.unobserve(room);
    if (state.captionIO) state.captionIO.unobserve($(".room-caption", room));
  }

  /* ---- Nav jumps ---------------------------------------------------------------
     In-page links (nav, menu, "ページ上部へ", skip link) use our own eased scroll:
     a soft start and a long, slow settle — cubic-bezier(0.45, 0, 0.12, 1).
     Content the scroll merely flies past is shown in its final state; the content that
     will be on screen when the scroll stops rises in quietly during the last part of
     the move (opacity + 14px, staggered), so the arrival keeps an afterglow. */
  const JUMP_EASE = [0.45, 0, 0.12, 1];
  const ARRIVAL_AT = 0.58; // fraction of the scroll after which the landing content starts to rise

  function cubicBezier([x1, y1, x2, y2]) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const sx = (t) => ((ax * t + bx) * t + cx) * t;
    const sy = (t) => ((ay * t + by) * t + cy) * t;
    const dsx = (t) => (3 * ax * t + 2 * bx) * t + cx;
    return (x) => {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      let t = x;
      for (let i = 0; i < 8; i++) {
        const d = dsx(t);
        if (Math.abs(d) < 1e-6) break;
        const nt = t - (sx(t) - x) / d;
        if (Math.abs(nt - t) < 1e-6) { t = nt; break; }
        t = Math.min(1, Math.max(0, nt));
      }
      return sy(t);
    };
  }
  const jumpEase = cubicBezier(JUMP_EASE);
  const jump = { raf: 0, arrivals: [], arrivalTimer: 0, cleanupTimer: 0 };

  /** Elements that can "arrive". Rooms move as one block (their inner reveal state is set final). */
  const ARRIVAL_SELECTOR = ".hero-bar, .intro-inner, .section-head, .room, .outfits, .project-featured, .project-row, .profile-head, .profile-body, .footer-inner";

  function cancelJump() {
    if (!jump.raf) return;
    cancelAnimationFrame(jump.raf);
    jump.raf = 0;
    releaseArrivals(); // whatever was waiting rises in now, softly
    scheduleArrivalCleanup();
    document.documentElement.classList.remove("is-jumping");
  }

  function releaseArrivals() {
    clearTimeout(jump.arrivalTimer);
    jump.arrivals.forEach((el) => {
      if (!el.classList.contains("arrive-wait")) return;
      el.classList.add("arrive-go");
      el.classList.remove("arrive-wait");
    });
  }

  /** Remove the arrival classes once the last rise-in has finished. */
  function scheduleArrivalCleanup() {
    clearTimeout(jump.cleanupTimer);
    const done = jump.arrivals;
    jump.cleanupTimer = setTimeout(() => {
      done.forEach((el) => {
        el.classList.remove("arrive-go");
        el.style.removeProperty("--arrive-delay");
      });
      if (jump.arrivals === done) jump.arrivals = [];
    }, 2400);
  }

  function startJump(target, hash) {
    cancelJump();
    clearTimeout(jump.cleanupTimer);
    jump.arrivals.forEach((el) => el.classList.remove("arrive-wait", "arrive-go"));
    const root = document.documentElement;
    const headerH = $("#siteHeader").offsetHeight;
    const vh = window.innerHeight;
    const from = window.scrollY;
    const maxY = document.documentElement.scrollHeight - vh;
    // A section lands with its heading just under the header (not the empty space above it),
    // so more of what follows is on screen
    const head = target.classList.contains("section") ? $(".section-head", target) : null;
    const gap = head ? Math.round(Math.min(56, Math.max(28, vh * 0.05))) : 0;
    const anchor = head || target;
    let to = Math.min(maxY, Math.max(0, Math.round(anchor.getBoundingClientRect().top + from - (target.id === "top" ? 0 : headerH + gap))));
    // phones page screen by screen down to the rooms: "rooms" lands on the intro's resting place
    if (target.id === "rooms" && phonePaging.matches && scrollCache.introY != null) to = scrollCache.introY;
    const distance = to - from;

    if (reduceMotion.matches || Math.abs(distance) < 2) {
      window.scrollTo({ top: to, behavior: "instant" });
      afterJump(target, hash);
      return;
    }

    // 1. Rooms the scroll only passes: final state now (nobody can watch them reveal at speed)
    const landLo = to, landHi = to + vh;
    const passLo = Math.min(from, to), passHi = Math.max(from, to) + vh;
    $$(".room", $("#roomsList")).forEach((room) => {
      const r = room.getBoundingClientRect();
      const top = r.top + from, bottom = top + r.height;
      if (top < passHi && bottom > passLo) revealNow(room);
    });

    // 2. Content on the landing screen that is not visible now: hold it low and transparent
    jump.arrivals = [];
    $$(ARRIVAL_SELECTOR).forEach((el) => {
      const r = el.getBoundingClientRect();
      const top = r.top + from, bottom = top + r.height;
      const visibleNow = r.bottom > 0 && r.top < vh;
      if (!visibleNow && top < landHi && bottom > landLo) jump.arrivals.push(el);
    });
    jump.arrivals
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      .forEach((el, i) => {
        el.style.setProperty("--arrive-delay", `${Math.min(i, 5) * 90}ms`);
        el.classList.add("arrive-wait");
      });

    // 3. Eased scroll; duration grows gently with distance
    const duration = Math.min(1900, Math.max(900, 620 + Math.sqrt(Math.abs(distance)) * 14));
    root.classList.add("is-jumping");
    jump.arrivalTimer = setTimeout(releaseArrivals, duration * ARRIVAL_AT);
    const t0 = performance.now();
    const frame = (now) => {
      const p = Math.min(1, (now - t0) / duration);
      window.scrollTo({ top: Math.round(from + distance * jumpEase(p)), behavior: "instant" });
      if (p < 1) {
        jump.raf = requestAnimationFrame(frame);
      } else {
        jump.raf = 0;
        root.classList.remove("is-jumping");
        afterJump(target, hash);
        scheduleArrivalCleanup();
      }
    };
    jump.raf = requestAnimationFrame(frame);
  }

  function afterJump(target, hash) {
    if (location.hash !== hash) history.pushState(null, "", hash);
    // move keyboard focus to the destination, as a native anchor jump would
    if (!target.hasAttribute("tabindex") && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) {
      target.setAttribute("tabindex", "-1");
    }
    target.focus({ preventScroll: true });
  }

  /* Scroll speed in px per ms, smoothed. A phone's flick ends with a long, almost invisible
     creep; waiting for the scrolling to stop completely makes everything feel late, so
     "has stopped" below means "has become very slow". */
  const motion = { y: 0, t: 0, v: 0, dir: 0 };
  window.addEventListener("scroll", () => {
    const now = performance.now();
    const y = window.scrollY;
    const dt = now - motion.t;
    if (dt > 0 && dt < 200) motion.v = motion.v * 0.5 + (Math.abs(y - motion.y) / dt) * 0.5;
    else motion.v = Math.abs(y - motion.y) / 16; // first move after a pause: one frame's worth
    if (y !== motion.y) motion.dir = y > motion.y ? 1 : -1;
    motion.y = y;
    motion.t = now;
  }, { passive: true });
  const SLOW = 0.12; // px/ms ≈ 2px a frame: to the eye, at rest

  /* Touch screens: a thumb flick often stops with one room half over another. Once the
     scrolling has nearly stopped (finger lifted, momentum almost spent), finish the slide.
     Only between rooms, only on touch screens, and never against a finger that is still down. */
  function settleRooms() {
    const coarse = window.matchMedia("(pointer: coarse)");
    let touching = false;
    let timer = 0;
    let settlingUntil = 0;
    const queue = () => {
      clearTimeout(timer);
      timer = setTimeout(settle, 180);
    };
    const settle = () => {
      const c = scrollCache;
      if (!coarse.matches || touching || !c.roomN || !c.roomH) return;
      if (document.documentElement.classList.contains("is-jumping")) return;
      // a slide is already under way: look again once it has had time to finish
      if (Date.now() < settlingUntil) { clearTimeout(timer); timer = setTimeout(settle, settlingUntil - Date.now() + 60); return; }
      // where the glide would come to rest by itself (a phone's momentum fades over about half a second)
      const v = performance.now() - motion.t > 150 ? 0 : motion.v; // no recent scroll: it has stopped
      const rel = window.scrollY - c.roomsTop + motion.dir * v * 450;
      const H = c.roomH, P = c.roomP;
      for (let i = 1; i < c.roomN; i++) {
        // room i slides in over [start, end]. Only between two rooms: the first room is reached
        // from the text above it, where the page must never move by itself
        const end = i * P;
        const start = end - H;
        if (rel <= start || rel >= end) continue;
        const p = (rel - start) / H;
        if (p < 0.12 || p > 0.88) return; // close enough to rest already
        // follow the way the thumb was going: a little less than half way is enough to mean "the next one"
        const forward = motion.dir > 0 ? p >= 0.4 : motion.dir < 0 ? p > 0.6 : p >= 0.5;
        const to = Math.round(c.roomsTop + (forward ? end : start));
        settlingUntil = Date.now() + 900;
        window.scrollTo({ top: to, behavior: reduceMotion.matches ? "instant" : "smooth" });
        return;
      }
    };
    window.addEventListener("touchstart", () => { touching = true; clearTimeout(timer); }, { passive: true });
    window.addEventListener("touchend", () => { touching = false; queue(); }, { passive: true });
    window.addEventListener("touchcancel", () => { touching = false; queue(); }, { passive: true });
    window.addEventListener("scroll", () => {
      if (!coarse.matches || touching) return;
      // as soon as a flick has slowed right down, finish the slide (no waiting for the creep)
      queue(); // and in any case once it has stopped
      // (when paging, the browser's own snapping finishes the slide; this is only a fallback)
      if (motion.v < SLOW * 2 && !document.documentElement.classList.contains("is-paging")) settle();
    }, { passive: true });
  }

  function bindJumps() {
    document.addEventListener("click", (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a || a.dataset.room || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      const hash = a.getAttribute("href");
      if (hash.length < 2 || hash.startsWith("#room-")) return;
      const target = document.getElementById(hash.slice(1));
      if (!target) return;
      e.preventDefault();
      startJump(target, hash);
    });
    // The visitor takes over: stop our scroll at once and show everything that was waiting
    ["wheel", "touchstart", "keydown", "mousedown"].forEach((type) =>
      window.addEventListener(type, () => cancelJump(), { passive: true })
    );
  }

  /** Photo reveal is triggered by the room; its caption fades in separately when the caption
      itself scrolls into the lower-middle of the screen, so the eye never has to go back up. */
  function observeRooms() {
    const rooms = $$(".room", $("#roomsList"));
    const reveal = (room) => {
      room.classList.add("is-in");
      state.revealed.add(room.dataset.id);
      // the clip is only needed during the reveal
      setTimeout(() => room.classList.add("is-settled"), 1600);
    };
    if (!("IntersectionObserver" in window) || reduceMotion.matches) {
      rooms.forEach((el) => {
        reveal(el);
        $(".room-caption", el).classList.add("is-shown");
      });
      return;
    }
    if (!state.io) {
      state.io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            if (document.documentElement.classList.contains("is-jumping")) return revealNow(entry.target);
            reveal(entry.target);
            state.io.unobserve(entry.target);
          });
        },
        { threshold: 0.12, rootMargin: "0px 0px -4% 0px" }
      );
      state.captionIO = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            if (document.documentElement.classList.contains("is-jumping")) return revealNow(entry.target.closest(".room"));
            entry.target.classList.add("is-shown");
            state.captionIO.unobserve(entry.target);
          });
        },
        { threshold: 0.35, rootMargin: "0px 0px -10% 0px" }
      );
    }
    state.io.disconnect();
    state.captionIO.disconnect();
    rooms.forEach((el) => {
      const caption = $(".room-caption", el);
      if (el.classList.contains("is-in")) caption.classList.add("is-shown");
      else state.io.observe(el); // the caption appears when the room has arrived (see onScroll)
    });
  }

  /** Headings and the intro line are "inked" from left to right once, when they come into view. */
  function observeInk() {
    const els = $$("#rooms .section-title > [data-i18n], #outfits .section-title > [data-i18n], #projects .section-title > [data-i18n], .intro-text");
    els.forEach((el) => el.classList.add("ink"));
    if (!("IntersectionObserver" in window) || reduceMotion.matches) {
      els.forEach((el) => el.classList.add("is-inked"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-inked");
          io.unobserve(entry.target);
        }),
      { threshold: 0.6 }
    );
    els.forEach((el) => io.observe(el));
  }

  /* ------------------------------------------------------------------------
     Outfits
     ------------------------------------------------------------------------ */
  const outfitTitle = (o) => pick(o, "title") || L().untitled;
  const sharedCount = (o) => o.items.filter((it) => it.distributed).length;
  const outfitMeta = (o) => L().itemsShared(sharedCount(o), o.items.length);
  const itemName = (it) => pick(it, "name") || pick(it, "category");
  const viewLabel = (i) => L().viewLabels[i] || L().viewN(i + 1);

  function renderOutfits() {
    const list = $("#outfitList");
    if (!state.outfits.length) {
      list.innerHTML = "";
      return;
    }
    list.innerHTML = state.outfits
      .map((o) => {
        const title = outfitTitle(o);
        return `
        <li class="outfit-card" data-outfit="${esc(o.id)}">
          <button type="button" class="outfit-link" data-open-outfit="${esc(o.id)}">
            <span class="outfit-thumb">${visual(o.images[0], { alt: title, tone: "mist" })}</span>
            <span class="outfit-caption">
              <span class="outfit-name">${nameHTML(title)}</span>
              <span class="outfit-meta">${esc(outfitMeta(o))}</span>
            </span>
          </button>
        </li>`;
      })
      .join("");
    markLoaded(list);
  }

  /** Language switch for the outfit list: same elements, new words. */
  function updateOutfitsText() {
    $$(".outfit-card").forEach((el) => {
      const o = state.outfits.find((x) => x.id === el.dataset.outfit);
      if (!o) return;
      $(".outfit-name", el).innerHTML = nameHTML(outfitTitle(o));
      setText($(".outfit-meta", el), outfitMeta(o));
      const img = $(".outfit-thumb img", el);
      if (img) img.alt = outfitTitle(o);
    });
  }

  function openOutfit(id) {
    const idx = state.outfits.findIndex((o) => o.id === id);
    if (idx < 0) return;
    const dialog = $("#outfitDialog");
    state.outfit.index = idx;
    state.outfit.view = 0;
    renderOutfitDialog();
    if (!dialog.open) {
      state.outfit.returnFocus = document.activeElement;
      dialog.showModal();
      lockScroll(true);
      $("#outfitClose").focus();
      updatePauseState();
    }
    $(".outfit-panel").scrollTop = 0;
  }

  function closeOutfit() {
    const dialog = $("#outfitDialog");
    if (!dialog.open) return;
    dialog.close();
    lockScroll(false);
    const back = state.outfit.returnFocus;
    if (back && document.contains(back)) back.focus({ preventScroll: true });
    updatePauseState();
  }

  /** Detail view: photo with 正面 / 横 / 背面 buttons, and the items written like a menu (お品書き). */
  function renderOutfitDialog() {
    const o = state.outfits[state.outfit.index];
    if (!o) return;
    const t = L();
    const title = outfitTitle(o);
    $("#outfitStamp").textContent = formatDate(o.date);
    $("#outfitTitle").textContent = title;
    const other = state.lang === "en" ? o.titleJp : o.titleEn;
    const sub = $("#outfitSubtitle");
    sub.textContent = other && other !== title ? other : "";
    sub.lang = state.lang === "en" ? "ja" : "en";
    $("#outfitDesc").textContent = pick(o, "description");
    $("#outfitItems").innerHTML = o.items
      .map((it) => {
        const name = itemName(it);
        const cat = pick(it, "category");
        let end;
        if (!it.distributed) end = `<span class="item-note">${esc(t.notShared)}</span>`;
        else if (!it.code) end = `<span class="item-note">${esc(t.codeSoon)}</span>`;
        else end = `<span class="item-code">${esc(it.code)}</span><button type="button" class="data-action" data-copy="${esc(it.code)}" data-label="${esc(name)}">${esc(t.copy)}</button>`;
        return `<li class="outfit-item${it.distributed ? "" : " is-off"}">
          <span class="item-cat">${esc(cat)}</span>
          <span class="item-name">${esc(name)}</span>
          <span class="item-leader" aria-hidden="true"></span>
          <span class="item-end">${end}</span>
        </li>`;
      })
      .join("");
    $(".outfit-items-label").hidden = !o.items.length;
    $(".outfit-howto").hidden = !o.items.some((it) => it.distributed && it.code);
    renderOutfitMedia();
  }

  function renderOutfitMedia() {
    const o = state.outfits[state.outfit.index];
    if (!o) return;
    const v = Math.min(state.outfit.view, Math.max(0, o.images.length - 1));
    const title = outfitTitle(o);
    $("#outfitFigure").innerHTML = visual(o.images[v], { alt: o.images.length ? `${title} — ${viewLabel(v)}` : "", tone: "mist", eager: true });
    markLoaded($("#outfitFigure"));
    $("#outfitViews").innerHTML =
      o.images.length < 2
        ? ""
        : o.images
            .map((_, i) => `<button type="button" class="outfit-view" data-view="${i}" aria-pressed="${i === v}">${esc(viewLabel(i))}</button>`)
            .join("");
  }

  function bindOutfits() {
    const dialog = $("#outfitDialog");
    $("#outfitList").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-open-outfit]");
      if (btn) openOutfit(btn.dataset.openOutfit);
    });
    $("#outfitClose").addEventListener("click", closeOutfit);
    dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      closeOutfit();
    });
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) closeOutfit();
    });
    $("#outfitViews").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-view]");
      if (!btn) return;
      state.outfit.view = Number(btn.dataset.view);
      renderOutfitMedia();
      const again = $(`[data-view="${state.outfit.view}"]`, dialog);
      if (again) again.focus();
    });
    $("#outfitItems").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-copy]");
      if (btn) copyValue(btn);
    });
    dialog.addEventListener("keydown", (e) => {
      const o = state.outfits[state.outfit.index];
      const n = o ? o.images.length : 0;
      if (n < 2 || !(e.key === "ArrowRight" || e.key === "ArrowLeft")) return;
      state.outfit.view = (state.outfit.view + (e.key === "ArrowRight" ? 1 : -1) + n) % n;
      renderOutfitMedia();
    });
  }

  /* ------------------------------------------------------------------------
     Projects & profile
     ------------------------------------------------------------------------ */
  function projectAction(p) {
    // No URL → no link at all (an empty or broken URL never becomes a button)
    if (!p.url) return "";
    const label = pick(p, "linkLabel") || L().open;
    return `<a class="project-action" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer"><span class="label">${esc(label)}</span><span class="ext" aria-hidden="true">↗</span></a>`;
  }

  function projectMeta(p) {
    return `<p class="project-meta">${p.category ? `<span>${esc(p.category)}</span>` : ""}${
      p.status ? `<span class="project-status">${esc(p.status)}</span>` : ""
    }</p>`;
  }

  function renderProjects() {
    const featuredWrap = $("#projectFeatured");
    const listWrap = $("#projectList");
    if (!state.projects.length) {
      featuredWrap.innerHTML = `<p class="section-note">${esc(state.loadError ? L().loadError : L().noProjects)}</p>`;
      listWrap.innerHTML = "";
      return;
    }
    const featured = state.projects.find((p) => p.featured) || state.projects[0];
    const title = pick(featured, "title");
    featuredWrap.innerHTML = `
      <article class="project-featured" data-project="${esc(featured.id)}">
        <div class="project-featured-figure">${visual(featured.image, { alt: title, tone: featured.tone })}</div>
        <div class="project-featured-body">
          ${projectMeta(featured)}
          <h3 class="project-featured-title" data-field="title">${esc(title)}</h3>
          ${pick(featured, "summary") ? `<p class="project-desc" data-field="summary">${esc(pick(featured, "summary"))}</p>` : ""}
          ${projectAction(featured)}
        </div>
      </article>`;

    listWrap.innerHTML = state.projects
      .filter((p) => p !== featured)
      .map(
        (p) => `
        <li class="project-row" data-project="${esc(p.id)}">
          ${projectMeta(p)}
          <div class="project-row-main">
            <h3 class="project-row-title" data-field="title">${esc(pick(p, "title"))}</h3>
            ${pick(p, "summary") ? `<p class="project-desc" data-field="summary">${esc(pick(p, "summary"))}</p>` : ""}
          </div>
          <div class="project-row-end">${projectAction(p)}</div>
        </li>`
      )
      .join("");
    markLoaded(featuredWrap);
  }

  function renderSocial() {
    const s = state.site;
    const links = [
      ["X", s.xHandle, s.xUrl, "https://x.com/"],
      ["Bluesky", s.bskyHandle, s.bskyUrl, "https://bsky.app/profile/"],
      ["GitHub", s.githubHandle, s.githubUrl, "https://github.com/"]
    ]
      .map(([service, handle, url, base]) => [service, str(handle), socialUrl(url, base)])
      .filter(([, , url]) => url);
    $("#socialList").innerHTML = links
      .map(
        ([service, handle, url]) => `
        <li><a href="${esc(url)}" target="_blank" rel="noopener noreferrer me">
          <span class="link-service">${esc(service)}</span>
          <span class="link-handle">${esc(handle || handleFromUrl(url))}</span>
          <span class="ext" aria-hidden="true">↗</span>
        </a></li>`
      )
      .join("");
  }

  /* ------------------------------------------------------------------------
     Room dialog
     ------------------------------------------------------------------------ */
  const roomIndexById = (id) => state.rooms.findIndex((r) => r.id === id);

  function lockScroll(on) {
    document.documentElement.classList.toggle("is-locked", on);
  }

  function openRoom(id, { push = false } = {}) {
    const idx = roomIndexById(id);
    if (idx < 0) return;
    const dialog = $("#roomDialog");
    const d = state.dialog;
    d.index = idx;
    d.imageIndex = 0;

    if (push) {
      history.pushState({ room: id }, "", `#room-${id}`);
      d.pushed = true;
    } else if (!dialog.open) {
      d.pushed = false;
    }

    renderDialog();
    if (!dialog.open) {
      d.returnFocus = document.activeElement;
      dialog.showModal();
      sizeDialogPanel();
      lockScroll(true);
      $("#dialogClose").focus();
      updatePauseState();
    }
    $(".room-dialog-panel").scrollTop = 0;
  }

  /** Close button / Esc / backdrop. Keeps the URL hash in sync with the browser history. */
  function requestCloseRoom() {
    if (state.dialog.pushed && history.state && history.state.room) {
      history.back(); // popstate closes it
    } else {
      history.replaceState(null, "", location.pathname + location.search);
      closeRoom();
    }
  }

  function closeRoom() {
    const dialog = $("#roomDialog");
    if ($("#lightbox").open) $("#lightbox").close();
    if (!dialog.open) return;
    finishSwitch();
    dialog.close();
    lockScroll(false);
    state.dialog.pushed = false;
    const back = state.dialog.returnFocus;
    if (back && document.contains(back)) back.focus({ preventScroll: true });
    updatePauseState();
  }

  const imagesOf = (room) => [room.coverImage, ...room.gallery].filter((v, i, a) => v && a.indexOf(v) === i);

  function renderDialog() {
    const d = state.dialog;
    const room = state.rooms[d.index];
    if (!room) return;
    d.images = imagesOf(room);
    if (d.imageIndex >= d.images.length) d.imageIndex = 0;
    renderDialogText(room, d.index);
    renderDialogMedia();
    preloadNeighbours(d.index);
  }

  /** Warm the cache with the previous / next room's main photo so a switch can dissolve at once. */
  const preloaded = new Map();
  function preloadPhoto(src) {
    const url = assetUrl(src);
    if (!url) return Promise.resolve();
    if (!preloaded.has(url)) {
      const img = new Image();
      img.decoding = "async";
      preloaded.set(url, new Promise((done) => {
        img.onload = img.onerror = () => done();
      }));
      img.src = url;
    }
    return preloaded.get(url);
  }
  function preloadNeighbours(index) {
    [index - 1, index + 1].forEach((i) => {
      const r = state.rooms[i];
      if (r) preloadPhoto(r.coverImage);
    });
  }

  /** Text side of the detail view (no images are touched). */
  function renderDialogText(room, index) {
    const t = L();
    const title = roomTitle(room);
    $("#dialogStamp").textContent = roomStamp(room);
    $("#dialogTitle").textContent = title;
    const other = state.lang === "en" ? room.titleJp : room.titleEn;
    const subtitle = $("#dialogSubtitle");
    subtitle.textContent = other && other !== title ? other : "";
    subtitle.lang = state.lang === "en" ? "ja" : "en";
    $("#dialogDesc").textContent = pick(room, "description") || pick(room, "summary");
    $("#dialogSpecs").innerHTML = room.specs.map((s) => `<li>${esc(s)}</li>`).join("");

    const rows = [];
    if (room.roomId) rows.push(copyRow(t.roomId, room.roomId));
    if (room.workshopId) rows.push(copyRow(t.workshopId, room.workshopId));
    if (room.workshopUrl) rows.push(linkRow(t.workshop, room.workshopUrl));
    if (room.playlistUrl) rows.push(linkRow(t.playlist, room.playlistUrl));
    $("#dialogData").innerHTML = rows.join("");

    setPagerButton($("#dialogPrev"), index > 0);
    setPagerButton($("#dialogNext"), index < state.rooms.length - 1);
  }

  /** Buttons never leave the layout: at the first / last room the unavailable one just fades out. */
  function setPagerButton(btn, available) {
    btn.classList.toggle("is-unavailable", !available);
    btn.disabled = !available;
    btn.setAttribute("aria-hidden", String(!available));
  }

  /** PC: one shared panel height = the tallest room (text laid out for each room, no images loaded),
      capped by the window. Every room then sits in the same frame, so switching never resizes it.
      Phones / tablets use a full-screen sheet and need nothing. */
  function sizeDialogPanel() {
    const panel = $(".room-dialog-panel");
    panel.style.height = "";
    if (window.innerWidth <= 900 || !state.rooms.length) return;
    const d = state.dialog;
    const bar = $("#dialogGalleryBar");
    const barEmpty = bar.classList.contains("is-empty");
    panel.style.height = "auto";
    panel.style.maxHeight = "none";
    let tallest = 0;
    state.rooms.forEach((room, i) => {
      renderDialogText(room, i);
      bar.classList.toggle("is-empty", imagesOf(room).length < 2);
      tallest = Math.max(tallest, panel.offsetHeight);
    });
    // restore the room on screen
    renderDialogText(state.rooms[d.index], d.index);
    bar.classList.toggle("is-empty", barEmpty);
    panel.style.maxHeight = "";
    panel.style.height = `${Math.min(tallest + 2, window.innerHeight - 64)}px`;
  }

  function copyRow(label, value) {
    return `<div class="data-row"><dt>${esc(label)}</dt><dd>${esc(value)}</dd>
      <button type="button" class="data-action" data-copy="${esc(value)}" data-label="${esc(label)}">${esc(L().copy)}</button></div>`;
  }

  function linkRow(label, url) {
    return `<div class="data-row"><dt>${esc(label)}</dt>
      <dd class="is-link"><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(hostOf(url))}<span class="ext" aria-hidden="true">↗</span></a></dd></div>`;
  }

  function renderDialogMedia() {
    const d = state.dialog;
    const room = state.rooms[d.index];
    const title = roomTitle(room);
    const figure = $("#dialogFigure");
    const has = d.images.length > 0;

    $("#dialogVisual").innerHTML = visual(has ? d.images[d.imageIndex] : "", {
      alt: has ? `${title} — ${L().image} ${d.imageIndex + 1}` : "",
      tone: room.tone,
      position: d.imageIndex === 0 ? room.coverPosition : "center",
      eager: true
    });
    figure.disabled = !has;
    figure.setAttribute("aria-disabled", String(!has));
    figure.setAttribute("aria-label", has ? `${L().enlarge}: ${title}` : title);
    markLoaded(figure);

    const many = d.images.length > 1;
    $("#dialogGalleryBar").classList.toggle("is-empty", !many);
    $("#mediaPrev").hidden = !many;
    $("#mediaNext").hidden = !many;
    $("#dialogGalleryCount").textContent = `${pad2(d.imageIndex + 1)} / ${pad2(d.images.length)}`;

    // Thumbnails are built once per room; switching images only moves the marker
    const thumbs = $("#dialogThumbs");
    const key = `${room.id}|${d.images.join("|")}`;
    if (thumbs.dataset.key === key) {
      $$(".dialog-thumb", thumbs).forEach((el, i) => el.setAttribute("aria-current", String(i === d.imageIndex)));
      const active = $$(".dialog-thumb", thumbs)[d.imageIndex];
      if (active) thumbs.scrollTo({ left: Math.max(0, active.offsetLeft - thumbs.clientWidth / 2 + active.offsetWidth / 2), behavior: reduceMotion.matches ? "auto" : "smooth" });
      return;
    }
    thumbs.dataset.key = key;
    thumbs.scrollLeft = 0;
    thumbs.innerHTML = !many
        ? ""
        : d.images
            .map(
              (src, i) =>
                `<button type="button" class="dialog-thumb" data-thumb="${i}" aria-label="${esc(L().image)} ${i + 1}" aria-current="${i === d.imageIndex}">
                  <img src="${esc(assetUrl(src))}" alt="" loading="lazy" decoding="async" data-tone="${esc(room.tone)}" />
                </button>`
            )
            .join("");
  }

  function setDialogImage(i) {
    const d = state.dialog;
    const n = d.images.length;
    if (n < 2) return;
    d.imageIndex = (i + n) % n;
    renderDialogMedia();
    if ($("#lightbox").open) renderLightbox();
  }

  /** Previous / next room inside the detail view — one continuous, quiet change.
      - The frame never moves: on PC every room shares one height, the gallery row always keeps
        its place, and the scrollbar space is reserved, so no width or position can change.
      - One timeline for everything, opacity only (no movement):
          old text      1 → 0   0–220ms (eases out quickly)
          new text      0 → 1   140–400ms (eases in)
        The two only cross while both are faint (about 10% each), so the words never
        "collide", and there is never an empty moment.
      - The photo dissolves over the same 400ms as soon as the new photo is ready
        (neighbours are preloaded, so normally at once).
      - The buttons stay in place; at the first / last room the unavailable one fades out. */
  const SWITCH = { out: 220, inDelay: 140, in: 260, photo: 400 };
  let switching = null;

  function finishSwitch() {
    if (!switching) return;
    switching.cancelled = true;
    switching.parts.forEach((el) => el.remove());
    switching.anims.forEach((a) => a.finish());
    cancelAnimationFrame(switching.scrollRaf);
    switching = null;
  }

  function stripIds(el) {
    el.removeAttribute("id");
    $$("[id]", el).forEach((x) => x.removeAttribute("id"));
    el.setAttribute("aria-hidden", "true");
    el.inert = true;
    return el;
  }

  function stepRoom(delta) {
    const next = state.rooms[state.dialog.index + delta];
    if (!next) return;
    finishSwitch(); // a quick second click completes the previous switch at once
    const panel = $(".room-dialog-panel");
    const animate = !reduceMotion.matches && typeof Element.prototype.animate === "function";

    const go = () => {
      history.replaceState(state.dialog.pushed ? { room: next.id } : null, "", `#room-${next.id}`);
      state.dialog.imageIndex = 0;
      openRoom(next.id);
    };
    if (!animate) return go();

    const sw = { parts: [], anims: [], scrollRaf: 0, cancelled: false };
    switching = sw;
    const pr = panel.getBoundingClientRect();
    const fromScroll = panel.scrollTop;

    // 1. Still copy of the old text, clipped to the panel, exactly over the old position
    const textLayer = document.createElement("div");
    textLayer.className = "dialog-text-ghost";
    Object.assign(textLayer.style, { top: `${pr.top}px`, left: `${pr.left}px`, width: `${pr.width}px`, height: `${pr.height}px` });
    ["#dialogStamp", ".dialog-info", "#dialogGalleryBar"].forEach((sel) => {
      const el = $(sel, panel);
      if (!el || el.classList.contains("is-empty")) return;
      const r = el.getBoundingClientRect();
      const copy = stripIds(el.cloneNode(true));
      Object.assign(copy.style, {
        position: "absolute", margin: "0", top: `${r.top - pr.top}px`, left: `${r.left - pr.left}px`,
        width: `${r.width}px`, height: `${r.height}px`, minHeight: "0"
      });
      const pager = $(".dialog-pager", copy);
      if (pager) pager.style.visibility = "hidden"; // the real buttons stay on screen
      textLayer.appendChild(copy);
    });
    panel.parentElement.appendChild(textLayer);
    sw.parts.push(textLayer);

    // 2. Copy of the old photo inside the photo frame
    const oldPhoto = stripIds($("#dialogVisual").cloneNode(true));
    oldPhoto.classList.add("figure-ghost");
    $("#dialogFigure").appendChild(oldPhoto);
    sw.parts.push(oldPhoto);

    // 3. Render the next room underneath (keep the scroll position for now)
    go();
    panel.scrollTop = fromScroll;
    const img = $(".dialog-figure-inner img", panel);
    if (img) {
      img.style.animation = "none";
      img.style.transition = "none"; // the dissolve is the photo's entrance
    }

    // 4. Text: old out / new in on one timeline, same easing family, opacity only
    const ease = { out: "cubic-bezier(0.4, 0, 0.6, 1)", in: "cubic-bezier(0.25, 0.1, 0.25, 1)" };
    const textOut = textLayer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: SWITCH.out, easing: ease.out, fill: "forwards" });
    sw.anims.push(textOut);
    textOut.finished.then(() => textLayer.remove()).catch(() => {});
    [$("#dialogStamp"), ...$$(".dialog-info > :not(.dialog-pager)", panel), $("#dialogGalleryBar")]
      .filter((el) => el && getComputedStyle(el).display !== "none")
      .forEach((el) => {
        sw.anims.push(
          el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: SWITCH.in, delay: SWITCH.inDelay, easing: ease.in, fill: "backwards" })
        );
      });

    // 5. Photo: dissolve as soon as the new one can be shown (it is usually preloaded already)
    const dissolve = () => {
      if (sw.cancelled) return;
      const photoOut = oldPhoto.animate([{ opacity: 1 }, { opacity: 0 }], { duration: SWITCH.photo, easing: "cubic-bezier(0.45, 0, 0.55, 1)", fill: "forwards" });
      sw.anims.push(photoOut);
      photoOut.finished
        .then(() => {
          oldPhoto.remove();
          if (switching === sw) switching = null;
        })
        .catch(() => {});
    };
    // The new photo must be fully visible and decoded underneath before the old copy fades,
    // or the empty frame shows through for a moment (a pale flash). Never wait longer than 600ms.
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      if (img) img.classList.add("is-loaded");
      requestAnimationFrame(dissolve);
    };
    if (!img) start();
    else {
      img.classList.add("is-loaded");
      const decoded = img.decode ? img.decode() : Promise.resolve();
      decoded.then(start, start);
      if (!img.complete) {
        img.addEventListener("load", start, { once: true });
        img.addEventListener("error", start, { once: true });
      }
      setTimeout(start, 600);
    }

    // 6. Phones: if the sheet was scrolled, glide back to the top on the same timeline
    if (fromScroll > 0) {
      const t0 = performance.now();
      const glideEase = cubicBezier([0.45, 0, 0.55, 1]);
      const glide = (now) => {
        const p = Math.min(1, (now - t0) / SWITCH.photo);
        panel.scrollTop = Math.round(fromScroll * (1 - glideEase(p)));
        if (p < 1) sw.scrollRaf = requestAnimationFrame(glide);
      };
      sw.scrollRaf = requestAnimationFrame(glide);
    }

    // If the pressed button just became unavailable (first / last room), keep focus on the other one
    const btn = delta > 0 ? $("#dialogNext") : $("#dialogPrev");
    if (btn.disabled && document.activeElement === btn) (delta > 0 ? $("#dialogPrev") : $("#dialogNext")).focus({ preventScroll: true });
  }

  /* Lightbox */
  function openLightbox() {
    if (!state.dialog.images.length) return;
    renderLightbox();
    $("#lightbox").showModal();
    $("#lightboxClose").focus();
  }

  function swipe(el, onStep) {
    let sx = 0;
    let sy = 0;
    el.addEventListener("touchstart", (e) => {
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
    }, { passive: true });
    el.addEventListener("touchend", (e) => {
      const dx = e.changedTouches[0].clientX - sx;
      const dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        el._swiped = Date.now();
        onStep(dx < 0 ? 1 : -1);
      }
    }, { passive: true });
  }

  function renderLightbox() {
    const d = state.dialog;
    const room = state.rooms[d.index];
    const lb = $("#lightbox");
    $("#lightboxStage").innerHTML = `<img src="${esc(assetUrl(d.images[d.imageIndex]))}" alt="${esc(
      `${roomTitle(room)} — ${L().image} ${d.imageIndex + 1}`
    )}" data-tone="${esc(room.tone)}" />`;
    $("#lightboxCount").textContent = `${pad2(d.imageIndex + 1)} / ${pad2(d.images.length)}`;
    lb.classList.toggle("is-single", d.images.length < 2);
  }

  function bindDialogs() {
    const dialog = $("#roomDialog");
    const lb = $("#lightbox");

    $("#dialogClose").addEventListener("click", requestCloseRoom);
    dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      requestCloseRoom();
    });
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) requestCloseRoom();
    });
    $("#dialogFigure").addEventListener("click", () => {
      if (Date.now() - ($(".dialog-figure-wrap")._swiped || 0) < 400) return; // a swipe is not a tap
      openLightbox();
    });
    $("#mediaPrev").addEventListener("click", () => setDialogImage(state.dialog.imageIndex - 1));
    $("#mediaNext").addEventListener("click", () => setDialogImage(state.dialog.imageIndex + 1));
    swipe($(".dialog-figure-wrap"), (step) => setDialogImage(state.dialog.imageIndex + step));
    $("#dialogThumbs").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-thumb]");
      if (btn) setDialogImage(Number(btn.dataset.thumb));
    });
    $("#dialogPrev").addEventListener("click", () => stepRoom(-1));
    $("#dialogNext").addEventListener("click", () => stepRoom(1));
    $("#dialogData").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-copy]");
      if (btn) copyValue(btn);
    });
    dialog.addEventListener("keydown", (e) => {
      if (lb.open) return;
      if (e.key === "ArrowRight") setDialogImage(state.dialog.imageIndex + 1);
      if (e.key === "ArrowLeft") setDialogImage(state.dialog.imageIndex - 1);
    });

    // Lightbox
    $("#lightboxClose").addEventListener("click", () => lb.close());
    // Back in the detail view: same image, focus on the photo that was enlarged
    lb.addEventListener("close", () => {
      if (dialog.open) $("#dialogFigure").focus({ preventScroll: true });
    });
    $("#lightboxPrev").addEventListener("click", () => setDialogImage(state.dialog.imageIndex - 1));
    $("#lightboxNext").addEventListener("click", () => setDialogImage(state.dialog.imageIndex + 1));
    lb.addEventListener("click", (e) => {
      if (Date.now() - (lb._swiped || 0) < 400) return;
      if (e.target === lb || e.target.id === "lightboxStage") lb.close();
    });
    lb.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") setDialogImage(state.dialog.imageIndex + 1);
      if (e.key === "ArrowLeft") setDialogImage(state.dialog.imageIndex - 1);
    });
    swipe(lb, (step) => setDialogImage(state.dialog.imageIndex + step));

    // Room links (delegated, survives re-render)
    $("#roomsList").addEventListener("click", (e) => {
      const link = e.target.closest("[data-room]");
      if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
      e.preventDefault();
      openRoom(link.dataset.room, { push: true });
    });

    // Back / forward and hand-edited hashes
    window.addEventListener("popstate", syncFromHash);
    window.addEventListener("hashchange", syncFromHash);
  }

  function roomIdFromHash() {
    const m = decodeURIComponent(location.hash || "").match(/^#room-(.+)$/);
    return m ? m[1] : "";
  }

  function syncFromHash() {
    const id = roomIdFromHash();
    if (id && roomIndexById(id) >= 0) {
      if (!$("#roomDialog").open || state.rooms[state.dialog.index].id !== id) openRoom(id);
    } else if ($("#roomDialog").open) {
      closeRoom();
    }
  }

  /* ------------------------------------------------------------------------
     Copy & toast
     ------------------------------------------------------------------------ */
  async function writeClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        /* fall through */
      }
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
    (document.querySelector("dialog[open]") || document.body).appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }

  async function copyValue(btn) {
    const value = btn.dataset.copy;
    const ok = await writeClipboard(value);
    if (ok) {
      showToast(L().copiedToast(btn.dataset.label, value));
      btn.textContent = L().copied;
      btn.classList.add("is-done");
      setTimeout(() => {
        btn.textContent = L().copy;
        btn.classList.remove("is-done");
      }, 1800);
    } else {
      // Select the value so it can be copied by hand
      const row = btn.closest(".data-row, .outfit-item");
      const dd = row && $("dd, .item-code", row);
      if (dd) {
        const range = document.createRange();
        range.selectNodeContents(dd);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        row.classList.add("is-selected");
        setTimeout(() => row.classList.remove("is-selected"), 4000);
      }
      showToast(L().copyFailed, { error: true, duration: 5200 });
    }
  }

  let toastTimer = 0;
  function showToast(msg, { error = false, duration = 2600 } = {}) {
    const toast = $("#toast");
    // Dialogs render in the top layer; keep the toast above them.
    const host = $$("dialog[open]").pop() || document.body;
    if (toast.parentElement !== host) host.appendChild(toast);
    toast.textContent = msg;
    toast.classList.toggle("is-error", error);
    toast.setAttribute("role", error ? "alert" : "status");
    toast.classList.remove("is-show");
    void toast.offsetWidth;
    toast.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-show"), duration);
  }

  /* ------------------------------------------------------------------------
     Header, menu, scroll
     ------------------------------------------------------------------------ */
  function bindMenu() {
    const menu = $("#menu");
    $("#menuOpen").addEventListener("click", () => {
      if (menu.open) return;
      menu.showModal();
      lockScroll(true);
      updatePauseState();
    });
    // Closing fades out the same way opening fades in (the page is unlocked at once, so a menu
    // link can already start scrolling underneath)
    let closing = 0;
    const close = () => {
      if (!menu.open || menu.classList.contains("is-closing")) return;
      lockScroll($("#roomDialog").open || $("#outfitDialog").open);
      if (reduceMotion.matches) {
        menu.close();
        return;
      }
      menu.classList.add("is-closing");
      clearTimeout(closing);
      closing = setTimeout(() => {
        menu.classList.remove("is-closing");
        menu.close();
      }, 320);
    };
    menu.addEventListener("cancel", (e) => {
      e.preventDefault(); // Esc: fade out too
      close();
    });
    menu.addEventListener("close", () => {
      lockScroll($("#roomDialog").open || $("#outfitDialog").open);
      updatePauseState();
    });
    $$("[data-close-menu]", menu).forEach((el) => el.addEventListener("click", close));
    window.addEventListener("resize", () => {
      if (window.innerWidth > 900) close();
    });

    $$("[data-lang-toggle]").forEach((btn) =>
      btn.addEventListener("click", () => setLang(state.lang === "jp" ? "en" : "jp"))
    );
  }

  /* ---- Scroll ------------------------------------------------------------------
     Positions are measured once (and again only when the layout really changes), so a
     scroll frame does nothing but a few additions and, only when a value changed, a
     transform write. Parallax runs only for photos that are currently on screen. */
  const scrollCache = { heroH: 0, darkTop: 0, headerH: 0, vh: 0, items: new Map(), live: new Set(), heroShift: null, solid: null, dark: null };
  let ticking = false;
  let measureQueued = false;

  function measureScroll() {
    measureQueued = false;
    applySquircles();
    const y = window.scrollY;
    scrollCache.heroH = heroEl().offsetHeight;
    scrollCache.headerH = $("#siteHeader").offsetHeight;
    scrollCache.vh = window.innerHeight;
    scrollCache.darkTop = $("#profile").getBoundingClientRect().top + y; // the header turns dark with the night section
    // Rooms: equal heights in normal flow, so the current one is worked out from the scroll position
    const roomsList = $("#roomsList");
    const roomEls = $$(".room", roomsList);
    const firstRoom = roomEls[0];
    scrollCache.rooms = roomEls;
    const listTop = roomsList.getBoundingClientRect().top + y;
    // Rooms stick at their CSS "top" (0 on wide screens, under the header on phones); roomsTop is
    // the scroll position where the first room has arrived there
    const stickyTop = firstRoom ? parseFloat(getComputedStyle(firstRoom).top) || 0 : 0;
    scrollCache.roomsTop = listTop - stickyTop;
    scrollCache.roomsEnd = listTop + roomsList.offsetHeight;
    scrollCache.roomH = firstRoom ? firstRoom.offsetHeight : 0;
    scrollCache.dwell = firstRoom ? parseFloat(getComputedStyle(firstRoom).marginBottom) || 0 : 0;
    scrollCache.roomP = scrollCache.roomH + scrollCache.dwell; // scroll length from one room's arrival to the next
    scrollCache.roomN = roomEls.length;
    scrollCache.covers = roomEls.map(() => -1);
    // Rest points sit where each room arrives and where it is about to be covered.
    // html has scroll-padding-top (the header), so each point is placed that much lower.
    const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    $$(".room-snap:not(.is-exit)", roomsList).forEach((el, k) => {
      const i = Math.floor(k / 2); // order: room 1 arrives, room 1 rest ends, room 2 arrives, …
      const atEnd = k % 2 === 1;
      el.style.top = `${Math.round(i * scrollCache.roomP + (atEnd ? scrollCache.dwell : 0) + pad - stickyTop)}px`;
    });
    // Paging (phones): from the top of the page to the last room's arrival, everything moves a
    // screen at a time: the first photo, the intro (with the rooms heading and the first room
    // peeking in below it), then room by room. What follows the last room scrolls freely
    const intro = $(".intro-inner");
    const headGap = Math.round(Math.min(56, Math.max(28, scrollCache.vh * 0.05)));
    const introY = intro ? Math.max(0, Math.round(intro.getBoundingClientRect().top + y - scrollCache.headerH - headGap)) : 0;
    const rests = [0];
    if (introY > 0 && introY < scrollCache.roomsTop - 40) rests.push(introY);
    // a long intro: also stop where the first room is about to come in
    if (scrollCache.roomsTop - rests[rests.length - 1] > scrollCache.roomH) rests.push(scrollCache.roomsTop - scrollCache.roomH);
    scrollCache.pageLo = 0;
    scrollCache.introY = rests.length > 1 ? rests[1] : null;
    $$(".room-snap.is-exit", roomsList).forEach((el, k) => {
      el.hidden = k >= rests.length;
      if (k < rests.length) el.style.top = `${Math.round(rests[k] - scrollCache.roomsTop + pad - stickyTop)}px`;
    });
    scrollCache.pageHi = scrollCache.roomsTop + (scrollCache.roomN - 1) * scrollCache.roomP;
    scrollCache.paging = null;
    $("#rpTotal").textContent = pad2(scrollCache.roomN);
    scrollCache.rpIdx = -1;
    scrollCache.items.forEach((item) => {
      const r = item.fig.getBoundingClientRect();
      item.top = r.top + y;
      item.h = r.height;
    });
    onScroll();
  }

  function queueMeasure() {
    if (measureQueued) return;
    measureQueued = true;
    requestAnimationFrame(measureScroll);
  }

  let parallaxIO = null;
  function setupParallax() {
    scrollCache.items.clear();
    scrollCache.live.clear();
    if (parallaxIO) parallaxIO.disconnect();
    state.parallaxEls.forEach((el) => {
      el.classList.remove("is-live");
      el.style.transform = "";
    });
    $("#heroStage").style.transform = "";
    scrollCache.heroShift = null;
    if (parallaxOff()) return;
    state.parallaxEls.forEach((el) => scrollCache.items.set(el.parentElement, { el, fig: el.parentElement, top: 0, h: 0, last: null }));
    if (!("IntersectionObserver" in window)) {
      scrollCache.items.forEach((item) => scrollCache.live.add(item));
    } else {
      parallaxIO = new IntersectionObserver(
        (entries) => {
          let added = false;
          entries.forEach((entry) => {
            const item = scrollCache.items.get(entry.target);
            if (!item) return;
            if (entry.isIntersecting) {
              scrollCache.live.add(item);
              added = true;
            } else scrollCache.live.delete(item);
            item.el.classList.toggle("is-live", entry.isIntersecting);
          });
          // A photo that just came on screen gets its position now, not at the next scroll event
          if (added) onScroll();
        },
        { rootMargin: "80px 0px" }
      );
      scrollCache.items.forEach((item) => parallaxIO.observe(item.fig));
    }
    queueMeasure();
  }

  /** After the scrolling has been still for a moment: show the words of the rooms at rest. */
  function showRestedCaptions() {
    const c = scrollCache;
    if (!c.roomN) return;
    const rel = window.scrollY - c.roomsTop;
    c.rooms.forEach((room, i) => {
      if (rel >= i * c.roomP - c.roomH * 0.02) room.querySelector(".room-caption").classList.add("is-shown");
    });
  }

  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const c = scrollCache;
      const y = window.scrollY;
      const vh = c.vh; // measured with the layout, not read per frame

      // Rooms: rel = how far the first room has gone past the top of the screen
      const rel = y - c.roomsTop;
      // Over the first photo and over the rooms the header floats on the picture; elsewhere it is paper
      // (once the last room starts to leave, the header turns to paper so its words don't pass under the menu)
      const overRooms = c.roomN > 0 && rel >= -c.headerH * 0.5 && rel < (c.roomN - 1) * c.roomP + c.dwell + c.headerH;
      const solid = y > c.heroH - c.headerH && !overRooms;
      // The large logo and the contents list fade out over the first ~45% of the photo's scroll,
      // before they reach the header; only then do the header's own logo and menu come back.
      if (heroMode() !== "rooms") {
        const out = Math.round(Math.min(1, Math.max(0, y / (c.heroH * 0.45))) * 100) / 100;
        if (out !== c.heroOut) {
          const hero = heroEl();
          hero.style.setProperty("--hero-out", out);
          hero.classList.toggle("is-marked-out", out >= 0.98);
          c.heroOut = out;
        }
      }
      const overMark = heroMode() !== "rooms" && y < c.heroH * 0.5;
      if (overMark !== c.overMark) {
        $("#siteHeader").classList.toggle("is-over-mark", overMark);
        c.overMark = overMark;
      }
      const dark = y + c.headerH + 1 >= c.darkTop;
      if (solid !== c.solid || dark !== c.dark) {
        const header = $("#siteHeader");
        header.classList.toggle("is-solid", solid);
        header.classList.toggle("is-dark", dark);
        c.solid = solid;
        c.dark = dark;
      }
      // Phones snap room by room only while the rooms fill the screen
      const paging = phonePaging.matches && c.roomN > 0 && y >= c.pageLo - 2 && y <= c.pageHi + 2;
      if (paging !== c.paging) {
        document.documentElement.classList.toggle("is-paging", paging);
        c.paging = paging;
      }
      // Small "01 — 05" marker at the right while the rooms are on screen
      if (c.roomN && c.roomH) {
        const P = c.roomP;
        const on = rel > -c.vh * 0.35 && rel < (c.roomN - 1) * P + c.dwell + c.roomH * 0.5;
        const idx = Math.max(0, Math.min(c.roomN - 1, Math.floor((rel + c.roomH * 0.5) / P)));
        let waiting = false;
        c.rooms.forEach((room, i) => {
          // The words belong to a room at rest: they step away as soon as it moves back down, and
          // rise in only once the scrolling has actually stopped (a phone's flick creeps the last
          // few pixels for a long time; starting then looked like the name was already there)
          const cap = room.querySelector(".room-caption");
          const atRest = rel >= i * P - c.roomH * 0.02;
          if (!atRest && cap.classList.contains("is-shown")) cap.classList.remove("is-shown");
          else if (atRest && !cap.classList.contains("is-shown")) {
            // once the room is pinned it no longer moves, however fast the page is still going
            // (a flick carries on through the pause before the next room); only the last few
            // pixels of the approach have to wait for the creep to fade
            if (rel >= i * P - 1 || motion.v < SLOW) cap.classList.add("is-shown");
            else waiting = true;
          }
          // 0 → 1 while the next room slides over this one
          const cover = i < c.roomN - 1 ? Math.round(Math.max(0, Math.min(1, (rel - i * P - c.dwell) / c.roomH)) * 100) / 100 : 0;
          if (cover !== c.covers[i]) {
            room.style.setProperty("--cover", cover);
            c.covers[i] = cover;
          }
        });
        clearTimeout(c.showTimer);
        if (waiting) c.showTimer = setTimeout(showRestedCaptions, 160);
        if (on !== c.rpOn) {
          $("#roomsProgress").classList.toggle("is-on", on);
          c.rpOn = on;
        }
        if (idx !== c.rpIdx) {
          $("#rpNow").textContent = pad2(idx + 1);
          $("#rpFill").style.transform = `scaleY(${(idx + 1) / c.roomN})`;
          c.rpIdx = idx;
        }
      }
      if (parallaxOff()) return;

      if (y < c.heroH) {
        const shift = Math.round(y * 0.22 * 2) / 2;
        if (shift !== c.heroShift) {
          $("#heroStage").style.transform = `translate3d(0, ${shift}px, 0)`;
          c.heroShift = shift;
        }
      }
      c.live.forEach((item) => {
        if (!item.h) return;
        const centre = item.top - y + item.h / 2;
        const progress = Math.max(-1, Math.min(1, (centre - vh / 2) / (vh / 2 + item.h / 2)));
        const shift = Math.round(progress * item.h * 0.06 * 2) / 2; // half-pixel steps: skip no-op writes
        if (shift !== item.last) {
          item.el.style.transform = `translate3d(0, ${shift}px, 0)`;
          item.last = shift;
        }
      });
    });
  }

  /* ------------------------------------------------------------------------
     Init
     ------------------------------------------------------------------------ */
  /* Reload keeps your place. The page is built after its data arrives, so the browser's own
     restoring (and its jump to a #section in the address) happens while the page is still short
     and lands in the wrong place, typically the first room. We keep the position ourselves and
     put it back once everything is in place. */
  const SCROLL_KEY = "gw-scroll";
  const placeKey = () => location.pathname + location.hash;
  function takeSavedPlace() {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    let saved = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(SCROLL_KEY) || "null");
      sessionStorage.removeItem(SCROLL_KEY);
    } catch (e) { /* private mode: start at the top */ }
    window.addEventListener("pagehide", () => {
      try { sessionStorage.setItem(SCROLL_KEY, JSON.stringify({ url: placeKey(), y: Math.round(window.scrollY) })); } catch (e) {}
    });
    return saved && saved.url === placeKey() && typeof saved.y === "number" && saved.y >= 0 ? saved.y : null;
  }
  function restorePlace(savedY) {
    let target = null;
    if (savedY === null) {
      const h = location.hash;
      if (!h || /^#room-/.test(h)) return;
      try { target = document.querySelector(h); } catch (e) { return; }
      if (!target) return;
    }
    const placeY = () => {
      if (savedY !== null) return savedY;
      const headerH = $("#siteHeader").offsetHeight;
      const head = target.classList.contains("section") ? $(".section-head", target) : null;
      const gap = head ? Math.round(Math.min(56, Math.max(28, window.innerHeight * 0.05))) : 0;
      return Math.max(0, Math.round((head || target).getBoundingClientRect().top + window.scrollY - (target.id === "top" ? 0 : headerH + gap)));
    };
    let moved = false; // the reader scrolls first: leave them where they are
    ["wheel", "touchstart", "keydown"].forEach((t) => window.addEventListener(t, () => { moved = true; }, { once: true, passive: true }));
    const go = () => {
      if (moved) return;
      const html = document.documentElement;
      html.style.scrollBehavior = "auto"; // the page's smooth scrolling is for clicks, not for this
      window.scrollTo(0, placeY());
      html.style.scrollBehavior = "";
    };
    go();
    requestAnimationFrame(go);
    // fonts can still change the height of the text above; put it right once more
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => requestAnimationFrame(go));
  }

  async function init() {
    const savedY = takeSavedPlace();
    applySquircles(); // phones: frame the first photo before anything loads
    state.lang = initialLang();

    const [site, rooms, projects, outfits] = await Promise.allSettled([
      loadJson("./data/site.json"),
      loadJson("./data/rooms.json"),
      loadJson("./data/projects.json"),
      loadJson("./data/outfits.json")
    ]);
    // outfits.json is optional: without it the section simply stays hidden
    if (outfits.status === "rejected") console.info("[gogh works] no outfits:", outfits.reason && outfits.reason.message);
    [site, rooms, projects].forEach((r) => {
      if (r.status === "rejected") {
        state.loadError = true;
        console.error("[gogh works]", r.reason);
      }
    });

    state.site = site.status === "fulfilled" && site.value && typeof site.value === "object" ? site.value : {};
    state.rooms = normalizeRooms(rooms.status === "fulfilled" ? itemsOf(rooms.value) : []);
    state.projects = normalizeProjects(projects.status === "fulfilled" ? itemsOf(projects.value) : []);
    state.outfits = normalizeOutfits(outfits.status === "fulfilled" ? itemsOf(outfits.value) : []);

    applyStaticText();
    renderSocial();
    renderHero();
    renderRooms();
    renderOutfits();
    renderProjects();
    observeInk();
    lockTextHeights();

    bindHero();
    bindDialogs();
    bindOutfits();
    bindMenu();
    bindJumps();
    settleRooms();
    window.addEventListener("scroll", onScroll, { passive: true });
    // where supported, the end of a snap is reported at once (the last scroll event can come late)
    window.addEventListener("scrollend", onScroll, { passive: true });
    // Mobile toolbars change only the height while scrolling. That needs a cheap re-measure,
    // never the text re-layout below, which runs only when the width really changes.
    let lastWidth = window.innerWidth;
    let resizeTimer = 0;
    window.addEventListener("resize", () => {
      if (!parallaxOff()) queueMeasure();
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if ($("#roomDialog").open) sizeDialogPanel();
        if (window.innerWidth === lastWidth) return;
        lastWidth = window.innerWidth;
        refitHero();
        lockTextHeights();
        queueMeasure();
      }, 120);
    }, { passive: true });
    // Fonts, images and language changes can move things: re-measure only then
    if ("ResizeObserver" in window) new ResizeObserver(queueMeasure).observe(document.body);
    const onMotionPref = () => setupParallax();
    [reduceMotion, touchScreen].forEach((mq) => mq.addEventListener && mq.addEventListener("change", onMotionPref));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { refitHero(); lockTextHeights(); queueMeasure(); });
    measureScroll();
    restorePlace(savedY);

    // Shared link to a room: https://…/#room-room-id
    const id = roomIdFromHash();
    if (id && roomIndexById(id) >= 0) {
      history.replaceState(null, "", location.href);
      openRoom(id);
    }
  }

  init();
})();
