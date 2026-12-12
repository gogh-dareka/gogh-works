/* dareka / gogh works — the page's script
   Reads data/site.json, rooms.json, outfits.json and projects.json (the shapes the admin page
   writes) and builds the page from them. Nothing here needs editing to add a room or an outfit. */
(() => {
  "use strict";

  /* ------------------------------------------------------------------------
     Words on the page (edit here to change the interface wording)
     ------------------------------------------------------------------------ */
  const I18N = {
    jp: {
      skip: "本文へ移動",
      ariaMenu: "メニュー",
      ariaLang: "English に切り替える",
      theme: "夜の表示",
      rooms: "ルーム",
      outfits: "コーデ",
      tools: "ツール・企画",
      maker: "gogh のマルチルーム制作",
      seeAll: "すべて見る",
      inRow: "横に並べる",
      prev: "前へ",
      next: "次へ",
      close: "閉じる",
      share: "この項目のリンクを共有",
      details: "詳細",
      viewRoom: "この部屋を見る →",
      soon: "準備中",
      kinds: { room: "Room", outfit: "Outfit", tool: "Tool" },
      released: "公開",
      type: "種類",
      roomId: "ルームID",
      workshopId: "Workshop ID",
      status: "状態",
      copy: "コピー",
      copyCode: "コードをコピー",
      copied: "コピーしました",
      copyFailed: "コピーできませんでした",
      codeSoon: "コード準備中",
      wornOnly: "着用のみ",
      workshop: "Steam Workshop で見る",
      playlist: "BGMプレイリストを開く",
      roomWip: "公開に向けて制作中の部屋です。",
      outfitHowto: "gogh の服の配布機能で受け取れます。配布コードをコピーして、アプリで入力してください。",
      open: "開く",
      linkLater: "リンクは公開後に追加します。",
      linkCopied: "リンクをコピーしました",
      viewLabels: ["正面", "横", "背面"],
      noRooms: "まだルームがありません",
      noTools: "まだ項目がありません",
      loadError: "データを読み込めませんでした。時間をおいて開き直してください。",
      untitled: "名称未設定"
    },
    en: {
      skip: "Skip to content",
      ariaMenu: "Menu",
      ariaLang: "日本語に切り替える (Switch to Japanese)",
      theme: "Night view",
      rooms: "Multi rooms",
      outfits: "Outfits",
      tools: "Tools & projects",
      maker: "Multi rooms for gogh",
      seeAll: "See all",
      inRow: "Show in a row",
      prev: "Previous",
      next: "Next",
      close: "Close",
      share: "Share a link to this",
      details: "Details",
      viewRoom: "View this room →",
      soon: "Coming soon",
      kinds: { room: "Room", outfit: "Outfit", tool: "Tool" },
      released: "Released",
      type: "Type",
      roomId: "Room ID",
      workshopId: "Workshop ID",
      status: "Status",
      copy: "Copy",
      copyCode: "Copy code",
      copied: "Copied",
      copyFailed: "Couldn't copy",
      codeSoon: "Code coming soon",
      wornOnly: "Worn only",
      workshop: "View on Steam Workshop",
      playlist: "Open the room playlist",
      roomWip: "A room still being made.",
      outfitHowto: "Shared through gogh's outfit sharing: copy a code and enter it in the app.",
      open: "Open",
      linkLater: "A link will be added once it's out.",
      linkCopied: "Link copied",
      viewLabels: ["Front", "Side", "Back"],
      noRooms: "No rooms yet",
      noTools: "Nothing here yet",
      loadError: "Couldn't load the page's data. Please try again later.",
      untitled: "Untitled"
    }
  };
  const LANG_KEY = "gogh-works-lang";
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const TONES = ["night", "breeze", "dawn", "mist"];
  const POSITIONS = { center: "50% 50%", top: "50% 18%", bottom: "50% 82%", left: "22% 50%", right: "78% 50%" };

  const root = document.documentElement;
  const $ = (id) => document.getElementById(id);
  const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
  const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const state = { lang: "jp", site: {}, room: [], outfit: [], tool: [] };
  const L = () => I18N[state.lang];

  /* ------------------------------------------------------------------------
     Small helpers
     ------------------------------------------------------------------------ */
  const str = (v) => (v === null || v === undefined ? "" : String(v).trim());
  const pad2 = (n) => String(n).padStart(2, "0");
  const esc = (v) => str(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  /** titleJp / titleEn for the language in use, falling back to the other one */
  function pick(obj, base) {
    const jp = str(obj[base + "Jp"]), en = str(obj[base + "En"]);
    return state.lang === "en" ? en || jp : jp || en;
  }
  /** the other language's title, shown small under the main one (only when it says something new) */
  function other(obj, base) {
    const v = state.lang === "en" ? str(obj[base + "Jp"]) : str(obj[base + "En"]);
    return v && v !== pick(obj, base) ? v : "";
  }
  /** "Feb 2026", "2026-02", "2026/2", "2026年2月" → "Feb 2026" */
  function formatDate(raw) {
    const s = str(raw);
    if (!s) return "";
    let m = s.match(/^(\d{4})\s*[-/.年]\s*(\d{1,2})/);
    if (m && +m[2] >= 1 && +m[2] <= 12) return `${MONTHS[+m[2] - 1]} ${m[1]}`;
    m = s.match(/^([A-Za-z]{3})[A-Za-z]*\.?,?\s+(\d{4})$/);
    if (m) {
      const i = MONTHS.findIndex((mo) => mo.toLowerCase() === m[1].toLowerCase());
      if (i >= 0) return `${MONTHS[i]} ${m[2]}`;
    }
    return s;
  }
  const dateValue = (raw) => {
    const m = formatDate(raw).match(/^([A-Z][a-z]{2}) (\d{4})$/);
    return m ? +m[2] * 12 + MONTHS.indexOf(m[1]) : 0;
  };
  // pictures not uploaded yet, sent by the admin page while previewing (file name -> picture)
  const previewAssets = new Map();
  /** an image path that works under https://user.github.io/repo/ ("/assets/x.jpg" and "assets/x.jpg" alike) */
  function assetUrl(src) {
    const s = str(src);
    if (!s) return "";
    if (/^(https?:)?\/\//i.test(s) || /^(data|blob):/i.test(s)) return s;
    if (previewAssets.size && previewAssets.has(s.split("/").pop())) return previewAssets.get(s.split("/").pop());
    const rel = "./" + s.replace(/^(\.\/)+/, "").replace(/^\/+/, "");
    try {
      return encodeURI(decodeURI(rel));
    } catch {
      return rel;
    }
  }
  /** only http(s) links; "x.com/abc" without a scheme becomes https://x.com/abc */
  function safeUrl(u) {
    const s = str(u)
      .replace(/^[<"'「『（(]+|[>"'」』）)]+$/g, "")
      .replace(/\s+/g, "")
      .replace(/^(https?)(?::|：)?\/\/?/i, "$1://")
      .replace(/^ttps?:\/\//i, (m) => "h" + m);
    if (/^https?:\/\//i.test(s)) return s;
    if (/^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(s)) return "https://" + s;
    return "";
  }
  function socialUrl(value, base) {
    const v = str(value);
    if (/^@[\w.-]+$/.test(v)) return base + v.slice(1);
    return safeUrl(v);
  }
  const slugify = (v) => str(v).toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
  function uniqueId(base, used, fallback) {
    let id = slugify(base) || fallback, n = 2;
    while (used.has(id)) id = `${slugify(base) || fallback}-${n++}`;
    used.add(id);
    return id;
  }
  function toList(v) {
    if (Array.isArray(v)) return v.map((x) => (x && typeof x === "object" ? x.image || x.src || x.value || "" : x)).map(str).filter(Boolean);
    const s = str(v);
    return s ? [s] : [];
  }
  const toBool = (v, fallback) => (v === undefined || v === null || v === "" ? fallback : v === true || v === "true");
  const isPublished = (item) => toBool(item.published, true);
  const itemsOf = (json) => (Array.isArray(json) ? json : json && Array.isArray(json.items) ? json.items : []);
  /** a name never splits inside its brackets, e.g. "（仮）" */
  const nameHTML = (text) => esc(text).replace(/([（(][^（）()]*[）)])/g, '<span class="nb">$1</span>');
  /** Japanese text breaks only between phrases: after 、 and 。 (and where the browser knows better) */
  const phrases = (text) =>
    str(text)
      .split(/(?<=[、。！？])/)
      .filter(Boolean)
      .map((p) => `<span class="ph">${nameHTML(p)}</span>`)
      .join("");

  /* ------------------------------------------------------------------------
     Data (the same shapes the admin page writes; drafts never reach the page)
     ------------------------------------------------------------------------ */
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
          titleJp: str(r.titleJp), titleEn: str(r.titleEn),
          summaryJp: str(r.summaryJp), summaryEn: str(r.summaryEn),
          descriptionJp: str(r.descriptionJp), descriptionEn: str(r.descriptionEn),
          coverImage: str(r.coverImage),
          coverPosition: POSITIONS[str(r.coverPosition)] ? str(r.coverPosition) : "center",
          gallery: toList(r.gallery),
          roomId: str(r.roomId),
          workshopId,
          workshopUrl: safeUrl(r.workshopUrl) || (/^\d+$/.test(workshopId) ? `https://steamcommunity.com/sharedfiles/filedetails/?id=${workshopId}` : ""),
          playlistUrl: safeUrl(r.playlistUrl),
          specs: toList(r.specs),
          tone: TONES.includes(str(r.tone)) ? str(r.tone) : "mist"
        };
      });
  }
  function normalizeOutfits(list) {
    const used = new Set();
    return list
      .filter((o) => o && typeof o === "object" && (str(o.titleJp) || str(o.titleEn)) && isPublished(o))
      .map((o, i) => ({
        id: uniqueId(o.id, used, `outfit-${i + 1}`),
        date: str(o.date),
        titleJp: str(o.titleJp), titleEn: str(o.titleEn),
        descriptionJp: str(o.descriptionJp), descriptionEn: str(o.descriptionEn),
        images: toList(o.images),
        items: (Array.isArray(o.items) ? o.items : [])
          .filter((it) => it && typeof it === "object")
          .map((it) => ({ categoryJp: str(it.categoryJp), categoryEn: str(it.categoryEn), nameJp: str(it.nameJp), nameEn: str(it.nameEn), code: str(it.code), distributed: toBool(it.distributed, true) }))
          .filter((it) => it.categoryJp || it.categoryEn || it.nameJp || it.nameEn || it.code)
      }));
  }
  function normalizeTools(list) {
    const used = new Set();
    return list
      .filter((p) => p && typeof p === "object" && (str(p.titleJp) || str(p.titleEn)) && isPublished(p))
      .map((p, i) => ({
        id: uniqueId(p.id, used, `project-${i + 1}`),
        category: str(p.category), status: str(p.status),
        titleJp: str(p.titleJp), titleEn: str(p.titleEn),
        summaryJp: str(p.summaryJp), summaryEn: str(p.summaryEn),
        image: str(p.image),
        url: safeUrl(p.url),
        linkLabelJp: str(p.linkLabelJp), linkLabelEn: str(p.linkLabelEn)
      }));
  }
  /** a room's card shows its first extra photo when there is one (covers often carry the title in large
      letters, which crops badly into a tall card), otherwise its cover; the popup starts from the same one */
  const cardImage = (r) => r.gallery[0] || r.coverImage;
  const roomImages = (r) => [cardImage(r), r.coverImage, ...r.gallery].filter((v, i, a) => v && a.indexOf(v) === i);
  const imagesOf = (kind, x) => (kind === "room" ? roomImages(x) : kind === "outfit" ? x.images : x.image ? [x.image] : []);

  /* ------------------------------------------------------------------------
     Building the page
     ------------------------------------------------------------------------ */
  const MARK = `<svg viewBox="-30 -30 60 60" aria-hidden="true"><path d="M-17 24 V-5 A17 17 0 0 1 17 -5 V24 Z" fill="none" stroke="currentColor" stroke-width="2"/><line x1="4" y1="-22" x2="4" y2="24" stroke="currentColor" stroke-width="2"/><circle cx="-4.5" cy="15" r="7.6" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
  const img = (src, pos) => `<img src="${esc(assetUrl(src))}" alt="" loading="lazy" decoding="async" draggable="false"${pos ? ` style="object-position:${POSITIONS[pos] || POSITIONS.center}"` : ""}>`;

  function renderRooms() {
    const list = state.room;
    $("nRooms").textContent = pad2(list.length);
    // "New" goes on the most recently released room that has a photo
    let newest = -1, best = 0;
    list.forEach((r, i) => { const t = dateValue(r.date); if (cardImage(r) && t > best) { best = t; newest = i; } });
    $("roomStrip").innerHTML = list.length
      ? list.map((r, i) => {
          const src = cardImage(r), has = !!src;
          return `<button class="card" type="button" data-kind="room" data-i="${i}"><span class="pic${has ? "" : " blank"}" data-tone="${r.tone}">${has ? img(src, src === r.coverImage ? r.coverPosition : "") : `<span class="soon-mark">${MARK}</span>`}${i === newest ? `<span class="new">New</span>` : ""}</span>
            <span class="no">${pad2(i + 1)}${has ? "" : `<span class="soon">${esc(L().soon)}</span>`}</span><span class="t">${nameHTML(pick(r, "title") || L().untitled)}</span><span class="e">${esc(other(r, "title"))}</span></button>`;
        }).join("")
      : "";
    let empty = $("roomsEmpty");
    if (!list.length && !empty) $("roomStrip").insertAdjacentHTML("afterend", `<p class="empty" id="roomsEmpty"></p>`);
    if ((empty = $("roomsEmpty"))) empty.textContent = list.length ? "" : L().noRooms;
  }
  function renderOutfits() {
    const list = state.outfit, strip = $("outfitStrip"), few = list.length < 3;
    $$("[data-needs='outfits']").forEach((el) => (el.hidden = !list.length));
    strip.classList.toggle("is-few", few);
    document.querySelector('.arrows[data-for="outfitStrip"]').hidden = few;
    $("nOutfits").textContent = pad2(list.length);
    strip.innerHTML = list.map((o, i) => `<button class="card" type="button" data-kind="outfit" data-i="${i}"><span class="pic${o.images[0] ? "" : " blank"}">${o.images[0] ? img(o.images[0]) : `<span class="soon-mark">${MARK}</span>`}</span>
      <span class="no">${pad2(i + 1)}</span><span class="t">${nameHTML(pick(o, "title") || L().untitled)}</span><span class="e">${o.items.map((it) => esc(pick(it, "category"))).filter(Boolean).join(" · ")}</span></button>`).join("");
  }
  function renderTools() {
    const list = state.tool;
    $("nTools").textContent = pad2(list.length);
    $("toolList").innerHTML = list.length
      ? list.map((p, i) => `<button class="tool" type="button" data-kind="tool" data-i="${i}"><span class="no">${pad2(i + 1)}</span>
          <span class="t">${nameHTML(pick(p, "title") || L().untitled)}<small class="jp">${esc(pick(p, "summary"))}</small></span><span class="k">${esc(p.category)}</span><span class="s">${p.status ? `<i></i>${esc(p.status)}` : ""}</span><span class="go" aria-hidden="true">→</span></button>`).join("")
      : `<p class="empty">${esc(L().noTools)}</p>`;
  }
  function renderAbout() {
    const s = state.site;
    const about = pick(s, "about");
    const cut = about.search(/。/);
    const lead = cut >= 0 ? about.slice(0, cut + 1) : about, sub = cut >= 0 ? about.slice(cut + 1) : "";
    $("aboutLead").innerHTML = phrases(lead);
    $("aboutSub").innerHTML = phrases(sub);
    $("aboutSub").hidden = !sub;
    const face = $("face"), avatar = assetUrl(s.avatar);
    face.hidden = !avatar;
    if (avatar && face.dataset.src !== avatar) { face.dataset.src = avatar; face.innerHTML = `<img src="${esc(avatar)}" alt="">`; }
    const links = [
      ["X", socialUrl(s.xUrl || s.xHandle, "https://x.com/")],
      ["Bluesky", socialUrl(s.bskyUrl || s.bskyHandle, "https://bsky.app/profile/")],
      ["GitHub", socialUrl(s.githubUrl || s.githubHandle, "https://github.com/")]
    ].filter(([, u]) => u);
    $("links").innerHTML = links.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${n} ↗</a>`).join("");
    $("note").textContent = pick(s, "note");
    $("year").textContent = String(new Date().getFullYear());
  }
  function applyText() {
    const t = L();
    root.lang = state.lang === "en" ? "en" : "ja";
    $$("[data-i18n]").forEach((el) => { if (typeof t[el.dataset.i18n] === "string") el.textContent = t[el.dataset.i18n]; });
    $$("[data-i18n-label]").forEach((el) => { if (typeof t[el.dataset.i18nLabel] === "string") el.setAttribute("aria-label", t[el.dataset.i18nLabel]); });
    $$("[data-site]").forEach((el) => (el.textContent = str(state.site[el.dataset.site]) || el.textContent));
    $$(".lang span").forEach((s) => s.classList.toggle("is-on", s.dataset.lang === state.lang));
    $("allBtn").textContent = $("roomStrip").classList.contains("is-grid") ? t.inRow : t.seeAll;
    if (heroRoom >= 0) $("showingName").innerHTML = nameHTML(pick(state.room[heroRoom], "title"));
  }
  function renderAll() {
    applyText();
    renderRooms();
    renderOutfits();
    renderTools();
    renderAbout();
    watchImages();
    $$(".strip").forEach((s) => s.dispatchEvent(new Event("scroll")));
  }
  function watchImages(el = document) {
    $$("img", el).forEach((im) => {
      const done = () => im.classList.add("is-loaded");
      if (im.complete && im.naturalWidth) done();
      else {
        im.addEventListener("load", done, { once: true });
        // a missing picture: the card keeps its quiet placeholder colour
        im.addEventListener("error", () => { console.warn("[gogh works] image not found:", im.getAttribute("src")); im.remove(); }, { once: true });
      }
    });
  }

  /* ------------------------------------------------------------------------
     Language: ?lang=en, then the last choice, then the browser's language
     ------------------------------------------------------------------------ */
  function initialLang() {
    const q = new URLSearchParams(location.search).get("lang");
    if (q === "en" || q === "jp" || q === "ja") return q === "en" ? "en" : "jp";
    try { const s = localStorage.getItem(LANG_KEY); if (s === "en" || s === "jp") return s; } catch { /* storage unavailable */ }
    return (navigator.language || "ja").toLowerCase().startsWith("ja") ? "jp" : "en";
  }
  $("langBtn").addEventListener("click", () => {
    state.lang = state.lang === "jp" ? "en" : "jp";
    try { localStorage.setItem(LANG_KEY, state.lang); } catch { /* storage unavailable */ }
    renderAll();
    if (cur) fill(cur.kind, cur.i, false);
  });

  /* ------------------------------------------------------------------------
     Day / night: the device's setting; the switch changes it for this visit only,
     so the next time the page opens it follows the device again
     ------------------------------------------------------------------------ */
  const dark = matchMedia("(prefers-color-scheme: dark)");
  let chosen = null;
  const themeColor = () => {
    const night = root.dataset.theme === "night", dusk = root.classList.contains("is-dusk");
    document.querySelector('meta[name="theme-color"]').content = dusk ? (night ? "#0a0f1c" : "#111829") : night ? "#111829" : "#f3f1ec";
  };
  const applyTheme = (t) => { root.dataset.theme = t; $("themeBtn").setAttribute("aria-checked", String(t === "night")); themeColor(); };
  applyTheme(dark.matches ? "night" : "day");
  dark.addEventListener("change", (e) => { if (!chosen) applyTheme(e.matches ? "night" : "day"); });
  $("themeBtn").addEventListener("click", () => { chosen = root.dataset.theme === "night" ? "day" : "night"; applyTheme(chosen); });

  /* ------------------------------------------------------------------------
     The first picture (site.json "heroMode"), picked again on each visit:
       "rooms" — a photo from the rooms marked for the top
       "images" — one of the photos listed in heroImages
       "videos" — one of the short silent loops in heroVideos, over heroImage while it loads
       older forms still work: "image" / no mode with heroImage, and "video" with heroVideo
     ------------------------------------------------------------------------ */
  let heroRoom = -1;
  let pickSeed = null; // the admin page's preview: two pages side by side pick the same photo
  const anyOf = (list) => list[Math.min(list.length - 1, Math.floor((pickSeed === null ? Math.random() : pickSeed) * list.length))];
  function renderHero() {
    const s = state.site, mode = str(s.heroMode), still = str(s.heroImage);
    const stills = toList(s.heroImages), clips = toList(s.heroVideos);
    const win = $("win");
    let src = "", clip = "", pos = str(s.heroPosition) || "center";
    heroRoom = -1;
    if (mode === "images" && stills.length) src = anyOf(stills);
    else if (mode === "videos" && clips.length) { clip = anyOf(clips); src = still; }
    else if (mode === "video" && str(s.heroVideo)) { clip = str(s.heroVideo); src = still; }
    else if (still && !["rooms", "images", "videos"].includes(mode)) src = still;
    if (clip && reduceMotion()) clip = "";
    if (!src && !clip) {
      // photos from the featured rooms; the extra photos come first, as covers often carry the title
      const featured = state.room.filter((r) => r.showInHero);
      const from = featured.length ? featured : state.room.slice(0, 1);
      let pool = from.flatMap((r) => r.gallery.map((g) => ({ src: g, r })));
      if (!pool.length) pool = from.filter((r) => r.coverImage).map((r) => ({ src: r.coverImage, r, pos: r.coverPosition }));
      const one = anyOf(pool);
      pos = "center";
      if (one) { src = one.src; pos = one.pos || "center"; heroRoom = state.room.indexOf(one.r); }
    }
    const p = POSITIONS[pos] || POSITIONS.center;
    win.innerHTML = clip
      ? `<video src="${esc(assetUrl(clip))}" ${src ? `poster="${esc(assetUrl(src))}"` : ""} autoplay muted loop playsinline aria-hidden="true" style="object-position:${p}"></video>`
      : src ? `<img src="${esc(assetUrl(src))}" alt="" fetchpriority="high" style="object-position:${p}">` : "";
    $("showing").hidden = heroRoom < 0;
    if (heroRoom >= 0) $("showingName").innerHTML = nameHTML(pick(state.room[heroRoom], "title"));
    const media = win.firstElementChild;
    if (!media) return ready();
    if (media.tagName === "VIDEO") media.muted = true;
    media.complete || media.readyState >= 2 ? ready() : media.addEventListener(media.tagName === "VIDEO" ? "loadeddata" : "load", ready, { once: true });
    media.addEventListener("error", ready, { once: true });
    setTimeout(ready, 2500);
  }
  /* ------------------------------------------------------------------------
     Typefaces (site.json "displayFont" for the big words and headings, "nameFont" for the names).
     Each comes with its own weights, spacing and size, so that any of them sits well
     ------------------------------------------------------------------------ */
  const DISPLAY_FONTS = {
    "fraunces": { family: "Fraunces", q: "Fraunces:opsz,wght@9..144,100..300", hero: 100, head: 200, opsz: 144, lsHero: "-.03em", lsHead: ".02em", scale: 1 },
    "cormorant": { family: "Cormorant Garamond", q: "Cormorant+Garamond:wght@300;400", hero: 300, head: 300, lsHero: "-.01em", lsHead: ".03em", scale: 1.12 },
    "noto-serif-display": { family: "Noto Serif Display", q: "Noto+Serif+Display:wght@100..300", hero: 100, head: 200, lsHero: "-.02em", lsHead: ".02em", scale: 1 },
    "newsreader": { family: "Newsreader", q: "Newsreader:opsz,wght@6..72,200..300", hero: 200, head: 200, opsz: 72, lsHero: "-.025em", lsHead: ".015em", scale: 1.03 },
    "playfair": { family: "Playfair", q: "Playfair:opsz,wght@5..1200,300..400", hero: 300, head: 300, opsz: 300, lsHero: "-.02em", lsHead: ".02em", scale: 1 },
    "instrument-serif": { family: "Instrument Serif", q: "Instrument+Serif", hero: 400, head: 400, lsHero: "-.015em", lsHead: ".03em", scale: 1.06 },
    "bodoni-moda": { family: "Bodoni Moda", q: "Bodoni+Moda:opsz,wght@6..96,400", hero: 400, head: 400, opsz: 96, lsHero: "-.03em", lsHead: ".01em", scale: 0.96 },
    "inter-tight": { family: "Inter Tight", q: "Inter+Tight:wght@200;300", hero: 300, head: 300, lsHero: "-.05em", lsHead: "-.045em", scale: 1 },
    "jost": { family: "Jost", q: "Jost:wght@200;300", hero: 300, head: 300, lsHero: "-.035em", lsHead: "-.01em", scale: 1 },
    "tenor-sans": { family: "Tenor Sans", q: "Tenor+Sans", hero: 400, head: 400, lsHero: "-.02em", lsHead: ".02em", scale: 0.94 },
    "spectral": { family: "Spectral", q: "Spectral:wght@200;300", hero: 200, head: 200, lsHero: "-.02em", lsHead: ".02em", scale: 1 },
    "literata": { family: "Literata", q: "Literata:opsz,wght@7..72,200..300", hero: 200, head: 200, opsz: 72, lsHero: "-.025em", lsHead: ".01em", scale: 1 },
    "eb-garamond": { family: "EB Garamond", q: "EB+Garamond:wght@400", hero: 400, head: 400, lsHero: "-.015em", lsHead: ".02em", scale: 1.06 },
    "libre-caslon-display": { family: "Libre Caslon Display", q: "Libre+Caslon+Display", hero: 400, head: 400, lsHero: "-.015em", lsHead: ".03em", scale: 1.04 },
    "bellefair": { family: "Bellefair", q: "Bellefair", hero: 400, head: 400, lsHero: "-.01em", lsHead: ".04em", scale: 1.04 },
    "italiana": { family: "Italiana", q: "Italiana", hero: 400, head: 400, lsHero: "0em", lsHead: ".06em", scale: 1 },
    "marcellus": { family: "Marcellus", q: "Marcellus", hero: 400, head: 400, lsHero: "-.02em", lsHead: ".03em", scale: 0.96 },
    "josefin-sans": { family: "Josefin Sans", q: "Josefin+Sans:wght@100..300", hero: 100, head: 200, lsHero: "-.02em", lsHead: ".04em", scale: 1 },
    "raleway": { family: "Raleway", q: "Raleway:wght@100..300", hero: 100, head: 200, lsHero: "-.03em", lsHead: ".02em", scale: 0.98 },
    "outfit": { family: "Outfit", q: "Outfit:wght@100..300", hero: 100, head: 200, lsHero: "-.04em", lsHead: "-.01em", scale: 1 },
    "manrope": { family: "Manrope", q: "Manrope:wght@200..300", hero: 200, head: 200, lsHero: "-.05em", lsHead: "-.02em", scale: 0.96 }
  };
  const NAME_FONTS = {
    "zen-old-mincho": { family: "Zen Old Mincho", q: "", ls: "0em" },
    "shippori-mincho": { family: "Shippori Mincho", q: "Shippori+Mincho:wght@400;500", ls: ".01em" },
    "noto-serif-jp": { family: "Noto Serif JP", q: "Noto+Serif+JP:wght@300;400;500", ls: "0em" },
    "zen-kaku-gothic": { family: "Zen Kaku Gothic New", q: "", ls: "-.01em" },
    "kaisei-tokumin": { family: "Kaisei Tokumin", q: "Kaisei+Tokumin:wght@400;500", ls: "0em" },
    "kaisei-decol": { family: "Kaisei Decol", q: "Kaisei+Decol:wght@400;500", ls: ".01em" },
    "hina-mincho": { family: "Hina Mincho", q: "Hina+Mincho", ls: ".02em" },
    "sawarabi-mincho": { family: "Sawarabi Mincho", q: "Sawarabi+Mincho", ls: "0em" },
    "biz-udp-mincho": { family: "BIZ UDPMincho", q: "BIZ+UDPMincho", ls: "0em" },
    "klee-one": { family: "Klee One", q: "Klee+One:wght@400;600", ls: ".01em" },
    "zen-maru-gothic": { family: "Zen Maru Gothic", q: "Zen+Maru+Gothic:wght@400;500", ls: "0em" }
  };
  const fontKey = () => JSON.stringify([str(state.site.displayFont), str(state.site.nameFont), state.site.fontSpacing || null]);
  // the letter spacing the admin page measured for this typeface (site.json "fontSpacing"), when it is for this one
  const spacingOf = (id) => {
    const f = state.site.fontSpacing;
    const fine = (v) => typeof v === "number" && Number.isFinite(v) && v > -0.2 && v < 0.2;
    return f && typeof f === "object" && f.for === id && fine(f.hero) && fine(f.head) ? f : null;
  };
  let faceReady = Promise.resolve(), fontsOn = "";
  function applyFonts() {
    const d = DISPLAY_FONTS[str(state.site.displayFont)] || DISPLAY_FONTS.fraunces;
    const n = NAME_FONTS[str(state.site.nameFont)] || NAME_FONTS["zen-old-mincho"];
    const q = [d.q !== DISPLAY_FONTS.fraunces.q ? d.q : "", n.q].filter(Boolean);
    let link = document.getElementById("gwFonts");
    if (q.length) {
      const href = `https://fonts.googleapis.com/css2?${q.map((x) => `family=${x}`).join("&")}&display=swap`;
      if (!link) { link = document.createElement("link"); link.id = "gwFonts"; link.rel = "stylesheet"; document.head.appendChild(link); }
      if (link.href !== href) link.href = href;
    } else if (link) link.remove();
    const st = root.style;
    st.setProperty("--display", `"${d.family}", Georgia, "Times New Roman", serif`);
    st.setProperty("--d-hero-w", d.hero);
    st.setProperty("--d-head-w", d.head);
    st.setProperty("--d-opsz", d.opsz ? `"opsz" ${d.opsz}` : "normal");
    const sp = spacingOf(DISPLAY_FONTS[str(state.site.displayFont)] ? str(state.site.displayFont) : "fraunces");
    st.setProperty("--d-hero-ls", sp ? `${sp.hero}em` : d.lsHero);
    st.setProperty("--d-head-ls", sp ? `${sp.head}em` : d.lsHead);
    st.setProperty("--d-scale", d.scale);
    st.setProperty("--mincho", `"${n.family}", "Hiragino Mincho ProN", "Yu Mincho", serif`);
    st.setProperty("--n-ls", n.ls);
    // the big words wait for their typeface (never more than a moment), so they do not change shape as they appear
    faceReady = document.fonts && document.fonts.load
      ? Promise.race([document.fonts.load(`${d.hero} 64px "${d.family}"`).catch(() => {}), new Promise((r) => setTimeout(r, 2500))])
      : Promise.resolve();
    faceReady.then(trimGiant);
    fontsOn = fontKey();
  }

  // the opening: the mark draws itself, then the window and the name appear (at once on later visits)
  let seen = false;
  try { seen = sessionStorage.getItem("gw-seen") === "1"; sessionStorage.setItem("gw-seen", "1"); } catch { /* storage unavailable */ }
  let readyDone = false;
  function ready() {
    if (readyDone) return;
    readyDone = true;
    faceReady.then(() => setTimeout(() => document.body.classList.add("is-ready"), seen || reduceMotion() ? 0 : 1100));
  }
  $("showing").addEventListener("click", () => heroRoom >= 0 && open("room", heroRoom, null));

  /* ------------------------------------------------------------------------
     Strips: arrows, mouse dragging, a nudge to show they move, "see all"
     ------------------------------------------------------------------------ */
  let dragged = false;
  function stripControls(s) {
    const btns = $$(`.arrows[data-for="${s.id}"] button`);
    const ends = () => { const max = s.scrollWidth - s.clientWidth - 2; btns.forEach((b) => (b.disabled = +b.dataset.dir < 0 ? s.scrollLeft <= 2 : s.scrollLeft >= max)); };
    s.addEventListener("scroll", ends, { passive: true });
    addEventListener("resize", ends);
    setTimeout(ends, 300);
    btns.forEach((b) => b.addEventListener("click", () => s.firstElementChild && s.scrollBy({ left: +b.dataset.dir * s.firstElementChild.offsetWidth * 1.06, behavior: "smooth" })));
    let down = false, sx = 0, sl = 0;
    const stop = () => { if (!down) return; down = false; s.style.scrollSnapType = ""; setTimeout(() => (dragged = false), 0); };
    s.addEventListener("dragstart", (e) => e.preventDefault());
    s.addEventListener("touchstart", () => [...s.children].forEach((c) => c.getAnimations().forEach((a) => a.finish())), { passive: true });
    s.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || s.classList.contains("is-few") || s.classList.contains("is-grid")) return;
      down = true; dragged = false; sx = e.clientX; sl = s.scrollLeft; s.style.scrollSnapType = "none";
    });
    addEventListener("pointermove", (e) => {
      if (!down) return;
      if (!(e.buttons & 1)) return stop(); // the button was let go somewhere we did not hear about
      const dx = e.clientX - sx;
      if (Math.abs(dx) > 5) dragged = true;
      s.scrollLeft = sl - dx;
    });
    addEventListener("pointerup", stop);
    addEventListener("pointercancel", stop);
    addEventListener("blur", stop);
  }
  function hint() {
    const s = $("roomStrip");
    if (reduceMotion()) return;
    const io = new IntersectionObserver((es) => {
      if (!es[0].isIntersecting) return;
      io.disconnect();
      if (s.scrollWidth <= s.clientWidth + 4) return;
      s.classList.add("nudge");
      setTimeout(() => s.classList.remove("nudge"), 2200);
    }, { threshold: 0.6 });
    io.observe(s);
  }
  $("allBtn").addEventListener("click", () => {
    const s = $("roomStrip"), cards = [...s.children];
    cards.forEach((c) => c.getAnimations().forEach((a) => a.finish()));
    // what could be seen before: a card hidden off the side of the row does not fly across the page
    const box = s.getBoundingClientRect();
    const seen = (r) => r.right > Math.max(0, box.left) + 4 && r.left < Math.min(innerWidth, box.right) - 4 && r.bottom > 0 && r.top < innerHeight;
    const before = cards.map((c) => c.getBoundingClientRect()), wasSeen = before.map(seen);
    const grid = s.classList.toggle("is-grid");
    if (!grid) s.scrollLeft = 0;
    $("allBtn").textContent = grid ? L().inRow : L().seeAll;
    document.querySelector('.arrows[data-for="roomStrip"]').classList.toggle("is-off", grid);
    if (reduceMotion()) return;
    const box2 = s.getBoundingClientRect();
    let n = 0;
    cards.forEach((c, k) => {
      const a = c.getBoundingClientRect();
      const nowSeen = a.right > Math.max(0, box2.left) + 4 && a.left < Math.min(innerWidth, box2.right) - 4 && a.bottom > 0 && a.top < innerHeight;
      if (!nowSeen) return;
      if (wasSeen[k]) {
        // seen before and after: it glides to its new place
        const dx = before[k].left - a.left, dy = before[k].top - a.top;
        if (Math.abs(dx) + Math.abs(dy) >= 1) c.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }], { duration: 650, easing: "cubic-bezier(.22,1,.36,1)" });
      } else {
        // newly in view: it rises gently into its place, one after another
        c.animate([{ opacity: 0, transform: "translateY(18px)" }, { opacity: 1, transform: "none" }], { duration: 600, delay: 120 + n++ * 60, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" });
      }
    });
  });

  /* ------------------------------------------------------------------------
     The popup: one for rooms, outfits and tools
     ------------------------------------------------------------------------ */
  const pop = $("pop"), body = $("popBody");
  let cur = null, lastFocus = null;
  const copyBtn = (value, label) => `<button class="copy" type="button" data-copy="${esc(value)}">${esc(label || L().copy)}</button>`;
  const fact = (dt, dd, extra = "<span></span>") => (dd ? `<div><dt>${esc(dt)}</dt><dd>${dd}</dd>${extra}</div>` : "");

  /* The details are built from the same parts in the same order for every item, so things stay in place
     as you move along: the English name always keeps its line, a room always lists the same facts, and
     the place for links is kept even when there are none. The description goes last on phones (see the
     stylesheet), as its length is the one thing that varies */
  function content(kind, i) {
    const t = L(), x = state[kind][i], n = state[kind].length, dash = "—";
    const head = `<div class="pt-head"><span class="no">${t.kinds[kind]} ${pad2(i + 1)} / ${pad2(n)}</span><h3>${nameHTML(pick(x, "title") || t.untitled)}</h3><div class="en">${esc(other(x, "title")) || "&nbsp;"}</div></div>`;
    const desc = (text) => `<div class="pt-desc">${text ? `<p>${phrases(text)}</p>` : ""}</div>`;
    const links = (html) => `<div class="pt-links">${html}</div>`;
    const imgs = imagesOf(kind, x);
    if (kind === "room") {
      const text = pick(x, "description") || pick(x, "summary") || (imgs.length ? "" : t.roomWip);
      const go = [x.workshopUrl && `<a class="go-link" href="${esc(x.workshopUrl)}" target="_blank" rel="noopener">${esc(t.workshop)} <i>→</i></a>`, x.playlistUrl && `<a class="go-link ghost" href="${esc(x.playlistUrl)}" target="_blank" rel="noopener">${esc(t.playlist)} <i>→</i></a>`].filter(Boolean);
      return {
        imgs, tall: false, pos: imgs[0] === x.coverImage ? x.coverPosition : "",
        text: `${head}${desc(text)}
          <dl class="facts">${fact(t.released, esc(formatDate(x.date)) || dash)}
          ${x.roomId ? fact(t.roomId, esc(x.roomId), copyBtn(x.roomId)) : fact(t.roomId, `<span class="muted">${esc(t.soon)}</span>`)}${fact(t.workshopId, esc(x.workshopId), copyBtn(x.workshopId))}</dl>
          ${links(go.length ? `<div class="links-row">${go.join("")}</div>` : "")}`
      };
    }
    if (kind === "outfit") {
      return {
        imgs, tall: true,
        text: `${head}${desc(pick(x, "description") || t.outfitHowto)}
          <dl class="facts">${x.items.map((it) => fact(pick(it, "category") || dash, esc(pick(it, "name")) || "&nbsp;", !it.distributed ? `<span class="muted">${esc(t.wornOnly)}</span>` : it.code ? copyBtn(it.code, t.copyCode) : `<span class="muted">${esc(t.codeSoon)}</span>`)).join("")}</dl>
          ${links("")}`
      };
    }
    return {
      imgs, tall: false,
      text: `${head}${desc(pick(x, "summary"))}
        <dl class="facts">${fact(t.status, esc(x.status) || dash)}</dl>
        ${links(x.url ? `<a class="go-link" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(pick(x, "linkLabel") || t.open)} <i>→</i></a>` : `<p class="muted later">${esc(t.linkLater)}</p>`)}`
    };
  }
  function toast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("is-on");
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.classList.remove("is-on"), 1800);
  }
  // the neighbours' pictures are fetched ahead, so moving along is instant
  function preload(kind, i) {
    [i - 1, i + 1].forEach((k) => { const x = state[kind][k]; if (x) imagesOf(kind, x).slice(0, 6).forEach((src) => (new Image().src = assetUrl(src))); });
  }
  function fill(kind, i, anim) {
    const c = content(kind, i), x = state[kind][i];
    const dir = anim === "r" ? " from-r" : anim === "l" ? " from-l" : "";
    const label = (k) => (kind === "outfit" ? L().viewLabels[k] || `${k + 1}` : `${k + 1}`);
    const media = c.imgs.length
      ? `<div class="pop-media${dir}"><div class="pop-hero${c.tall ? " tall" : ""}"><img src="${esc(assetUrl(c.imgs[0]))}" alt=""${c.pos ? ` style="object-position:${POSITIONS[c.pos]}"` : ""}></div><div class="pop-thumbs">${c.imgs.map((s, k) => `<button type="button" class="${k ? "" : "is-on"}" data-src="${esc(assetUrl(s))}" aria-label="${esc(label(k))}"><img src="${esc(assetUrl(s))}" alt="" decoding="async"></button>`).join("")}</div></div>`
      : "";
    body.classList.toggle("no-media", !media);
    // wide screens keep the picture's place even without a picture, so every popup is the same size
    const blank = `<div class="pop-media is-empty${dir}"><div class="pop-hero is-blank">${MARK}</div><div class="pop-thumbs" aria-hidden="true"></div></div>`;
    body.innerHTML = `${media || blank}<div class="pop-text${dir || (anim ? " swap" : "")}">${c.text}</div>`;
    body.scrollTop = 0;
    watchImages(body);
    $("popWhere").innerHTML = `${L().kinds[kind]}s<b>${nameHTML(pick(x, "title"))}</b>`;
    $("popWhere").classList.remove("has-name");
    $("popPrev").disabled = i <= 0;
    $("popNext").disabled = i >= state[kind].length - 1;
    cur = { kind, i };
    history.replaceState(history.state, "", `#${kind}-${x.id}`);
    preload(kind, i);
  }
  function open(kind, i, from) {
    if (!state[kind][i]) return;
    lastFocus = from || document.activeElement;
    if (!(history.state && history.state.pop)) history.pushState({ pop: 1 }, "", location.href);
    fill(kind, i, false);
    // wide screens: the panel opens out of the card's own frame, so paper and picture arrive together
    const pic = from && from.querySelector(".pic");
    if (pic && innerWidth > 760 && !reduceMotion()) {
      pop.style.transition = "none";
      document.body.classList.add("is-pop", "is-locked"); root.classList.add("is-locked");
      const P = pop.getBoundingClientRect(), C = pic.getBoundingClientRect();
      const clamp = (v, max) => Math.max(0, Math.min(max, v));
      const t = clamp(C.top - P.top, P.height), l = clamp(C.left - P.left, P.width);
      const b = clamp(P.bottom - C.bottom, P.height - t), r = clamp(P.right - C.right, P.width - l);
      pop.style.clipPath = `inset(${t}px ${r}px ${b}px ${l}px round 6px)`;
      pop.style.opacity = "0";
      void pop.offsetWidth;
      pop.classList.add("is-growing");
      pop.style.transition = "";
      pop.style.opacity = "1";
      pop.style.clipPath = "inset(0px 0px 0px 0px round 10px)";
      setTimeout(() => { pop.classList.remove("is-growing"); pop.style.clipPath = ""; pop.style.opacity = ""; }, 900);
    } else document.body.classList.add("is-pop", "is-locked"); root.classList.add("is-locked");
    setTimeout(() => $("popClose").focus({ preventScroll: true }), 50);
  }
  function shut() {
    document.body.classList.remove("is-pop", "is-locked");
    root.classList.remove("is-locked");
    pop.style.transform = "";
    cur = null;
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  function close() {
    if (history.state && history.state.pop) history.back(); // the popstate below does the closing
    else { shut(); history.replaceState(null, "", location.pathname + location.search); }
  }
  addEventListener("popstate", () => { if (cur && !(history.state && history.state.pop)) shut(); });
  $("popClose").addEventListener("click", close);
  $("veil").addEventListener("click", close);
  $("veil").addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
  $("popBar").addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
  // the name appears in the top bar once it has scrolled away (the whole sheet on phones, the details on wide screens)
  body.addEventListener("scroll", () => { const h = body.querySelector("h3"); if (h) $("popWhere").classList.toggle("has-name", h.getBoundingClientRect().bottom < body.getBoundingClientRect().top + 10); }, { passive: true, capture: true });
  pop.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const f = $$("button:not(:disabled), a[href]", pop);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });
  addEventListener("keydown", (e) => {
    if (!cur) return;
    if (e.key === "Escape") close();
    if (e.key === "ArrowRight" && !$("popNext").disabled) fill(cur.kind, cur.i + 1, "r");
    if (e.key === "ArrowLeft" && !$("popPrev").disabled) fill(cur.kind, cur.i - 1, "l");
  });
  $("popPrev").addEventListener("click", () => cur && fill(cur.kind, cur.i - 1, "l"));
  $("popNext").addEventListener("click", () => cur && fill(cur.kind, cur.i + 1, "r"));
  // share: the phone's share sheet where there is one, otherwise the link is copied
  $("popShare").addEventListener("click", async () => {
    const url = location.href, title = cur ? pick(state[cur.kind][cur.i], "title") : document.title;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) { try { await navigator.share({ title, url }); } catch { /* closed */ } return; }
    try { await navigator.clipboard.writeText(url); toast(L().linkCopied); } catch { toast(url); }
  });
  // phones: swipe sideways inside the popup to move to the next or previous one
  let sx0 = null, sy0 = 0, axis = null;
  const setX = (dx, animate) => [...body.children].forEach((el) => {
    el.style.transition = animate ? "transform .45s cubic-bezier(.22,1,.36,1), opacity .45s ease" : "none";
    el.style.transform = dx ? `translateX(${dx}px)` : "";
    el.style.opacity = dx ? String(Math.max(0.35, 1 - Math.abs(dx) / 500)) : "";
  });
  body.addEventListener("touchstart", (e) => {
    const x = e.touches[0].clientX;
    // a strip at each edge is left to the phone's own "back" swipe
    sx0 = x < 28 || x > innerWidth - 28 || e.target.closest(".pop-thumbs") ? null : x;
    sy0 = e.touches[0].clientY;
    axis = null;
  }, { passive: true });
  body.addEventListener("touchmove", (e) => {
    if (sx0 == null || !cur) return;
    const dx = e.touches[0].clientX - sx0, dy = e.touches[0].clientY - sy0;
    if (!axis) { if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? "x" : "y"; }
    if (axis !== "x") return;
    const blocked = (dx < 0 && $("popNext").disabled) || (dx > 0 && $("popPrev").disabled);
    setX(blocked ? dx * 0.25 : dx * 0.8, false);
  }, { passive: true });
  body.addEventListener("touchend", (e) => {
    if (sx0 == null || !cur || axis !== "x") { sx0 = null; return; }
    const dx = e.changedTouches[0].clientX - sx0;
    sx0 = null;
    const go = Math.abs(dx) > 70 ? (dx < 0 ? 1 : -1) : 0;
    if (go === 1 && !$("popNext").disabled) { setX(0, false); fill(cur.kind, cur.i + 1, "r"); }
    else if (go === -1 && !$("popPrev").disabled) { setX(0, false); fill(cur.kind, cur.i - 1, "l"); }
    else setX(0, true);
  }, { passive: true });
  body.addEventListener("click", (e) => {
    const th = e.target.closest(".pop-thumbs button");
    if (th) { body.querySelector(".pop-hero img").src = th.dataset.src; $$(".pop-thumbs button", body).forEach((b) => b.classList.toggle("is-on", b === th)); }
    const c = e.target.closest(".copy[data-copy]");
    if (!c) return;
    const was = c.textContent;
    const done = (ok) => { c.textContent = ok ? L().copied : L().copyFailed; c.classList.add("is-done"); setTimeout(() => { c.textContent = was; c.classList.remove("is-done"); }, 1600); };
    (navigator.clipboard ? navigator.clipboard.writeText(c.dataset.copy) : Promise.reject()).then(() => done(true), () => done(false));
  });
  // phones: pull the sheet down by its top bar to close it
  let y0 = null;
  $("popBar").addEventListener("touchstart", (e) => { y0 = e.touches[0].clientY; pop.classList.add("is-dragging"); }, { passive: true });
  $("popBar").addEventListener("touchmove", (e) => { if (y0 == null) return; pop.style.transform = `translateY(${Math.max(0, e.touches[0].clientY - y0)}px)`; }, { passive: true });
  $("popBar").addEventListener("touchend", (e) => {
    if (y0 == null) return;
    const dy = e.changedTouches[0].clientY - y0;
    y0 = null;
    pop.classList.remove("is-dragging");
    if (dy > 110) close(); else pop.style.transform = "";
  });
  // a link to one room / outfit / tool opens it straight away (old "#room-…" links still work)
  function fromHash() {
    const h = decodeURIComponent(location.hash);
    if (h === "#projects" || h === "#profile") return history.replaceState(null, "", h === "#projects" ? "#tools" : "#about");
    const m = h.match(/^#(room|outfit|tool)[-/](.+)$/);
    if (!m) return;
    const i = state[m[1]].findIndex((x) => x.id === m[2]);
    if (i < 0) return;
    // a link straight to one item skips the opening, so its mark never shows over the popup
    readyDone = true;
    document.body.classList.add("is-ready");
    open(m[1], i, null);
  }

  /* ------------------------------------------------------------------------
     The arch window, the header and the menus as the page moves
     ------------------------------------------------------------------------ */
  const stage = $("stage"), win = $("win"), giant = document.querySelector(".giant"), parts = giant.children, note = $("stageNote"), top = document.querySelector(".top");
  const native = window.CSS && CSS.supports && CSS.supports("animation-timeline: view()");
  const ease = (x) => 1 - Math.pow(1 - x, 3);
  let raf = 0;
  // the window's starting shape, handed to the stylesheet (it only changes with the screen size)
  function shape() {
    const W = innerWidth, H = innerHeight, w0 = Math.min(W * 0.34, 340), h0 = Math.min(H * 0.52, w0 * 1.45), t0 = (H - h0) / 2 + H * 0.02;
    win.style.setProperty("--t0", `${t0}px`);
    win.style.setProperty("--b0", `${H - t0 - h0}px`);
    win.style.setProperty("--l0", `${(W - w0) / 2}px`);
    win.style.setProperty("--r0", `${w0 / 2}px`);
  }
  if (native) { shape(); addEventListener("resize", shape); }
  function frame() {
    raf = 0;
    const W = innerWidth, H = innerHeight, sb = stage.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, -sb.top / (stage.offsetHeight - H))), e = ease(p);
    const w0 = Math.min(W * 0.34, 340), h0 = Math.min(H * 0.52, w0 * 1.45);
    const w = w0 + (W - w0) * e, h = h0 + (H - h0) * e, x = (W - w) / 2, y = (H - h) / 2 + (1 - e) * H * 0.02, r = (w / 2) * (1 - e);
    if (!native) { // older browsers: the same movement, driven from here
      win.style.clipPath = `inset(${y}px ${W - x - w}px ${H - y - h}px ${x}px round ${r}px ${r}px 0 0)`;
      win.style.setProperty("--z", (1.15 - 0.15 * e).toFixed(3));
      giant.style.opacity = String(1 - e * 1.2);
    }
    // the two words part as the window opens (moved from here in every browser: on an iPhone the stylesheet's
    // version could leave them pushed aside after a reload)
    parts[0].style.transform = `translateX(${-e * W * 0.6}px)`;
    parts[1].style.transform = `translateX(${e * W * 0.6}px)`;
    note.style.color = e > 0.6 ? "#f3f1ec" : "";
    const showing = heroRoom >= 0 && p > 0.8 && sb.bottom > H * 0.4;
    $("showing").classList.toggle("is-on", showing);
    nameTo(showing);
    top.classList.toggle("on-photo", y < 52 && sb.bottom > 60);
    top.classList.toggle("is-solid", sb.bottom <= 60);
    $("dock").classList.toggle("is-on", sb.bottom < H * 0.5);
    let here = null;
    ["rooms", "outfits", "tools", "about"].forEach((id) => { const sec = $(id); if (!sec.hidden && sec.getBoundingClientRect().top < H * 0.45) here = id; });
    if (document.documentElement.scrollHeight - (scrollY + H) < 24) here = "about";
    if (sb.bottom > H * 0.5) here = null;
    mark($("topNav"), heading || here);
    mark($("dock"), heading || here);
    // dusk: when the page reaches the maker, the lights go down to the brand's indigo
    const dusk = $("about").getBoundingClientRect().top < H * 0.62;
    if (dusk !== root.classList.contains("is-dusk")) { root.classList.toggle("is-dusk", dusk); themeColor(); }
  }
  // the room's name and the shade under it fade in and out over a moment (eased from here: on an iPhone
  // a stylesheet fade that starts while the page is moving could jump straight to the end)
  let nameOn = false, nameV = 0, nameRaf = 0;
  function nameTo(on) {
    if (on === nameOn) return;
    nameOn = on;
    const sticky = stage.firstElementChild, from = nameV, to = on ? 1 : 0, dur = on ? 900 : 500, t0 = performance.now();
    cancelAnimationFrame(nameRaf);
    const step = (now) => {
      const k = reduceMotion() ? 1 : Math.min(1, (now - t0) / dur);
      nameV = from + (to - from) * (1 - Math.pow(1 - k, 3));
      sticky.style.setProperty("--name", nameV.toFixed(3));
      if (k < 1) nameRaf = requestAnimationFrame(step);
    };
    nameRaf = requestAnimationFrame(step);
  }
  // a marker slides to the section you are in
  function mark(nav, id) {
    const links = $$("a", nav), a = links.find((l) => l.getAttribute("href") === `#${id}`);
    links.forEach((l) => l.classList.toggle("is-here", l === a));
  }
  // the two big words stand the same distance from the window, measured to the letters themselves
  // (the "h" ends in a straight stem, the "w" starts with a slanted stroke). The letters are found by
  // drawing the word and looking for ink, as Safari's own measurements of a glyph's left edge can be off
  function inkOf(ctx, text, size, ls, boxWidth) {
    const m = ctx.measureText(text), W = Math.ceil(m.width + size), H = Math.ceil(size * 1.6), x0 = Math.round(size * 0.4);
    const cv = ctx.canvas;
    cv.width = W; cv.height = H;
    ctx.font = ctx.fontSpec; ctx.textBaseline = "alphabetic"; ctx.fillStyle = "#000";
    ctx.clearRect(0, 0, W, H);
    ctx.fillText(text, x0, Math.round(size * 1.15));
    const data = ctx.getImageData(0, 0, W, H).data;
    let left = -1, right = -1;
    for (let x = 0; x < W && left < 0; x++) for (let y = 0; y < H; y++) if (data[(y * W + x) * 4 + 3] > 40) { left = x; break; }
    for (let x = W - 1; x >= 0 && right < 0; x--) for (let y = 0; y < H; y++) if (data[(y * W + x) * 4 + 3] > 40) { right = x + 1; break; }
    if (left < 0) return null;
    // letter-spacing is added by hand, and everything is scaled to the word as the page lays it out
    const k = boxWidth / (m.width + text.length * ls);
    return { left: (left - x0) * k, right: (right - x0 + (text.length - 1) * ls) * k, m };
  }
  function trimGiant(fitted) {
    const [g, w] = parts;
    if (fitted !== true) giant.style.fontSize = "";
    g.style.marginRight = w.style.marginLeft = g.style.marginBottom = w.style.marginTop = g.style.left = w.style.left = "";
    const cs = getComputedStyle(g), size = parseFloat(cs.fontSize), ls = parseFloat(cs.letterSpacing) || 0;
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    if (!ctx || !ctx.measureText) return;
    ctx.fontSpec = ctx.font = `${cs.fontWeight} ${size}px ${cs.fontFamily}`;
    let ig, iw;
    try {
      ig = inkOf(ctx, "gogh", size, ls, g.getBoundingClientRect().width);
      iw = inkOf(ctx, "works", size, ls, w.getBoundingClientRect().width);
    } catch { return; }
    if (!ig || !iw) return;
    // room for each word: its column beside the window, or the width of a phone
    const gs = getComputedStyle(giant), pad = parseFloat(gs.paddingLeft) || 0;
    const cols = gs.gridTemplateColumns.split(" ").map(parseFloat);
    const room = innerWidth <= 760 ? [giant.clientWidth - 2 * pad, giant.clientWidth - 2 * pad] : cols.length === 3 ? [cols[0], cols[2]] : null;
    const over = room ? Math.min(room[0] / (ig.right - ig.left), room[1] / (iw.right - iw.left)) : 1;
    if (fitted !== true && over < 1) {
      giant.style.fontSize = `${(size * over * 0.97).toFixed(1)}px`;
      return trimGiant(true);
    }
    if (innerWidth <= 760) {
      // phones: the words sit above and below the window, so it is the tail of the "g" and the top of the "k" that count
      const a = ig.m, b = iw.m;
      if ("fontBoundingBoxAscent" in a) {
        const lh = parseFloat(cs.lineHeight) || size, base = (lh - (a.fontBoundingBoxAscent + a.fontBoundingBoxDescent)) / 2 + a.fontBoundingBoxAscent;
        g.style.marginBottom = `${-(lh - (base + a.actualBoundingBoxDescent))}px`;
        w.style.marginTop = `${-(base - b.actualBoundingBoxAscent)}px`;
      }
      // and each word is centred on the window by its letters, not by its box
      [[g, ig], [w, iw]].forEach(([el, ink]) => {
        el.style.left = `${(el.getBoundingClientRect().width / 2 - (ink.left + ink.right) / 2).toFixed(1)}px`;
      });
      return;
    }
    g.style.marginRight = `${-(g.getBoundingClientRect().width - ig.right).toFixed(1)}px`;
    w.style.marginLeft = `${-iw.left.toFixed(1)}px`;
  }
  trimGiant();
  if (document.fonts) document.fonts.ready.then(trimGiant);
  addEventListener("resize", trimGiant);
  // jumping to a section: an eased glide, then its heading line draws itself.
  // The section chosen from a menu stays marked until you scroll by hand: on an iPhone the toolbar
  // grows and shrinks as the page moves, which could make the page briefly look like the previous section
  let heading = null, gliding = false;
  const letGo = () => { if (heading && !gliding) { heading = null; if (!raf) raf = requestAnimationFrame(frame); } };
  ["touchstart", "wheel", "keydown"].forEach((ev) => addEventListener(ev, letGo, { passive: true }));
  function glide(to, done) {
    if (reduceMotion()) { scrollTo(0, to); if (done) done(); return; }
    const from = scrollY, d = to - from, dur = Math.min(1400, Math.max(650, Math.abs(d) * 0.35)), t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur), e2 = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      scrollTo(0, from + d * e2);
      if (k < 1) requestAnimationFrame(step); else if (done) done();
    };
    requestAnimationFrame(step);
  }
  document.addEventListener("click", (e) => {
    const c = e.target.closest("[data-kind]");
    if (c && !dragged) return open(c.dataset.kind, +c.dataset.i, c);
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute("href").slice(1);
    e.preventDefault();
    if (!id) { heading = null; return glide(0); }
    const sec = $(id);
    if (!sec) return;
    if (a.classList.contains("skip")) { scrollTo(0, sec.getBoundingClientRect().top + scrollY - 76); return; }
    const head = sec.querySelector(".sec-top") || sec;
    sec.classList.remove("is-arrived");
    heading = id;
    gliding = true;
    frame();
    glide(Math.round(head.getBoundingClientRect().top + scrollY - 76), () => { gliding = false; void sec.offsetWidth; sec.classList.add("is-arrived"); setTimeout(() => sec.classList.remove("is-arrived"), 1400); });
  });
  addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(frame); }, { passive: true });
  addEventListener("resize", frame);

  /* ------------------------------------------------------------------------
     Start
     ------------------------------------------------------------------------ */
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  const SPOT = "gw-spot";
  addEventListener("pagehide", () => {
    let spot = { y: scrollY };
    for (const id of ["about", "tools", "outfits", "rooms"]) {
      const el = $(id), t = el.getBoundingClientRect().top;
      if (!el.hidden && t <= 90) { spot = { id, d: t }; break; }
    }
    try { sessionStorage.setItem(SPOT, JSON.stringify(spot)); } catch { /* storage unavailable */ }
  });
  function restoreSpot() {
    let spot = null;
    try { spot = JSON.parse(sessionStorage.getItem(SPOT) || "null"); sessionStorage.removeItem(SPOT); } catch { /* storage unavailable */ }
    const nav = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
    if (!spot || location.hash || (nav && nav.type !== "reload" && nav.type !== "back_forward")) return;
    const el = spot.id && $(spot.id);
    scrollTo(0, el ? el.getBoundingClientRect().top + scrollY - spot.d : spot.y);
  }
  async function loadJson(path) {
    const res = await fetch(path, { cache: "no-cache" });
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    return res.json();
  }
  state.lang = initialLang();
  let started = false, heroKey = "", partKeys = {};
  // the data, as read from data/*.json, or as handed over by the admin page in a preview
  function applyData([site, rooms, outfits, tools]) {
    state.site = site.status === "fulfilled" && site.value && typeof site.value === "object" ? site.value : {};
    state.room = rooms.status === "fulfilled" ? normalizeRooms(itemsOf(rooms.value)) : [];
    state.outfit = outfits.status === "fulfilled" ? normalizeOutfits(itemsOf(outfits.value)) : [];
    state.tool = tools.status === "fulfilled" ? normalizeTools(itemsOf(tools.value)) : [];
    const key = JSON.stringify([state.site.heroMode, state.site.heroImage, state.site.heroImages, state.site.heroVideos, state.site.heroVideo, state.site.heroPosition, state.room.map((r) => [r.showInHero, r.gallery, r.coverImage])]);
    // what each part was made from: an update redraws only the parts that changed, so the rest stays still
    const parts = { site: JSON.stringify(state.site), room: JSON.stringify(state.room), outfit: JSON.stringify(state.outfit), tool: JSON.stringify(state.tool) };
    const was = partKeys;
    partKeys = parts;
    if (started) {
      if (fontKey() !== fontsOn) applyFonts();
      if (key !== heroKey) renderHero();
      heroKey = key;
      if (parts.site !== was.site) { applyText(); renderAbout(); }
      if (parts.room !== was.room) renderRooms();
      if (parts.outfit !== was.outfit) renderOutfits();
      if (parts.tool !== was.tool) renderTools();
      watchImages();
      $$(".strip").forEach((s) => s.dispatchEvent(new Event("scroll")));
      if (cur && state[cur.kind][cur.i]) { if (parts[cur.kind] !== was[cur.kind] || parts.site !== was.site) fill(cur.kind, cur.i, false); }
      else if (cur) close();
      frame();
      return;
    }
    started = true;
    heroKey = key;
    applyFonts();
    if (site.status === "rejected" || rooms.status === "rejected") {
      console.error("[gogh works]", site.reason || rooms.reason);
      document.body.insertAdjacentHTML("beforeend", `<p class="load-error" role="alert">${esc(L().loadError)}</p>`);
    }
    renderHero();
    renderAll();
    $$(".strip").forEach(stripControls);
    hint();
    const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } }), { threshold: 0.12 });
    $$(".up").forEach((el) => io.observe(el));
    if (!PREVIEW) restoreSpot();
    frame();
    fromHash();
  }
  const loadFiles = () => Promise.allSettled(["site", "rooms", "outfits", "projects"].map((n) => loadJson(`./data/${n}.json`))).then(applyData);

  /* ------------------------------------------------------------------------
     Preview (…/?preview): the local admin page shows here what its edits would look like,
     before anything is published. It sends the data and any new pictures; nothing is stored,
     and a band at the top always says this is a preview
     ------------------------------------------------------------------------ */
  const PREVIEW = new URLSearchParams(location.search).has("preview");
  if (PREVIEW) root.classList.add("is-preview"); // no scroll bars, so it looks as it will on a phone
  if (!PREVIEW) loadFiles();
  else {
    document.body.insertAdjacentHTML("beforeend", `<div class="preview-band" role="status">${state.lang === "en" ? "Preview — not published yet" : "プレビュー　まだ公開されていない内容です"}</div>`);
    const host = window.opener || (window.parent !== window ? window.parent : null);
    // what this version of the site can show, so the admin page can say when the site is older than it
    const say = () => { try { if (host) host.postMessage({ type: "gw-preview-ready", can: ["fonts", "place", "sync", "spacing"], fonts: { display: Object.keys(DISPLAY_FONTS), name: Object.keys(NAME_FONTS) } }, "*"); } catch { /* the admin page has gone */ } };
    let got = false, focusKey = "", lastData = "", fresh = false, quietUntil = 0, sent = -1;
    const ok = (v) => v && typeof v === "object";
    // two previews side by side scroll together: this one says where it is, and follows the other
    addEventListener("scroll", () => {
      if (!host || cur || Date.now() < quietUntil) return;
      requestAnimationFrame(() => {
        const y = Math.round(scrollY);
        if (y === sent) return;
        sent = y;
        try { host.postMessage({ type: "gw-preview-scroll", y }, "*"); } catch { /* gone */ }
      });
    }, { passive: true });
    addEventListener("message", (e) => {
      if (!host || e.source !== host || !ok(e.data)) return;
      if (e.data.type === "gw-preview-scrollto") {
        const y = Number(e.data.y);
        if (cur || !Number.isFinite(y)) return;
        quietUntil = Date.now() + 250;
        sent = Math.round(y);
        scrollTo(0, y);
        return;
      }
      if (e.data.type !== "gw-preview" || !ok(e.data.data)) return;
      const d = e.data.data;
      if (ok(e.data.assets)) Object.entries(e.data.assets).forEach(([name, url]) => {
        if (/^[\w.-]+$/.test(name) && typeof url === "string" && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(url) && previewAssets.get(name) !== url) { previewAssets.set(name, url); fresh = true; partKeys = {}; }
      });
      got = true;
      if (typeof e.data.seed === "number" && e.data.seed >= 0 && e.data.seed < 1) pickSeed = e.data.seed;
      const same = JSON.stringify(d) === lastData;
      lastData = JSON.stringify(d);
      const wrap = (v) => (v === undefined ? { status: "rejected", reason: "not sent" } : { status: "fulfilled", value: v });
      if (!same || fresh) applyData([wrap(d.site), wrap(d.rooms), wrap(d.outfits), wrap(d.projects)]);
      fresh = false;
      if (e.data.reroll) renderHero();
      if (e.data.theme === "night" || e.data.theme === "day") { chosen = e.data.theme; applyTheme(chosen); }
      // show the part being edited: the opening, the maker, or one room / outfit / tool
      const f = e.data.focus, fk = JSON.stringify(f || null);
      if (fk === focusKey) return;
      focusKey = fk;
      readyDone = true;
      document.body.classList.add("is-ready");
      if (ok(f) && /^(room|outfit|tool)$/.test(f.kind)) {
        const i = state[f.kind].findIndex((x) => x.id === f.id);
        if (i >= 0) { if (cur) fill(f.kind, i, false); else open(f.kind, i, null); }
        else if (cur) close();
      } else {
        if (cur) close();
        if (f === "about" || f === "rooms" || f === "outfits" || f === "tools") {
          // the same spot the menu goes to: the heading near the top
          // (measured again for a few frames, as the opening changes size while the page scrolls)
          const go = (n = 0) => {
            const el = $(f); if (!el) return;
            const head = el.querySelector(".sec-top") || el, off = head.getBoundingClientRect().top - 76;
            quietUntil = Date.now() + 400;
            if (Math.abs(off) > 2) { scrollTo(0, Math.max(0, Math.round(off + scrollY))); frame(); }
            if (n < 8) requestAnimationFrame(() => go(n + 1));
            else { sent = Math.round(scrollY); try { host.postMessage({ type: "gw-preview-scroll", y: sent }, "*"); } catch { /* gone */ } }
          };
          setTimeout(go, cur ? 450 : 0);
        } else if (f === "hero") scrollTo(0, 0);
      }
    });
    say();
    const again = setInterval(() => (got ? clearInterval(again) : say()), 500);
    // opened without the admin page: show what is published, under the same band
    setTimeout(() => { if (!got) { clearInterval(again); loadFiles(); } }, 5000);
  }
})();
