/**
 * Hands-Free Laptop Webcam Head-Aim & Head-Tilt Controller for Preschoolers (4-5yo).
 *
 * Engineered to work effortlessly whether the child or parent:
 *   1. Tilts their head ear-to-shoulder (roll),
 *   2. Turns their head toward the left/right card (yaw), OR
 *   3. Leans their head sideways left/right inside the camera frame (shift).
 *
 * Dual-engine with automatic GPU -> CPU fallback:
 * - Primary: MediaPipe FaceLandmarker (ESM CDN) fusing roll + yaw + horizontal head shift
 *   around an auto-centered session neutral baseline. If WebGL/GPU throws at runtime,
 *   automatically downgrades to CPU WASM delegate instead of stalling with noface!
 * - Instant Offline Fallback: Sliding-window peak-density face tracker (ignores static
 *   warm walls/furniture by locking onto the moving foreground head band).
 *
 * 100% local in-browser processing — never uploads camera frames.
 */

const MEDIAPIPE_BUNDLE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs';
const MEDIAPIPE_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const MEDIAPIPE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const STORAGE_FLIP = 'vtbn_cam_flip_lr';
const STORAGE_SENS = 'vtbn_cam_sensitivity'; // 'normal' | 'high'

const PRESETS = {
  normal: { enter: 9.0, exit: 4.5, rollWeight: 1.0, yawWeight: 0.9, shiftWeight: 0.95 },
  high: { enter: 6.2, exit: 3.0, rollWeight: 1.15, yawWeight: 1.15, shiftWeight: 1.2 },
};

const MAX_VISUAL_SCORE = 22;
const EMA_ALPHA = 0.42;

function median(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class CameraTiltController {
  constructor() {
    this.stream = null;
    this.videoEl = null;
    this.workCanvas = null;
    this.workCtx = null;
    this.running = false;
    this.rafId = null;
    this.mode = 'off'; // 'off' | 'mediapipe' | 'centroid' | 'denied'
    this.status = 'idle'; // 'idle' | 'starting' | 'ready' | 'noface' | 'fallback' | 'denied'

    this.landmarker = null;
    this.landmarkerDelegate = null;
    this.landmarkerLoading = false;
    this.mpFailStreak = 0;
    this.lastMpTs = 0;
    this.lastVideoTime = -1;
    this.lastFrameTs = 0;
    this.startSeq = 0;
    this.calTimerId = null;
    this.calResolve = null;

    // User-tunable direction & sensitivity
    this.flipLR = localStorage.getItem(STORAGE_FLIP) === '1';
    const savedSens = localStorage.getItem(STORAGE_SENS);
    this.sensitivity = savedSens === 'high' ? 'high' : 'normal';

    // Session neutral pose baselines (always auto-seeded fresh per session so chair height/angle never drifts)
    this.baseRollDeg = 0;
    this.baseYawRatio = 0;
    this.baseHeadX = 0.5;
    this.baseCentroidX = 0.5;
    this.mpBaselineReady = false;
    this.centroidBaselineReady = false;
    this.autoSeedSamples = [];

    // Fallback temporal tracking state
    this.prevGray = null;
    this.trackedCx = 0.5;
    this.trackedCy = 0.42;

    // Signal filtering state
    this.recentScores = [];
    this.emaScore = 0;
    this.currentSide = 'center';
    this.lastFaceAt = 0;
    this.calibrating = false;
    this.calSamples = [];

    // Listeners
    this.listeners = { lean: new Set(), status: new Set() };
  }

  getThresholds() {
    return PRESETS[this.sensitivity] || PRESETS.normal;
  }

  setFlipLR(flipped) {
    this.flipLR = Boolean(flipped);
    localStorage.setItem(STORAGE_FLIP, this.flipLR ? '1' : '0');
    this.recentScores = [];
    this.emaScore = 0;
    this.currentSide = 'center';
    return this.flipLR;
  }

  toggleFlipLR() {
    return this.setFlipLR(!this.flipLR);
  }

  setSensitivity(level) {
    this.sensitivity = level === 'high' ? 'high' : 'normal';
    localStorage.setItem(STORAGE_SENS, this.sensitivity);
    this.recentScores = [];
    return this.sensitivity;
  }

  toggleSensitivity() {
    return this.setSensitivity(this.sensitivity === 'high' ? 'normal' : 'high');
  }

  on(event, fn) {
    if (this.listeners[event]) this.listeners[event].add(fn);
    return () => this.off(event, fn);
  }

  off(event, fn) {
    if (this.listeners[event]) this.listeners[event].delete(fn);
  }

  _emit(event, payload) {
    if (!this.listeners[event]) return;
    this.listeners[event].forEach((fn) => {
      try {
        fn(payload);
      } catch {}
    });
  }

  _setStatus(next) {
    if (this.status === next) return;
    this.status = next;
    this._emit('status', { status: next, mode: this.mode });
  }

  _resetSessionBaselines() {
    this.baseRollDeg = 0;
    this.baseYawRatio = 0;
    this.baseHeadX = 0.5;
    this.baseCentroidX = 0.5;
    this.mpBaselineReady = false;
    this.centroidBaselineReady = false;
    this.autoSeedSamples = [];
    this.prevGray = null;
    this.trackedCx = 0.5;
    this.trackedCy = 0.42;
    this.recentScores = [];
    this.emaScore = 0;
    this.currentSide = 'center';
  }

  async start(videoEl) {
    this.videoEl = videoEl;
    if (this.stream && this.running) {
      if (this.videoEl && this.videoEl.srcObject !== this.stream) {
        this.videoEl.srcObject = this.stream;
        await this.videoEl.play().catch(() => {});
      }
      this._emit('status', { status: this.status, mode: this.mode });
      return true;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.mode = 'denied';
      this._setStatus('denied');
      return false;
    }

    const mySeq = ++this.startSeq;
    this._setStatus('starting');
    let nextStream;
    try {
      nextStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 24, max: 30 },
        },
        audio: false,
      });
    } catch {
      if (mySeq === this.startSeq) {
        this.mode = 'denied';
        this._setStatus('denied');
      }
      return false;
    }

    if (mySeq !== this.startSeq) {
      nextStream.getTracks().forEach((t) => t.stop());
      return false;
    }

    this.stream = nextStream;
    if (this.videoEl) {
      this.videoEl.srcObject = this.stream;
      this.videoEl.muted = true;
      this.videoEl.playsInline = true;
      await this.videoEl.play().catch(() => {});
    }
    if (mySeq !== this.startSeq) {
      nextStream.getTracks().forEach((t) => t.stop());
      if (this.stream === nextStream) {
        this.stream = null;
      }
      return false;
    }

    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.workCanvas = document.createElement('canvas');
    this.workCanvas.width = 120;
    this.workCanvas.height = 90;
    this.workCtx = this.workCanvas.getContext('2d', { willReadFrequently: true });

    this._resetSessionBaselines();
    this.running = true;
    this.mpFailStreak = 0;
    this.lastVideoTime = -1;
    this.lastFaceAt = performance.now();
    this.mode = this.landmarker ? 'mediapipe' : 'centroid';
    this._setStatus(this.landmarker ? 'ready' : 'fallback');

    this._loadMediaPipeAsync(false);
    this._loop();
    return true;
  }

  attachVideo(videoEl) {
    this.videoEl = videoEl;
    if (this.stream && this.videoEl) {
      this.videoEl.srcObject = this.stream;
      this.videoEl.muted = true;
      this.videoEl.playsInline = true;
      this.videoEl.play().catch(() => {});
    }
  }

  _finishCalibration(ok = false) {
    if (this.calTimerId) {
      clearTimeout(this.calTimerId);
      this.calTimerId = null;
    }
    this.calibrating = false;
    this.calSamples = [];
    const res = this.calResolve;
    this.calResolve = null;
    if (typeof res === 'function') res(ok);
  }

  stop() {
    this.startSeq += 1;
    this.running = false;
    this._finishCalibration(false);
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
    this._resetSessionBaselines();
    this.mode = 'off';
    this._setStatus('idle');
  }

  /**
   * Fast manual re-centering (default 600 ms): locks current head roll, yaw, and position as 0.
   */
  calibrate(durationMs = 600) {
    this._finishCalibration(false);
    return new Promise((resolve) => {
      if (!this.running) {
        this._resetSessionBaselines();
        resolve(false);
        return;
      }
      const seq = this.startSeq;
      this.calibrating = true;
      this.calSamples = [];
      this.calResolve = resolve;
      this.calTimerId = setTimeout(() => {
        this.calTimerId = null;
        const samples = this.calSamples;
        this.calibrating = false;
        this.calSamples = [];
        let applied = false;
        if (seq === this.startSeq && this.running && samples.length >= 2) {
          this._applyBaselineSamples(samples);
          applied = true;
        } else if (seq === this.startSeq && this.running) {
          // If face wasn't visible during manual click, arm fresh auto-seed on next visible frames
          this.mpBaselineReady = false;
          this.centroidBaselineReady = false;
          this.autoSeedSamples = [];
        }
        this.recentScores = [];
        this.emaScore = 0;
        this.currentSide = 'center';
        const res = this.calResolve;
        this.calResolve = null;
        if (typeof res === 'function') res(applied);
      }, durationMs);
    });
  }

  _applyBaselineSamples(samples) {
    const mpSamples = samples.filter((s) => s.kind === 'mediapipe');
    if (mpSamples.length >= 2) {
      this.baseRollDeg = clamp(median(mpSamples.map((s) => s.rollRawDeg)), -24, 24);
      this.baseYawRatio = clamp(median(mpSamples.map((s) => s.yawRatio)), -0.35, 0.35);
      this.baseHeadX = clamp(median(mpSamples.map((s) => s.headX)), 0.12, 0.88);
      this.mpBaselineReady = true;
      return;
    }
    const cSamples = samples.filter((s) => s.kind === 'centroid');
    if (cSamples.length >= 2) {
      this.baseCentroidX = clamp(median(cSamples.map((s) => s.cxNorm)), 0.12, 0.88);
      this.centroidBaselineReady = true;
    }
  }

  async _loadMediaPipeAsync(forceCpu = false) {
    if (this.landmarkerLoading) return;
    if (this.landmarker && !forceCpu) return;
    this.landmarkerLoading = true;
    try {
      const vision = await import(/* @vite-ignore */ MEDIAPIPE_BUNDLE);
      const { FaceLandmarker, FilesetResolver } = vision;
      const fileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM);
      const delegates = forceCpu ? ['CPU'] : ['GPU', 'CPU'];
      let created = null;
      let usedDelegate = null;
      for (const del of delegates) {
        try {
          created = await FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: MEDIAPIPE_MODEL, delegate: del },
            runningMode: 'VIDEO',
            numFaces: 1,
            minFaceDetectionConfidence: 0.45,
            minFacePresenceConfidence: 0.45,
            minTrackingConfidence: 0.45,
          });
          usedDelegate = del;
          break;
        } catch {}
      }
      if (!created) throw new Error('FaceLandmarker unavailable');
      if (this.landmarker && typeof this.landmarker.close === 'function') {
        try {
          this.landmarker.close();
        } catch {}
      }
      this.landmarker = created;
      this.landmarkerDelegate = usedDelegate;
      this.mpFailStreak = 0;

      if (this.running) {
        this.mode = 'mediapipe';
        this.mpBaselineReady = false;
        this.autoSeedSamples = [];
        this.recentScores = [];
        this.emaScore = 0;
        this.currentSide = 'center';
        this._setStatus('ready');
      }
    } catch {
      if (this.running) {
        this.mode = 'centroid';
        this._setStatus('fallback');
      }
    } finally {
      this.landmarkerLoading = false;
    }
  }

  _detectMediaPipe(nowMs) {
    if (!this.landmarker || !this.videoEl || this.videoEl.readyState < 2) return null;
    const vw = this.videoEl.videoWidth || 0;
    const vh = this.videoEl.videoHeight || 0;
    if (vw < 32 || vh < 32) return null;

    // Strictly increasing integer timestamp required by MediaPipe VIDEO mode
    const ts = Math.max(this.lastMpTs + 1, Math.round(nowMs));
    this.lastMpTs = ts;

    let res;
    try {
      res = this.landmarker.detectForVideo(this.videoEl, ts);
      this.mpFailStreak = 0;
    } catch {
      this.mpFailStreak += 1;
      // If GPU WebGL delegate throws at runtime (common on macOS Safari/Chrome), discard failed instance and downgrade to CPU!
      if (this.mpFailStreak >= 3) {
        const wasGpu = this.landmarkerDelegate === 'GPU';
        if (this.landmarker && typeof this.landmarker.close === 'function') {
          try {
            this.landmarker.close();
          } catch {}
        }
        this.landmarker = null;
        this.landmarkerDelegate = null;
        this.mode = 'centroid';
        this._setStatus('fallback');
        if (wasGpu && !this.landmarkerLoading) {
          this._loadMediaPipeAsync(true);
        }
      }
      return null;
    }

    const lm = res?.faceLandmarks?.[0];
    if (!lm || lm.length < 264) return { score: 0, faceFound: false };

    // MediaPipe FaceMesh landmarks (raw unmirrored camera frame):
    // 33 = subject's RIGHT eye outer corner (smaller x in raw frame)
    // 263 = subject's LEFT eye outer corner (larger x in raw frame)
    // 1 = nose tip
    const pR = lm[33];
    const pL = lm[263];
    const nose = lm[1] || { x: (pR.x + pL.x) / 2, y: (pR.y + pL.y) / 2 };

    const dx = (pL.x - pR.x) * vw;
    const dy = (pL.y - pR.y) * vh;
    const eyeSpanPx = Math.hypot(dx, dy);
    if (eyeSpanPx < 14) return { score: 0, faceFound: false };

    // 1. Roll angle (ear-to-shoulder tilt) in true geometric degrees
    const rollRawDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    // 2. Yaw ratio (turning head to look at LEFT/RIGHT card)
    const eyeMidX = (pL.x + pR.x) / 2;
    const yawRatio = ((nose.x - eyeMidX) * vw) / eyeSpanPx;
    // 3. Horizontal head center in raw frame (leaning whole head LEFT/RIGHT)
    const headX = (pL.x + pR.x + nose.x) / 3;

    const rawPose = { kind: 'mediapipe', rollRawDeg, yawRatio, headX };
    if (this.calibrating) {
      this.calSamples.push(rawPose);
    } else if (!this.mpBaselineReady) {
      // Auto-center seamlessly on the first 5 stable frames so child never gets stuck uncalibrated
      this.autoSeedSamples.push(rawPose);
      if (this.autoSeedSamples.length >= 5) {
        this._applyBaselineSamples(this.autoSeedSamples);
        this.autoSeedSamples = [];
      }
    }

    const seeding = this.calibrating || !this.mpBaselineReady;
    // All 3 signals share exact mirrored user coordinates: negative = user's LEFT, positive = user's RIGHT
    const rollDeg = -(rollRawDeg - this.baseRollDeg);
    const yawDeg = -(yawRatio - this.baseYawRatio) * 52;
    const shiftDeg = -(headX - this.baseHeadX) * 135;

    const p = this.getThresholds();
    let combined = seeding ? 0 : rollDeg * p.rollWeight + yawDeg * p.yawWeight + shiftDeg * p.shiftWeight;
    if (this.flipLR) combined = -combined;

    // Very gentle drift adaptation ONLY when head is clearly near center (prevents long-session posture drift)
    if (!seeding && Math.abs(combined) < 3.5) {
      this.baseHeadX = this.baseHeadX * 0.992 + headX * 0.008;
      this.baseRollDeg = this.baseRollDeg * 0.995 + rollRawDeg * 0.005;
    }

    // Map raw video coordinates to exact 1:1 object-fit:cover square overlay coordinates
    const aspect = vw / vh;
    const mapX = (rx) => {
      const mx = this.flipLR ? rx : 1 - rx;
      return aspect > 1 ? (mx - 0.5) * aspect + 0.5 : mx;
    };
    const mapY = (ry) => (aspect < 1 ? (ry - 0.5) / aspect + 0.5 : ry);

    const overlay = {
      noseX: mapX(nose.x),
      noseY: mapY(nose.y),
      eyeLx: mapX(pL.x),
      eyeLy: mapY(pL.y),
      eyeRx: mapX(pR.x),
      eyeRy: mapY(pR.y),
      centerX: mapX(seeding ? headX : this.baseHeadX),
      rollDeg,
      yawDeg,
      shiftDeg,
    };

    return { score: combined, faceFound: true, seeding, overlay };
  }

  /**
   * Peak-window skin + motion fallback tracker:
   * Finds the highest-density face column near the previously tracked head position,
   * so static warm walls/curtains at the edges never pin the cursor to one side!
   */
  _detectCentroidFallback() {
    if (!this.workCtx || !this.videoEl || this.videoEl.readyState < 2) return null;
    const w = this.workCanvas.width;
    const h = this.workCanvas.height;
    this.workCtx.drawImage(this.videoEl, 0, 0, w, h);
    const data = this.workCtx.getImageData(0, 0, w, h).data;

    const colWeights = new Float32Array(w);
    const colY = new Float32Array(w);
    const curGray = new Uint8Array(w * h);

    const minY = Math.floor(h * 0.08);
    const maxY = Math.floor(h * 0.78);
    let totalSkin = 0;

    for (let y = minY; y < maxY; y += 2) {
      for (let x = 6; x < w - 6; x += 2) {
        const idx = y * w + x;
        const i = idx * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const gray = (r * 77 + g * 150 + b * 29) >> 8;
        curGray[idx] = gray;

        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
        const isSkin = r > 58 && g > 36 && b > 20 && r > g && cr >= 132 && cr <= 176 && cb >= 76 && cb <= 129;
        if (!isSkin) continue;

        // Floor proximity weight at 0.35 so fast head moves reacquire immediately, while strong motion beats static walls
        const nx = x / w;
        const distFromTracked = Math.abs(nx - this.trackedCx);
        const proxWeight = 0.35 + 0.65 * Math.exp(-(distFromTracked * distFromTracked) / 0.16);
        const motionBoost = this.prevGray && Math.abs(gray - this.prevGray[idx]) > 14 ? 2.8 : 1.0;
        const wt = proxWeight * motionBoost;
        colWeights[x] += wt;
        colY[x] += y * wt;
        totalSkin += 1;
      }
    }
    this.prevGray = curGray;

    if (totalSkin < 22) return { score: 0, faceFound: false };

    // Sliding window (width ~22% of frame = head width) finds the densest head cluster
    const winHalf = Math.floor(w * 0.11);
    let bestScore = -1;
    let bestCenter = Math.floor(w * 0.5);
    let bestY = h * 0.42;

    for (let cx = winHalf + 6; cx < w - winHalf - 6; cx += 2) {
      let sumW = 0;
      let sumX = 0;
      let sumYw = 0;
      for (let k = cx - winHalf; k <= cx + winHalf; k += 2) {
        const wt = colWeights[k];
        if (wt > 0) {
          sumW += wt;
          sumX += k * wt;
          sumYw += colY[k];
        }
      }
      if (sumW > bestScore) {
        bestScore = sumW;
        bestCenter = sumW > 0 ? sumX / sumW : cx;
        bestY = sumW > 0 ? sumYw / sumW : h * 0.42;
      }
    }

    if (bestScore < 6) return { score: 0, faceFound: false };

    const cxNorm = clamp(bestCenter / w, 0.08, 0.92);
    const cyNorm = clamp(bestY / h, 0.12, 0.78);
    this.trackedCx = this.trackedCx * 0.65 + cxNorm * 0.35;
    this.trackedCy = this.trackedCy * 0.65 + cyNorm * 0.35;

    const rawPose = { kind: 'centroid', cxNorm };
    if (this.calibrating) {
      this.calSamples.push(rawPose);
    } else if (!this.centroidBaselineReady) {
      this.autoSeedSamples.push(rawPose);
      if (this.autoSeedSamples.length >= 5) {
        this._applyBaselineSamples(this.autoSeedSamples);
        this.autoSeedSamples = [];
      }
    }

    const seeding = this.calibrating || !this.centroidBaselineReady;
    const p = this.getThresholds();
    let score = seeding ? 0 : (this.baseCentroidX - cxNorm) * 150 * p.shiftWeight;
    if (this.flipLR) score = -score;

    const vw = this.videoEl.videoWidth || w;
    const vh = this.videoEl.videoHeight || h;
    const aspect = vw / vh;
    const mapX = (rx) => {
      const mx = this.flipLR ? rx : 1 - rx;
      return aspect > 1 ? (mx - 0.5) * aspect + 0.5 : mx;
    };
    const mapY = (ry) => (aspect < 1 ? (ry - 0.5) / aspect + 0.5 : ry);
    const overlay = {
      noseX: mapX(cxNorm),
      noseY: mapY(cyNorm),
      centerX: mapX(seeding ? cxNorm : this.baseCentroidX),
    };

    return { score, faceFound: true, seeding, overlay };
  }

  _loop() {
    if (!this.running) return;
    this.rafId = requestAnimationFrame((now) => {
      // ~22 fps (45 ms) — responsive yet cool on laptops
      if (now - this.lastFrameTs >= 44) {
        this.lastFrameTs = now;
        const sample =
          this.mode === 'mediapipe'
            ? this._detectMediaPipe(now) || { score: 0, faceFound: false }
            : this._detectCentroidFallback() || { score: 0, faceFound: false };

        if (sample.faceFound) {
          this.lastFaceAt = now;
          if (this.status === 'noface') {
            this._setStatus(this.mode === 'mediapipe' ? 'ready' : 'fallback');
          }
          const isCalibrating = Boolean(sample.seeding || this.calibrating);
          if (isCalibrating) {
            this.recentScores = [];
            this.emaScore = 0;
            this.currentSide = 'center';
          } else {
            this.recentScores.push(sample.score);
            if (this.recentScores.length > 4) this.recentScores.shift();
            const med = median(this.recentScores);
            this.emaScore = EMA_ALPHA * med + (1 - EMA_ALPHA) * this.emaScore;

            const { enter, exit } = this.getThresholds();
            if (this.currentSide === 'center') {
              if (this.emaScore <= -enter) this.currentSide = 'left';
              else if (this.emaScore >= enter) this.currentSide = 'right';
            } else if (this.currentSide === 'left') {
              if (this.emaScore >= enter) this.currentSide = 'right';
              else if (this.emaScore > -exit) this.currentSide = 'center';
            } else if (this.currentSide === 'right') {
              if (this.emaScore <= -enter) this.currentSide = 'left';
              else if (this.emaScore < exit) this.currentSide = 'center';
            }
          }

          this._emit('lean', {
            deg: this.emaScore,
            normalized: clamp(this.emaScore / MAX_VISUAL_SCORE, -1, 1),
            thresholdNorm: clamp(this.getThresholds().enter / MAX_VISUAL_SCORE, 0.15, 0.85),
            side: this.currentSide,
            faceFound: true,
            mode: this.mode,
            calibrating: isCalibrating,
            overlay: sample.overlay || null,
          });
        } else {
          if (now - this.lastFaceAt > 2000) {
            this._setStatus('noface');
          }
          this.currentSide = 'center';
          this._emit('lean', {
            deg: 0,
            normalized: 0,
            thresholdNorm: clamp(this.getThresholds().enter / MAX_VISUAL_SCORE, 0.15, 0.85),
            side: 'center',
            faceFound: false,
            mode: this.mode,
            calibrating: this.calibrating,
            overlay: null,
          });
        }
      }
      this._loop();
    });
  }
}

export const cameraTilt = new CameraTiltController();
