const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { willReadFrequently: true });
const overlayCanvas = document.getElementById('overlayCanvas');
const overlayCtx = overlayCanvas.getContext('2d');

const toast = document.getElementById('toast');
const homeScreen = document.getElementById('homeScreen');

// ホーム画面：共通パレット関連
const tabBgColor = document.getElementById('tabBgColor');
const tabInkColor = document.getElementById('tabInkColor');
const currentBgDot = document.getElementById('currentBgDot');
const btnSharedWhite = document.getElementById('btnSharedWhite');
const btnSharedBlack = document.getElementById('btnSharedBlack');
const paletteHint = document.getElementById('paletteHint');
const btnHomeClearHex = document.getElementById('btnHomeClearHex');
const sharedHexGrid = document.getElementById('sharedHexGrid');
const homeHexPreview = document.getElementById('homeHexPreview');
const voiceSubBox = document.getElementById('voiceSubBox');

const bottomUi = document.getElementById('bottomUi');
const controlsMenu = document.getElementById('controlsMenu');
const btnToggleMenu = document.getElementById('btnToggleMenu');
const btnQuickDrop = document.getElementById('btnQuickDrop');
const menuBtnLabel = document.getElementById('menuBtnLabel');

const hexPanel = document.getElementById('hexPanel');
const hexGrid = document.getElementById('hexGrid');
const hexPreview = document.getElementById('hexPreview');
const btnApplyHex = document.getElementById('btnApplyHex');

// 声モード関連UI
const voiceHud = document.getElementById('voiceHud');
const voiceDot = document.getElementById('voiceDot');
const voiceMeterFill = document.getElementById('voiceMeterFill');
const voiceThresholdMark = document.getElementById('voiceThresholdMark');
const voiceStatusText = document.getElementById('voiceStatusText');
const voiceMenuControls = document.getElementById('voiceMenuControls');
const btnVoiceStyleToggle = document.getElementById('btnVoiceStyleToggle');
const btnVoicePause = document.getElementById('btnVoicePause');
const sensSlider = document.getElementById('sensSlider');

// 設定パラメータ
let brushMode = '65';          // '36' | '65' | '105' | 'random'
let colorTheme = 'custom';
let paletteTarget = 'bg';      // 'bg'（① キャンパスの色） | 'ink'（② 自分色インク）
let inputMode = 'touch';       // 'touch' | 'voice'
let voiceStyle = 'ring';       // 'ring'（ランダム波紋） | 'line'（声の5本ライン）
let canvasBgColor = '#FFFFFF';
let menuOpen = false;
let isPlaying = false;

// ３タップ判定用
let menuTapCount = 0;
let menuTapTimer = null;

// Web Audio API（声モード）関連
let audioCtx = null;
let analyser = null;
let micStream = null;
let voiceRafId = null;
let timeData = null;
let freqData = null;
let voicePaused = false;
let voiceThreshold = 8;
let wasVoiceActive = false;

// 声紋リング（波紋）用の状態（しきい値〜100で大きさに明確な幅を持たせる）
let activeRings = [];
let lastRingSpawnTime = 0;
let lastRingColor = null;

// 声の5本ライン（波線）用の状態
const LINE_COUNT = 5;
const TRAIL_MAX_LEN = 22;
let lineState = {
  x: 0,
  phase: 0,
  prevPoints: null,
  trails: Array.from({ length: LINE_COUNT }, () => [])
};

const PALETTES = {
  primary: ['#E60012', '#0068B7', '#FFD900', '#009944', '#FF7F00', '#7E2FA0'],
  sakura:  ['#FFFFFF', '#FFF0F5', '#FFD6E7', '#FFB7C5', '#FF8FAB', '#F4ACB7', '#E6E6FA', '#D8F3DC'],
  vivid:   ['#FF3E6C', '#FF9F1C', '#FFEA00', '#06D6A0', '#118AB2', '#7B2CBF', '#00F5D4', '#FFFFFF'],
  pastel:  ['#FFB5A7', '#FCD5CE', '#F8EDEB', '#B8F2E6', '#AED9E0', '#E2C2FF', '#FFF1A8', '#FFC8DD'],
  ocean:   ['#03045E', '#0077B6', '#00B4D8', '#48CAE4', '#90E0EF', '#CAF0F8', '#023E8A', '#64DFDF'],
  sunset:  ['#540D6E', '#EE4266', '#FF6B35', '#FFD23F', '#F7C59F', '#B5179E', '#FF9F1C', '#FFF3B0']
};

let customSelectedColors = [];
let addSelectedColors = [];

let width = 0;
let height = 0;
let imgData = null;
let pixels = null;
let tempPixels = null;
const activePointers = new Map();

function showToast(msg, isError = false) {
  toast.textContent = msg;
  toast.classList.toggle('error', isError);
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), isError ? 3200 : 1800);
}

function getCurrentBrushRadius() {
  if (brushMode === 'random') {
    return 26 + Math.random() * 89;
  }
  return Number(brushMode);
}

function clearOverlay() {
  if (!overlayCtx) return;
  overlayCtx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
}

/**
 * 声の5本ラインが「今どこを動いているか」をオーバーレイに描画
 */
function drawLineIndicator(currentPoints, isLoud, intensity) {
  clearOverlay();
  if (!currentPoints || currentPoints.length === 0) return;

  const scaleX = overlayCanvas.width / width;
  const scaleY = overlayCanvas.height / height;
  const curScreenX = currentPoints[0].x * scaleX;

  overlayCtx.save();

  // 1. 現在位置を示す縦のスキャンガイドライン
  overlayCtx.strokeStyle = isLoud ? 'rgba(255, 255, 255, 0.55)' : 'rgba(255, 255, 255, 0.28)';
  overlayCtx.lineWidth = isLoud ? 2.5 : 1.5;
  overlayCtx.setLineDash([6, 6]);
  overlayCtx.beginPath();
  overlayCtx.moveTo(curScreenX, 0);
  overlayCtx.lineTo(curScreenX, overlayCanvas.height);
  overlayCtx.stroke();

  overlayCtx.strokeStyle = isLoud ? 'rgba(0, 0, 0, 0.35)' : 'rgba(0, 0, 0, 0.18)';
  overlayCtx.lineDashOffset = 6;
  overlayCtx.beginPath();
  overlayCtx.moveTo(curScreenX, 0);
  overlayCtx.lineTo(curScreenX, overlayCanvas.height);
  overlayCtx.stroke();
  overlayCtx.setLineDash([]);

  // 2. 各ラインの直近の軌跡＋先端の光るマーカー
  for (let i = 0; i < currentPoints.length; i++) {
    const trail = lineState.trails[i];
    if (trail && trail.length > 1) {
      overlayCtx.beginPath();
      for (let t = 0; t < trail.length; t++) {
        const tx = trail[t].x * scaleX;
        const ty = trail[t].y * scaleY;
        if (t === 0) overlayCtx.moveTo(tx, ty);
        else overlayCtx.lineTo(tx, ty);
      }
      overlayCtx.strokeStyle = isLoud ? 'rgba(0, 0, 0, 0.45)' : 'rgba(0, 0, 0, 0.25)';
      overlayCtx.lineWidth = isLoud ? 6 : 3.5;
      overlayCtx.lineCap = 'round';
      overlayCtx.lineJoin = 'round';
      overlayCtx.stroke();

      overlayCtx.strokeStyle = isLoud ? 'rgba(255, 255, 255, 0.92)' : 'rgba(255, 255, 255, 0.65)';
      overlayCtx.lineWidth = isLoud ? 3 : 1.8;
      overlayCtx.stroke();
    }

    const px = currentPoints[i].x * scaleX;
    const py = currentPoints[i].y * scaleY;
    const dotR = isLoud ? (9 + intensity * 7) : 6.5;

    if (isLoud) {
      overlayCtx.beginPath();
      overlayCtx.arc(px, py, dotR + 6 + intensity * 6, 0, Math.PI * 2);
      overlayCtx.fillStyle = 'rgba(79, 140, 255, 0.30)';
      overlayCtx.fill();
    }

    overlayCtx.beginPath();
    overlayCtx.arc(px, py, dotR, 0, Math.PI * 2);
    overlayCtx.fillStyle = isLoud ? '#FFFFFF' : 'rgba(255, 255, 255, 0.9)';
    overlayCtx.fill();
    overlayCtx.lineWidth = 2.5;
    overlayCtx.strokeStyle = '#111827';
    overlayCtx.stroke();

    overlayCtx.beginPath();
    overlayCtx.arc(px, py, dotR * 0.45, 0, Math.PI * 2);
    overlayCtx.fillStyle = isLoud ? '#FF3E6C' : '#4F8CFF';
    overlayCtx.fill();
  }

  overlayCtx.restore();
}

function createHexPalette(containerEl, onToggleColor) {
  containerEl.innerHTML = '';
  const R = 5;

  for (let q = -R; q <= R; q++) {
    const rowDiv = document.createElement('div');
    rowDiv.className = 'hex-row';
    const rowCount = (2 * R + 1) - Math.abs(q);
    const startX = -((rowCount - 1) / 2);

    for (let i = 0; i < rowCount; i++) {
      const x = startX + i;
      const y = q;
      const dist = Math.hypot(x * 0.96, y * 1.04) / R;
      const angle = Math.atan2(y, x) * (180 / Math.PI);
      const hue = (angle + 360 + 35) % 360;

      let hex;
      if (dist < 0.08) {
        hex = '#FFFFFF';
      } else {
        const sat = Math.min(100, 35 + dist * 65);
        const light = Math.max(18, 96 - dist * 58);
        hex = hslToHex(hue, sat, light);
      }

      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'hex-cell';
      cell.style.backgroundColor = hex;
      cell.dataset.hex = hex;

      cell.addEventListener('click', () => onToggleColor(hex));
      rowDiv.appendChild(cell);
    }
    containerEl.appendChild(rowDiv);
  }
}

// ホーム画面の共通パレット：対象（① キャンバス色 / ② 自分色インク）を切り替え
function setPaletteTarget(target) {
  paletteTarget = target;
  tabBgColor.classList.toggle('active', target === 'bg');
  tabInkColor.classList.toggle('active', target === 'ink');

  if (target === 'ink') {
    if (colorTheme !== 'custom') {
      colorTheme = 'custom';
      document.querySelectorAll('#homeThemeGrid .theme-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.theme === 'custom');
      });
      splatterCanvas();
    }
    paletteHint.textContent = 'タップでインクが落ちるよ';
    btnHomeClearHex.style.display = 'inline-block';
    homeHexPreview.style.display = 'flex';
  } else {
    paletteHint.textContent = '背景のじの色をタップ';
    btnHomeClearHex.style.display = 'none';
    homeHexPreview.style.display = 'none';
  }

  syncSharedPaletteUI();
}

function syncSharedPaletteUI() {
  if (paletteTarget === 'bg') {
    btnSharedWhite.classList.toggle('active', canvasBgColor === '#FFFFFF');
    btnSharedBlack.classList.toggle('active', canvasBgColor === '#000000');
    sharedHexGrid.querySelectorAll('.hex-cell').forEach(cell => {
      cell.classList.toggle('selected', cell.dataset.hex === canvasBgColor);
    });
  } else {
    btnSharedWhite.classList.toggle('active', customSelectedColors.includes('#FFFFFF'));
    btnSharedBlack.classList.toggle('active', customSelectedColors.includes('#000000'));
    syncPaletteUI(sharedHexGrid, homeHexPreview, customSelectedColors);
  }
}

function setCanvasBgColor(hex, shouldRedraw = true) {
  canvasBgColor = hex.toUpperCase();
  currentBgDot.style.backgroundColor = canvasBgColor;

  document.body.style.backgroundColor = canvasBgColor;
  canvas.style.backgroundColor = canvasBgColor;
  syncSharedPaletteUI();

  if (shouldRedraw) {
    splatterCanvas();
  }
}

function handleSharedColorClick(hex) {
  const upperHex = hex.toUpperCase();
  if (paletteTarget === 'bg') {
    setCanvasBgColor(upperHex, true);
  } else {
    toggleHomeCustomInk(upperHex);
  }
}

function buildAllPalettes() {
  createHexPalette(sharedHexGrid, (hex) => {
    handleSharedColorClick(hex);
  });
  setCanvasBgColor('#FFFFFF', false);
  setPaletteTarget('bg');

  createHexPalette(hexGrid, (hex) => {
    const idx = addSelectedColors.indexOf(hex);
    if (idx >= 0) {
      addSelectedColors.splice(idx, 1);
    } else {
      addSelectedColors.push(hex);
    }
    syncPaletteUI(hexGrid, hexPreview, addSelectedColors);
  });

  syncPaletteUI(hexGrid, hexPreview, addSelectedColors);
}

function toggleHomeCustomInk(hex) {
  const idx = customSelectedColors.indexOf(hex);
  if (idx >= 0) {
    customSelectedColors.splice(idx, 1);
    splatterCanvas();
  } else {
    customSelectedColors.push(hex);
    dropSingleColorCluster(hex, 8);
  }
  syncSharedPaletteUI();
}

function syncPaletteUI(gridEl, previewEl, colorList) {
  gridEl.querySelectorAll('.hex-cell').forEach(cell => {
    cell.classList.toggle('selected', colorList.includes(cell.dataset.hex));
  });
  previewEl.innerHTML = '';
  if (colorList.length === 0) {
    previewEl.textContent = '色がまだ選ばれていません';
    return;
  }
  colorList.forEach(hex => {
    const dot = document.createElement('span');
    dot.className = 'preview-dot';
    dot.style.backgroundColor = hex;
    dot.title = hex;
    previewEl.appendChild(dot);
  });
}

function hslToHex(h, s, l) {
  l /= 100;
  const a = (s * Math.min(l, 1 - l)) / 100;
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
}

function getActivePalette() {
  if (colorTheme === 'custom') return customSelectedColors;
  return PALETTES[colorTheme] || [];
}

function getUsablePalette() {
  const p = getActivePalette();
  return p.length > 0 ? p : PALETTES.primary;
}

function resize() {
  const maxDim = 820;
  const scale = Math.min(1, maxDim / Math.max(window.innerWidth, window.innerHeight));
  width = Math.max(1, Math.floor(window.innerWidth * scale));
  height = Math.max(1, Math.floor(window.innerHeight * scale));

  canvas.width = width;
  canvas.height = height;
  canvas.style.width = window.innerWidth + 'px';
  canvas.style.height = window.innerHeight + 'px';

  overlayCanvas.width = window.innerWidth;
  overlayCanvas.height = window.innerHeight;
  clearOverlay();

  resetLineState();
  splatterCanvas();
}

function resetLineState() {
  lineState.x = 0;
  lineState.phase = 0;
  lineState.prevPoints = null;
  lineState.trails = Array.from({ length: LINE_COUNT }, () => []);
}

function splatterCanvas() {
  if (width <= 0 || height <= 0) return;
  const palette = getActivePalette();

  document.body.style.backgroundColor = canvasBgColor;
  canvas.style.backgroundColor = canvasBgColor;

  ctx.fillStyle = canvasBgColor;
  ctx.fillRect(0, 0, width, height);

  if (palette.length > 0) {
    if (colorTheme === 'custom') {
      const dropCount = 42;
      for (let i = 0; i < dropCount; i++) {
        const cx = Math.random() * width;
        const cy = Math.random() * height;
        const r = Math.min(width, height) * (0.04 + Math.random() * 0.11);
        const color = palette[Math.floor(Math.random() * palette.length)];
        drawInkDrop(cx, cy, r, color, 0.94);
      }
    } else {
      const baseCount = 36;
      for (let i = 0; i < baseCount; i++) {
        const cx = Math.random() * width;
        const cy = Math.random() * height;
        const r = Math.min(width, height) * (0.09 + Math.random() * 0.16);
        const color = palette[Math.floor(Math.random() * palette.length)];
        drawInkDrop(cx, cy, r, color, 0.92);
      }

      const dropCount = 60;
      for (let i = 0; i < dropCount; i++) {
        const cx = Math.random() * width;
        const cy = Math.random() * height;
        const r = Math.min(width, height) * (0.025 + Math.random() * 0.075);
        const color = palette[Math.floor(Math.random() * palette.length)];
        drawInkDrop(cx, cy, r, color, 0.96);
      }
    }
  }

  syncImageBuffer();
}

function dropSingleColorCluster(hex, count = 8) {
  if (width <= 0 || height <= 0) return;
  for (let i = 0; i < count; i++) {
    const cx = Math.random() * width;
    const cy = Math.random() * height;
    const r = Math.min(width, height) * (0.04 + Math.random() * 0.09);
    drawInkDrop(cx, cy, r, hex, 0.95);
  }
  syncImageBuffer();
}

function drawInkDrop(cx, cy, r, color, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();

  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    const wobble = 0.88 + Math.random() * 0.24;
    const px = cx + Math.cos(angle) * r * wobble;
    const py = cy + Math.sin(angle) * r * wobble;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function addMoreDrops(palette, count = 16) {
  if (width <= 0 || height <= 0 || !palette || palette.length === 0) return;
  for (let i = 0; i < count; i++) {
    const cx = Math.random() * width;
    const cy = Math.random() * height;
    const r = Math.min(width, height) * (0.03 + Math.random() * 0.065);
    const color = palette[Math.floor(Math.random() * palette.length)];
    drawInkDrop(cx, cy, r, color, 0.96);
  }
  syncImageBuffer();
}

function syncImageBuffer() {
  if (width <= 0 || height <= 0) return;
  imgData = ctx.getImageData(0, 0, width, height);
  pixels = imgData.data;
  tempPixels = new Uint8ClampedArray(pixels);
}

/**
 * マーブリング引き伸ばし関数（スライドタッチ・声の5本ライン共通）
 */
function smearInk(x0, y0, x1, y1, radius, strength = 0.88) {
  if (!pixels) return;

  const dx = x1 - x0;
  const dy = y1 - y0;
  if (Math.hypot(dx, dy) < 0.2) return;

  const scale = width / window.innerWidth;
  const r = radius * scale;
  const rSq = r * r;

  const minX = Math.max(0, Math.floor(Math.min(x0, x1) - r));
  const maxX = Math.min(width - 1, Math.ceil(Math.max(x0, x1) + r));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1) - r));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(y0, y1) + r));

  for (let y = minY; y <= maxY; y++) {
    const rowOffset = y * width * 4;
    for (let x = minX; x <= maxX; x++) {
      const idx = rowOffset + x * 4;
      tempPixels[idx]     = pixels[idx];
      tempPixels[idx + 1] = pixels[idx + 1];
      tempPixels[idx + 2] = pixels[idx + 2];
      tempPixels[idx + 3] = 255;
    }
  }

  for (let y = minY; y <= maxY; y++) {
    const oy = y - y1;
    for (let x = minX; x <= maxX; x++) {
      const ox = x - x1;
      const distSq = ox * ox + oy * oy;

      if (distSq < rSq) {
        const dist = Math.sqrt(distSq);
        const falloff = Math.pow(1 - dist / r, 1.4);
        const pull = falloff * strength;

        let sx = x - dx * pull;
        let sy = y - dy * pull;

        if (sx < 0) sx = 0;
        if (sx > width - 1) sx = width - 1;
        if (sy < 0) sy = 0;
        if (sy > height - 1) sy = height - 1;

        const xL = Math.floor(sx);
        const yT = Math.floor(sy);
        const xR = Math.min(width - 1, xL + 1);
        const yB = Math.min(height - 1, yT + 1);
        const fx = sx - xL;
        const fy = sy - yT;

        const iTL = (yT * width + xL) * 4;
        const iTR = (yT * width + xR) * 4;
        const iBL = (yB * width + xL) * 4;
        const iBR = (yB * width + xR) * 4;

        const wTL = (1 - fx) * (1 - fy);
        const wTR = fx * (1 - fy);
        const wBL = (1 - fx) * fy;
        const wBR = fx * fy;

        const outIdx = (y * width + x) * 4;
        const src = tempPixels;

        const mix = 0.92;
        const nr = src[iTL] * wTL + src[iTR] * wTR + src[iBL] * wBL + src[iBR] * wBR;
        const ng = src[iTL + 1] * wTL + src[iTR + 1] * wTR + src[iBL + 1] * wBL + src[iBR + 1] * wBR;
        const nb = src[iTL + 2] * wTL + src[iTR + 2] * wTR + src[iBL + 2] * wBL + src[iBR + 2] * wBR;

        pixels[outIdx]     = pixels[outIdx] * (1 - mix) + nr * mix;
        pixels[outIdx + 1] = pixels[outIdx + 1] * (1 - mix) + ng * mix;
        pixels[outIdx + 2] = pixels[outIdx + 2] * (1 - mix) + nb * mix;
        pixels[outIdx + 3] = 255;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0, minX, minY, maxX - minX + 1, maxY - minY + 1);
}

/**
 * インクを落としたときと同じような、有機的でランダムなゆらぎの輪郭テーブルを生成
 */
function createOrganicProfile(pointsCount = 16, variance = 0.24) {
  const raw = [];
  for (let i = 0; i < pointsCount; i++) {
    raw.push(1.0 + (Math.random() * 2 - 1) * variance);
  }
  let cur = raw;
  for (let pass = 0; pass < 2; pass++) {
    const next = [];
    for (let i = 0; i < pointsCount; i++) {
      const prev = cur[(i - 1 + pointsCount) % pointsCount];
      const mid  = cur[i];
      const nxt  = cur[(i + 1) % pointsCount];
      next.push(prev * 0.25 + mid * 0.5 + nxt * 0.25);
    }
    cur = next;
  }
  return cur;
}

function sampleOrganicProfile(profile, angle, rotationOffset) {
  const n = profile.length;
  let a = (angle + rotationOffset) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  const f = (a / (Math.PI * 2)) * n;
  const i0 = Math.floor(f) % n;
  const i1 = (i0 + 1) % n;
  const t = f - Math.floor(f);
  const mu = (1 - Math.cos(t * Math.PI)) * 0.5;
  return profile[i0] * (1 - mu) + profile[i1] * mu;
}

/**
 * 声紋リング（有機的なランダム形状の波紋）の1ステップをキャンバスへ適用
 */
function applyVoiceRingBand(cx, cy, ringR, bandHalfWidth, pushStrength, profile, rotationOffset) {
  if (!pixels) return;

  const maxShape = 1.28;
  const outerBound = ringR * maxShape + bandHalfWidth;
  const minX = Math.max(0, Math.floor(cx - outerBound));
  const maxX = Math.min(width - 1, Math.ceil(cx + outerBound));
  const minY = Math.max(0, Math.floor(cy - outerBound));
  const maxY = Math.min(height - 1, Math.ceil(cy + outerBound));

  if (minX >= maxX || minY >= maxY) return;

  for (let y = minY; y <= maxY; y++) {
    const rowOffset = y * width * 4;
    for (let x = minX; x <= maxX; x++) {
      const idx = rowOffset + x * 4;
      tempPixels[idx]     = pixels[idx];
      tempPixels[idx + 1] = pixels[idx + 1];
      tempPixels[idx + 2] = pixels[idx + 2];
      tempPixels[idx + 3] = 255;
    }
  }

  for (let y = minY; y <= maxY; y++) {
    const dy = y - cy;
    for (let x = minX; x <= maxX; x++) {
      const dx = x - cx;
      const distSq = dx * dx + dy * dy;
      if (distSq <= 0.5) continue;

      const dist = Math.sqrt(distSq);
      const angle = Math.atan2(dy, dx);
      const shapeScale = sampleOrganicProfile(profile, angle, rotationOffset);
      const localRingR = ringR * shapeScale;
      const diff = Math.abs(dist - localRingR);

      if (diff < bandHalfWidth) {
        const bandNorm = 1 - diff / bandHalfWidth;
        const pull = bandNorm * bandNorm * pushStrength * (0.85 + 0.3 * shapeScale);

        const nx = dx / dist;
        const ny = dy / dist;
        let sx = x - nx * pull;
        let sy = y - ny * pull;

        if (sx < 0) sx = 0;
        if (sx > width - 1) sx = width - 1;
        if (sy < 0) sy = 0;
        if (sy > height - 1) sy = height - 1;

        const xL = Math.floor(sx);
        const yT = Math.floor(sy);
        const xR = Math.min(width - 1, xL + 1);
        const yB = Math.min(height - 1, yT + 1);
        const fx = sx - xL;
        const fy = sy - yT;

        const iTL = (yT * width + xL) * 4;
        const iTR = (yT * width + xR) * 4;
        const iBL = (yB * width + xL) * 4;
        const iBR = (yB * width + xR) * 4;

        const wTL = (1 - fx) * (1 - fy);
        const wTR = fx * (1 - fy);
        const wBL = (1 - fx) * fy;
        const wBR = fx * fy;

        const outIdx = (y * width + x) * 4;
        const src = tempPixels;

        pixels[outIdx]     = src[iTL] * wTL + src[iTR] * wTR + src[iBL] * wBL + src[iBR] * wBR;
        pixels[outIdx + 1] = src[iTL + 1] * wTL + src[iTR + 1] * wTR + src[iBL + 1] * wBL + src[iBR + 1] * wBR;
        pixels[outIdx + 2] = src[iTL + 2] * wTL + src[iTR + 2] * wTR + src[iBL + 2] * wBL + src[iBR + 2] * wBR;
        pixels[outIdx + 3] = 255;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0, minX, minY, maxX - minX + 1, maxY - minY + 1);
}

// 前回とは違う色をパレットから選んで指定位置に1滴落とす（ringLevel: 0.0〜1.0 に応じて滴サイズも変化）
function dropFreshCenterInk(cx, cy, ringLevel) {
  const palette = getUsablePalette();
  let candidates = palette.filter(c => c !== lastRingColor);
  if (candidates.length === 0) candidates = palette;
  const nextColor = candidates[Math.floor(Math.random() * candidates.length)];
  lastRingColor = nextColor;

  // しきい値直後は小さく(1.2%)、80付近で約5.3%、100で6.7%の滴を落とす
  const r = Math.min(width, height) * (0.012 + ringLevel * 0.055);
  drawInkDrop(cx, cy, r, nextColor, 0.96);
  syncImageBuffer();
}

// =========================================
// 声（発声）モード：Web Audio API 処理
// =========================================
async function startVoiceEngine() {
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('このブラウザはマイク入力に対応していません', true);
      return false;
    }

    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContextClass();
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }

    const source = audioCtx.createMediaStreamSource(micStream);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.65;
    source.connect(analyser);

    timeData = new Uint8Array(analyser.fftSize);
    freqData = new Uint8Array(analyser.frequencyBinCount);

    voicePaused = false;
    wasVoiceActive = false;
    activeRings = [];
    lastRingSpawnTime = 0;
    lastRingColor = null;
    resetLineState();
    clearOverlay();

    updateVoicePauseUI();
    updateVoiceStyleUI();
    voiceHud.classList.add('show');
    voiceMenuControls.classList.add('show');
    voiceLoop();
    return true;
  } catch (err) {
    console.error(err);
    showToast('マイクの使用が許可されませんでした', true);
    return false;
  }
}

function stopVoiceEngine() {
  if (voiceRafId) {
    cancelAnimationFrame(voiceRafId);
    voiceRafId = null;
  }
  if (micStream) {
    micStream.getTracks().forEach(t => t.stop());
    micStream = null;
  }
  if (audioCtx) {
    audioCtx.close().catch(() => {});
    audioCtx = null;
  }
  analyser = null;
  activeRings = [];
  clearOverlay();
  voiceHud.classList.remove('show');
  voiceMenuControls.classList.remove('show');
}

function updateVoicePauseUI() {
  btnVoicePause.textContent = voicePaused ? '再開' : '一時停止';
  btnVoicePause.classList.toggle('paused', voicePaused);
  voiceDot.classList.toggle('paused', voicePaused);
  if (voicePaused) {
    voiceDot.classList.remove('active');
    voiceStatusText.textContent = '停止中';
  }
}

function updateVoiceStyleUI() {
  btnVoiceStyleToggle.textContent = voiceStyle === 'ring' ? '🌊 声紋リング' : '〰️ 声の5本ライン';
  document.querySelectorAll('#homeVoiceStyleRow .voice-style-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.vstyle === voiceStyle);
  });
}

function voiceLoop() {
  if (!isPlaying || inputMode !== 'voice' || !analyser) return;

  analyser.getByteTimeDomainData(timeData);
  analyser.getByteFrequencyData(freqData);

  let sumSq = 0;
  for (let i = 0; i < timeData.length; i++) {
    const v = (timeData[i] - 128) / 128;
    sumSq += v * v;
  }
  const rms = Math.sqrt(sumSq / timeData.length);
  const volumeLevel = Math.min(100, rms * 380);
  voiceMeterFill.style.width = volumeLevel.toFixed(1) + '%';

  if (voicePaused || hexPanel.classList.contains('show')) {
    voiceDot.classList.remove('active');
    voiceStatusText.textContent = voicePaused ? '停止中' : '選択中';
    voiceRafId = requestAnimationFrame(voiceLoop);
    return;
  }

  const isLoud = volumeLevel >= voiceThreshold;

  // 声の高さ（周波数重心：0.0=低い 〜 1.0=高い）
  let weightedSum = 0;
  let magSum = 0;
  const maxBin = Math.min(freqData.length, 160);
  for (let i = 2; i < maxBin; i++) {
    const mag = freqData[i];
    weightedSum += i * mag;
    magSum += mag;
  }
  const centroidBin = magSum > 0 ? weightedSum / magSum : 25;
  const pitchNorm = Math.max(0, Math.min(1, (centroidBin - 6) / 60));

  // ライン用強度（従来の反応の良さを維持）
  const rawLineIntensity = isLoud
    ? Math.min(1, (volumeLevel - voiceThreshold) / Math.max(12, 80 - voiceThreshold))
    : 0;
  const lineIntensity = isLoud ? Math.pow(rawLineIntensity, 0.72) : 0;

  // 波紋（声紋リング）用強度：しきい値〜100まで全域に幅広いサイズ差をつける
  // （しきい値直後は小さく、80付近で従来の大きさ、100でさらにダイナミックに広がる）
  const rawRingNorm = isLoud
    ? Math.max(0, Math.min(1, (volumeLevel - voiceThreshold) / Math.max(10, 100 - voiceThreshold)))
    : 0;
  const ringLevel = isLoud ? Math.pow(rawRingNorm, 1.15) : 0;

  if (isLoud) {
    voiceDot.classList.add('active');
    voiceStatusText.textContent = '反応中';
  } else {
    voiceDot.classList.remove('active');
    voiceStatusText.textContent = '待機中';
  }

  // =========================================
  // パターンA：🌊 声紋リング（しきい値〜100で模様の大きさに幅広いグラデーション）
  // =========================================
  if (voiceStyle === 'ring') {
    clearOverlay();
    const now = performance.now();
    const scale = width / window.innerWidth;
    const minDim = Math.min(width, height);

    if (isLoud && (!wasVoiceActive || now - lastRingSpawnTime > 280)) {
      const rx = width * (0.15 + Math.random() * 0.70);
      const ry = height * (0.15 + Math.random() * 0.70);

      // 音量に応じた大きさのインク滴を中心に落とす
      dropFreshCenterInk(rx, ry, ringLevel);

      const pointsCount = Math.round(12 + pitchNorm * 8);
      const variance = 0.14 + ringLevel * 0.14;
      const baseRot = Math.random() * Math.PI * 2;

      // 音量に応じて到達半径・リング数・押し出し強さ・バンド幅・減衰すべてを段階的に変化
      const ringMaxR = minDim * (0.06 + ringLevel * 0.36);
      const ringCount = ringLevel < 0.25 ? 1 : (ringLevel < 0.60 ? 2 : 3);
      const ringGap = (12 + ringLevel * 26) * scale;
      const basePush = (2.5 + ringLevel * 18.0) * scale;
      const bandW = Math.max(8, getCurrentBrushRadius() * (0.22 + ringLevel * 0.42) * scale);
      const ringSpeed = (2.8 + ringLevel * 11.5) * scale;
      const decayRate = 0.92 + ringLevel * 0.045;

      for (let k = 0; k < ringCount; k++) {
        activeRings.push({
          x: rx,
          y: ry,
          r: (6 + k * ringGap) * scale,
          maxR: ringMaxR,
          speed: ringSpeed,
          bandW: bandW,
          strength: basePush * (1 - k * 0.16),
          decay: decayRate,
          profile: createOrganicProfile(pointsCount, variance),
          rotationOffset: baseRot + k * 0.4
        });
      }
      if (activeRings.length > 8) {
        activeRings.splice(0, activeRings.length - 8);
      }
      lastRingSpawnTime = now;
    }

    for (let i = activeRings.length - 1; i >= 0; i--) {
      const ring = activeRings[i];
      applyVoiceRingBand(
        ring.x,
        ring.y,
        ring.r,
        ring.bandW,
        ring.strength,
        ring.profile,
        ring.rotationOffset
      );
      ring.r += ring.speed;
      ring.strength *= ring.decay;

      if (ring.r > ring.maxR || ring.strength < 0.9) {
        activeRings.splice(i, 1);
      }
    }
  }

  // =========================================
  // パターンB：〰️ 声の5本ライン（大きく反応＋現在位置インジケーター表示）
  // =========================================
  else if (voiceStyle === 'line') {
    const scale = width / window.innerWidth;
    const speedX = (5.0 + lineIntensity * 6.0) * scale;
    lineState.x += speedX;

    const waveAmp = isLoud ? (height * (0.065 + lineIntensity * 0.215)) : 0;
    const waveFreq = isLoud ? (0.24 + pitchNorm * 0.78) : 0;
    lineState.phase += waveFreq;

    const currentPoints = [];
    for (let i = 0; i < LINE_COUNT; i++) {
      const baseY = ((i + 0.5) / LINE_COUNT) * height;
      const offsetY = Math.sin(lineState.phase + i * 0.65) * waveAmp;
      const cy = Math.max(6, Math.min(height - 6, baseY + offsetY));
      const pt = { x: lineState.x, y: cy };
      currentPoints.push(pt);

      lineState.trails[i].push(pt);
      if (lineState.trails[i].length > TRAIL_MAX_LEN) {
        lineState.trails[i].shift();
      }
    }

    if (lineState.prevPoints) {
      const baseRadius = getCurrentBrushRadius();
      const radius = isLoud
        ? Math.max(36, baseRadius * (0.9 + lineIntensity * 0.65))
        : Math.max(20, baseRadius * 0.45);
      const strength = isLoud ? 0.96 : 0.70;

      for (let i = 0; i < LINE_COUNT; i++) {
        const p0 = lineState.prevPoints[i];
        const p1 = currentPoints[i];
        const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        const stepSize = Math.max(5, radius * scale * 0.28);
        const steps = Math.max(1, Math.min(18, Math.ceil(dist / stepSize)));

        for (let s = 1; s <= steps; s++) {
          const t0 = (s - 1) / steps;
          const t1 = s / steps;
          const x0 = p0.x + (p1.x - p0.x) * t0;
          const y0 = p0.y + (p1.y - p0.y) * t0;
          const x1 = p0.x + (p1.x - p0.x) * t1;
          const y1 = p0.y + (p1.y - p0.y) * t1;
          smearInk(x0, y0, x1, y1, radius, strength);
        }
      }
    }

    drawLineIndicator(currentPoints, isLoud, lineIntensity);

    lineState.prevPoints = currentPoints;

    if (lineState.x > width) {
      resetLineState();
    }
  }

  wasVoiceActive = isLoud;
  voiceRafId = requestAnimationFrame(voiceLoop);
}

// =========================================
// ポインターイベント（スライドタッチ）
// =========================================
function toCanvasCoord(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left) * (width / rect.width),
    y: (clientY - rect.top) * (height / rect.height)
  };
}

function handlePointerDown(e) {
  if (!isPlaying || inputMode !== 'touch') return;
  const p = toCanvasCoord(e.clientX, e.clientY);
  activePointers.set(e.pointerId, p);
}

function handlePointerMove(e) {
  if (!isPlaying || inputMode !== 'touch' || !activePointers.has(e.pointerId)) return;
  const prev = activePointers.get(e.pointerId);
  const curr = toCanvasCoord(e.clientX, e.clientY);

  const currentRadius = getCurrentBrushRadius();
  const dist = Math.hypot(curr.x - prev.x, curr.y - prev.y);
  const stepSize = Math.max(4, currentRadius * (width / window.innerWidth) * 0.22);
  const steps = Math.max(1, Math.ceil(dist / stepSize));

  for (let s = 1; s <= steps; s++) {
    const t0 = (s - 1) / steps;
    const t1 = s / steps;
    const x0 = prev.x + (curr.x - prev.x) * t0;
    const y0 = prev.y + (curr.y - prev.y) * t0;
    const x1 = prev.x + (curr.x - prev.x) * t1;
    const y1 = prev.y + (curr.y - prev.y) * t1;
    smearInk(x0, y0, x1, y1, currentRadius, 0.9);
  }

  activePointers.set(e.pointerId, curr);
}

function handlePointerUp(e) {
  activePointers.delete(e.pointerId);
}

canvas.addEventListener('pointerdown', handlePointerDown);
window.addEventListener('pointermove', handlePointerMove);
window.addEventListener('pointerup', handlePointerUp);
window.addEventListener('pointercancel', handlePointerUp);
window.addEventListener('resize', resize);

// メニューバー外の「🎨 インクを足す」ボタン（偶然タッチOK）
btnQuickDrop.addEventListener('click', () => {
  addMoreDrops(getUsablePalette(), 14);
});

// メニュー開閉（閉じているときは３タップで開く、開いているときは１タップで閉じる）
function setMenuOpen(open) {
  menuOpen = open;
  controlsMenu.classList.toggle('open', menuOpen);
  menuBtnLabel.textContent = menuOpen ? '▼ メニューをとじる' : '３タップでメニュー';
  if (!menuOpen) {
    hexPanel.classList.remove('show');
  }
}

btnToggleMenu.addEventListener('click', () => {
  if (menuOpen) {
    setMenuOpen(false);
    return;
  }

  menuTapCount++;
  clearTimeout(menuTapTimer);

  if (menuTapCount >= 3) {
    menuTapCount = 0;
    setMenuOpen(true);
  } else {
    menuTapTimer = setTimeout(() => {
      menuTapCount = 0;
    }, 1200);
  }
});

// プレイ中：声のパターン切替（波紋 ⇔ 5本ライン）
btnVoiceStyleToggle.addEventListener('click', () => {
  voiceStyle = voiceStyle === 'ring' ? 'line' : 'ring';
  activeRings = [];
  resetLineState();
  clearOverlay();
  updateVoiceStyleUI();
  showToast(voiceStyle === 'ring' ? '🌊 声紋リングに切り替えました' : '〰️ 声の5本ラインに切り替えました');
});

// 声モードの一時停止・感度調整
btnVoicePause.addEventListener('click', () => {
  voicePaused = !voicePaused;
  updateVoicePauseUI();
});

sensSlider.addEventListener('input', (e) => {
  voiceThreshold = Number(e.target.value);
  voiceThresholdMark.style.left = voiceThreshold + '%';
});

// ホーム画面：共通パレットのタブ切替（① キャンパスの色 ⇔ ② 自分色インク）
tabBgColor.addEventListener('click', () => setPaletteTarget('bg'));
tabInkColor.addEventListener('click', () => setPaletteTarget('ink'));

// 共通パレットの白・黒・クリアボタン
btnSharedWhite.addEventListener('click', () => handleSharedColorClick('#FFFFFF'));
btnSharedBlack.addEventListener('click', () => handleSharedColorClick('#000000'));

btnHomeClearHex.addEventListener('click', () => {
  customSelectedColors = [];
  syncSharedPaletteUI();
  splatterCanvas();
});

// ② ホーム画面のテーマ選択
document.querySelectorAll('#homeThemeGrid .theme-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#homeThemeGrid .theme-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    colorTheme = btn.dataset.theme;

    if (colorTheme === 'custom') {
      setPaletteTarget('ink');
    } else {
      setPaletteTarget('bg');
    }
    splatterCanvas();
  });
});

// ③ ホーム画面の太さ選択
document.querySelectorAll('#homeBrushRow .brush-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#homeBrushRow .brush-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    brushMode = btn.dataset.brush;
  });
});

// ④ 操作モード選択（スライドタッチ / 声）
document.querySelectorAll('#homeModeRow .mode-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#homeModeRow .mode-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    inputMode = btn.dataset.mode;
    voiceSubBox.classList.toggle('show', inputMode === 'voice');
  });
});

// ホーム画面：声の模様パターン選択
document.querySelectorAll('#homeVoiceStyleRow .voice-style-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    voiceStyle = btn.dataset.vstyle;
    updateVoiceStyleUI();
  });
});

// スタートボタン
document.getElementById('btnStart').addEventListener('click', async () => {
  isPlaying = true;
  if (inputMode === 'voice') {
    const ok = await startVoiceEngine();
    if (!ok) {
      isPlaying = false;
      return;
    }
  } else {
    stopVoiceEngine();
  }

  homeScreen.classList.add('hidden');
  bottomUi.style.display = 'flex';
  setMenuOpen(false);
});

// ホームへ戻るボタン
document.getElementById('btnHome').addEventListener('click', () => {
  isPlaying = false;
  stopVoiceEngine();
  setMenuOpen(false);
  hexPanel.classList.remove('show');
  bottomUi.style.display = 'none';
  homeScreen.classList.remove('hidden');
});

// プレイ中（メニュー内）：インクを足す（色えらび）ボタン
document.getElementById('btnDrop').addEventListener('click', () => {
  addSelectedColors = [...getActivePalette()];
  document.getElementById('btnAddBlackInk').classList.toggle('active', addSelectedColors.includes('#000000'));
  syncPaletteUI(hexGrid, hexPreview, addSelectedColors);
  hexPanel.classList.add('show');
});

// プレイ中：パレット操作
document.getElementById('btnCloseHex').addEventListener('click', () => {
  hexPanel.classList.remove('show');
});

document.getElementById('btnAddBlackInk').addEventListener('click', () => {
  const idx = addSelectedColors.indexOf('#000000');
  if (idx >= 0) addSelectedColors.splice(idx, 1);
  else addSelectedColors.push('#000000');
  document.getElementById('btnAddBlackInk').classList.toggle('active', addSelectedColors.includes('#000000'));
  syncPaletteUI(hexGrid, hexPreview, addSelectedColors);
});

document.getElementById('btnClearHex').addEventListener('click', () => {
  addSelectedColors = [];
  document.getElementById('btnAddBlackInk').classList.remove('active');
  syncPaletteUI(hexGrid, hexPreview, addSelectedColors);
});

btnApplyHex.addEventListener('click', () => {
  hexPanel.classList.remove('show');
  if (colorTheme === 'custom') {
    customSelectedColors = [...addSelectedColors];
    syncSharedPaletteUI();
  }
  addMoreDrops(addSelectedColors, 18);
});

// 画像保存（PNG）
document.getElementById('btnSave').addEventListener('click', () => {
  const link = document.createElement('a');
  link.download = `marble-ink-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  showToast('画像を保存しました！');
});

// 起動
buildAllPalettes();
resize();
