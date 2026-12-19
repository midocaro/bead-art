const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d', { willReadFrequently: true });
const curtainCanvas = document.getElementById('curtainCanvas');
const curtainCtx = curtainCanvas.getContext('2d');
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
const gazeSubBox = document.getElementById('gazeSubBox');

const bottomUi = document.getElementById('bottomUi');
const controlsMenu = document.getElementById('controlsMenu');
const btnToggleMenu = document.getElementById('btnToggleMenu');
const btnQuickDrop = document.getElementById('btnQuickDrop');
const menuBtnLabel = document.getElementById('menuBtnLabel');

const hexPanel = document.getElementById('hexPanel');
const hexGrid = document.getElementById('hexGrid');
const hexPreview = document.getElementById('hexPreview');
const btnApplyHex = document.getElementById('btnApplyHex');

// 幕（スクラッチ層）関連UI
const curtainPanel = document.getElementById('curtainPanel');
const curtainHexGrid = document.getElementById('curtainHexGrid');
const curtainColorDot = document.getElementById('curtainColorDot');
const btnCurtainWhite = document.getElementById('btnCurtainWhite');
const btnCurtainBlack = document.getElementById('btnCurtainBlack');
const btnCloseCurtain = document.getElementById('btnCloseCurtain');
const btnApplyCurtain = document.getElementById('btnApplyCurtain');
const curtainPanelTitle = document.getElementById('curtainPanelTitle');
const curtainColorLabel = document.getElementById('curtainColorLabel');
const btnCurtainOpen = document.getElementById('btnCurtainOpen');
const btnPaintOpen = document.getElementById('btnPaintOpen');
const btnCurtainRemove = document.getElementById('btnCurtainRemove');
const curtainOpacityLabel = document.getElementById('curtainOpacityLabel');
const curtainOpacitySlider = document.getElementById('curtainOpacitySlider');
const curtainSizeLabel = document.getElementById('curtainSizeLabel');
const curtainSizeSlider = document.getElementById('curtainSizeSlider');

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
let brushMode = 'random';      // 常にランダム太さ
let colorTheme = 'custom';
let paletteTarget = 'bg';      // 'bg' | 'ink'
let inputMode = 'touch';       // 'touch' | 'voice' | 'gaze'
let voiceStyle = 'ring';       // 'ring' | 'line'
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

// 声紋リング（波紋）用の状態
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
  m1:  ['#E60012', '#FFD700', '#FFFFFF', '#F7EDE2', '#C1121F', '#1F2937'], // 1月：お正月（紅白・金・松竹梅の締まり）
  m2:  ['#D94F70', '#F7B7C5', '#FFF0F5', '#FFFFFF', '#7A3E48', '#E9C46A'], // 2月：梅・バレンタイン
  m3:  ['#FFB7C5', '#98D8AA', '#FFF3B0', '#FFFFFF', '#F28482', '#E2ECE9'], // 3月：ひな祭り・春めき
  m4:  ['#FFC8DD', '#FFAFCC', '#FFF0F5', '#FFFFFF', '#A8DADC', '#FDE2E4'], // 4月：桜・入学
  m5:  ['#2D936C', '#7AC74F', '#B7E4C7', '#D8F3DC', '#56CFE1', '#FFFFFF'], // 5月：新緑・こいのぼり
  m6:  ['#5B8FB9', '#9B7EDE', '#B8C0FF', '#C8B6FF', '#72EFDD', '#EDF6F9'], // 6月：あじさい・雨
  m7:  ['#0077B6', '#00B4D8', '#48CAE4', '#90E0EF', '#CAF0F8', '#FFE066'], // 7月：海・夏空・七夕
  m8:  ['#FF595E', '#FF9F1C', '#FFCA3A', '#1982C4', '#8AC926', '#FFFFFF'], // 8月：真夏・ひまわり・花火
  m9:  ['#5E548E', '#9F86C0', '#E0B1CB', '#F4A261', '#E9C46A', '#FFF8E7'], // 9月：お月見・秋風・コスモス
  m10: ['#FF7B00', '#F48C06', '#7B2CBF', '#3C096C', '#2B2D42', '#FFD166'], // 10月：ハロウィン・実りの秋
  m11: ['#9B2226', '#C1121F', '#E07A5F', '#F4A261', '#FFD166', '#6C584C'], // 11月：紅葉・いちょう
  m12: ['#1B4332', '#2D6A4F', '#D62828', '#F4C95D', '#E0F2FE', '#FFFFFF']  // 12月：クリスマス・冬雪
};

let customSelectedColors = [];
let addSelectedColors = [];
let overrideInkPalette = null; // メニュー内「インクを足す（色えらび）」で指定した色

// 幕（スクラッチ層）＆ なぞって描く（上描き層）状態
let curtainActive = false;
let curtainMode = 'scratch'; // 'scratch'（幕を削る） | 'paint'（作品の上に好きな色で描く）
let curtainPickerMode = 'scratch'; // パレットを開いたときの目的
let curtainColor = '#000000';
let curtainOpacity = 1.0;
let curtainBrushScale = 0.80; // スライダー 15〜200 → 0.15〜2.0（太さ倍率）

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

// =========================================
// 幕（スクラッチ層）関連ヘルパー
// =========================================
function setCurtainPickerColor(hex) {
  curtainColor = hex.toUpperCase();
  curtainColorDot.style.backgroundColor = curtainColor;
  btnCurtainWhite.classList.toggle('active', curtainColor === '#FFFFFF');
  btnCurtainBlack.classList.toggle('active', curtainColor === '#000000');
  curtainHexGrid.querySelectorAll('.hex-cell').forEach(cell => {
    cell.classList.toggle('selected', cell.dataset.hex === curtainColor);
  });
}

function updateCurtainUI() {
  curtainCanvas.classList.toggle('show', curtainActive);
  curtainCanvas.style.opacity = curtainOpacity;
  const isScratch = curtainActive && curtainMode === 'scratch';
  const isPaint = curtainActive && curtainMode === 'paint';

  btnCurtainOpen.textContent = isScratch ? '🎭 幕をかけ直す' : '🎭 幕をかける';
  btnPaintOpen.textContent = isPaint ? '🖌️ 色をかえる' : '🖌️ なぞって描く';

  btnCurtainRemove.style.display = curtainActive ? 'inline-block' : 'none';
  btnCurtainRemove.textContent = isPaint ? '描いたのを消す' : '幕をはがす';
  curtainOpacityLabel.style.display = curtainActive ? 'inline-block' : 'none';
  curtainOpacityLabel.textContent = isPaint ? '描く濃さ' : '幕の濃さ';
  curtainOpacitySlider.style.display = curtainActive ? 'inline-block' : 'none';
  curtainSizeLabel.style.display = curtainActive ? 'inline-block' : 'none';
  curtainSizeLabel.textContent = isPaint ? '描く太さ' : '削る太さ';
  curtainSizeSlider.style.display = curtainActive ? 'inline-block' : 'none';
  // 幕／お絵かき中はメニュー外の「🎨 インクを足す」ボタンを隠す
  btnQuickDrop.style.display = curtainActive ? 'none' : 'flex';
}

function applyCurtain(colorHex) {
  curtainColor = colorHex.toUpperCase();
  curtainMode = 'scratch';
  curtainActive = true;
  curtainCtx.save();
  curtainCtx.globalCompositeOperation = 'source-over';
  curtainCtx.clearRect(0, 0, curtainCanvas.width, curtainCanvas.height);
  curtainCtx.fillStyle = curtainColor;
  curtainCtx.fillRect(0, 0, curtainCanvas.width, curtainCanvas.height);
  curtainCtx.restore();
  updateCurtainUI();
}

function startPaintLayer(colorHex) {
  curtainColor = colorHex.toUpperCase();
  const wasPaint = curtainActive && curtainMode === 'paint';
  curtainMode = 'paint';
  curtainActive = true;
  if (!wasPaint) {
    curtainCtx.save();
    curtainCtx.globalCompositeOperation = 'source-over';
    curtainCtx.clearRect(0, 0, curtainCanvas.width, curtainCanvas.height);
    curtainCtx.restore();
  }
  updateCurtainUI();
}

function removeCurtain() {
  curtainActive = false;
  curtainMode = 'scratch';
  curtainCtx.clearRect(0, 0, curtainCanvas.width, curtainCanvas.height);
  updateCurtainUI();
}

/**
 * 幕の指定した線分を、ごく軽いぼかし付きの消しゴムで削る
 */
function scratchCurtainStroke(x0, y0, x1, y1, radius) {
  if (!curtainActive || width <= 0 || height <= 0) return;
  const scale = width / window.innerWidth;
  // 「太さ」スライダーをそのまま反映（基本太さ × スライダー倍率）
  const r = Math.max(4, 34 * curtainBrushScale * scale);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / Math.max(2, r * 0.32)));

  curtainCtx.save();
  if (curtainMode === 'paint') {
    curtainCtx.globalCompositeOperation = 'source-over';
    curtainCtx.fillStyle = curtainColor;
    for (let s = 0; s <= steps; s++) {
      const t = steps === 0 ? 1 : s / steps;
      const px = x0 + dx * t;
      const py = y0 + dy * t;
      curtainCtx.beginPath();
      curtainCtx.arc(px, py, r * 0.75, 0, Math.PI * 2);
      curtainCtx.fill();
    }
  } else {
    curtainCtx.globalCompositeOperation = 'destination-out';
    for (let s = 0; s <= steps; s++) {
      const t = steps === 0 ? 1 : s / steps;
      const px = x0 + dx * t;
      const py = y0 + dy * t;
      const grad = curtainCtx.createRadialGradient(px, py, r * 0.45, px, py, r);
      grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      curtainCtx.fillStyle = grad;
      curtainCtx.beginPath();
      curtainCtx.arc(px, py, r, 0, Math.PI * 2);
      curtainCtx.fill();
    }
  }
  curtainCtx.restore();
}

/**
 * 声紋リング（有機的なランダム形状）で幕をポンッと抜く
 */
function scratchCurtainOrganicBlob(cx, cy, r, profile, rotationOffset) {
  if (!curtainActive) return;
  curtainCtx.save();
  if (curtainMode === 'paint') {
    curtainCtx.globalCompositeOperation = 'source-over';
    curtainCtx.filter = 'blur(2px)';
    curtainCtx.fillStyle = curtainColor;
  } else {
    curtainCtx.globalCompositeOperation = 'destination-out';
    curtainCtx.filter = 'blur(3px)';
    curtainCtx.fillStyle = '#000000';
  }
  curtainCtx.beginPath();
  const steps = profile.length;
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    const s = sampleOrganicProfile(profile, angle, rotationOffset);
    const px = cx + Math.cos(angle) * r * s;
    const py = cy + Math.sin(angle) * r * s;
    if (i === 0) curtainCtx.moveTo(px, py);
    else curtainCtx.lineTo(px, py);
  }
  curtainCtx.closePath();
  curtainCtx.fill();
  curtainCtx.restore();
}

function drawLineIndicator(currentPoints, isLoud, intensity) {
  clearOverlay();
  if (!currentPoints || currentPoints.length === 0) return;

  const scaleX = overlayCanvas.width / width;
  const scaleY = overlayCanvas.height / height;
  const curScreenX = currentPoints[0].x * scaleX;

  overlayCtx.save();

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

  // 幕の色えらびパレット
  createHexPalette(curtainHexGrid, (hex) => {
    setCurtainPickerColor(hex);
  });
  setCurtainPickerColor('#000000');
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
  if (overrideInkPalette && overrideInkPalette.length > 0) {
    return overrideInkPalette;
  }
  const p = getActivePalette();
  if (p.length > 0) return p;
  const monthKey = 'm' + (new Date().getMonth() + 1);
  return PALETTES[monthKey] || PALETTES.m4;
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

  // curtainCanvas をリサイズ（幕が出ている場合は今の削り跡を引き継ぐ）
  let prevCurtain = null;
  if (curtainActive && curtainCanvas.width > 0 && curtainCanvas.height > 0) {
    prevCurtain = document.createElement('canvas');
    prevCurtain.width = curtainCanvas.width;
    prevCurtain.height = curtainCanvas.height;
    prevCurtain.getContext('2d').drawImage(curtainCanvas, 0, 0);
  }
  curtainCanvas.width = width;
  curtainCanvas.height = height;
  curtainCanvas.style.width = window.innerWidth + 'px';
  curtainCanvas.style.height = window.innerHeight + 'px';
  if (prevCurtain) {
    curtainCtx.drawImage(prevCurtain, 0, 0, width, height);
  }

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

function drawInkDrop(cx, cy, r, color, alpha, profile = null, rotationOffset = 0) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();

  if (profile && profile.length > 0) {
    const steps = profile.length;
    for (let i = 0; i <= steps; i++) {
      const angle = (i / steps) * Math.PI * 2;
      const scale = sampleOrganicProfile(profile, angle, rotationOffset);
      const px = cx + Math.cos(angle) * r * scale;
      const py = cy + Math.sin(angle) * r * scale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  } else {
    const steps = 24;
    for (let i = 0; i <= steps; i++) {
      const angle = (i / steps) * Math.PI * 2;
      const wobble = 0.88 + Math.random() * 0.24;
      const px = cx + Math.cos(angle) * r * wobble;
      const py = cy + Math.sin(angle) * r * wobble;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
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
 * マーブリング引き伸ばし関数（スライドタッチ・声の5本ライン・視線入力 共通）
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
 * 不規則にゆがんだ有機的なインク溜まり輪郭を生成（円にも規則的な星形にもならない）
 */
function createOrganicProfile(pointsCount = 64, irregularity = 1.0) {
  const TWO_PI = Math.PI * 2;
  const axisAngle = Math.random() * TWO_PI;
  const aspect = (0.10 + Math.random() * 0.16) * irregularity;

  // 角度ワープで回転対称性を崩し、星形・花びら形になるのを防ぐ
  const warpAmp = 0.18 + Math.random() * 0.22;
  const warpPh = Math.random() * TWO_PI;
  const warpFreq = Math.random() < 0.5 ? 1 : 2;

  const f1 = Math.random() < 0.5 ? 2 : 3;
  const a1 = (0.14 + Math.random() * 0.10) * irregularity;
  const p1 = Math.random() * TWO_PI;

  const f2 = f1 === 2 ? 3 : (Math.random() < 0.5 ? 2 : 4);
  const a2 = (0.09 + Math.random() * 0.08) * irregularity;
  const p2 = Math.random() * TWO_PI;

  const f3 = Math.random() < 0.5 ? 4 : 5;
  const a3 = (0.04 + Math.random() * 0.05) * irregularity;
  const p3 = Math.random() * TWO_PI;

  const raw = new Array(pointsCount);
  let sum = 0;
  for (let i = 0; i < pointsCount; i++) {
    const ang = (i / pointsCount) * TWO_PI;
    const wAng = ang + warpAmp * Math.sin(warpFreq * ang + warpPh);
    const val = 1.0
      + aspect * Math.cos(2 * (ang - axisAngle))
      + a1 * Math.sin(f1 * wAng + p1)
      + a2 * Math.sin(f2 * wAng + p2)
      + a3 * Math.sin(f3 * wAng + p3);
    raw[i] = val;
    sum += val;
  }

  const mean = sum / pointsCount;
  let maxDev = 1e-6;
  for (let i = 0; i < pointsCount; i++) {
    raw[i] -= mean;
    const d = Math.abs(raw[i]);
    if (d > maxDev) maxDev = d;
  }

  // 円に見えないだけの十分なゆらぎ幅を確保しつつ、極端な歪みも抑える
  const clampedIrr = Math.max(0.6, Math.min(1.15, irregularity));
  const targetMinDev = 0.24 * clampedIrr;
  const targetMaxDev = 0.42 * clampedIrr;
  let scale = 1.0;
  if (maxDev < targetMinDev) scale = targetMinDev / maxDev;
  else if (maxDev > targetMaxDev) scale = targetMaxDev / maxDev;

  for (let i = 0; i < pointsCount; i++) {
    raw[i] = 1.0 + raw[i] * scale;
  }
  return raw;
}

// 2重目・3重目の波紋も同じベース形状を引き継ぎながら、わずかに表情を揺らす
function evolveOrganicProfile(profile, amount = 0.05) {
  if (amount <= 0) return profile.slice();
  const n = profile.length;
  const TWO_PI = Math.PI * 2;
  const ph1 = Math.random() * TWO_PI;
  const ph2 = Math.random() * TWO_PI;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * TWO_PI;
    const delta = amount * (0.65 * Math.sin(2 * ang + ph1) + 0.35 * Math.sin(3 * ang + ph2));
    out[i] = Math.max(0.55, Math.min(1.48, profile[i] + delta));
  }
  return out;
}

function getProfileMax(profile) {
  let m = 1.0;
  for (let i = 0; i < profile.length; i++) {
    if (profile[i] > m) m = profile[i];
  }
  return m;
}

function sampleOrganicProfile(profile, angle, rotationOffset) {
  const n = profile.length;
  const TWO_PI = Math.PI * 2;
  let a = (angle + rotationOffset) % TWO_PI;
  if (a < 0) a += TWO_PI;
  const f = (a / TWO_PI) * n;
  const i0 = Math.floor(f) % n;
  const i1 = (i0 + 1) % n;
  const t = f - Math.floor(f);
  const mu = (1 - Math.cos(t * Math.PI)) * 0.5;
  return profile[i0] * (1 - mu) + profile[i1] * mu;
}

function applyVoiceRingBand(cx, cy, ringR, bandHalfWidth, pushStrength, profile, rotationOffset, maxScale = 1.45) {
  if (!pixels) return;

  const n = profile.length;
  const TWO_PI = Math.PI * 2;
  const invTwoDTheta = n / (4 * Math.PI); // 中心差分 1 / (2 * dθ)

  const outerBound = ringR * (maxScale + 0.04) + bandHalfWidth;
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

      let a = (angle + rotationOffset) % TWO_PI;
      if (a < 0) a += TWO_PI;
      const f = (a / TWO_PI) * n;
      const i0 = Math.floor(f) % n;
      const i1 = (i0 + 1) % n;
      const t = f - Math.floor(f);
      const mu = (1 - Math.cos(t * Math.PI)) * 0.5;
      const shapeScale = profile[i0] * (1 - mu) + profile[i1] * mu;

      const localRingR = ringR * shapeScale;
      const diff = Math.abs(dist - localRingR);

      if (diff < bandHalfWidth) {
        const bandNorm = 1 - diff / bandHalfWidth;
        // 張り出した部分はより大きく、くぼんだ部分は控えめに伸ばして不規則さを保つ
        const pull = bandNorm * bandNorm * pushStrength * (0.45 + 0.70 * shapeScale);

        // 中心からの放射線ではなく、輪郭の外向き法線方向へ自然に押し出す
        const iPrev = (i0 - 1 + n) % n;
        const slope = (profile[i1] - profile[iPrev]) * invTwoDTheta;
        let k = -(slope / Math.max(0.45, shapeScale)) * 0.55;
        if (k > 0.5) k = 0.5;
        else if (k < -0.5) k = -0.5;

        const nx = dx / dist;
        const ny = dy / dist;
        let ux = nx - k * ny;
        let uy = ny + k * nx;
        const invLen = 1 / Math.hypot(ux, uy);
        ux *= invLen;
        uy *= invLen;

        let sx = x - ux * pull;
        let sy = y - uy * pull;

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

function dropFreshCenterInk(cx, cy, ringLevel, profile = null, rotationOffset = 0) {
  const palette = getUsablePalette();
  let candidates = palette.filter(c => c !== lastRingColor);
  if (candidates.length === 0) candidates = palette;
  const nextColor = candidates[Math.floor(Math.random() * candidates.length)];
  lastRingColor = nextColor;

  const r = Math.min(width, height) * (0.012 + ringLevel * 0.055);
  drawInkDrop(cx, cy, r, nextColor, 0.96, profile, rotationOffset);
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

  if (voicePaused || hexPanel.classList.contains('show') || curtainPanel.classList.contains('show')) {
    voiceDot.classList.remove('active');
    voiceStatusText.textContent = voicePaused ? '停止中' : '選択中';
    voiceRafId = requestAnimationFrame(voiceLoop);
    return;
  }

  const isLoud = volumeLevel >= voiceThreshold;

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

  const rawLineIntensity = isLoud
    ? Math.min(1, (volumeLevel - voiceThreshold) / Math.max(12, 80 - voiceThreshold))
    : 0;
  const lineIntensity = isLoud ? Math.pow(rawLineIntensity, 0.72) : 0;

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

  if (voiceStyle === 'ring') {
    clearOverlay();
    const now = performance.now();
    const scale = width / window.innerWidth;
    const minDim = Math.min(width, height);

    if (isLoud && (!wasVoiceActive || now - lastRingSpawnTime > 280)) {
      const rx = width * (0.15 + Math.random() * 0.70);
      const ry = height * (0.15 + Math.random() * 0.70);

      // 声の高さと音量で少し表情を変えつつ、円にも星にもならないベース輪郭を1つ生成
      const irregularity = 0.88 + ringLevel * 0.24;
      const baseProfile = createOrganicProfile(64, irregularity);
      const baseRot = Math.random() * Math.PI * 2;

      const ringMaxR = minDim * (0.06 + ringLevel * 0.36);
      if (curtainActive) {
        // 幕が出ているときは、下のインクを混ぜずに有機的な形で幕をポンッと抜く
        const holeR = minDim * (0.035 + ringLevel * 0.145);
        scratchCurtainOrganicBlob(rx, ry, holeR, baseProfile, baseRot);
        lastRingSpawnTime = now;
      } else {
        // 中心のインク滴も波紋と同じ不規則な輪郭で落とす
        dropFreshCenterInk(rx, ry, ringLevel, baseProfile, baseRot);
      const ringCount = ringLevel < 0.25 ? 1 : (ringLevel < 0.60 ? 2 : 3);
      const ringGap = (12 + ringLevel * 26) * scale;
      const basePush = (2.5 + ringLevel * 18.0) * scale;
      const bandW = Math.max(8, getCurrentBrushRadius() * (0.22 + ringLevel * 0.42) * scale);
      const ringSpeed = (2.8 + ringLevel * 11.5) * scale;
      const decayRate = 0.92 + ringLevel * 0.045;

      // 2重目・3重目も同じベース形状を引き継ぎ、打ち消し合って円になるのを防ぐ
      for (let k = 0; k < ringCount; k++) {
        const ringProfile = k === 0 ? baseProfile : evolveOrganicProfile(baseProfile, 0.05 + k * 0.02);
        activeRings.push({
          x: rx,
          y: ry,
          r: (6 + k * ringGap) * scale,
          maxR: ringMaxR,
          speed: ringSpeed,
          bandW: bandW,
          strength: basePush * (1 - k * 0.16),
          decay: decayRate,
          profile: ringProfile,
          maxScale: getProfileMax(ringProfile),
          rotationOffset: baseRot + k * 0.07
        });
      }
      if (activeRings.length > 8) {
        activeRings.splice(0, activeRings.length - 8);
      }
      lastRingSpawnTime = now;
      }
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
        ring.rotationOffset,
        ring.maxScale
      );
      ring.r += ring.speed;
      ring.strength *= ring.decay;

      if (ring.r > ring.maxR || ring.strength < 0.9) {
        activeRings.splice(i, 1);
      }
    }
  } else if (voiceStyle === 'line') {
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

        if (curtainActive) {
          scratchCurtainStroke(p0.x, p0.y, p1.x, p1.y, radius);
        } else {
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
// ポインターイベント（タッチモード＆視線モード中のタッチ併用に対応）
// =========================================
function toCanvasCoord(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left) * (width / rect.width),
    y: (clientY - rect.top) * (height / rect.height)
  };
}

function handlePointerDown(e) {
  if (!isPlaying || (inputMode !== 'touch' && inputMode !== 'gaze')) return;
  const p = toCanvasCoord(e.clientX, e.clientY);
  activePointers.set(e.pointerId, p);
}

function handlePointerMove(e) {
  if (!isPlaying || (inputMode !== 'touch' && inputMode !== 'gaze') || !activePointers.has(e.pointerId)) return;
  const prev = activePointers.get(e.pointerId);
  const curr = toCanvasCoord(e.clientX, e.clientY);

  const currentRadius = getCurrentBrushRadius();
  const dist = Math.hypot(curr.x - prev.x, curr.y - prev.y);
  const stepSize = Math.max(4, currentRadius * (width / window.innerWidth) * 0.22);
  const steps = Math.max(1, Math.ceil(dist / stepSize));

  if (curtainActive) {
    scratchCurtainStroke(prev.x, prev.y, curr.x, curr.y, currentRadius);
  } else {
    for (let s = 1; s <= steps; s++) {
      const t0 = (s - 1) / steps;
      const t1 = s / steps;
      const x0 = prev.x + (curr.x - prev.x) * t0;
      const y0 = prev.y + (curr.y - prev.y) * t0;
      const x1 = prev.x + (curr.x - prev.x) * t1;
      const y1 = prev.y + (curr.y - prev.y) * t1;
      smearInk(x0, y0, x1, y1, currentRadius, 0.9);
    }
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

// メニュー開閉
function setMenuOpen(open) {
  menuOpen = open;
  controlsMenu.classList.toggle('open', menuOpen);
  menuBtnLabel.textContent = menuOpen ? '▼ メニューをとじる' : '３タップでメニュー';
  if (!menuOpen) {
    hexPanel.classList.remove('show');
    curtainPanel.classList.remove('show');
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

// プレイ中：声のパターン切替
btnVoiceStyleToggle.addEventListener('click', () => {
  voiceStyle = voiceStyle === 'ring' ? 'line' : 'ring';
  activeRings = [];
  resetLineState();
  clearOverlay();
  updateVoiceStyleUI();
  showToast(voiceStyle === 'ring' ? '🌊 声紋リングに切り替えました' : '〰️ 声の5本ラインに切り替えました');
});

btnVoicePause.addEventListener('click', () => {
  voicePaused = !voicePaused;
  updateVoicePauseUI();
});

sensSlider.addEventListener('input', (e) => {
  voiceThreshold = Number(e.target.value);
  voiceThresholdMark.style.left = voiceThreshold + '%';
});

// ホーム画面：共通パレットのタブ切替
tabBgColor.addEventListener('click', () => setPaletteTarget('bg'));
tabInkColor.addEventListener('click', () => setPaletteTarget('ink'));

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
    overrideInkPalette = null;

    if (colorTheme === 'custom') {
      setPaletteTarget('ink');
    } else {
      setPaletteTarget('bg');
    }
    splatterCanvas();
  });
});

// ③ 操作モード選択（タッチ / 声 / 視線）
document.querySelectorAll('#homeModeRow .mode-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#homeModeRow .mode-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    inputMode = btn.dataset.mode;
    voiceSubBox.classList.toggle('show', inputMode === 'voice');
    gazeSubBox.classList.toggle('show', inputMode === 'gaze');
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
    if (window.GazeEngine) window.GazeEngine.stop();
    const ok = await startVoiceEngine();
    if (!ok) {
      isPlaying = false;
      return;
    }
  } else if (inputMode === 'gaze') {
    stopVoiceEngine();
    if (!window.GazeEngine) {
      showToast('視線エンジンの読み込み中です。少し待ってからもう一度押してください', true);
      isPlaying = false;
      return;
    }
    const ok = await window.GazeEngine.start();
    if (!ok) {
      isPlaying = false;
      return;
    }
  } else {
    stopVoiceEngine();
    if (window.GazeEngine) window.GazeEngine.stop();
  }

  homeScreen.classList.add('hidden');
  bottomUi.style.display = 'flex';
  setMenuOpen(false);
});

// ホームへ戻るボタン
document.getElementById('btnHome').addEventListener('click', () => {
  isPlaying = false;
  overrideInkPalette = null;
  stopVoiceEngine();
  if (window.GazeEngine) window.GazeEngine.stop();
  setMenuOpen(false);
  hexPanel.classList.remove('show');
  curtainPanel.classList.remove('show');
  removeCurtain();
  bottomUi.style.display = 'none';
  homeScreen.classList.remove('hidden');
});

// プレイ中（メニュー内）：インクを足す（色えらび）ボタン
document.getElementById('btnDrop').addEventListener('click', () => {
  const baseColors = (overrideInkPalette && overrideInkPalette.length > 0)
    ? overrideInkPalette
    : getActivePalette();
  addSelectedColors = [...baseColors];
  document.getElementById('btnAddBlackInk').classList.toggle('active', addSelectedColors.includes('#000000'));
  syncPaletteUI(hexGrid, hexPreview, addSelectedColors);
  curtainPanel.classList.remove('show');
  hexPanel.classList.add('show');
});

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
  if (addSelectedColors.length > 0) {
    overrideInkPalette = [...addSelectedColors];
    if (colorTheme === 'custom') {
      customSelectedColors = [...addSelectedColors];
      syncSharedPaletteUI();
    }
    addMoreDrops(overrideInkPalette, 18);
    showToast('選んだ色に設定しました');
  } else {
    overrideInkPalette = null;
    if (colorTheme === 'custom') {
      customSelectedColors = [];
      syncSharedPaletteUI();
    }
    showToast('色の指定を元に戻しました');
  }
});

// 幕（スクラッチ層）＆ なぞって描く（上描き層）メニュー操作
btnCurtainOpen.addEventListener('click', () => {
  hexPanel.classList.remove('show');
  curtainPickerMode = 'scratch';
  curtainPanelTitle.textContent = '幕（スクラッチ層）の色をえらぼう';
  curtainColorLabel.textContent = '選択中の幕の色：';
  btnApplyCurtain.textContent = 'この色で幕をかける';
  btnApplyCurtain.className = 'ctrl-btn btn-curtain';
  setCurtainPickerColor(curtainColor);
  curtainPanel.classList.add('show');
});

btnPaintOpen.addEventListener('click', () => {
  hexPanel.classList.remove('show');
  curtainPickerMode = 'paint';
  curtainPanelTitle.textContent = '作品の上になぞって描く色をえらぼう';
  curtainColorLabel.textContent = '選択中の描く色：';
  btnApplyCurtain.textContent = 'この色でなぞって描く';
  btnApplyCurtain.className = 'ctrl-btn btn-paint';
  setCurtainPickerColor(curtainColor);
  curtainPanel.classList.add('show');
});

btnCloseCurtain.addEventListener('click', () => {
  curtainPanel.classList.remove('show');
});

btnCurtainWhite.addEventListener('click', () => setCurtainPickerColor('#FFFFFF'));
btnCurtainBlack.addEventListener('click', () => setCurtainPickerColor('#000000'));

btnApplyCurtain.addEventListener('click', () => {
  curtainPanel.classList.remove('show');
  if (curtainPickerMode === 'paint') {
    startPaintLayer(curtainColor);
    showToast('なぞって描くモード！作品の上を描こう');
  } else {
    applyCurtain(curtainColor);
    showToast('幕をかけました！なぞって削ろう');
  }
});

btnCurtainRemove.addEventListener('click', () => {
  const wasPaint = curtainMode === 'paint';
  removeCurtain();
  showToast(wasPaint ? '描いた線を消しました' : '幕をはがしました');
});

curtainOpacitySlider.addEventListener('input', (e) => {
  curtainOpacity = Number(e.target.value) / 100;
  curtainCanvas.style.opacity = curtainOpacity;
});

curtainSizeSlider.addEventListener('input', (e) => {
  curtainBrushScale = Number(e.target.value) / 100;
});

// 画像保存（PNG：幕が出ている場合は下のマーブル模様＋幕を合成保存）
document.getElementById('btnSave').addEventListener('click', () => {
  const link = document.createElement('a');
  link.download = `marble-ink-${Date.now()}.png`;
  if (curtainActive) {
    const outCanvas = document.createElement('canvas');
    outCanvas.width = canvas.width;
    outCanvas.height = canvas.height;
    const outCtx = outCanvas.getContext('2d');
    outCtx.drawImage(canvas, 0, 0);
    outCtx.globalAlpha = curtainOpacity;
    outCtx.drawImage(curtainCanvas, 0, 0);
    link.href = outCanvas.toDataURL('image/png');
  } else {
    link.href = canvas.toDataURL('image/png');
  }
  link.click();
  showToast('画像を保存しました！');
});

// gaze.js との連携用ブリッジ
window.MarbleApp = {
  smearInk,
  scratchCurtainStroke,
  isCurtainActive: () => curtainActive,
  getCurrentBrushRadius,
  getCanvasSize: () => ({ width, height }),
  clearOverlay,
  overlayCanvas,
  overlayCtx,
  showToast,
  isPlaying: () => isPlaying && inputMode === 'gaze',
  isPaletteOpen: () => hexPanel.classList.contains('show') || curtainPanel.classList.contains('show')
};

// 起動
buildAllPalettes();
resize();
