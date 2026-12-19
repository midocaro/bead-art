(function() {
  const gazeVideo = document.getElementById('gazeVideo');
  const gazeCamBox = document.getElementById('gazeCamBox');
  const gazeHud = document.getElementById('gazeHud');
  const gazeDot = document.getElementById('gazeDot');
  const gazeStatusText = document.getElementById('gazeStatusText');
  const gazeFocusOverlay = document.getElementById('gazeFocusOverlay');
  const gazeFocusRing = document.getElementById('gazeFocusRing');
  const gazeFocusMsg = document.getElementById('gazeFocusMsg');

  const gazeMenuControls = document.getElementById('gazeMenuControls');
  const btnGazeStyleToggle = document.getElementById('btnGazeStyleToggle');
  const btnGazePause = document.getElementById('btnGazePause');
  const btnGazeRecalib = document.getElementById('btnGazeRecalib');
  const btnGazeMarkerToggle = document.getElementById('btnGazeMarkerToggle');
  const gazeSensLabel = document.getElementById('gazeSensLabel');
  const gazeSensSlider = document.getElementById('gazeSensSlider');
  const gazeStyleDesc = document.getElementById('gazeStyleDesc');

  let faceLandmarker = null;
  let modelLoadingPromise = null;
  let stream = null;
  let rafId = null;
  let lastVideoTime = -1;
  let lastDetectTimestamp = 0;
  let lastFrameTime = 0;

  let active = false;
  let paused = false;
  let showMarker = true;
  let gazeStyle = 'joystick'; // 'joystick'（じわじわ誘導） | 'direct'（見た場所へ追従・高感度）
  let sensitivity = 1.05;     // スライダー 50〜200 → 0.5〜2.0

  // 0.5秒自動正面合わせ（'idle' | 'waiting' | 'sampling' | 'done'）
  const AUTO_CALIB_DURATION_MS = 500;
  const FACE_LOST_RECALIB_MS = 800;
  let calibState = 'idle';
  let calibStartTime = 0;
  let calibSamplesX = [];
  let calibSamplesY = [];
  let baselineX = 0;
  let baselineY = 0;
  let faceLostSince = 0;

  // 筆・方向ベクトルの状態
  let smoothedRawX = 0;
  let smoothedRawY = 0;
  let brushX = null;
  let brushY = null;
  let joyDirX = 0;
  let joyDirY = 0;

  // 効果音用AudioContext（安全に初期化）
  let cueAudioCtx = null;
  function playTone(freq, durationMs = 90, gainVal = 0.06) {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!cueAudioCtx) cueAudioCtx = new AudioContextClass();
      if (cueAudioCtx.state === 'suspended') cueAudioCtx.resume();
      const osc = cueAudioCtx.createOscillator();
      const gain = cueAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(gainVal, cueAudioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, cueAudioCtx.currentTime + durationMs / 1000);
      osc.connect(gain);
      gain.connect(cueAudioCtx.destination);
      osc.start();
      osc.stop(cueAudioCtx.currentTime + durationMs / 1000);
    } catch (e) {
      // ブラウザの音声制限時は静かにスキップ
    }
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function trimmedMean(arr) {
    if (!arr.length) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    if (sorted.length >= 5) {
      const cut = Math.floor(sorted.length * 0.2);
      const sliced = sorted.slice(cut, sorted.length - cut);
      return sliced.reduce((s, v) => s + v, 0) / sliced.length;
    }
    return sorted.reduce((s, v) => s + v, 0) / sorted.length;
  }

  async function ensureModel() {
    if (faceLandmarker) return faceLandmarker;
    if (!modelLoadingPromise) {
      modelLoadingPromise = (async () => {
        const { FilesetResolver, FaceLandmarker } = await import(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs'
        );
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
        );

        const commonOptions = {
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: true,
          minFaceDetectionConfidence: 0.35,
          minFacePresenceConfidence: 0.35,
          minTrackingConfidence: 0.35
        };
        const modelUrl =
          'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

        try {
          faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: modelUrl, delegate: 'GPU' },
            ...commonOptions
          });
        } catch (gpuErr) {
          console.warn('[GazeEngine] GPU delegate failed, falling back to CPU:', gpuErr);
          faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: modelUrl, delegate: 'CPU' },
            ...commonOptions
          });
        }
        return faceLandmarker;
      })();
    }
    return modelLoadingPromise;
  }

  /**
   * メガネ対応：顔向き（左右・上下）＋ 目の動き（画面端の微細な視線移動も拾いやすく調整）
   */
  function computeRawGazeXY(landmarks, blendshapes) {
    const lm = landmarks;
    const bsMap = {};
    if (blendshapes && blendshapes.categories) {
      for (const c of blendshapes.categories) {
        bsMap[c.categoryName] = c.score;
      }
    }

    // --- 左右 (X)：負=左、正=右 ---
    const leftCheekX = lm[234].x;
    const rightCheekX = lm[454].x;
    const faceWidth = Math.max(0.05, Math.abs(rightCheekX - leftCheekX));
    const faceCenterX = (leftCheekX + rightCheekX) / 2;
    const headYawScore = -((lm[1].x - faceCenterX) / faceWidth) * 2.8;

    const headTiltScore = -((lm[263].y - lm[33].y) / Math.max(0.04, Math.abs(lm[263].x - lm[33].x))) * 0.50;

    // 目の左右（画面端を見るときの眼球移動をしっかり拾う／メガネ反射で値が小さいときは弱める）
    const lookLeft = ((bsMap.eyeLookOutLeft || 0) + (bsMap.eyeLookInRight || 0)) / 2;
    const lookRight = ((bsMap.eyeLookOutRight || 0) + (bsMap.eyeLookInLeft || 0)) / 2;
    const eyeX = (lookRight - lookLeft) * 2.2;
    const eyeWeightX = Math.abs(lookRight - lookLeft) < 0.07 ? 0.18 : 0.48;

    const rawX = clamp(eyeX * eyeWeightX + headYawScore * 0.85 + headTiltScore * 0.20, -1.8, 1.8);

    // --- 上下 (Y)：負=上、正=下 ---
    const foreheadY = lm[10].y;
    const chinY = lm[152].y;
    const faceHeight = Math.max(0.06, Math.abs(chinY - foreheadY));
    const faceCenterY = (foreheadY + chinY) / 2;
    const headPitchScore = ((lm[1].y - faceCenterY) / faceHeight) * 3.6;

    // 目の上下（上下は首より目で追う割合が大きいため、補助をやや強めに）
    const lookUp = ((bsMap.eyeLookUpLeft || 0) + (bsMap.eyeLookUpRight || 0)) / 2;
    const lookDown = ((bsMap.eyeLookDownLeft || 0) + (bsMap.eyeLookDownRight || 0)) / 2;
    const eyeY = (lookDown - lookUp) * 2.2;
    const eyeWeightY = Math.abs(lookDown - lookUp) < 0.07 ? 0.18 : 0.45;

    const rawY = clamp(eyeY * eyeWeightY + headPitchScore * 0.88, -1.8, 1.8);

    return { rawX, rawY };
  }

  function updateGazeStyleUI() {
    const isJoy = gazeStyle === 'joystick';
    btnGazeStyleToggle.textContent = isJoy ? '🧭 じわじわ誘導' : '🎯 見た場所へ追従';
    gazeSensLabel.textContent = isJoy ? '動く速さ' : '反応の強さ';

    document.querySelectorAll('#homeGazeStyleRow .gaze-style-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.gstyle === gazeStyle);
    });

    if (gazeStyleDesc) {
      gazeStyleDesc.textContent = isJoy
        ? '正面から少し視線をずらすだけで四隅までゆっくり進みます（カメラ位置のムラに強い）。スタート後に0.5秒まっすぐ見て開始します。'
        : '画面の見た場所へ筆がゆっくり追いかけてきます（高感度・画面内の視線で四隅まで届きます）。スタート後に0.5秒まっすぐ見て開始します。';
    }
  }

  function resetCalibration() {
    calibState = 'waiting';
    calibStartTime = 0;
    calibSamplesX = [];
    calibSamplesY = [];
    faceLostSince = 0;
    smoothedRawX = 0;
    smoothedRawY = 0;
    joyDirX = 0;
    joyDirY = 0;

    const app = window.MarbleApp;
    if (app) {
      const { width, height } = app.getCanvasSize();
      brushX = width * 0.5;
      brushY = height * 0.5;
      app.clearOverlay();
    }

    gazeFocusOverlay.classList.add('show');
    gazeFocusMsg.textContent = 'ここを見てね';
    gazeFocusRing.style.background = 'conic-gradient(#4f8cff 0deg, rgba(255, 255, 255, 0.28) 0deg)';
    gazeDot.className = 'gaze-dot calibrating';
    gazeStatusText.textContent = '顔を探しています…';
  }

  function updatePauseUI() {
    btnGazePause.textContent = paused ? '再開' : '一時停止';
    btnGazePause.classList.toggle('paused', paused);
    if (paused) {
      gazeDot.className = 'gaze-dot paused';
      gazeStatusText.textContent = '停止中';
      if (window.MarbleApp) window.MarbleApp.clearOverlay();
    }
  }

  function updateMarkerUI() {
    btnGazeMarkerToggle.textContent = showMarker ? 'マーカー: ON' : 'マーカー: OFF';
    btnGazeMarkerToggle.classList.toggle('off', !showMarker);
    if (!showMarker && window.MarbleApp) {
      window.MarbleApp.clearOverlay();
    }
  }

  function drawGazeMarker(cx, cy, vx = 0, vy = 0) {
    const app = window.MarbleApp;
    if (!app) return;
    app.clearOverlay();
    if (!showMarker) return;

    const { width, height } = app.getCanvasSize();
    if (width <= 0 || height <= 0) return;

    const sx = (cx / width) * app.overlayCanvas.width;
    const sy = (cy / height) * app.overlayCanvas.height;
    const ctx = app.overlayCtx;
    const movingMag = Math.hypot(vx, vy);

    ctx.save();

    // じわじわ誘導モードで進行中は、進行方向の小さなガイド矢印を表示
    if (gazeStyle === 'joystick' && movingMag > 0.08) {
      const angle = Math.atan2(vy, vx);
      const tipDist = 26 + Math.min(14, movingMag * 14);
      const ax = sx + Math.cos(angle) * tipDist;
      const ay = sy + Math.sin(angle) * tipDist;

      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ax, ay);
      ctx.strokeStyle = 'rgba(17, 24, 39, 0.55)';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // ふんわりした半透明の輪
    ctx.beginPath();
    ctx.arc(sx, sy, 22, 0, Math.PI * 2);
    ctx.fillStyle = gazeStyle === 'joystick'
      ? (movingMag > 0.08 ? 'rgba(20, 184, 166, 0.28)' : 'rgba(20, 184, 166, 0.14)')
      : 'rgba(79, 140, 255, 0.22)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.stroke();

    // 中心の小さなドット（黒枠＋白丸でどの背景でも見やすい）
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#111827';
    ctx.stroke();

    ctx.restore();
  }

  function applyBrushStroke(prevX, prevY, nextX, nextY) {
    const app = window.MarbleApp;
    if (!app) return;
    const { width } = app.getCanvasSize();
    const moveDist = Math.hypot(nextX - prevX, nextY - prevY);
    if (moveDist < 0.5) return;

    const radius = app.getCurrentBrushRadius();
    const scale = width / window.innerWidth;
    const stepSize = Math.max(4, radius * scale * 0.25);
    const steps = Math.max(1, Math.min(10, Math.ceil(moveDist / stepSize)));

    for (let s = 1; s <= steps; s++) {
      const t0 = (s - 1) / steps;
      const t1 = s / steps;
      const x0 = prevX + (nextX - prevX) * t0;
      const y0 = prevY + (nextY - prevY) * t0;
      const x1 = prevX + (nextX - prevX) * t1;
      const y1 = prevY + (nextY - prevY) * t1;
      app.smearInk(x0, y0, x1, y1, radius, 0.86);
    }
  }

  function gazeLoop() {
    const app = window.MarbleApp;
    if (!active || !app || !app.isPlaying()) return;

    const now = performance.now();
    const dt = lastFrameTime ? Math.min(0.06, Math.max(0.008, (now - lastFrameTime) / 1000)) : 0.016;
    lastFrameTime = now;

    if (paused || app.isPaletteOpen()) {
      gazeFocusOverlay.classList.remove('show');
      if (paused) {
        gazeDot.className = 'gaze-dot paused';
        gazeStatusText.textContent = '停止中';
      } else {
        gazeDot.className = 'gaze-dot';
        gazeStatusText.textContent = '色えらび中';
      }
      app.clearOverlay();
      rafId = requestAnimationFrame(gazeLoop);
      return;
    }

    if (
      faceLandmarker &&
      gazeVideo.readyState >= 2 &&
      gazeVideo.videoWidth > 0 &&
      gazeVideo.videoHeight > 0 &&
      gazeVideo.currentTime !== lastVideoTime
    ) {
      lastVideoTime = gazeVideo.currentTime;
      const ts = Math.max(lastDetectTimestamp + 1, Math.round(now));
      lastDetectTimestamp = ts;

      let result = null;
      try {
        result = faceLandmarker.detectForVideo(gazeVideo, ts);
      } catch (detErr) {
        console.error('[GazeEngine] detectForVideo error:', detErr);
      }

      if (result && result.faceLandmarks && result.faceLandmarks.length > 0) {
        faceLostSince = 0;
        const lm = result.faceLandmarks[0];
        const bs = (result.faceBlendshapes && result.faceBlendshapes[0]) || null;
        const { rawX, rawY } = computeRawGazeXY(lm, bs);

        if (calibState === 'waiting') {
          calibState = 'sampling';
          calibStartTime = now;
          calibSamplesX = [rawX];
          calibSamplesY = [rawY];
          gazeFocusOverlay.classList.add('show');
          gazeFocusMsg.textContent = 'そのまま まっすぐ！';
          gazeDot.className = 'gaze-dot calibrating';
          gazeStatusText.textContent = '正面合わせ中…';
          playTone(520, 80, 0.05);
        } else if (calibState === 'sampling') {
          calibSamplesX.push(rawX);
          calibSamplesY.push(rawY);
          const elapsed = now - calibStartTime;
          const progress = clamp(elapsed / AUTO_CALIB_DURATION_MS, 0, 1);
          const deg = Math.round(progress * 360);
          gazeFocusRing.style.background = `conic-gradient(#4f8cff ${deg}deg, rgba(255, 255, 255, 0.28) ${deg}deg)`;

          if (elapsed >= AUTO_CALIB_DURATION_MS && calibSamplesX.length >= 3) {
            baselineX = trimmedMean(calibSamplesX);
            baselineY = trimmedMean(calibSamplesY);
            smoothedRawX = 0;
            smoothedRawY = 0;
            joyDirX = 0;
            joyDirY = 0;
            calibState = 'done';
            gazeFocusOverlay.classList.remove('show');
            gazeDot.className = 'gaze-dot active';
            gazeStatusText.textContent = gazeStyle === 'joystick' ? '視線誘導中' : '視線追従中';
            playTone(780, 130, 0.06);

            const { width, height } = app.getCanvasSize();
            brushX = width * 0.5;
            brushY = height * 0.5;
          }
        } else if (calibState === 'done') {
          const relX = clamp(rawX - baselineX, -1.2, 1.2);
          const relY = clamp(rawY - baselineY, -1.2, 1.2);

          // 一次スムージング（細かいブレを吸収）
          smoothedRawX = smoothedRawX * 0.72 + relX * 0.28;
          smoothedRawY = smoothedRawY * 0.72 + relY * 0.28;

          const { width, height } = app.getCanvasSize();
          if (brushX === null || brushY === null) {
            brushX = width * 0.5;
            brushY = height * 0.5;
          }

          if (gazeStyle === 'joystick') {
            // =========================================
            // 方式A：🧭 じわじわ誘導（ジョイスティック方式）
            // 正面から少しずらした方向へ筆がゆっくり進み続け、正面に戻すと止まる
            // =========================================
            const deadX = 0.055;
            const deadY = 0.045;
            const spanX = 0.22;
            const spanY = 0.17;

            let nx = 0;
            if (Math.abs(smoothedRawX) > deadX) {
              nx = Math.sign(smoothedRawX) * clamp((Math.abs(smoothedRawX) - deadX) / spanX, 0, 1);
            }
            let ny = 0;
            if (Math.abs(smoothedRawY) > deadY) {
              ny = Math.sign(smoothedRawY) * clamp((Math.abs(smoothedRawY) - deadY) / spanY, 0, 1);
            }

            // 速度ベクトルも滑らかに加減速させる
            joyDirX = joyDirX * 0.78 + nx * 0.22;
            joyDirY = joyDirY * 0.78 + ny * 0.22;

            const mag = Math.hypot(joyDirX, joyDirY);
            gazeDot.className = 'gaze-dot active';
            gazeStatusText.textContent = mag > 0.08 ? '視線誘導中' : 'まんなか（停止）';
          } else {
            // =========================================
            // 方式B：🎯 見た場所へ追従（高感度版・画面内の視線で四隅まで届く）
            // =========================================
            gazeDot.className = 'gaze-dot active';
            gazeStatusText.textContent = '視線追従中';
          }
        }
      } else {
        joyDirX *= 0.8;
        joyDirY *= 0.8;
        if (calibState === 'sampling') {
          resetCalibration();
        } else if (calibState === 'done') {
          if (!faceLostSince) faceLostSince = now;
          gazeDot.className = 'gaze-dot';
          gazeStatusText.textContent = '顔が外れました';
          if (now - faceLostSince >= FACE_LOST_RECALIB_MS) {
            resetCalibration();
          }
        }
      }
    }

    // 毎フレーム（60fps相当）で筆を滑らかに動かす（カメラFPSが低くてもカクカクしない）
    if (calibState === 'done' && !faceLostSince) {
      const { width, height } = app.getCanvasSize();
      if (brushX === null || brushY === null) {
        brushX = width * 0.5;
        brushY = height * 0.5;
      }

      if (gazeStyle === 'joystick') {
        const mag = Math.hypot(joyDirX, joyDirY);
        if (mag > 0.04) {
          const prevX = brushX;
          const prevY = brushY;
          // 1秒あたり画面短辺の約34% × 感度スライダー でゆっくり進む
          const maxSpeedPerSec = Math.min(width, height) * 0.34 * sensitivity;
          const speedScale = Math.pow(Math.min(1, mag), 1.05);
          const dirX = joyDirX / mag;
          const dirY = joyDirY / mag;

          brushX = clamp(brushX + dirX * maxSpeedPerSec * speedScale * dt, 8, width - 8);
          brushY = clamp(brushY + dirY * maxSpeedPerSec * speedScale * dt, 8, height - 8);

          applyBrushStroke(prevX, prevY, brushX, brushY);
        }
        drawGazeMarker(brushX, brushY, joyDirX, joyDirY);
      } else {
        // 高感度「見た場所へ追従」：従来の約2.3倍敏感にし、画面内の視線だけで四隅まで到達
        const rangeX = 0.19 / sensitivity;
        const rangeY = 0.15 / sensitivity;
        const normX = clamp(smoothedRawX / rangeX, -1, 1);
        const normY = clamp(smoothedRawY / rangeY, -1, 1);

        // 端まで気持ちよく伸びるカーブ
        const easedX = Math.sign(normX) * Math.pow(Math.abs(normX), 0.78);
        const easedY = Math.sign(normY) * Math.pow(Math.abs(normY), 0.78);

        const targetX = clamp((0.5 + easedX * 0.49) * width, 8, width - 8);
        const targetY = clamp((0.5 + easedY * 0.49) * height, 8, height - 8);

        const dx = targetX - brushX;
        const dy = targetY - brushY;
        const dist = Math.hypot(dx, dy);

        const deadZone = Math.min(width, height) * 0.014;
        if (dist > deadZone) {
          const prevX = brushX;
          const prevY = brushY;
          // フレームレートに依存しないゆっくり追従（60fps時およそ0.06相当）
          const followFactor = 1 - Math.exp(-3.8 * dt);
          brushX += dx * followFactor;
          brushY += dy * followFactor;

          applyBrushStroke(prevX, prevY, brushX, brushY);
        }
        drawGazeMarker(brushX, brushY, 0, 0);
      }
    }

    rafId = requestAnimationFrame(gazeLoop);
  }

  async function start() {
    const app = window.MarbleApp;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (app) app.showToast('このブラウザはカメラ入力に対応していません', true);
        return false;
      }

      gazeHud.classList.add('show');
      gazeDot.className = 'gaze-dot calibrating';
      gazeStatusText.textContent = 'カメラ準備中…';

      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
        audio: false
      });

      gazeVideo.srcObject = stream;
      gazeVideo.setAttribute('playsinline', 'true');
      gazeVideo.muted = true;
      gazeCamBox.classList.add('show');
      await gazeVideo.play();

      gazeStatusText.textContent = '視線AI読込中…';
      await ensureModel();

      active = true;
      paused = false;
      lastVideoTime = -1;
      lastDetectTimestamp = 0;
      lastFrameTime = 0;
      updatePauseUI();
      updateMarkerUI();
      updateGazeStyleUI();
      gazeMenuControls.classList.add('show');

      resetCalibration();
      gazeLoop();
      return true;
    } catch (err) {
      console.error('[GazeEngine]', err);
      stop();
      if (app) {
        if (location.protocol === 'file:') {
          app.showToast('ローカルファイルではカメラが使えません。GitHub Pages(HTTPS)で開いてください', true);
        } else if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
          app.showToast('カメラの使用が許可されませんでした。ブラウザの設定を確認してください', true);
        } else {
          app.showToast('視線入力の起動に失敗しました: ' + (err && err.message ? err.message : '通信環境を確認してください'), true);
        }
      }
      return false;
    }
  }

  function stop() {
    active = false;
    paused = false;
    calibState = 'idle';
    joyDirX = 0;
    joyDirY = 0;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
      stream = null;
    }
    gazeVideo.srcObject = null;
    gazeCamBox.classList.remove('show');
    gazeHud.classList.remove('show');
    gazeFocusOverlay.classList.remove('show');
    gazeMenuControls.classList.remove('show');
    if (window.MarbleApp) window.MarbleApp.clearOverlay();
  }

  window.addEventListener('orientationchange', () => {
    if (active) {
      setTimeout(() => {
        if (active) resetCalibration();
      }, 300);
    }
  });

  // ホーム画面での視線方式切替
  document.querySelectorAll('#homeGazeStyleRow .gaze-style-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      gazeStyle = btn.dataset.gstyle;
      updateGazeStyleUI();
    });
  });

  // プレイ中（3タップメニュー内）での視線方式切替
  btnGazeStyleToggle.addEventListener('click', () => {
    gazeStyle = gazeStyle === 'joystick' ? 'direct' : 'joystick';
    joyDirX = 0;
    joyDirY = 0;
    updateGazeStyleUI();
    if (window.MarbleApp) {
      window.MarbleApp.showToast(
        gazeStyle === 'joystick'
          ? '🧭 じわじわ誘導モードに切り替えました'
          : '🎯 見た場所へ追従（高感度）に切り替えました'
      );
    }
  });

  btnGazePause.addEventListener('click', () => {
    paused = !paused;
    updatePauseUI();
  });

  btnGazeRecalib.addEventListener('click', () => {
    if (!active) return;
    paused = false;
    updatePauseUI();
    resetCalibration();
  });

  btnGazeMarkerToggle.addEventListener('click', () => {
    showMarker = !showMarker;
    updateMarkerUI();
  });

  gazeSensSlider.addEventListener('input', (e) => {
    sensitivity = Number(e.target.value) / 100;
  });

  updateGazeStyleUI();

  window.GazeEngine = {
    start,
    stop,
    resetCalibration
  };
})();
