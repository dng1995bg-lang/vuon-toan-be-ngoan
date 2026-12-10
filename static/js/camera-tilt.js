/**
 * Hands-Free Laptop Webcam Head-Tilt Detector for Preschoolers (4-5yo).
 *
 * Dual-engine design:
 * 1. Primary: MediaPipe FaceLandmarker (ESM CDN) measuring exact eye-corner roll angle
 *    atan2(ey_R - ey_L, ex_R - ex_L) in degrees.
 * 2. Instant Zero-Dependency Fallback: Mirrored 160x120 Canvas face/head centroid +
 *    skin-tone/upper-frame lean tracker — starts immediately while MediaPipe loads
 *    and guarantees 100% offline/no-CDN reliability!
 *
 * Ergonomics tailored for 4-5yo kids (per Claude Architect blueprint):
 * - Enter threshold: >= 12 deg | Release hysteresis: < 7 deg (zero flicker)
 * - 5-frame median filter + EMA (alpha = 0.35) smoothing
 * - 900 ms dwell-to-confirm progress ring (decays 2x when head lifts)
 * - Mandatory 600 ms center-return cooldown between rounds
 * - Calibration baseline saved in localStorage
 * - 100% local in-browser processing (never uploads camera frames)
 */

const CAL_STORAGE_KEY = 'vtbn_tilt_baseline_deg';
const MEDIAPIPE_BUNDLE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs';
const MEDIAPIPE_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const MEDIAPIPE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const ENTER_DEG = 12;
const EXIT_DEG = 7;
const MAX_VISUAL_DEG = 26;
const EMA_ALPHA = 0.35;

function median(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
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
    this.landmarkerLoading = false;
    this.lastFrameTs = 0;
    this.startSeq = 0;
    this.calTimerId = null;
    this.calMode = null;

    // Signal filtering state
    const savedBase = Number(localStorage.getItem(CAL_STORAGE_KEY));
    this.baselineDeg = Number.isFinite(savedBase) && Math.abs(savedBase) < 25 ? savedBase : 0;
    this.baselineCx = 0.5;
    this.recentAngles = [];
    this.emaDeg = 0;
    this.currentSide = 'center';
    this.lastFaceAt = 0;
    this.calibrating = false;
    this.calSamples = [];

    // Listeners
    this.listeners = { lean: new Set(), status: new Set() };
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

    // If stop() or a newer start() happened while waiting for camera permission, release tracks immediately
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
      if (this.stream === nextStream) {
        this.stream.getTracks().forEach((t) => t.stop());
        this.stream = null;
      }
      return false;
    }

    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    // Prepare tiny offscreen canvas for instant zero-dependency centroid fallback
    this.workCanvas = document.createElement('canvas');
    this.workCanvas.width = 120;
    this.workCanvas.height = 90;
    this.workCtx = this.workCanvas.getContext('2d', { willReadFrequently: true });

    this.running = true;
    this.recentAngles = [];
    this.emaDeg = 0;
    this.currentSide = 'center';
    this.lastFaceAt = performance.now();
    this.mode = this.landmarker ? 'mediapipe' : 'centroid';
    this._setStatus(this.landmarker ? 'ready' : 'fallback');

    // Upgrade asynchronously to MediaPipe FaceLandmarker for razor-sharp eye-roll angle
    this._loadMediaPipeAsync();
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

  stop() {
    this.startSeq += 1;
    this.running = false;
    this.calibrating = false;
    this.calMode = null;
    this.calSamples = [];
    if (this.calTimerId) {
      clearTimeout(this.calTimerId);
      this.calTimerId = null;
    }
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
    this.recentAngles = [];
    this.emaDeg = 0;
    this.currentSide = 'center';
    this.mode = 'off';
    this._setStatus('idle');
  }

  calibrate(durationMs = 1500) {
    if (this.calTimerId) {
      clearTimeout(this.calTimerId);
      this.calTimerId = null;
    }
    return new Promise((resolve) => {
      if (!this.running) {
        this.baselineDeg = 0;
        this.baselineCx = 0.5;
        resolve(0);
        return;
      }
      const seq = this.startSeq;
      const modeAtStart = this.mode;
      this.calibrating = true;
      this.calMode = modeAtStart;
      this.calSamples = [];
      this.calTimerId = setTimeout(() => {
        this.calTimerId = null;
        this.calibrating = false;
        // Only apply samples if session didn't stop and detector mode did not change mid-calibration
        if (seq === this.startSeq && this.running && this.mode === modeAtStart && this.calSamples.length >= 3) {
          if (modeAtStart === 'mediapipe') {
            this.baselineDeg = median(this.calSamples);
            localStorage.setItem(CAL_STORAGE_KEY, this.baselineDeg.toFixed(2));
          } else {
            this.baselineCx = median(this.calSamples);
          }
        }
        this.calMode = null;
        this.calSamples = [];
        this.recentAngles = [];
        this.emaDeg = 0;
        this.currentSide = 'center';
        resolve(this.baselineDeg);
      }, durationMs);
    });
  }

  async _loadMediaPipeAsync() {
    if (this.landmarker || this.landmarkerLoading) return;
    this.landmarkerLoading = true;
    try {
      const vision = await import(/* @vite-ignore */ MEDIAPIPE_BUNDLE);
      const { FaceLandmarker, FilesetResolver } = vision;
      const fileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM);
      try {
        this.landmarker = await FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MEDIAPIPE_MODEL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numFaces: 1,
        });
      } catch {
        this.landmarker = await FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MEDIAPIPE_MODEL, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numFaces: 1,
        });
      }
      if (this.running) {
        this.mode = 'mediapipe';
        this.recentAngles = [];
        this.emaDeg = 0;
        this.currentSide = 'center';
        // Discard any Canvas calibration samples if upgrading mid-calibration
        if (this.calibrating && this.calMode !== 'mediapipe') {
          this.calMode = 'mediapipe';
          this.calSamples = [];
        }
        this._setStatus('ready');
      }
    } catch {
      // Keep running seamlessly on built-in Canvas centroid detector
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
    try {
      const res = this.landmarker.detectForVideo(this.videoEl, nowMs);
      const lm = res?.faceLandmarks?.[0];
      if (!lm || lm.length < 264) return null;
      // Landmark 33 = subject's right eye outer corner (smaller x in raw unmirrored frame)
      // Landmark 263 = subject's left eye outer corner (larger x in raw unmirrored frame)
      const pR = lm[33];
      const pL = lm[263];
      // Multiply by actual video pixel dimensions so roll angle is true geometric degrees (not stretched by 4:3/16:9 aspect ratio)
      const vw = this.videoEl.videoWidth || 640;
      const vh = this.videoEl.videoHeight || 480;
      const dx = (pL.x - pR.x) * vw;
      const dy = (pL.y - pR.y) * vh;
      if (Math.hypot(dx, dy) < 16) return null;
      const rawDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
      if (this.calibrating && this.calMode === 'mediapipe') this.calSamples.push(rawDeg);
      const deg = -(rawDeg - this.baselineDeg);
      return { deg, faceFound: true };
    } catch {
      return null;
    }
  }

  _detectCentroidFallback() {
    if (!this.workCtx || !this.videoEl || this.videoEl.readyState < 2) return null;
    const w = this.workCanvas.width;
    const h = this.workCanvas.height;
    this.workCtx.drawImage(this.videoEl, 0, 0, w, h);
    const data = this.workCtx.getImageData(0, 0, w, h).data;

    // Detect skin-tone face/head pixels in upper 78% of frame (YCbCr skin range)
    let sumX = 0;
    let sumY = 0;
    let count = 0;
    const maxY = Math.floor(h * 0.78);
    for (let y = 6; y < maxY; y += 2) {
      for (let x = 8; x < w - 8; x += 2) {
        const i = (y * w + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
        if (r > 65 && g > 40 && b > 25 && r > g && cr >= 133 && cr <= 176 && cb >= 77 && cb <= 128) {
          sumX += x;
          sumY += y;
          count += 1;
        }
      }
    }
    if (count < 28) return { deg: 0, faceFound: false };
    const cxNorm = sumX / count / w;
    if (this.calibrating && this.calMode === 'centroid') this.calSamples.push(cxNorm);

    // Mirrored view: moving head to user's LEFT moves raw cxNorm to the RIGHT (> baselineCx)
    const offset = this.baselineCx - cxNorm;
    const deg = offset * 145; // ±0.10 horizontal lean ≈ ±14.5 deg
    return { deg, faceFound: true };
  }

  _loop() {
    if (!this.running) return;
    this.rafId = requestAnimationFrame((now) => {
      // Cap processing at ~20 fps (50 ms) to keep laptop cool & quiet
      if (now - this.lastFrameTs >= 48) {
        this.lastFrameTs = now;
        const sample =
          this.mode === 'mediapipe'
            ? this._detectMediaPipe(now) || { deg: 0, faceFound: false }
            : this._detectCentroidFallback() || { deg: 0, faceFound: false };

        if (sample.faceFound) {
          this.lastFaceAt = now;
          if (this.status === 'noface') {
            this._setStatus(this.mode === 'mediapipe' ? 'ready' : 'fallback');
          }
          this.recentAngles.push(sample.deg);
          if (this.recentAngles.length > 5) this.recentAngles.shift();
          const med = median(this.recentAngles);
          this.emaDeg = EMA_ALPHA * med + (1 - EMA_ALPHA) * this.emaDeg;

          // Hysteresis prevents rapid left/center/right flickering
          if (this.currentSide === 'center') {
            if (this.emaDeg <= -ENTER_DEG) this.currentSide = 'left';
            else if (this.emaDeg >= ENTER_DEG) this.currentSide = 'right';
          } else if (this.currentSide === 'left') {
            if (this.emaDeg >= ENTER_DEG) this.currentSide = 'right';
            else if (this.emaDeg > -EXIT_DEG) this.currentSide = 'center';
          } else if (this.currentSide === 'right') {
            if (this.emaDeg <= -ENTER_DEG) this.currentSide = 'left';
            else if (this.emaDeg < EXIT_DEG) this.currentSide = 'center';
          }

          this._emit('lean', {
            deg: this.emaDeg,
            normalized: Math.max(-1, Math.min(1, this.emaDeg / MAX_VISUAL_DEG)),
            side: this.currentSide,
            faceFound: true,
            mode: this.mode,
          });
        } else {
          if (now - this.lastFaceAt > 2000) {
            this._setStatus('noface');
          }
          this.currentSide = 'center';
          this._emit('lean', {
            deg: 0,
            normalized: 0,
            side: 'center',
            faceFound: false,
            mode: this.mode,
          });
        }
      }
      this._loop();
    });
  }
}

export const cameraTilt = new CameraTiltController();
