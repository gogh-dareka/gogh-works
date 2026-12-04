// 「使い方」の説明用画像で、写真の代わりに使う「部屋の写真風イラスト」（v7.3.1）。
// 架空の部屋（喫茶室・書斎・温室・寝室、それぞれ昼と夜）を canvas に平面的に描く。seed で左右の向きや小物を変える。
// 実在の部屋や、ほかの人の作品が写らないようにするため、本物の写真は使わない
// eslint-disable-next-line no-unused-vars
function paint(cv, kind, seed = 1, night = false) {
  const g = cv.getContext('2d'),
    W = cv.width,
    H = cv.height;
  g.save();
  if (seed % 2) {
    g.translate(W, 0);
    g.scale(-1, 1);
  }
  let s = seed * 9301 + 49297;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  const rect = (c, x, y, w, h, r = 0) => {
    g.fillStyle = c;
    g.beginPath();
    g.roundRect(x * W, y * H, w * W, h * H, r * W);
    g.fill();
  };
  const circ = (c, x, y, r) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(x * W, y * H, r * W, 0, 7);
    g.fill();
  };
  const P = {
    cafe: {
      wall: night ? '#3b2f3a' : '#f1dcc4',
      floor: night ? '#4a3a33' : '#c99a72',
      trim: '#8a5a44',
      sky: night ? '#1d2747' : '#bfe0f2',
      accent: '#e9a15b',
      plant: '#6f9e74'
    },
    study: {
      wall: night ? '#2e3440' : '#dfe7e3',
      floor: night ? '#3d3a36' : '#a98b6e',
      trim: '#5c4a3d',
      sky: night ? '#182038' : '#cfe6f5',
      accent: '#c96f5d',
      plant: '#5f8f6a'
    },
    garden: {
      wall: night ? '#223a36' : '#e6f2ea',
      floor: night ? '#2f4436' : '#9fc49a',
      trim: '#e9efe9',
      sky: night ? '#1a2a44' : '#cfeaf7',
      accent: '#f0b7c4',
      plant: '#4f8a5b'
    },
    bedroom: {
      wall: night ? '#2c2a44' : '#ece3f2',
      floor: night ? '#3a3550' : '#c7b6a3',
      trim: '#7d6b8f',
      sky: night ? '#151a36' : '#d6e9f7',
      accent: '#f2c6a0',
      plant: '#7aa37f'
    }
  }[kind];
  // 壁と床
  rect(P.wall, 0, 0, 1, 0.68);
  rect(P.floor, 0, 0.68, 1, 0.32);
  rect('rgba(0,0,0,.06)', 0, 0.68, 1, 0.015);
  // 窓
  const wx = 0.08 + rnd() * 0.1;
  rect(P.trim, wx - 0.01, 0.1, 0.3, 0.38, 0.01);
  rect(P.sky, wx, 0.12, 0.28, 0.34, 0.006);
  if (night) {
    circ('#f6efc8', wx + 0.21, 0.2, 0.03);
    for (let i = 0; i < 7; i++)
      circ('rgba(255,255,255,.8)', wx + 0.02 + rnd() * 0.24, 0.14 + rnd() * 0.28, 0.003);
  } else {
    circ('rgba(255,255,255,.85)', wx + 0.08, 0.22, 0.035);
    circ('rgba(255,255,255,.85)', wx + 0.12, 0.21, 0.04);
    circ('rgba(255,255,255,.85)', wx + 0.16, 0.225, 0.03);
  }
  rect(P.trim, wx + 0.135, 0.12, 0.01, 0.34);
  rect(P.trim, wx, 0.285, 0.28, 0.008);
  // 光（夜はランプ）
  if (night) {
    const grd = g.createRadialGradient(0.72 * W, 0.2 * H, 0, 0.72 * W, 0.2 * H, 0.35 * W);
    grd.addColorStop(0, 'rgba(255,214,150,.45)');
    grd.addColorStop(1, 'rgba(255,214,150,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
  }
  if (kind === 'cafe') {
    // カウンターと椅子、ペンダントライト
    rect('#7a4e3a', 0.46, 0.5, 0.48, 0.06, 0.005);
    rect('#5e3b2c', 0.48, 0.56, 0.44, 0.18);
    for (const x of [0.52, 0.64, 0.76, 0.88]) {
      rect('#3c2a22', x, 0.74, 0.012, 0.14);
      circ('#d98b55', x + 0.006, 0.735, 0.03);
    }
    for (const x of [0.56, 0.72, 0.86]) {
      rect('#3c2a22', x, 0, 0.003, 0.18);
      g.fillStyle = P.accent;
      g.beginPath();
      g.moveTo((x - 0.035) * W, 0.24 * H);
      g.lineTo((x + 0.038) * W, 0.24 * H);
      g.lineTo((x + 0.0015) * W, 0.17 * H);
      g.fill();
      circ('rgba(255,230,170,.9)', x + 0.0015, 0.245, 0.012);
    }
    rect('#efe3cf', 0.55, 0.455, 0.05, 0.045, 0.004);
    rect('#efe3cf', 0.7, 0.465, 0.04, 0.035, 0.004);
  }
  if (kind === 'study') {
    // 本棚と机
    rect('#6b4f3c', 0.5, 0.08, 0.42, 0.6, 0.004);
    for (let r = 0; r < 4; r++) {
      rect('#4f3a2c', 0.52, 0.12 + r * 0.14, 0.38, 0.11);
      let x = 0.53;
      while (x < 0.88) {
        const w = 0.012 + rnd() * 0.02;
        rect(
          ['#c96f5d', '#7c9fb5', '#e3c07a', '#8fae86', '#b493b8', '#e8dccb'][Math.floor(rnd() * 6)],
          x,
          0.13 + r * 0.14 + rnd() * 0.02,
          w,
          0.09
        );
        x += w + 0.004;
      }
    }
    rect('#8b6a4f', 0.06, 0.62, 0.4, 0.04, 0.004);
    rect('#6d523d', 0.08, 0.66, 0.02, 0.2);
    rect('#6d523d', 0.42, 0.66, 0.02, 0.2);
    rect('#3d4b57', 0.3, 0.52, 0.012, 0.1);
    circ(P.accent, 0.31, 0.52, 0.03);
  }
  if (kind === 'garden') {
    // 温室：ガラスの格子、鉢植え
    for (let i = 0; i < 6; i++) rect('rgba(255,255,255,.55)', 0.42 + i * 0.1, 0.04, 0.006, 0.64);
    rect('rgba(255,255,255,.55)', 0.42, 0.3, 0.58, 0.006);
    for (const [x, h] of [
      [0.48, 0.22],
      [0.62, 0.3],
      [0.78, 0.18],
      [0.9, 0.26]
    ]) {
      circ(P.plant, x, 0.68 - h, 0.06 + rnd() * 0.03);
      circ('#6fae78', x - 0.03, 0.7 - h * 0.7, 0.045);
      rect('#c77d5a', x - 0.035, 0.66, 0.07, 0.1, 0.01);
    }
    for (let i = 0; i < 6; i++) circ(P.accent, 0.45 + rnd() * 0.5, 0.35 + rnd() * 0.25, 0.012);
  }
  if (kind === 'bedroom') {
    // ベッドとラグ、棚
    rect('#9c8bb0', 0.45, 0.42, 0.46, 0.08, 0.02);
    rect('#f7f2ea', 0.47, 0.5, 0.44, 0.16, 0.02);
    rect(P.accent, 0.62, 0.52, 0.29, 0.14, 0.02);
    rect('#f2ede6', 0.49, 0.48, 0.1, 0.06, 0.02);
    rect('#8c7a9c', 0.47, 0.66, 0.44, 0.04);
    g.fillStyle = 'rgba(255,255,255,.25)';
    g.beginPath();
    g.ellipse(0.4 * W, 0.86 * H, 0.22 * W, 0.06 * H, 0, 0, 7);
    g.fill();
    rect('#b9a6c9', 0.05, 0.52, 0.12, 0.16, 0.006);
    circ(P.plant, 0.11, 0.46, 0.045);
  }
  // 床の上の小物（植物）
  rect('#a7754f', 0.32, 0.8, 0.06, 0.08, 0.01);
  circ(P.plant, 0.35, 0.74, 0.05);
  g.restore();
}
window.paintRoom = paint;
