/**
 * Cô Trang Kids v4 — 6-Voice Studio Neural AI Engine + Per-Voice Slow Speed + Playful Kids BGM + Applause!
 *
 * Key Features:
 * - 6 Free Studio Vietnamese Neural AI Voices (5 Female + 1 Male) via /api/tts + Browser fallback
 * - Independent Per-Voice 7-Step Speed Control (0.55x Siêu chậm -> 1.15x Hoạt bát) persisted per voice!
 * - True toddler slow-down: combines server neural speed (0.45..1.25) + pitch-preserving HTML5 playbackRate
 * - Cheerful Kids Music-Box BGM loop on dedicated Web Audio bgmBus with automatic voice ducking (ramps to 0.22x)
 * - Realistic synthesized Crowd Applause + Joyful Fanfare on every correct answer
 * - Full iOS / iPhone Safari audio unlock on first gesture
 */

import { COACH_LINES, VN_NUMBERS, cleanForSpeech, pickCoachLine } from './coach-lines.js';

const STORAGE_SFX = 'vtbn_sfx_enabled';
const STORAGE_VOICE = 'vtbn_voice_enabled';
const STORAGE_BGM = 'vtbn_bgm_enabled';
const STORAGE_VOICE_NAME = 'vtbn_voice_name';
const STORAGE_PERSONA = 'vtbn_voice_persona';
const STORAGE_RATE_PREFIX = 'vtbn_rate_v4_';

const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

export const SPEED_STEPS = [
  { val: 0.55, short: '0.55×', label: 'Siêu chậm (2–3 tuổi)' },
  { val: 0.65, short: '0.65×', label: 'Rất chậm' },
  { val: 0.75, short: '0.75×', label: 'Chậm dịu' },
  { val: 0.85, short: '0.85×', label: 'Vừa dịu' },
  { val: 0.95, short: '0.95×', label: 'Tự nhiên' },
  { val: 1.05, short: '1.05×', label: 'Hơi nhanh' },
  { val: 1.15, short: '1.15×', label: 'Hoạt bát' },
];

export const VOICE_PERSONAS = [
  {
    id: 'ngoc_huyen',
    category: 'Giải trí',
    name: 'HN - Ngọc Lan',
    subtitle: 'Nữ Miền Bắc • Tươi vui, ngọt ngào (Cô Trang)',
    icon: '🌸',
    accentColor: '#FF5DA2',
    gender: 'female',
    region: 'north',
    defaultRate: 0.85,
    localPitch: 1.06,
    sampleLine: 'Chào bé yêu! Cô Trang đây, hôm nay hai cô trò mình cùng khám phá thế giới Cô Trang Kids thật vui nhé!',
  },
  {
    id: 'minh_quan',
    category: 'Bình luận',
    name: 'HN - Quang Huy',
    subtitle: 'Nam Miền Bắc • Ấm áp, rõ ràng, rành mạch',
    icon: '🎙️',
    accentColor: '#2E9BFF',
    gender: 'male',
    region: 'north',
    defaultRate: 0.85,
    localPitch: 0.84,
    sampleLine: 'Xin chào bé ngoan! Chú Quang Huy sẽ đồng hành cùng con giải những câu đố siêu nhân thật thú vị hôm nay.',
  },
  {
    id: 'tuong_vy',
    category: 'Trò chuyện',
    name: 'SG - Yến Nhi',
    subtitle: 'Nữ Miền Nam • Trò chuyện nhẹ nhàng, gần gũi',
    icon: '🎧',
    accentColor: '#8B5CF6',
    gender: 'female',
    region: 'south',
    defaultRate: 0.85,
    localPitch: 0.99,
    sampleLine: 'Chào con nha! Cô Yến Nhi trò chuyện cùng con qua trò chơi nhỏ xinh này, con nghiêng đầu chọn đáp án nhé!',
  },
  {
    id: 'minh_anh',
    category: 'Nói chuyện',
    name: 'HN - Minh Anh',
    subtitle: 'Nữ Miền Bắc • Nói chuyện tự nhiên, rõ từng chữ',
    icon: '💬',
    accentColor: '#10B981',
    gender: 'female',
    region: 'north',
    defaultRate: 0.85,
    localPitch: 1.03,
    sampleLine: 'Chào bé cưng! Cô Minh Anh sẽ đọc từng câu thật chậm rãi và rõ ràng để con chọn đúng ngay nhé!',
  },
  {
    id: 'thu_ha',
    category: 'Kể chuyện',
    name: 'HN - Thu Hà',
    subtitle: 'Nữ Miền Bắc • Dịu dàng, ân cần như cô mầm non',
    icon: '🌷',
    accentColor: '#F59E0B',
    gender: 'female',
    region: 'north',
    defaultRate: 0.85,
    localPitch: 1.02,
    sampleLine: 'Bé yêu ơi, cô Thu Hà thương con lắm! Con nhìn kỹ hai bức tranh rồi nghiêng đầu về phía đáp án đúng nha!',
  },
  {
    id: 'thao_vy',
    category: 'Kể chuyện êm',
    name: 'VN - Thảo Vy',
    subtitle: 'Nữ Miền Bắc • Kể chuyện cổ tích truyền cảm',
    icon: '📖',
    accentColor: '#EC4899',
    gender: 'female',
    region: 'north',
    defaultRate: 0.85,
    localPitch: 1.0,
    sampleLine: 'Ngày xửa ngày xưa trong khu vườn Cô Trang Kids xanh mát, các bạn siêu nhân đang chờ bé khám phá đấy!',
  },
];

// Playful 32-step xylophone kids melody (C-major pentatonic, bright & soothing)
const BGM_MELODY = [
  523.25, 0, 659.25, 0, 783.99, 659.25, 880.0, 0,
  783.99, 0, 659.25, 587.33, 523.25, 0, 0, 0,
  587.33, 0, 659.25, 783.99, 880.0, 0, 783.99, 659.25,
  587.33, 659.25, 523.25, 0, 392.0, 0, 523.25, 0,
];
const BGM_BASS = [
  261.63, 0, 0, 0, 196.0, 0, 0, 0,
  220.0, 0, 0, 0, 261.63, 0, 196.0, 0,
  174.61, 0, 0, 0, 261.63, 0, 0, 0,
  196.0, 0, 0, 0, 261.63, 0, 0, 0,
];

function getPersonaById(id) {
  return VOICE_PERSONAS.find((p) => p.id === id) || VOICE_PERSONAS[0];
}

function snapToValidRate(rate) {
  const num = Number(rate);
  if (!Number.isFinite(num)) return 0.85;
  return Math.max(0.55, Math.min(1.15, Math.round(num * 20) / 20));
}

function scoreVietnameseVoice(v, preferGender = 'female') {
  const lang = (v.lang || '').toLowerCase();
  const name = v.name || '';
  const isVi = lang.startsWith('vi') || /viet|linh|hoaimy|namminh/i.test(name);
  if (!isVi) return -1;

  const isMaleName = /namminh|nam minh|\ban\b|\bminh\b|quân|quan|hùng|hung/i.test(name) && !/hoaimy/i.test(name);

  let score = 10;
  if (/premium|enhanced|natural|neural/i.test(name)) score += 100;
  if (preferGender === 'male') {
    score += isMaleName ? 90 : 20;
  } else {
    if (/linh/i.test(name)) score += 65;
    if (/google.*(tiếng việt|vietnamese)/i.test(name)) score += 55;
    if (/hoaimy|hoai my|mai|lan|trang|vy|huyen|my/i.test(name)) score += 50;
    if (isMaleName) score -= 25;
  }
  if (v.localService === false) score -= 5;
  return score;
}

class SoundManager {
  constructor() {
    this.sfxEnabled = localStorage.getItem(STORAGE_SFX) !== '0';
    this.voiceEnabled = localStorage.getItem(STORAGE_VOICE) !== '0';
    this.bgmEnabled = localStorage.getItem(STORAGE_BGM) !== '0';
    this.preferredVoiceName = localStorage.getItem(STORAGE_VOICE_NAME) || '';
    const savedPersona = localStorage.getItem(STORAGE_PERSONA) || 'ngoc_huyen';
    this.personaId = getPersonaById(savedPersona).id;

    // Independent per-voice rates
    this.personaRates = {};
    for (const p of VOICE_PERSONAS) {
      const raw = localStorage.getItem(`${STORAGE_RATE_PREFIX}${p.id}`);
      const num = Number(raw);
      this.personaRates[p.id] = Number.isFinite(num) && num >= 0.55 && num <= 1.15 ? snapToValidRate(num) : p.defaultRate;
    }

    // Web Audio buses (master -> sfxBus + bgmBus)
    this.ctx = null;
    this.masterGain = null;
    this.sfxBus = null;
    this.bgmBus = null;
    this._bgmTimer = null;
    this._bgmStep = 0;
    this._bgmRunning = false;
    this._noiseBuffer = null;

    // Speech & Neural TTS state
    this.viVoices = [];
    this.viVoice = null;
    this._speechSeq = 0;
    this._timers = [];
    this._pendingResolves = new Set();
    this._activeSpeech = 0;
    this._keepAlive = null;

    this.vbeeStatus = { connected: false, local_neural_ready: false, engine: 'browser', can_configure: false, profiles: VOICE_PERSONAS };
    this._audioEl = null;
    this._abortCtrl = null;
    this._blobCache = new Map();

    this._initVoices();
    this._statusPromise = this.refreshVbeeStatus();
  }

  getPersona() {
    return getPersonaById(this.personaId);
  }

  setPersona(id) {
    this.personaId = getPersonaById(id).id;
    localStorage.setItem(STORAGE_PERSONA, this.personaId);
    this._refreshBestLocalVoice();
    return this.getPersona();
  }

  getRateForPersona(id = this.personaId) {
    const p = getPersonaById(id);
    const val = this.personaRates[p.id];
    return Number.isFinite(val) ? val : p.defaultRate;
  }

  setRateForPersona(id, rate) {
    const p = getPersonaById(id);
    const snapped = snapToValidRate(rate);
    this.personaRates[p.id] = snapped;
    localStorage.setItem(`${STORAGE_RATE_PREFIX}${p.id}`, snapped.toFixed(2));
    return snapped;
  }

  setRate(rate) {
    return this.setRateForPersona(this.personaId, rate);
  }

  getEffectiveRate(gentle = false) {
    const base = this.getRateForPersona(this.personaId);
    return gentle ? Math.max(0.55, Math.round((base - 0.05) * 100) / 100) : base;
  }

  getSpeedLabel(rate = this.getRateForPersona(this.personaId)) {
    let best = SPEED_STEPS[3];
    let diff = 99;
    for (const s of SPEED_STEPS) {
      const d = Math.abs(s.val - rate);
      if (d < diff) {
        diff = d;
        best = s;
      }
    }
    return best.label;
  }

  async refreshVbeeStatus() {
    if (typeof fetch !== 'function') return this.vbeeStatus;
    try {
      const res = await fetch('/api/tts/status', { credentials: 'same-origin' });
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data === 'object') this.vbeeStatus = data;
      }
    } catch {}
    return this.vbeeStatus;
  }

  async configureVbee({ appId, token, clear = false }) {
    const res = await fetch('/api/tts/config', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(clear ? { clear: true } : { app_id: appId, token }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Không thể kết nối Vbee API.');
    this.vbeeStatus = data;
    this._clearBlobCache();
    return data;
  }

  _clearBlobCache() {
    for (const url of this._blobCache.values()) {
      try {
        URL.revokeObjectURL(url);
      } catch {}
    }
    this._blobCache.clear();
  }

  _refreshBestLocalVoice() {
    if (!this.viVoices.length) {
      this.viVoice = null;
      return;
    }
    if (this.preferredVoiceName) {
      const chosen = this.viVoices.find((v) => v.name === this.preferredVoiceName);
      if (chosen) {
        this.viVoice = chosen;
        return;
      }
    }
    const persona = this.getPersona();
    const ranked = [...this.viVoices].sort(
      (a, b) => scoreVietnameseVoice(b, persona.gender) - scoreVietnameseVoice(a, persona.gender)
    );
    this.viVoice = ranked[0] || this.viVoices[0] || null;
  }

  _initVoices() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const refresh = () => {
      const all = window.speechSynthesis.getVoices() || [];
      const ranked = all
        .map((v) => ({ voice: v, score: scoreVietnameseVoice(v, 'female') }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score);
      this.viVoices = ranked.map((x) => x.voice);
      this._refreshBestLocalVoice();
    };
    refresh();
    if (typeof window.speechSynthesis.onvoiceschanged !== 'undefined') {
      window.speechSynthesis.onvoiceschanged = refresh;
    }
    setTimeout(refresh, 500);
    setTimeout(refresh, 1500);
  }

  listVietnameseVoices() {
    this._initVoices();
    return this.viVoices;
  }

  getActiveVoiceName() {
    if (this.vbeeStatus?.connected) {
      return `AI Phòng Thu · ${this.getPersona().name}`;
    }
    return this.viVoice?.name || 'Mặc định trình duyệt (vi-VN)';
  }

  setPreferredVoice(name) {
    this.preferredVoiceName = name || '';
    if (this.preferredVoiceName) localStorage.setItem(STORAGE_VOICE_NAME, this.preferredVoiceName);
    else localStorage.removeItem(STORAGE_VOICE_NAME);
    this._refreshBestLocalVoice();
  }

  _ensureCtx(forceEvenIfSfxOff = false) {
    if (!forceEvenIfSfxOff && !this.sfxEnabled && !this.bgmEnabled) return null;
    const AudioCtx = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 1.0;
      this.masterGain.connect(this.ctx.destination);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 1.0;
      this.sfxBus.connect(this.masterGain);

      this.bgmBus = this.ctx.createGain();
      this.bgmBus.gain.value = 0.22;
      this.bgmBus.connect(this.masterGain);
    }
    if (this.ctx.state !== 'running') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlockFromGesture() {
    this._ensureCtx(true);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.resume();
      } catch {}
    }
    if (this.bgmEnabled && !this._bgmRunning) {
      this.startBgm();
    }
  }

  /* ==================== Playful Kids BGM + Auto Voice Ducking ==================== */

  _duckBgm(ducked) {
    if (!this.ctx || !this.bgmBus) return;
    try {
      const target = ducked ? 0.05 : 0.22;
      this.bgmBus.gain.setTargetAtTime(target, this.ctx.currentTime, 0.14);
    } catch {}
  }

  startBgm() {
    if (!this.bgmEnabled || this._bgmRunning) return;
    const ctx = this._ensureCtx(true);
    if (!ctx) return;
    this._bgmRunning = true;
    const stepMs = 280; // Cheerful gentle ~107 BPM kids music box
    const tick = () => {
      if (!this._bgmRunning || !this.bgmEnabled || !this.ctx || !this.bgmBus) return;
      if (this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
        return;
      }
      const now = this.ctx.currentTime;
      const idx = this._bgmStep % BGM_MELODY.length;
      const mel = BGM_MELODY[idx];
      const bass = BGM_BASS[idx];
      this._bgmStep += 1;

      if (mel > 0) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(mel, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.14, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 0.26);
        osc.connect(g);
        g.connect(this.bgmBus);
        osc.start(now);
        osc.stop(now + 0.28);
      }
      if (bass > 0) {
        const osc2 = this.ctx.createOscillator();
        const g2 = this.ctx.createGain();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(bass, now);
        g2.gain.setValueAtTime(0.0001, now);
        g2.gain.linearRampToValueAtTime(0.09, now + 0.02);
        g2.gain.exponentialRampToValueAtTime(0.0008, now + 0.45);
        osc2.connect(g2);
        g2.connect(this.bgmBus);
        osc2.start(now);
        osc2.stop(now + 0.48);
      }
    };
    this._bgmTimer = setInterval(tick, stepMs);
  }

  stopBgm() {
    this._bgmRunning = false;
    if (this._bgmTimer) {
      clearInterval(this._bgmTimer);
      this._bgmTimer = null;
    }
  }

  toggleBgm() {
    this.bgmEnabled = !this.bgmEnabled;
    localStorage.setItem(STORAGE_BGM, this.bgmEnabled ? '1' : '0');
    if (this.bgmEnabled) {
      this._ensureCtx(true);
      this.startBgm();
    } else {
      this.stopBgm();
    }
    return this.bgmEnabled;
  }

  toggleSfx() {
    this.sfxEnabled = !this.sfxEnabled;
    localStorage.setItem(STORAGE_SFX, this.sfxEnabled ? '1' : '0');
    if (this.sfxEnabled) this.playTap();
    return this.sfxEnabled;
  }

  toggleVoice() {
    this.voiceEnabled = !this.voiceEnabled;
    localStorage.setItem(STORAGE_VOICE, this.voiceEnabled ? '1' : '0');
    if (!this.voiceEnabled) this.stopSpeech();
    return this.voiceEnabled;
  }

  /* ==================== SFX & Synthesized Kids Crowd Applause ==================== */

  _tone(freq, startOffset, duration, type = 'sine', volume = 0.14, forcePlay = false) {
    if (!this.sfxEnabled && !forcePlay) return;
    const ctx = this._ensureCtx(forcePlay);
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  _getNoiseBuffer(ctx) {
    if (this._noiseBuffer && this._noiseBuffer.sampleRate === ctx.sampleRate) {
      return this._noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.12);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this._noiseBuffer = buf;
    return buf;
  }

  /** Realistic synthesized warm kids crowd applause (28-40 layered hand-clap bursts, zero MP3 assets). */
  playApplause(durationSec = 1.45, intensity = 30) {
    if (!this.sfxEnabled) return;
    const ctx = this._ensureCtx();
    if (!ctx || !this.sfxBus) return;
    const noiseBuf = this._getNoiseBuffer(ctx);
    const baseNow = ctx.currentTime;

    for (let i = 0; i < intensity; i++) {
      const t = baseNow + 0.04 + Math.random() * durationSec;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 950 + Math.random() * 1400;
      filter.Q.value = 1.4 + Math.random() * 1.2;

      const gain = ctx.createGain();
      const envFade = 1 - Math.max(0, (t - baseNow - durationSec * 0.65) / (durationSec * 0.45));
      const amp = (0.09 + Math.random() * 0.12) * Math.max(0.2, envFade);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(amp, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.065 + Math.random() * 0.04);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxBus);
      src.start(t);
      src.stop(t + 0.11);
    }
  }

  playTap() {
    this._tone(520, 0, 0.08, 'triangle', 0.11);
  }

  playTiltTick(progress01 = 0.5) {
    const f = 360 + Math.round(progress01 * 280);
    this._tone(f, 0, 0.06, 'sine', 0.06);
  }

  playLockChoice() {
    this._tone(587.33, 0, 0.1, 'triangle', 0.14);
    this._tone(783.99, 0.08, 0.14, 'sine', 0.15);
  }

  playCount(index1Based) {
    const idx = Math.max(0, Math.min(PENTATONIC.length - 1, (index1Based || 1) - 1));
    this._tone(PENTATONIC[idx], 0, 0.2, 'triangle', 0.15);
  }

  playPitchNote(high = true) {
    this._tone(high ? 880 : 220, 0, 0.45, 'triangle', 0.22, true);
    this._tone(high ? 1046.5 : 261.63, 0.18, 0.42, 'sine', 0.18, true);
  }

  playCorrect() {
    this._tone(523.25, 0, 0.14, 'triangle', 0.18);
    this._tone(659.25, 0.1, 0.14, 'triangle', 0.18);
    this._tone(783.99, 0.2, 0.22, 'sine', 0.2);
    this._tone(1046.5, 0.3, 0.28, 'sine', 0.18);
    this.playApplause(1.35, 30);
  }

  playRetry() {
    this._tone(330, 0, 0.15, 'sine', 0.11);
    this._tone(277, 0.12, 0.2, 'sine', 0.1);
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.12, 0.24, 0.38, 0.56, 0.68];
    const durs = [0.14, 0.14, 0.16, 0.2, 0.14, 0.45];
    notes.forEach((f, i) => this._tone(f, times[i], durs[i], 'triangle', 0.19));
    this.playApplause(2.2, 46);
  }

  /* ==================== Speech Queue & Neural TTS ==================== */

  _later(fn, ms) {
    const id = setTimeout(() => {
      this._timers = this._timers.filter((t) => t !== id);
      fn();
    }, ms);
    this._timers.push(id);
    return id;
  }

  _clearTimer(id) {
    if (id == null) return;
    clearTimeout(id);
    this._timers = this._timers.filter((t) => t !== id);
  }

  _startKeepAlive() {
    if (this._keepAlive || typeof window === 'undefined') return;
    this._keepAlive = setInterval(() => {
      try {
        const synth = window.speechSynthesis;
        if (!this._activeSpeech) this._stopKeepAlive();
        else if (synth.paused) synth.resume();
      } catch {}
    }, 4000);
  }

  _stopKeepAlive() {
    if (this._keepAlive) {
      clearInterval(this._keepAlive);
      this._keepAlive = null;
    }
  }

  stopSpeech() {
    this._speechSeq += 1;
    this._timers.forEach((id) => clearTimeout(id));
    this._timers = [];
    this._activeSpeech = 0;
    this._stopKeepAlive();
    this._duckBgm(false);
    if (this._abortCtrl) {
      try {
        this._abortCtrl.abort();
      } catch {}
      this._abortCtrl = null;
    }
    if (this._audioEl) {
      try {
        this._audioEl.pause();
        this._audioEl.currentTime = 0;
      } catch {}
      this._audioEl = null;
    }
    const pending = this._pendingResolves;
    this._pendingResolves = new Set();
    pending.forEach((r) => r());
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
  }

  async _trySpeakViaVbee(fullText, rate, seq) {
    const personaId = this.personaId;
    const snapped = snapToValidRate(rate);
    const cacheKey = `${personaId}|${snapped.toFixed(2)}|${fullText}`;
    let audioUrl = this._blobCache.get(cacheKey);

    if (!audioUrl) {
      const ctrl = new AbortController();
      this._abortCtrl = ctrl;
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: fullText.slice(0, 350), profile: personaId, speed: snapped }),
          signal: ctrl.signal,
        });
        if (!res.ok) return false;
        const blob = await res.blob();
        if (seq !== this._speechSeq || !blob || blob.size < 256) return false;
        audioUrl = URL.createObjectURL(blob);
        if (this._blobCache.size >= 80) {
          const oldestKey = this._blobCache.keys().next().value;
          try {
            URL.revokeObjectURL(this._blobCache.get(oldestKey));
          } catch {}
          this._blobCache.delete(oldestKey);
        }
        this._blobCache.set(cacheKey, audioUrl);
      } catch {
        return false;
      } finally {
        if (this._abortCtrl === ctrl) this._abortCtrl = null;
      }
    }

    if (seq !== this._speechSeq) return true;

    return new Promise((resolve) => {
      const audio = new Audio(audioUrl);
      // Combine neural server pacing with pitch-preserved playbackRate at ultra-slow toddler steps!
      if ('preservesPitch' in audio) audio.preservesPitch = true;
      if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
      audio.playbackRate = snapped <= 0.58 ? 0.84 : snapped <= 0.68 ? 0.90 : snapped <= 0.78 ? 0.95 : 1.0;

      this._audioEl = audio;
      this._duckBgm(true);
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        if (this._audioEl === audio) this._audioEl = null;
        this._pendingResolves.delete(cancelCb);
        this._duckBgm(false);
        resolve(ok);
      };
      const cancelCb = () => {
        try {
          audio.pause();
        } catch {}
        done(true);
      };
      this._pendingResolves.add(cancelCb);
      audio.onended = () => done(true);
      audio.onerror = () => done(false);
      audio.play().catch(() => done(false));
    });
  }

  speakScript(textOrParts, { force = false, gentle = false, interrupt = true } = {}) {
    if (!this.voiceEnabled && !force) return Promise.resolve();

    const rawList = Array.isArray(textOrParts) ? textOrParts : [textOrParts];
    const phrases = [];
    for (const item of rawList) {
      const cleaned = cleanForSpeech(item);
      if (!cleaned) continue;
      const segs = cleaned
        .split(/(?<=[.!?…])\s+|(?<=,)\s+(?=.{18,})/)
        .map((s) => s.trim())
        .filter(Boolean);
      phrases.push(...segs);
    }
    if (phrases.length === 0) return Promise.resolve();

    if (interrupt) {
      this.stopSpeech();
    }
    const seq = this._speechSeq;
    const rate = this.getEffectiveRate(gentle);

    const run = async () => {
      if (this._statusPromise) {
        try {
          await Promise.race([this._statusPromise, new Promise((r) => setTimeout(r, 800))]);
        } catch {}
      }
      if (seq !== this._speechSeq) return;
      if (this.vbeeStatus?.connected && typeof Audio !== 'undefined') {
        const joined = phrases.join(' ').slice(0, 350);
        const played = await this._trySpeakViaVbee(joined, rate, seq);
        if (played || seq !== this._speechSeq) return;
      }
      return this._speakViaWebSpeech(phrases, rate, gentle, seq);
    };
    return run();
  }

  _speakViaWebSpeech(phrases, rate, gentle, seq) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return Promise.resolve();
    const persona = this.getPersona();
    const basePitch = persona.localPitch;
    const pitch = gentle ? Math.max(0.78, basePitch - 0.02) : basePitch;

    return new Promise((resolveRaw) => {
      let idx = 0;
      let done = false;
      let wd = null;
      this._activeSpeech += 1;
      this._duckBgm(true);
      this._startKeepAlive();

      const resolve = () => {
        if (done) return;
        done = true;
        this._clearTimer(wd);
        this._pendingResolves.delete(resolve);
        if (seq === this._speechSeq) {
          this._activeSpeech = Math.max(0, this._activeSpeech - 1);
          if (!this._activeSpeech) {
            this._stopKeepAlive();
            this._duckBgm(false);
          }
        }
        resolveRaw();
      };
      this._pendingResolves.add(resolve);

      const speakNext = () => {
        if (done) return;
        if (seq !== this._speechSeq || idx >= phrases.length) {
          resolve();
          return;
        }
        const phrase = phrases[idx++];
        try {
          const utter = new SpeechSynthesisUtterance(phrase);
          utter.lang = 'vi-VN';
          if (this.viVoice) utter.voice = this.viVoice;
          utter.rate = Math.max(0.55, Math.min(1.15, rate));
          utter.pitch = pitch;

          let settled = false;
          const finishPhrase = () => {
            if (settled) return;
            settled = true;
            this._clearTimer(wd);
            wd = null;
            if (done || seq !== this._speechSeq) {
              resolve();
              return;
            }
            const extraSlow = rate <= 0.7 ? 180 : 0;
            const pauseMs = (/[!?]$/.test(phrase) ? 280 : /…$/.test(phrase) ? 340 : /,$/.test(phrase) ? 140 : 210) + extraSlow;
            this._later(speakNext, pauseMs);
          };

          utter.onend = finishPhrase;
          utter.onerror = finishPhrase;
          const maxWait = Math.min(18000, Math.max(3000, phrase.length * 185));
          wd = this._later(finishPhrase, maxWait);

          const synth = window.speechSynthesis;
          if (synth.paused) synth.resume();
          synth.speak(utter);
        } catch {
          resolve();
        }
      };

      speakNext();
    });
  }

  speak(text, force = false) {
    return this.speakScript(text, { force, gentle: false, interrupt: true });
  }
}

export const sound = new SoundManager();
export { VN_NUMBERS };

export function randomPraise() {
  return pickCoachLine(COACH_LINES.praise);
}
