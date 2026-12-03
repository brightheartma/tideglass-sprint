/*
 * Tideglass Sprint: a hand-drawn coastal circuit and a three-lap night race.
 * The road, scenery, cars, interface and sound are made here with Canvas and Web Audio.
 * It loads only this directory's static files; it has no network calls or third-party assets.
 */

const WIDTH = 1280;
const HEIGHT = 720;
const TOTAL_LAPS = 3;
const ROAD_HALF_WIDTH = 66;
const MAX_LANE = 58;
const TAU = Math.PI * 2;
const canvas = document.getElementById('track');
const ctx = canvas.getContext('2d', { alpha: false });
const status = document.getElementById('status');

const route = [
  { kind: 'line', from: [520, 552], to: [930, 552] },
  { kind: 'curve', from: [930, 552], c1: [1008, 552], c2: [1038, 510], to: [1038, 445] },
  { kind: 'line', from: [1038, 445], to: [1038, 300] },
  { kind: 'curve', from: [1038, 300], c1: [1038, 226], c2: [990, 188], to: [922, 188] },
  { kind: 'line', from: [922, 188], to: [760, 188] },
  { kind: 'curve', from: [760, 188], c1: [700, 188], c2: [670, 228], to: [670, 288] },
  { kind: 'line', from: [670, 288], to: [670, 330] },
  { kind: 'curve', from: [670, 330], c1: [670, 380], c2: [640, 405], to: [590, 405] },
  { kind: 'line', from: [590, 405], to: [510, 405] },
  { kind: 'curve', from: [510, 405], c1: [463, 405], c2: [440, 375], to: [440, 326] },
  { kind: 'line', from: [440, 326], to: [440, 280] },
  { kind: 'curve', from: [440, 280], c1: [440, 228], c2: [405, 205], to: [360, 205] },
  { kind: 'line', from: [360, 205], to: [332, 205] },
  { kind: 'curve', from: [332, 205], c1: [268, 205], c2: [236, 246], to: [236, 306] },
  { kind: 'line', from: [236, 306], to: [236, 425] },
  { kind: 'curve', from: [236, 425], c1: [236, 500], c2: [190, 552], to: [250, 552] },
  { kind: 'line', from: [250, 552], to: [520, 552] },
];

function cubic(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return [
    a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
    a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1],
  ];
}

function makeRouteSamples() {
  const points = [];
  route.forEach((segment, index) => {
    const steps = segment.kind === 'line' ? 96 : 48;
    for (let i = index === 0 ? 0 : 1; i <= steps; i += 1) {
      const t = i / steps;
      const point = segment.kind === 'line'
        ? [
            segment.from[0] + (segment.to[0] - segment.from[0]) * t,
            segment.from[1] + (segment.to[1] - segment.from[1]) * t,
          ]
        : cubic(segment.from, segment.c1, segment.c2, segment.to, t);
      points.push({ x: point[0], y: point[1], distance: 0, tx: 1, ty: 0 });
    }
  });

  let distance = 0;
  for (let i = 1; i < points.length; i += 1) {
    distance += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    points[i].distance = distance;
  }
  const last = points.length - 1;
  for (let i = 0; i < points.length; i += 1) {
    const before = points[(i - 1 + last) % last];
    const after = points[(i + 1) % last];
    const dx = after.x - before.x;
    const dy = after.y - before.y;
    const length = Math.hypot(dx, dy) || 1;
    points[i].tx = dx / length;
    points[i].ty = dy / length;
  }
  return { points, length: distance };
}

const course = makeRouteSamples();

function pointAt(rawDistance) {
  const distance = ((rawDistance % course.length) + course.length) % course.length;
  let low = 0;
  let high = course.points.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (course.points[middle].distance < distance) low = middle + 1;
    else high = middle;
  }
  const b = course.points[Math.min(low, course.points.length - 1)];
  const a = course.points[Math.max(0, low - 1)];
  const span = b.distance - a.distance || 1;
  const t = Math.max(0, Math.min(1, (distance - a.distance) / span));
  let tx = a.tx + (b.tx - a.tx) * t;
  let ty = a.ty + (b.ty - a.ty) * t;
  const length = Math.hypot(tx, ty) || 1;
  tx /= length;
  ty /= length;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    tx,
    ty,
    nx: ty,
    ny: -tx,
  };
}

function traceRoute() {
  ctx.beginPath();
  ctx.moveTo(route[0].from[0], route[0].from[1]);
  route.forEach((segment) => {
    if (segment.kind === 'line') ctx.lineTo(segment.to[0], segment.to[1]);
    else ctx.bezierCurveTo(segment.c1[0], segment.c1[1], segment.c2[0], segment.c2[1], segment.to[0], segment.to[1]);
  });
}

const race = {
  screen: 'title',
  distance: 28,
  lane: 0,
  speed: 0,
  elapsed: 0,
  lapStart: 0,
  lap: 1,
  completed: 0,
  bestLap: null,
  lastLap: null,
  boost: 100,
  place: 1,
  finishPlace: null,
};

const rivals = [
  { name: 'Mica', number: '14', color: '#f5a145', progress: -86, lane: -22, pace: 226, phase: 0.4 },
  { name: 'Iris', number: '28', color: '#d96bb4', progress: -158, lane: 23, pace: 233, phase: 2.1 },
  { name: 'Quill', number: '06', color: '#c9dc68', progress: -236, lane: 0, pace: 218, phase: 4.0 },
];

const keys = new Set();
const pointer = { x: WIDTH / 2, y: HEIGHT / 2, down: false, active: false, id: null };
let soundEnabled = true;
let audio = null;
let lastFrame = performance.now();
let elapsedClock = 0;
let bannerText = '';
let bannerUntil = 0;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function roundedRect(x, y, width, height, radius, fill, stroke, lineWidth) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth || 1;
    ctx.stroke();
  }
}

function label(value, x, y, size, color, weight, align, spacing) {
  ctx.save();
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color || '#f3f2e9';
  ctx.font = (weight || 600) + ' ' + size + 'px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  if (spacing) {
    const chars = String(value).split('');
    const widths = chars.map((char) => ctx.measureText(char).width + spacing);
    const total = widths.reduce((sum, width) => sum + width, 0) - spacing;
    let cursor = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
    chars.forEach((char, index) => {
      ctx.fillText(char, cursor, y);
      cursor += widths[index];
    });
  } else {
    ctx.fillText(value, x, y);
  }
  ctx.restore();
}

function formatClock(seconds, centiseconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const secs = whole % 60;
  if (centiseconds === false) return String(minutes).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  const cs = Math.floor((seconds - whole) * 100);
  return String(minutes).padStart(2, '0') + ':' + String(secs).padStart(2, '0') + '.' + String(cs).padStart(2, '0');
}

function setAnnouncement(message) {
  status.textContent = message;
}

function resizeCanvas() {
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  canvas.width = Math.round(WIDTH * dpr);
  canvas.height = Math.round(HEIGHT * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function drawWater() {
  const sea = ctx.createLinearGradient(0, 0, 220, 190);
  sea.addColorStop(0, '#102b3a');
  sea.addColorStop(1, '#19404a');
  ctx.fillStyle = sea;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(280, 0);
  ctx.bezierCurveTo(252, 50, 235, 86, 193, 107);
  ctx.bezierCurveTo(145, 129, 91, 118, 0, 174);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.strokeStyle = 'rgba(123, 194, 186, 0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 9; i += 1) {
    const y = 18 + i * 15;
    ctx.beginPath();
    ctx.moveTo(16 + (i % 3) * 17, y);
    ctx.bezierCurveTo(65, y - 7, 102, y + 8, 172 + (i % 2) * 21, y - 2);
    ctx.stroke();
  }
  ctx.restore();

  const inlet = ctx.createLinearGradient(1105, 0, 1270, 190);
  inlet.addColorStop(0, '#143847');
  inlet.addColorStop(1, '#102a38');
  ctx.fillStyle = inlet;
  ctx.beginPath();
  ctx.moveTo(1122, 0);
  ctx.lineTo(WIDTH, 0);
  ctx.lineTo(WIDTH, 227);
  ctx.bezierCurveTo(1220, 200, 1197, 148, 1166, 120);
  ctx.bezierCurveTo(1134, 94, 1097, 75, 1122, 0);
  ctx.fill();

  ctx.fillStyle = 'rgba(71, 143, 154, 0.3)';
  ctx.fillRect(30, 142, 73, 4);
  ctx.fillRect(51, 154, 49, 3);
  ctx.fillRect(1163, 145, 70, 4);
  ctx.fillRect(1180, 159, 48, 3);
}

function drawGrass() {
  const grass = ctx.createLinearGradient(0, 80, 0, HEIGHT);
  grass.addColorStop(0, '#25463d');
  grass.addColorStop(0.5, '#1e3c34');
  grass.addColorStop(1, '#1a352e');
  ctx.fillStyle = grass;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  drawWater();

  ctx.save();
  for (let y = 20; y < HEIGHT; y += 46) {
    for (let x = 20; x < WIDTH; x += 52) {
      const variant = ((x * 13 + y * 7) % 5) / 5;
      ctx.fillStyle = variant > 0.55 ? 'rgba(119, 156, 104, 0.08)' : 'rgba(5, 26, 24, 0.08)';
      ctx.beginPath();
      ctx.ellipse(x + (y % 3) * 5, y, 17 + variant * 8, 5 + variant * 3, 0, 0, TAU);
      ctx.fill();
    }
  }
  ctx.strokeStyle = 'rgba(177, 196, 132, 0.10)';
  ctx.lineWidth = 1;
  for (let y = 158; y <= 620; y += 82) {
    ctx.beginPath();
    ctx.moveTo(780, y);
    ctx.bezierCurveTo(848, y - 36, 932, y + 32, 1018, y - 12);
    ctx.stroke();
  }
  ctx.restore();

  // A low island-garden and a coastal beacon make the infield read as a place.
  ctx.fillStyle = 'rgba(10, 26, 24, 0.28)';
  ctx.beginPath();
  ctx.ellipse(821, 350, 96, 60, -0.25, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#355646';
  ctx.beginPath();
  ctx.ellipse(821, 344, 84, 48, -0.25, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(181, 191, 137, 0.24)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(821, 344, 66, 34, -0.25, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = '#d9c294';
  ctx.beginPath();
  ctx.moveTo(130, 75);
  ctx.lineTo(144, 47);
  ctx.lineTo(158, 75);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff0c1';
  ctx.beginPath();
  ctx.arc(144, 72, 5, 0, TAU);
  ctx.fill();
}

function drawTree(x, y, size, color) {
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 7, size * 0.82, size * 0.43, 0.15, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#5c503a';
  ctx.fillRect(x - 2, y - 2, 4, 12);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, size, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(190, 212, 147, 0.32)';
  ctx.beginPath();
  ctx.arc(x - size * 0.26, y - size * 0.25, size * 0.38, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawStand(x, y, width, height) {
  ctx.save();
  roundedRect(x + 5, y + 8, width, height, 5, 'rgba(0, 0, 0, 0.22)');
  roundedRect(x, y, width, height, 5, '#27353a', '#8e9b8c', 1);
  ctx.fillStyle = '#35454a';
  ctx.fillRect(x + 8, y + 8, width - 16, height - 21);
  const colors = ['#e9bd82', '#9cc9b9', '#db7663', '#d7d7b6'];
  for (let row = 0; row < 3; row += 1) {
    for (let seat = 0; seat < Math.floor(width / 13); seat += 1) {
      ctx.fillStyle = colors[(row * 3 + seat) % colors.length];
      ctx.beginPath();
      ctx.arc(x + 13 + seat * 13, y + 14 + row * 9, 2.4, 0, TAU);
      ctx.fill();
    }
  }
  ctx.strokeStyle = '#b4bc9d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 4, y + height - 7);
  ctx.lineTo(x + width - 4, y + height - 7);
  ctx.stroke();
  ctx.restore();
}

function drawGarage(x, y, width, height) {
  ctx.save();
  roundedRect(x + 6, y + 8, width, height, 8, 'rgba(0, 0, 0, 0.28)');
  roundedRect(x, y, width, height, 8, '#d6c69d', '#f0dfba', 1);
  ctx.fillStyle = '#5c6b65';
  ctx.beginPath();
  ctx.moveTo(x - 5, y + 7);
  ctx.lineTo(x + width * 0.55, y - 19);
  ctx.lineTo(x + width + 8, y + 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#17272b';
  for (let i = 0; i < 4; i += 1) {
    const bayX = x + 12 + i * (width - 24) / 4;
    ctx.fillRect(bayX, y + 19, (width - 37) / 4, height - 20);
    ctx.fillStyle = '#ecaf73';
    ctx.fillRect(bayX + 4, y + 24, 4, 5);
    ctx.fillStyle = '#17272b';
  }
  ctx.fillStyle = '#e86e4f';
  ctx.fillRect(x + 5, y + 5, width - 10, 4);
  ctx.restore();
}

function drawScenery() {
  drawGrass();

  drawStand(300, 92, 244, 62);
  drawStand(554, 101, 174, 52);
  drawGarage(800, 272, 112, 52);
  drawStand(78, 347, 92, 48);

  drawTree(183, 98, 18, '#55734e');
  drawTree(216, 112, 13, '#6d8454');
  drawTree(1139, 229, 20, '#52734f');
  drawTree(1171, 263, 16, '#6c8050');
  drawTree(1134, 493, 18, '#617c50');
  drawTree(177, 465, 17, '#688352');
  drawTree(202, 491, 12, '#4f704f');
  drawTree(953, 410, 12, '#81905a');
  drawTree(866, 371, 9, '#8d9b61');
  drawTree(785, 347, 7, '#9daa6c');
  drawTree(847, 322, 8, '#89965d');

  // Floodlights with warm pools, plus small reflective water marks at the upper edge.
  const lamps = [[312, 163], [564, 166], [952, 164], [1082, 367], [198, 404], [830, 612]];
  lamps.forEach(([x, y]) => {
    ctx.fillStyle = 'rgba(250, 210, 132, 0.10)';
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#e5dcb3';
    ctx.fillRect(x - 2, y - 11, 4, 13);
    ctx.fillStyle = '#fff2bd';
    ctx.fillRect(x - 5, y - 13, 10, 4);
  });

  // Sponsor boards are fictional and part of this circuit's visual language.
  roundedRect(319, 447, 90, 21, 4, '#162c31', '#c8c5a7', 1);
  label('TIDEGLASS', 364, 458, 9, '#f0d59c', 800, 'center', 1.2);
  roundedRect(866, 501, 88, 20, 4, '#172b30', '#b7b89b', 1);
  label('NORTH PIER', 910, 511, 8, '#c8ded0', 700, 'center', 0.8);
}

function strokeRoute(color, width, dash, offset) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash || []);
  ctx.lineDashOffset = offset || 0;
  traceRoute();
  ctx.stroke();
  ctx.restore();
}

function drawRoad() {
  strokeRoute('#102323', 166);
  strokeRoute('#9aa292', 153);
  strokeRoute('#dc554d', 145, [22, 20], -elapsedClock * 8);
  strokeRoute('#ece5cf', 137, [22, 20], -elapsedClock * 8 + 21);
  strokeRoute('#303b40', 126);
  strokeRoute('rgba(12, 22, 27, 0.55)', 115);
  strokeRoute('rgba(198, 198, 171, 0.45)', 1.5);
  strokeRoute('rgba(243, 201, 126, 0.75)', 2, [13, 27], -elapsedClock * 13);

  // Small gravel run-off marks on the outside of the fast corners.
  ctx.save();
  ctx.fillStyle = 'rgba(206, 184, 125, 0.46)';
  for (let i = 0; i < 23; i += 1) {
    const p = pointAt(360 + i * 8);
    ctx.beginPath();
    ctx.arc(p.x + p.nx * 80, p.y + p.ny * 80, 1.4 + (i % 3) * 0.4, 0, TAU);
    ctx.fill();
  }
  for (let i = 0; i < 16; i += 1) {
    const p = pointAt(1960 + i * 9);
    ctx.beginPath();
    ctx.arc(p.x - p.nx * 78, p.y - p.ny * 78, 1.5, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawFinishLine() {
  const p = pointAt(0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.atan2(p.ty, p.tx));
  for (let across = 0; across < 10; across += 1) {
    for (let along = 0; along < 3; along += 1) {
      ctx.fillStyle = (across + along) % 2 ? '#152127' : '#f4f0df';
      ctx.fillRect(-18 + along * 12, -60 + across * 12, 12, 12);
    }
  }
  ctx.restore();
  roundedRect(451, 454, 138, 24, 5, '#14262b', 'rgba(231, 228, 201, 0.7)', 1);
  label('START / FINISH', 520, 466, 10, '#f0d698', 800, 'center', 1.05);
  ctx.save();
  ctx.fillStyle = 'rgba(220, 202, 160, 0.85)';
  ctx.fillRect(505, 485, 4, 35);
  ctx.fillRect(531, 485, 4, 35);
  ctx.fillStyle = '#e8d9ac';
  ctx.fillRect(506, 485, 25, 3);
  ctx.restore();
}

function drawCar(x, y, angle, color, number, isPlayer, name) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.37)';
  ctx.beginPath();
  ctx.ellipse(-1, 5, 38, 22, 0, 0, TAU);
  ctx.fill();

  // Four exposed racing tyres and the broad rear wing.
  ctx.fillStyle = '#11171a';
  roundedRect(-25, -20, 16, 9, 3, '#11171a');
  roundedRect(-25, 11, 16, 9, 3, '#11171a');
  roundedRect(14, -21, 14, 9, 3, '#11171a');
  roundedRect(14, 12, 14, 9, 3, '#11171a');
  roundedRect(-37, -24, 13, 48, 4, '#202a2c', '#82908c', 1);
  ctx.fillStyle = color;
  ctx.fillRect(-39, -21, 3, 42);

  const body = ctx.createLinearGradient(-36, 0, 39, 0);
  body.addColorStop(0, color);
  body.addColorStop(0.56, color);
  body.addColorStop(1, '#f1e7ca');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(41, 0);
  ctx.lineTo(29, -7);
  ctx.lineTo(18, -11);
  ctx.lineTo(8, -10);
  ctx.lineTo(-11, -8);
  ctx.lineTo(-28, -6);
  ctx.lineTo(-35, -4);
  ctx.lineTo(-35, 4);
  ctx.lineTo(-28, 6);
  ctx.lineTo(-11, 8);
  ctx.lineTo(8, 10);
  ctx.lineTo(18, 11);
  ctx.lineTo(29, 7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(247, 237, 202, 0.58)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = 'rgba(242, 232, 205, 0.7)';
  ctx.beginPath();
  ctx.moveTo(32, 0);
  ctx.lineTo(22, -4);
  ctx.lineTo(19, 0);
  ctx.lineTo(22, 4);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#15272d';
  ctx.beginPath();
  ctx.ellipse(4, 0, 13, 7, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = isPlayer ? '#f0c184' : '#d8d5c4';
  ctx.beginPath();
  ctx.arc(4, 0, 4.7, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(16, 26, 29, 0.8)';
  ctx.fillRect(-9, -2, 7, 4);

  ctx.strokeStyle = isPlayer ? 'rgba(14, 37, 43, 0.85)' : 'rgba(19, 32, 37, 0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-19, 0);
  ctx.lineTo(20, 0);
  ctx.stroke();

  ctx.fillStyle = '#fff4c9';
  ctx.fillRect(34, -5, 5, 3);
  ctx.fillRect(34, 2, 5, 3);
  ctx.fillStyle = '#fb6956';
  ctx.fillRect(-37, -7, 3, 5);
  ctx.fillRect(-37, 2, 3, 5);

  label(number, -16, 0, 8, '#13272d', 900, 'center');
  if (isPlayer) {
    roundedRect(-19, -39, 38, 14, 7, '#e8b76c');
    label('YOU', 0, -32, 8, '#18252a', 900, 'center', 1);
  }
  ctx.restore();

  if (!isPlayer && name) {
    ctx.save();
    ctx.font = '700 8px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const width = ctx.measureText(name).width + 12;
    roundedRect(x - width / 2, y - 42, width, 14, 7, 'rgba(11, 23, 27, 0.76)');
    label(name, x, y - 35, 8, '#e5e5d1', 700, 'center', 0.4);
    ctx.restore();
  }
}

function drawRacers() {
  rivals.forEach((rival) => {
    const p = pointAt(rival.progress);
    const x = p.x + p.nx * rival.lane;
    const y = p.y + p.ny * rival.lane;
    drawCar(x, y, Math.atan2(p.ty, p.tx), rival.color, rival.number, false, rival.name);
  });
  const p = pointAt(race.distance);
  const x = p.x + p.nx * race.lane;
  const y = p.y + p.ny * race.lane;
  drawCar(x, y, Math.atan2(p.ty, p.tx), '#52d4ca', '07', true, 'YOU');
}

function drawSpeedPanel() {
  roundedRect(980, 20, 276, 120, 15, 'rgba(8, 19, 24, 0.90)', 'rgba(211, 215, 192, 0.25)', 1);
  label('SPEED', 1001, 44, 10, '#91a89c', 800, 'left', 1.7);
  const displayed = Math.round(race.speed * 0.76);
  label(String(displayed).padStart(3, '0'), 999, 93, 48, '#f3f1e5', 750);
  label('KM/H', 1101, 104, 10, '#b9c6b2', 800, 'left', 1.2);

  const cx = 1194;
  const cy = 85;
  const radius = 31;
  ctx.save();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(218, 228, 203, 0.16)';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, Math.PI, TAU);
  ctx.stroke();
  ctx.strokeStyle = '#f4b96b';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, Math.PI, Math.PI + Math.PI * clamp(race.speed / 340, 0, 1));
  ctx.stroke();
  const angle = Math.PI + Math.PI * clamp(race.speed / 340, 0, 1);
  ctx.strokeStyle = '#f8e9bd';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(angle) * 24, cy + Math.sin(angle) * 24);
  ctx.stroke();
  ctx.fillStyle = '#f8e9bd';
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, TAU);
  ctx.fill();
  label('BOOST', 1158, 119, 8, '#91a89c', 800, 'left', 1);
  roundedRect(1191, 114, 48, 7, 3, 'rgba(224, 231, 211, 0.18)');
  roundedRect(1191, 114, 48 * race.boost / 100, 7, 3, '#e9aa5e');
  ctx.restore();
}

function drawHUD() {
  roundedRect(24, 20, 304, 82, 15, 'rgba(8, 19, 24, 0.88)', 'rgba(211, 215, 192, 0.25)', 1);
  ctx.fillStyle = '#eab568';
  ctx.beginPath();
  ctx.moveTo(43, 43);
  ctx.lineTo(54, 32);
  ctx.lineTo(65, 43);
  ctx.lineTo(54, 54);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#17292d';
  ctx.beginPath();
  ctx.arc(54, 43, 3, 0, TAU);
  ctx.fill();
  label('TIDEGLASS SPRINT', 76, 42, 14, '#f0eedf', 850, 'left', 1.15);
  label('COASTAL GP  /  NIGHT RUN', 76, 68, 9, '#92aaa0', 700, 'left', 1.25);
  ctx.fillStyle = '#9ec8a0';
  ctx.beginPath();
  ctx.arc(279, 61, 3, 0, TAU);
  ctx.fill();
  label('LIVE', 310, 61, 8, '#aac5a5', 800, 'right', 0.7);

  roundedRect(350, 20, 610, 82, 15, 'rgba(8, 19, 24, 0.88)', 'rgba(211, 215, 192, 0.25)', 1);
  label('LAP', 374, 42, 9, '#91a89c', 800, 'left', 1.6);
  label(String(race.lap).padStart(2, '0') + ' / 0' + TOTAL_LAPS, 374, 75, 24, '#f0eedf', 760);
  ctx.strokeStyle = 'rgba(225, 228, 208, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(489, 35);
  ctx.lineTo(489, 87);
  ctx.moveTo(662, 35);
  ctx.lineTo(662, 87);
  ctx.stroke();

  label('POSITION', 516, 42, 9, '#91a89c', 800, 'left', 1.5);
  label('P' + race.place + ' / 4', 516, 75, 23, race.place === 1 ? '#eab568' : '#f0eedf', 760);
  label('RACE TIME', 686, 42, 9, '#91a89c', 800, 'left', 1.5);
  label(formatClock(race.elapsed), 686, 75, 22, '#f0eedf', 740);
  roundedRect(900, 42, 38, 38, 10, 'rgba(234, 181, 104, 0.14)', 'rgba(234, 181, 104, 0.35)', 1);
  if (race.screen === 'paused') {
    ctx.fillStyle = '#eab568';
    ctx.beginPath();
    ctx.moveTo(913, 51);
    ctx.lineTo(929, 61);
    ctx.lineTo(913, 71);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = '#eab568';
    ctx.fillRect(912, 52, 5, 18);
    ctx.fillRect(922, 52, 5, 18);
  }
  label(race.bestLap ? 'BEST ' + formatClock(race.bestLap, false) : 'BEST --:--', 861, 91, 8, '#9ab0a2', 800, 'right', 0.6);

  drawSpeedPanel();

  roundedRect(24, 650, 1232, 48, 14, 'rgba(8, 19, 24, 0.91)', 'rgba(211, 215, 192, 0.24)', 1);
  label('STEER  A / D  OR  ← / →', 45, 674, 10, '#e5e4d4', 750, 'left', 0.45);
  label('THROTTLE  W / ↑', 287, 674, 10, '#a9c2ad', 750, 'left', 0.45);
  label('BRAKE  S / ↓', 487, 674, 10, '#a9c2ad', 750, 'left', 0.45);
  label('BOOST  SPACE', 655, 674, 10, '#e5c285', 800, 'left', 0.45);
  label('PAUSE  P', 817, 674, 10, '#a9c2ad', 750, 'left', 0.45);
  label('MOUSE: HOLD + DRAG', 932, 674, 10, '#a9c2ad', 750, 'left', 0.45);
  roundedRect(1190, 659, 48, 30, 9, soundEnabled ? 'rgba(123, 192, 163, 0.16)' : 'rgba(214, 131, 105, 0.16)');
  label(soundEnabled ? 'SND ON' : 'SND OFF', 1214, 674, 8, soundEnabled ? '#a6d8b7' : '#e8a28c', 850, 'center', 0.45);
}

function drawOverlay() {
  if (race.screen === 'running') {
    if (bannerText && elapsedClock < bannerUntil) {
      roundedRect(489, 125, 302, 40, 18, 'rgba(7, 20, 24, 0.82)', 'rgba(238, 198, 127, 0.42)', 1);
      label(bannerText, 640, 145, 12, '#f2d39c', 850, 'center', 1.3);
    }
    return;
  }

  ctx.fillStyle = 'rgba(3, 12, 16, 0.39)';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  roundedRect(383, 238, 514, 296, 24, 'rgba(9, 22, 27, 0.95)', 'rgba(238, 203, 148, 0.42)', 1.2);
  ctx.fillStyle = '#e9b56b';
  ctx.fillRect(421, 272, 42, 3);

  if (race.screen === 'title') {
    label('TIDEGLASS SPRINT', 421, 309, 11, '#9eb6a5', 850, 'left', 2);
    label('COASTAL GP', 421, 357, 39, '#f4f0df', 850, 'left', 0.8);
    label('Three laps. One ribbon of tarmac between', 421, 395, 14, '#c0cbbc', 500);
    label('the sea wall and the lantern garden.', 421, 416, 14, '#c0cbbc', 500);
    roundedRect(421, 442, 438, 54, 14, '#e8b168', '#f4d9a7', 1);
    label('LIGHTS OUT  ·  START RACE', 640, 469, 13, '#18252a', 900, 'center', 1.25);
    label('ENTER / SPACE OR CLICK TO GRID UP', 640, 515, 9, '#92a79c', 800, 'center', 1.15);
  } else if (race.screen === 'paused') {
    label('PIT LANE', 421, 309, 11, '#9eb6a5', 850, 'left', 2);
    label('RACE PAUSED', 421, 365, 35, '#f4f0df', 850, 'left', 0.6);
    label('Take a breath. Your place and lap timer are held.', 421, 408, 14, '#c0cbbc', 500);
    roundedRect(421, 444, 438, 52, 14, '#e8b168', '#f4d9a7', 1);
    label('PRESS P / ENTER TO RESUME', 640, 470, 12, '#18252a', 900, 'center', 1);
    label('R RESTARTS THE RACE', 640, 515, 9, '#92a79c', 800, 'center', 1.15);
  } else {
    const place = race.finishPlace || race.place;
    label('CHEQUERED FLAG', 421, 309, 11, '#9eb6a5', 850, 'left', 2);
    label('RACE COMPLETE', 421, 358, 35, '#f4f0df', 850, 'left', 0.6);
    label('P' + place + '   ·   ' + formatClock(race.elapsed), 421, 405, 22, place === 1 ? '#e8b168' : '#f0eedf', 800);
    label('BEST LAP  ' + (race.bestLap ? formatClock(race.bestLap) : '--:--.--'), 421, 433, 12, '#aebfae', 700, 'left', 0.6);
    roundedRect(421, 454, 438, 50, 14, '#e8b168', '#f4d9a7', 1);
    label('RUN IT BACK  ·  ENTER / CLICK', 640, 479, 12, '#18252a', 900, 'center', 1);
    label('R RESTARTS   ·   M TOGGLE SOUND', 640, 518, 9, '#92a79c', 800, 'center', 1);
  }
}

function drawScene() {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  drawScenery();
  drawRoad();
  drawFinishLine();
  drawRacers();
  drawHUD();
  drawOverlay();
}

function createAudio() {
  if (audio) return audio;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  const context = new AudioContextClass();
  const master = context.createGain();
  master.gain.value = soundEnabled ? 0.22 : 0;
  master.connect(context.destination);
  const engine = context.createOscillator();
  const filter = context.createBiquadFilter();
  const engineGain = context.createGain();
  engine.type = 'sawtooth';
  engine.frequency.value = 48;
  filter.type = 'lowpass';
  filter.frequency.value = 380;
  engineGain.gain.value = 0.09;
  engine.connect(filter);
  filter.connect(engineGain);
  engineGain.connect(master);
  engine.start();
  audio = { context, master, engine, filter, engineGain };
  return audio;
}

function tone(frequency, duration, type, peak) {
  const sound = createAudio();
  if (!sound || !soundEnabled) return;
  const osc = sound.context.createOscillator();
  const gain = sound.context.createGain();
  const start = sound.context.currentTime;
  osc.type = type || 'triangle';
  osc.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak || 0.14, start + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(sound.master);
  osc.start(start);
  osc.stop(start + duration + 0.03);
}

function updateAudio() {
  if (!audio) return;
  const now = audio.context.currentTime;
  const active = race.screen === 'running' && soundEnabled;
  audio.master.gain.setTargetAtTime(soundEnabled ? 0.22 : 0, now, 0.06);
  audio.engine.frequency.setTargetAtTime(40 + race.speed * 1.12, now, 0.07);
  audio.filter.frequency.setTargetAtTime(230 + race.speed * 2.0, now, 0.09);
  audio.engineGain.gain.setTargetAtTime(active ? 0.085 : 0.008, now, 0.12);
}

function startRace() {
  race.screen = 'running';
  race.distance = 0;
  race.lane = 0;
  race.speed = 0;
  race.elapsed = 0;
  race.lapStart = 0;
  race.lap = 1;
  race.completed = 0;
  race.bestLap = null;
  race.lastLap = null;
  race.boost = 100;
  race.place = 1;
  race.finishPlace = null;
  rivals[0].progress = -86;
  rivals[1].progress = -158;
  rivals[2].progress = -236;
  createAudio();
  if (audio) audio.context.resume();
  tone(660, 0.15, 'triangle', 0.12);
  setAnnouncement('Race started. Hold W or Up to accelerate, A and D or the arrow keys to steer.');
}

function pauseRace() {
  if (race.screen === 'running') {
    race.screen = 'paused';
    setAnnouncement('Race paused. Press P or Enter to resume.');
  } else if (race.screen === 'paused') {
    race.screen = 'running';
    setAnnouncement('Race resumed.');
  }
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  if (soundEnabled) {
    createAudio();
    if (audio) audio.context.resume();
    tone(510, 0.11, 'sine', 0.09);
  }
  updateAudio();
  setAnnouncement(soundEnabled ? 'Sound on.' : 'Sound off.');
}

function inputHas(...names) {
  return names.some((name) => keys.has(name));
}

function mouseSteer(dt) {
  if (!pointer.down) return false;
  const p = pointAt(race.distance);
  const dx = pointer.x - p.x;
  const dy = pointer.y - p.y;
  const proximity = Math.hypot(dx, dy);
  if (proximity < 230) {
    const wanted = clamp(dx * p.nx + dy * p.ny, -MAX_LANE + 5, MAX_LANE - 5);
    race.lane = lerp(race.lane, wanted, Math.min(1, dt * 7));
  }
  return true;
}

function updateRace(dt) {
  const throttle = inputHas('w', 'arrowup') || pointer.down;
  const brake = inputHas('s', 'arrowdown');
  const left = inputHas('a', 'arrowleft');
  const right = inputHas('d', 'arrowright');
  const boosting = inputHas(' ', 'shift') && throttle && race.boost > 0;

  race.elapsed += dt;
  if (throttle) race.speed += 158 * dt;
  else race.speed -= 24 * dt;
  if (brake) race.speed -= 210 * dt;
  if (boosting) {
    race.speed += 96 * dt;
    race.boost = Math.max(0, race.boost - 33 * dt);
  } else {
    race.boost = Math.min(100, race.boost + 10 * dt);
  }

  const steer = (left ? 1 : 0) - (right ? 1 : 0);
  if (steer) race.lane += steer * 128 * dt;
  else if (!pointer.down) race.lane = lerp(race.lane, 0, Math.min(1, dt * 1.3));
  mouseSteer(dt);
  race.lane = clamp(race.lane, -MAX_LANE, MAX_LANE);

  const offTrack = Math.abs(race.lane) > 48;
  const cap = offTrack ? 100 : boosting ? 350 : 282;
  race.speed = clamp(race.speed, 0, cap);
  if (offTrack && race.speed > 70) {
    race.speed = Math.max(70, race.speed - 95 * dt);
    if (elapsedClock > bannerUntil) {
      bannerText = 'GRAVEL  ·  FIND THE TARMAC';
      bannerUntil = elapsedClock + 1.6;
    }
  }

  rivals.forEach((rival) => {
    rival.progress += rival.pace * dt;
    rival.lane = Math.sin(race.elapsed * 0.45 + rival.phase) * 22;
  });

  const before = Math.floor(race.distance / course.length);
  race.distance += race.speed * dt;
  const after = Math.floor(race.distance / course.length);
  race.completed = after;
  race.lap = Math.min(TOTAL_LAPS, after + 1);

  if (after > before) {
    race.lastLap = race.elapsed - race.lapStart;
    race.bestLap = race.bestLap === null ? race.lastLap : Math.min(race.bestLap, race.lastLap);
    race.lapStart = race.elapsed;
    tone(880, 0.22, 'triangle', 0.12);
    bannerText = 'LAP ' + String(Math.min(TOTAL_LAPS, after + 1)).padStart(2, '0') + '  ·  ' + formatClock(race.lastLap);
    bannerUntil = elapsedClock + 2.8;
    setAnnouncement('Lap ' + Math.min(TOTAL_LAPS, after + 1) + ' of ' + TOTAL_LAPS + '. Lap time ' + formatClock(race.lastLap) + '.');
    if (after >= TOTAL_LAPS) {
      race.screen = 'finished';
      const playerScore = race.distance;
      race.finishPlace = 1 + rivals.filter((rival) => rival.progress > playerScore).length;
      tone(740, 0.18, 'triangle', 0.12);
      setTimeout(() => tone(990, 0.34, 'triangle', 0.13), 145);
      setAnnouncement('Race complete. Position ' + race.finishPlace + ' of 4. Time ' + formatClock(race.elapsed) + '.');
    }
  }

  const playerScore = race.distance;
  race.place = 1 + rivals.filter((rival) => rival.progress > playerScore).length;
  updateAudio();
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: clamp((event.clientX - rect.left) * WIDTH / rect.width, 0, WIDTH),
    y: clamp((event.clientY - rect.top) * HEIGHT / rect.height, 0, HEIGHT),
  };
}

canvas.addEventListener('pointermove', (event) => {
  const p = canvasPoint(event);
  pointer.x = p.x;
  pointer.y = p.y;
  pointer.active = true;
});

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  const p = canvasPoint(event);
  pointer.x = p.x;
  pointer.y = p.y;
  pointer.down = true;
  pointer.id = event.pointerId;
  canvas.setPointerCapture(event.pointerId);

  if (p.x > 1180 && p.y > 645) {
    toggleSound();
    pointer.down = false;
  } else if (p.x > 895 && p.x < 948 && p.y > 34 && p.y < 90) {
    if (race.screen === 'running' || race.screen === 'paused') pauseRace();
    pointer.down = false;
  } else if (race.screen === 'title' && p.x > 400 && p.x < 880 && p.y > 428 && p.y < 505) {
    startRace();
  } else if (race.screen === 'finished' && p.x > 400 && p.x < 880 && p.y > 445 && p.y < 510) {
    startRace();
  }
});

function releasePointer(event) {
  if (pointer.id === null || pointer.id === event.pointerId) {
    pointer.down = false;
    pointer.id = null;
  }
}

canvas.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointercancel', releasePointer);
canvas.addEventListener('lostpointercapture', releasePointer);
canvas.addEventListener('contextmenu', (event) => event.preventDefault());

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  keys.add(key);
  if ((key === 'enter' || key === ' ') && race.screen === 'title') startRace();
  else if ((key === 'enter' || key === ' ') && race.screen === 'finished') startRace();
  else if (key === 'p' || key === 'escape' || (key === 'enter' && race.screen === 'paused')) pauseRace();
  else if (key === 'r') startRace();
  else if (key === 'm') toggleSound();
});

window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
window.addEventListener('resize', resizeCanvas);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && race.screen === 'running') pauseRace();
});

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  elapsedClock += dt;
  if (race.screen === 'running') updateRace(dt);
  drawScene();
  requestAnimationFrame(frame);
}

resizeCanvas();
setAnnouncement('Tideglass Sprint. Press Enter or click Lights Out to start. W or Up accelerates, A and D or the arrow keys steer.');
requestAnimationFrame(frame);
