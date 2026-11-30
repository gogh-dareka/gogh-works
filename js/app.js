/* ==========================================================================
   dareka / gogh works — Data-driven Portfolio Script (GitHub Pages + Pages CMS)
   ========================================================================== */

(() => {
  const FALLBACK_SITE = {
    siteTitle: "dareka / gogh works",
    creatorName: "dareka",
    introJp: "goghのルーム制作と、ツール・企画のまとめ。",
    introEn: "Selected multiplayer rooms, tools, and playlists for gogh.",
    aboutJp: "作業集中アプリ「gogh」でのマルチルーム制作や、記録用のObsidianプラグイン、作業用プレイリストなどをまとめています。",
    aboutEn: "Building multiplayer focus rooms, personal archiving tools, and curated playlists for gogh.",
    xHandle: "@gogh_dareka",
    xUrl: "https://x.com/gogh_dareka",
    bskyHandle: "@gogh-dareka.bsky.social",
    bskyUrl: "https://bsky.app/profile/gogh-dareka.bsky.social",
    githubHandle: "",
    githubUrl: "",
    noteJp: "非公式のファンメイドサイトです。gogh公式とは関係ありません。",
    noteEn: "Unofficial fan-made archive. Not affiliated with gogh."
  };

  const FALLBACK_ROOMS = [
    {
      id: "botamochi-observatory",
      showInHero: true,
      date: "Feb 2026",
      titleJp: "ボタモチ高原天文台",
      titleEn: "Botamochi Highland Observatory",
      summaryJp: "高原の夜空と天体観測をテーマにしたマルチルーム。",
      summaryEn: "A quiet highland observatory built for late-night focus sessions.",
      descriptionJp: "高原の小さな天文台をイメージして組んだマルチルームです。",
      descriptionEn: "A multiplayer coworking room inspired by a small highland observatory.",
      coverImage: "",
      gallery: [],
      roomId: "",
      workshopId: "",
      workshopUrl: "",
      playlistUrl: "",
      specs: ["Multi Room", "Night Sky", "Focus Space"],
      tone: "night"
    }
  ];

  const FALLBACK_PROJECTS = [
    {
      id: "gogh-days",
      featured: true,
      category: "Obsidian Plugin",
      status: "In Testing",
      titleJp: "gogh days",
      titleEn: "gogh days",
      summaryJp: "goghのスクリーンショットや訪問ログをObsidian内で整理・振り返りできるプラグイン。",
      summaryEn: "An Obsidian plugin for organizing gogh room visits and screenshots locally.",
      image: "",
      url: "",
      linkLabelJp: "公開準備中",
      linkLabelEn: "Coming Soon"
    }
  ];

  const state = {
    lang: "jp",
    site: FALLBACK_SITE,
    rooms: [],
    projects: [],
    heroSlides: [],
    heroIndex: 0,
    heroTimer: null,
    activeModalRoom: null,
    activeModalImages: [],
    activeModalImageIndex: 0
  };

  const SLIDE_DURATION = 6200;

  // Normalize image paths so both "/assets/images/x.jpg" and "assets/images/x.jpg" work on GitHub Pages subpaths
  function normalizeAssetPath(src) {
    if (!src) return "";
    const trimmed = String(src).trim();
    if (!trimmed) return "";
    if (/^(https?:)?\/\//i.test(trimmed) || trimmed.startsWith("data:")) return trimmed;
    return "./" + trimmed.replace(/^\/+/, "");
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function t(obj, jpKey, enKey) {
    if (state.lang === "en") {
      return obj[enKey] || obj[jpKey] || "";
    }
    return obj[jpKey] || obj[enKey] || "";
  }

  function renderVisualMarkup(src, alt, tone = "mist", label = "Room Visual") {
    const normalized = normalizeAssetPath(src);
    if (normalized) {
      return `<img src="${escapeHtml(normalized)}" alt="${escapeHtml(alt)}" loading="lazy" />`;
    }
    const safeTone = ["night", "breeze", "dawn", "mist"].includes(tone) ? tone : "mist";
    return `
      <div class="placeholder-art placeholder-art--${safeTone}">
        <span class="placeholder-label">${escapeHtml(label)}</span>
        <span class="placeholder-title">${escapeHtml(alt)}</span>
      </div>
    `;
  }

  async function loadJson(path, fallback) {
    try {
      const res = await fetch(path, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch {
      return fallback;
    }
  }

  function renderSiteInfo() {
    const s = state.site;
    document.title = s.siteTitle || "dareka / gogh works";
    document.getElementById("brandMark").textContent = s.creatorName || "dareka";
    document.getElementById("introBrand").textContent = s.creatorName || "dareka";
    document.getElementById("introText").textContent = t(s, "introJp", "introEn");
    document.getElementById("aboutName").textContent = s.creatorName || "dareka";
    document.getElementById("aboutBody").textContent = t(s, "aboutJp", "aboutEn");
    document.getElementById("footerNote").textContent = t(s, "noteJp", "noteEn");
    document.getElementById("footerBrand").textContent = s.creatorName || "dareka";
    document.getElementById("footerYear").textContent = String(new Date().getFullYear());

    document.getElementById("roomsVerticalNote").textContent = state.lang === "en" ? "SPATIAL ARCHIVE" : "空間の記録";
    document.getElementById("projectsVerticalNote").textContent = state.lang === "en" ? "TOOLS & NOTES" : "道具と企画";

    const socialList = document.getElementById("socialList");
    const links = [];
    if (s.xUrl) links.push({ label: `X ${s.xHandle || ""}`.trim(), url: s.xUrl });
    if (s.bskyUrl) links.push({ label: `Bluesky ${s.bskyHandle || ""}`.trim(), url: s.bskyUrl });
    if (s.githubUrl) links.push({ label: `GitHub ${s.githubHandle || ""}`.trim(), url: s.githubUrl });

    socialList.innerHTML = links
      .map(
        (item) => `
        <li>
          <a class="social-link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">
            <span>${escapeHtml(item.label)}</span>
            <span aria-hidden="true">&nearr;</span>
          </a>
        </li>`
      )
      .join("");
  }

  function renderHero() {
    const heroRooms = state.rooms.filter((r) => r.showInHero !== false);
    state.heroSlides = heroRooms.length ? heroRooms : state.rooms.slice(0, 3);

    const stage = document.getElementById("heroStage");
    stage.innerHTML = state.heroSlides
      .map((room, idx) => {
        const title = t(room, "titleJp", "titleEn");
        const normalized = normalizeAssetPath(room.coverImage);
        const inner = normalized
          ? `<img src="${escapeHtml(normalized)}" alt="${escapeHtml(title)}" />`
          : renderVisualMarkup("", title, room.tone, `${room.date || ""} / ${pad2(idx + 1)}`);
        return `<div class="hero-slide ${idx === state.heroIndex ? "is-active" : ""}" data-slide="${idx}">${inner}</div>`;
      })
      .join("");

    updateHeroUI();
    restartHeroTimer();
  }

  function updateHeroUI() {
    if (!state.heroSlides.length) return;
    const room = state.heroSlides[state.heroIndex] || state.heroSlides[0];
    const roomIndex = state.rooms.findIndex((r) => r.id === room.id);
    const num = pad2(roomIndex >= 0 ? roomIndex + 1 : state.heroIndex + 1);

    document.getElementById("heroMeta").textContent = `${room.date || ""} / ${num}`;
    document.getElementById("heroTitle").textContent = t(room, "titleJp", "titleEn");
    document.getElementById("heroCounter").textContent = `${pad2(state.heroIndex + 1)} / ${pad2(state.heroSlides.length)}`;

    document.querySelectorAll(".hero-slide").forEach((el, idx) => {
      el.classList.toggle("is-active", idx === state.heroIndex);
    });

    const fill = document.getElementById("heroProgress");
    fill.style.transition = "none";
    fill.style.width = "0%";
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        fill.style.transition = `width ${SLIDE_DURATION}ms linear`;
        fill.style.width = "100%";
      });
    });
  }

  function restartHeroTimer() {
    if (state.heroTimer) clearInterval(state.heroTimer);
    if (state.heroSlides.length <= 1) return;
    state.heroTimer = setInterval(() => {
      state.heroIndex = (state.heroIndex + 1) % state.heroSlides.length;
      updateHeroUI();
    }, SLIDE_DURATION);
  }

  function renderRooms() {
    const countText = pad2(state.rooms.length);
    document.getElementById("navRoomCount").textContent = countText;
    document.getElementById("sectionRoomCount").textContent = countText;

    const listEl = document.getElementById("roomsList");
    const ctaText = state.lang === "en" ? "View Detail" : "詳細を見る";

    listEl.innerHTML = state.rooms
      .map((room, idx) => {
        const pattern = idx % 4;
        const num = pad2(idx + 1);
        const title = t(room, "titleJp", "titleEn");
        const summary = t(room, "summaryJp", "summaryEn");
        const stamp = room.date ? `${room.date} / ${num}` : num;

        return `
          <article class="room-entry room-entry--p${pattern}" data-room-index="${idx}" tabindex="0" role="button" aria-label="${escapeHtml(title)}">
            <div class="room-media-wrap">
              <div class="room-media-inner">
                ${renderVisualMarkup(room.coverImage, title, room.tone, stamp)}
              </div>
            </div>
            <div class="room-panel" data-parallax="${pattern % 2 === 0 ? "-18" : "18"}">
              <p class="room-stamp">${escapeHtml(stamp)}</p>
              <h3 class="room-name">${escapeHtml(title)}</h3>
              <p class="room-summary">${escapeHtml(summary)}</p>
              <span class="room-cta">
                <span>${escapeHtml(ctaText)}</span>
                <span class="room-cta-line" aria-hidden="true"></span>
              </span>
            </div>
          </article>
        `;
      })
      .join("");

    listEl.querySelectorAll(".room-entry").forEach((el) => {
      const open = () => openRoomModal(Number(el.dataset.roomIndex));
      el.addEventListener("click", open);
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      });
    });
  }

  function renderProjects() {
    const countText = pad2(state.projects.length);
    document.getElementById("navProjectCount").textContent = countText;
    document.getElementById("sectionProjectCount").textContent = countText;

    const featured = state.projects.find((p) => p.featured) || state.projects[0];
    const others = state.projects.filter((p) => p !== featured);

    const featuredWrap = document.getElementById("projectsFeatured");
    if (featured) {
      const title = t(featured, "titleJp", "titleEn");
      const summary = t(featured, "summaryJp", "summaryEn");
      const linkLabel = t(featured, "linkLabelJp", "linkLabelEn") || (state.lang === "en" ? "View Project" : "詳しく見る");
      const actionHtml = featured.url
        ? `<a class="project-link" href="${escapeHtml(featured.url)}" target="_blank" rel="noopener noreferrer"><span>${escapeHtml(linkLabel)}</span><span aria-hidden="true">&nearr;</span></a>`
        : `<span class="project-link project-link--muted">${escapeHtml(linkLabel)}</span>`;

      featuredWrap.innerHTML = `
        <article class="project-featured reveal">
          <div class="project-featured-media">
            ${renderVisualMarkup(featured.image, title, "night", featured.category || "Project")}
          </div>
          <div class="project-featured-body">
            <div class="project-kicker">
              <span>${escapeHtml(featured.category || "Project")}</span>
              ${featured.status ? `<span class="project-status">— ${escapeHtml(featured.status)}</span>` : ""}
            </div>
            <h3 class="project-featured-title">${escapeHtml(title)}</h3>
            <p class="project-featured-desc">${escapeHtml(summary)}</p>
            ${actionHtml}
          </div>
        </article>
      `;
    } else {
      featuredWrap.innerHTML = "";
    }

    const listWrap = document.getElementById("projectsList");
    listWrap.innerHTML = others
      .map((item) => {
        const title = t(item, "titleJp", "titleEn");
        const summary = t(item, "summaryJp", "summaryEn");
        const linkLabel = t(item, "linkLabelJp", "linkLabelEn") || (state.lang === "en" ? "Open" : "開く");
        const actionHtml = item.url
          ? `<a class="project-link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer"><span>${escapeHtml(linkLabel)}</span><span aria-hidden="true">&nearr;</span></a>`
          : `<span class="project-link project-link--muted">${escapeHtml(linkLabel)}</span>`;

        return `
          <article class="project-row reveal">
            <span class="project-row-cat">${escapeHtml(item.category || "")}</span>
            <div>
              <h3 class="project-row-title">${escapeHtml(title)}</h3>
              <p class="project-row-desc">${escapeHtml(summary)}</p>
            </div>
            <div>${actionHtml}</div>
          </article>
        `;
      })
      .join("");
  }

  /* ==========================================================================
     Modal & Lightbox
     ========================================================================== */
  function openRoomModal(roomIndex) {
    const room = state.rooms[roomIndex];
    if (!room) return;
    state.activeModalRoom = room;

    const images = [];
    if (room.coverImage) images.push(room.coverImage);
    if (Array.isArray(room.gallery)) {
      room.gallery.forEach((img) => {
        if (img && !images.includes(img)) images.push(img);
      });
    }
    state.activeModalImages = images;
    state.activeModalImageIndex = 0;

    const num = pad2(roomIndex + 1);
    const title = t(room, "titleJp", "titleEn");
    const subtitle = state.lang === "jp" ? room.titleEn || "" : room.titleJp || "";

    document.getElementById("modalStamp").textContent = room.date ? `${room.date} / ${num}` : num;
    document.getElementById("modalTitle").textContent = title;
    document.getElementById("modalSubtitle").textContent = subtitle !== title ? subtitle : "";
    document.getElementById("modalDesc").textContent = t(room, "descriptionJp", "descriptionEn") || t(room, "summaryJp", "summaryEn");

    const specsWrap = document.getElementById("modalSpecs");
    const specs = Array.isArray(room.specs) ? room.specs.filter(Boolean) : [];
    specsWrap.innerHTML = specs.map((s) => `<span class="spec-tag">${escapeHtml(s)}</span>`).join("");

    renderModalMedia();
    renderModalActions(room);

    const modal = document.getElementById("roomModal");
    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function renderModalMedia() {
    const room = state.activeModalRoom;
    const title = t(room, "titleJp", "titleEn");
    const mainVisual = document.getElementById("modalMainVisual");
    const zoomHint = document.getElementById("zoomHint");
    const thumbsWrap = document.getElementById("modalThumbs");

    if (state.activeModalImages.length) {
      const activeSrc = state.activeModalImages[state.activeModalImageIndex];
      mainVisual.innerHTML = renderVisualMarkup(activeSrc, title, room.tone);
      zoomHint.hidden = false;
      zoomHint.textContent = state.lang === "en" ? "Expand" : "拡大";

      if (state.activeModalImages.length > 1) {
        thumbsWrap.innerHTML = state.activeModalImages
          .map(
            (src, idx) => `
            <button type="button" class="modal-thumb ${idx === state.activeModalImageIndex ? "is-active" : ""}" data-thumb="${idx}">
              <img src="${escapeHtml(normalizeAssetPath(src))}" alt="" />
            </button>`
          )
          .join("");
        thumbsWrap.querySelectorAll(".modal-thumb").forEach((btn) => {
          btn.addEventListener("click", () => {
            state.activeModalImageIndex = Number(btn.dataset.thumb);
            renderModalMedia();
          });
        });
      } else {
        thumbsWrap.innerHTML = "";
      }
    } else {
      mainVisual.innerHTML = renderVisualMarkup("", title, room.tone, room.date || "Archive");
      zoomHint.hidden = true;
      thumbsWrap.innerHTML = "";
    }
  }

  function renderModalActions(room) {
    const actionsWrap = document.getElementById("modalActions");
    const items = [];

    if (room.roomId) {
      items.push(`
        <button type="button" class="action-btn" data-copy="${escapeHtml(room.roomId)}">
          <span>${state.lang === "en" ? "Copy Room ID" : "ルームIDをコピー"}</span>
          <span class="action-btn-code">${escapeHtml(room.roomId)}</span>
        </button>
      `);
    }

    if (room.workshopId) {
      items.push(`
        <button type="button" class="action-btn" data-copy="${escapeHtml(room.workshopId)}">
          <span>${state.lang === "en" ? "Copy Workshop ID" : "Workshop IDをコピー"}</span>
          <span class="action-btn-code">${escapeHtml(room.workshopId)}</span>
        </button>
      `);
    }

    if (room.workshopUrl) {
      items.push(`
        <a class="action-btn" href="${escapeHtml(room.workshopUrl)}" target="_blank" rel="noopener noreferrer">
          <span>Steam Workshop</span>
          <span aria-hidden="true">&nearr;</span>
        </a>
      `);
    }

    if (room.playlistUrl) {
      items.push(`
        <a class="action-btn" href="${escapeHtml(room.playlistUrl)}" target="_blank" rel="noopener noreferrer">
          <span>${state.lang === "en" ? "Listen to Room Playlist" : "この部屋のBGMプレイリスト"}</span>
          <span aria-hidden="true">&nearr;</span>
        </a>
      `);
    }

    actionsWrap.innerHTML = items.join("");
    actionsWrap.querySelectorAll("[data-copy]").forEach((btn) => {
      btn.addEventListener("click", () => copyText(btn.dataset.copy));
    });
  }

  function closeRoomModal() {
    const modal = document.getElementById("roomModal");
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  function openLightbox() {
    if (!state.activeModalImages.length) return;
    const src = normalizeAssetPath(state.activeModalImages[state.activeModalImageIndex]);
    document.getElementById("lightboxStage").innerHTML = `<img src="${escapeHtml(src)}" alt="" />`;
    const lb = document.getElementById("lightbox");
    lb.hidden = false;
    lb.setAttribute("aria-hidden", "false");
  }

  function closeLightbox() {
    const lb = document.getElementById("lightbox");
    lb.hidden = true;
    lb.setAttribute("aria-hidden", "true");
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(state.lang === "en" ? `Copied: ${text}` : `コピーしました: ${text}`);
    } catch {
      showToast(text);
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("is-show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-show"), 2200);
  }

  /* ==========================================================================
     Scroll Observers & Subtle Parallax
     ========================================================================== */
  function setupObservers() {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.14 }
    );

    document.querySelectorAll(".reveal, .room-entry").forEach((el) => io.observe(el));
  }

  function setupScrollEffects() {
    const header = document.getElementById("siteHeader");
    const hero = document.getElementById("hero");
    const heroStage = document.getElementById("heroStage");
    const darkSection = document.getElementById("projects");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        const heroH = hero.offsetHeight;
        header.classList.toggle("is-scrolled", y > heroH - 72);

        const darkTop = darkSection.getBoundingClientRect().top;
        header.classList.toggle("is-dark-zone", darkTop <= 64);

        if (!reduced && window.innerWidth > 900) {
          if (y < heroH) {
            heroStage.style.transform = `translate3d(0, ${Math.round(y * 0.24)}px, 0)`;
          }
          document.querySelectorAll(".room-panel[data-parallax]").forEach((panel) => {
            const rect = panel.getBoundingClientRect();
            const vh = window.innerHeight;
            if (rect.top < vh && rect.bottom > 0) {
              const progress = (rect.top + rect.height / 2) / vh - 0.5;
              const range = Number(panel.dataset.parallax) || 16;
              const offset = Math.max(-24, Math.min(24, progress * range * 1.4));
              panel.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
            }
          });
        }
        ticking = false;
      });
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  function bindEvents() {
    document.getElementById("langToggle").addEventListener("click", () => {
      state.lang = state.lang === "jp" ? "en" : "jp";
      document.documentElement.lang = state.lang === "jp" ? "ja" : "en";
      document.querySelectorAll(".lang-opt").forEach((el) => {
        el.classList.toggle("is-active", el.dataset.lang === state.lang);
      });
      renderSiteInfo();
      updateHeroUI();
      renderRooms();
      renderProjects();
      setupObservers();
    });

    document.getElementById("heroPrev").addEventListener("click", () => {
      if (!state.heroSlides.length) return;
      state.heroIndex = (state.heroIndex - 1 + state.heroSlides.length) % state.heroSlides.length;
      updateHeroUI();
      restartHeroTimer();
    });

    document.getElementById("heroNext").addEventListener("click", () => {
      if (!state.heroSlides.length) return;
      state.heroIndex = (state.heroIndex + 1) % state.heroSlides.length;
      updateHeroUI();
      restartHeroTimer();
    });

    document.getElementById("heroCaption").addEventListener("click", () => {
      const room = state.heroSlides[state.heroIndex];
      if (!room) return;
      const idx = state.rooms.findIndex((r) => r.id === room.id);
      if (idx >= 0) openRoomModal(idx);
    });

    document.getElementById("modalClose").addEventListener("click", closeRoomModal);
    document.getElementById("roomModal").addEventListener("click", (e) => {
      if (e.target.id === "roomModal") closeRoomModal();
    });

    document.getElementById("modalMainBtn").addEventListener("click", openLightbox);
    document.getElementById("lightboxClose").addEventListener("click", closeLightbox);
    document.getElementById("lightbox").addEventListener("click", (e) => {
      if (e.target.id === "lightbox") closeLightbox();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!document.getElementById("lightbox").hidden) {
          closeLightbox();
        } else if (!document.getElementById("roomModal").hidden) {
          closeRoomModal();
        }
      }
    });
  }

  async function init() {
    const [site, roomsJson, projectsJson] = await Promise.all([
      loadJson("./data/site.json", FALLBACK_SITE),
      loadJson("./data/rooms.json", { items: FALLBACK_ROOMS }),
      loadJson("./data/projects.json", { items: FALLBACK_PROJECTS })
    ]);

    state.site = { ...FALLBACK_SITE, ...(site || {}) };
    state.rooms = Array.isArray(roomsJson?.items) ? roomsJson.items : FALLBACK_ROOMS;
    state.projects = Array.isArray(projectsJson?.items) ? projectsJson.items : FALLBACK_PROJECTS;

    renderSiteInfo();
    renderHero();
    renderRooms();
    renderProjects();
    bindEvents();
    setupObservers();
    setupScrollEffects();
  }

  init();
})();
