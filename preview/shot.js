// Takes screenshots of key screens. Usage: node shot.js <outdir> [only]
const {chromium} = require('playwright');
const out = process.argv[2] || 'shots',
  only = process.argv[3];
require('fs').mkdirSync(out, {recursive: true});
const scenes = {
  home: async p => {},
  rooms: async p => {
    await p.evaluate(() => view.go('訪れた部屋'));
  },
  room: async p => {
    await p.evaluate(async () => {
      const r = (await plugin.rooms()).find(r => r.name === '星見の喫茶室');
      await view.go('訪れた部屋');
      await view.go('部屋', r.file.path);
    });
  },
  roomscroll: async p => {
    await scenes.room(p);
    await p.evaluate(() => {
      const m = document.querySelector('.gj-main');
      m.scrollTop = m.querySelector('.gj-cols').offsetTop + 40;
    });
  },
  select: async p => {
    await scenes.room(p);
    await p.evaluate(async () => {
      const b = [...document.querySelectorAll('.gj6-album-head button')].find(b =>
        ['選択', 'Select'].includes(b.textContent)
      );
      b.click();
      await new Promise(r => setTimeout(r, 200));
      const cbs = [...document.querySelectorAll('.gj5-check')];
      cbs.slice(0, 2).forEach(c => c.click());
      const d = [...document.querySelectorAll('details[data-day]')][1];
      d.querySelector('summary').click();
      await new Promise(r => setTimeout(r, 200));
      d.querySelectorAll('.gj5-check').forEach(c => c.click());
      const m = document.querySelector('.gj-main');
      m.scrollTop = m.querySelector('.gj-cols').offsetTop + 40;
    });
  },
  stats: async p => {
    await p.evaluate(async () => {
      [...document.querySelectorAll('button')]
        .find(b => ['統計カードを編集', 'Edit stat cards'].includes(b.textContent))
        .click();
      const m = document.querySelector('.gj-main');
      await new Promise(r => setTimeout(r, 100));
      m.scrollTop = m.querySelector('.gj-stats').offsetTop - 80;
    });
  },
  mypage: async p => {
    await p.evaluate(() => view.go('マイページ'));
  },
  menu: async p => {
    await scenes.room(p);
    await p.evaluate(() => {
      (
        document.querySelector('.gd-head-actions .gd-more-button') ||
        document.querySelector('details.mg-more')
      ).click?.();
    });
  },
  review: async p => {
    await p.evaluate(async () => {
      for (let i = 0; i < 7; i++)
        __state.bin['圧縮済み/2026112914' + String(i).padStart(4, '0') + '.webp'] =
          'vault/写真/p' + String(20 + i) + '.webp';
      plugin.openReview();
      await new Promise(r => setTimeout(r, 800));
    });
  },
  picker: async p => {
    await scenes.review(p);
    await p.evaluate(async () => {
      document.querySelector('.gj-picker-button').click();
      await new Promise(r => setTimeout(r, 300));
    });
  },
  lightbox: async p => {
    await scenes.room(p);
    await p.evaluate(async () => {
      document.querySelector('.gj-album > div > button').click();
      await new Promise(r => setTimeout(r, 400));
    });
  },
  settings: async p => {
    await p.evaluate(async () => {
      const w = document.createElement('div');
      w.className = 'modal-container';
      w.innerHTML = '<div class="modal-bg"></div>';
      const m = document.createElement('div');
      m.className = 'modal vertical-tab-content';
      m.style.cssText = 'width:760px;height:80vh;overflow:auto;padding:24px 32px';
      w.append(m);
      document.body.append(w);
      __tab.containerEl = m;
      __tab.display();
      await new Promise(r => setTimeout(r, 400));
    });
  },
  custom: async p => {
    await scenes.settings(p);
    await p.evaluate(async () => {
      document.querySelector('.gd-swatch').click();
      await new Promise(r => setTimeout(r, 200));
      const sv = document.querySelector('.gd-sv'),
        r = sv.getBoundingClientRect();
      sv.dispatchEvent(
        new PointerEvent('pointerdown', {
          clientX: r.left + r.width * 0.7,
          clientY: r.top + r.height * 0.3,
          pointerId: 1,
          bubbles: true
        })
      );
      const h = document.querySelector('.gd-hue'),
        q = h.getBoundingClientRect();
      h.dispatchEvent(
        new PointerEvent('pointerdown', {
          clientX: q.left + q.width * 0.55,
          clientY: q.top + 5,
          pointerId: 1,
          bubbles: true
        })
      );
      await new Promise(r => setTimeout(r, 200));
    });
  },
  photomenu: async p => {
    await scenes.room(p);
    await p.evaluate(async () => {
      const m = document.querySelector('.gj-main');
      m.scrollTop = m.querySelector('.gj-cols').offsetTop + 40;
      await new Promise(r => setTimeout(r, 300));
      const b = document.querySelector('.gj-album .gj-more');
      b.click();
      await new Promise(r => setTimeout(r, 300));
    });
  },
  mixed: async p => {
    await scenes.select(p);
    await p.evaluate(async () => {
      const b = [...document.querySelectorAll('.gj6-bulk button')].find(b =>
        b.textContent.match(/^(お気に入り|Favorites) ⌄/)
      );
      if (b) b.click();
      await new Promise(r => setTimeout(r, 300));
    });
  },
  wallmenu: async p => {
    await p.evaluate(async () => {
      document.querySelector('.gd-wall-more').click();
      await new Promise(r => setTimeout(r, 300));
    });
  },
  form: async p => {
    await scenes.room(p);
    await p.evaluate(async () => {
      document.querySelector('.gd-head-actions .gd-more-button').click();
      await new Promise(r => setTimeout(r, 200));
      document.querySelector('.gd-menu button').click();
      await new Promise(r => setTimeout(r, 300));
    });
  }
};
(async () => {
  const browser = await chromium
    .launch({executablePath: process.env.CHROMIUM || undefined})
    .catch(() => chromium.launch());
  const configs = [
    ['wide', 1440, 900, 'light'],
    ['dark', 1440, 900, 'dark'],
    ['n400', 400, 820, 'light'],
    ['n320', 320, 720, 'light']
  ];
  for (const [tag, w, h, theme] of configs) {
    for (const [name, fn] of Object.entries(scenes)) {
      if (only && !only.split(',').includes(name) && !only.split(',').includes(tag + ':' + name)) continue;
      if (
        tag !== 'wide' &&
        ![
          'home',
          'rooms',
          'room',
          'select',
          'review',
          'stats',
          'settings',
          'custom',
          'mixed',
          'photomenu'
        ].includes(name)
      )
        continue;
      const page = await browser.newPage({viewport: {width: w, height: h}, deviceScaleFactor: 1});
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => {
        if (m.type() === 'error') errors.push(m.text());
      });
      await page.goto('http://127.0.0.1:' + (process.env.PORT || 8765) + '/preview/index.html');
      if (theme === 'dark')
        await page.evaluate(() => document.body.classList.replace('theme-light', 'theme-dark'));
      await page.evaluate(
        CFG =>
          boot({
            emojiStyle: 'twemoji',
            recent: [],
            parked: [],
            loose: {},
            waiting: {},
            aiMode: 'off',
            refScope: 'individual',
            roomScopes: {},
            mb: 1,
            popup: false,
            palette: 'ミストブルー',
            myGogh: {
              name: 'みお',
              bio: 'goghで部屋めぐり中',
              start: '2025-11-20',
              icon: '写真/avatar.png',
              homeRoom: '',
              avatars: [{name: 'ルル', icon: '写真/avatar.png', bio: '', photos: ['写真/p01.webp']}],
              changes: [],
              celebrated: 1
            },
            ...CFG
          }),
        JSON.parse(process.env.CFG || '{}')
      );
      await page.waitForTimeout(300);
      await fn(page);
      await page.waitForTimeout(500);
      if (process.env.DUMP) {
        if (tag === 'wide')
          require('fs').writeFileSync(
            `${out}/${name}.txt`,
            await page.evaluate(() => {
              const a = [document.body.innerText];
              for (const e of document.querySelectorAll('[title],[aria-label],[placeholder]'))
                a.push(['title', 'aria-label', 'placeholder'].map(k => e.getAttribute(k) || '').join('|'));
              return a.join('\n');
            })
          );
      } else await page.screenshot({path: `${out}/${tag}-${name}.png`});
      if (errors.length) console.log(tag, name, 'ERR', errors.slice(0, 3).join(' | '));
      await page.close();
    }
  }
  await browser.close();
  console.log('done');
})();
