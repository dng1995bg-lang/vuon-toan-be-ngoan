/**
 * Natural Vietnamese Voice Engine ("Cô Trang" & 3 Studio Voice Personas) + Warm Web Audio Chimes.
 *
 * Supports 3 distinct Vietnamese voice personas inspired by Vbee Studio:
 *   1. ngoc_huyen — Giải trí · HN - Ngọc Huyền (Nữ Hà Nội vui tươi — Cô Trang)
 *   2. minh_quan  — Bình luận · HN - Minh Quân (Nam Hà Nội ấm áp, rõ ràng)
 *   3. tuong_vy   — Podcast · SG - Tường Vy (Nữ Sài Gòn dịu dàng, truyền cảm)
 *
 * Dual-mode playback:
 * - Official Vbee AIVoice API via /api/tts (with server + in-browser MP3 cache) when configured
 * - Instant Local 3-Persona Mode (Web Speech API) with tailored voice matching, pitch & cadence
 */

import { COACH_LINES, VN_NUMBERS, cleanForSpeech, pickCoachLine } from './coach-lines.js';

const STORAGE_SFX = 'vtbn_sfx_enabled';
const STORAGE_VOICE = 'vtbn_voice_enabled';
const STORAGE_VOICE_NAME = 'vtbn_voice_name';
const STORAGE_VOICE_RATE = 'vtbn_voice_rate';
const STORAGE_PERSONA = 'vtbn_voice_persona';

const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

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
    localRate: 0.96,
    localPitch: 1.07,
    sampleLine: 'Chào bé yêu! Cô Trang đây, hôm nay hai cô trò mình cùng khám phá Vườn Toán thật vui nhé!',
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
    localRate: 0.96,
    localPitch: 0.84,
    sampleLine: 'Xin chào bé ngoan! Chú Quang Huy sẽ đồng hành cùng con giải những câu đố toán học thật thú vị hôm nay.',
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
    localRate: 0.95,
    localPitch: 0.99,
    sampleLine: 'Chào con nha! Cô Yến Nhi trò chuyện cùng con qua trò chơi toán học nhỏ xinh này, con nghiêng đầu chọn đáp án nhé!',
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
    localRate: 0.96,
    localPitch: 1.04,
    sampleLine: 'Chào bé cưng! Cô Minh Anh sẽ đọc từng câu thật chậm và rõ để con dễ dàng nghiêng đầu chọn đúng nhé!',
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
    localRate: 0.96,
    localPitch: 1.03,
    sampleLine: 'Bé yêu ơi, cô Thu Hà thương con lắm! Con nhìn kỹ hai bức tranh rồi nghiêng đầu về phía đáp án đúng nha!',
  },
  {
    id: 'thao_vy',
    category: 'Kể chuyện êm',
    name: 'VN - Thảo Vy',
    subtitle: 'Nữ Miền Bắc • Kể chuyện truyền cảm, ấm áp',
    icon: '📖',
    accentColor: '#EC4899',
    gender: 'female',
    region: 'north',
    localRate: 0.95,
    localPitch: 1.01,
    sampleLine: 'Ngày xửa ngày xưa trong khu vườn toán học xanh mát, có những bạn thỏ đang chờ bé đếm cùng cô Thảo Vy đấy!',
  },
];

function getPersonaById(id) {
  return VOICE_PERSONAS.find((p) => p.id === id) || VOICE_PERSONAS[0];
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
    if (isMaleName) score += 90;
    else score += 20;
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
    this.preferredVoiceName = localStorage.getItem(STORAGE_VOICE_NAME) || '';
    const savedPersona = localStorage.getItem(STORAGE_PERSONA) || 'ngoc_huyen';
    this.personaId = getPersonaById(savedPersona).id;
    const savedRate = Number(localStorage.getItem(STORAGE_VOICE_RATE));
    this.customRate = Number.isFinite(savedRate) && savedRate >= 0.72 && savedRate <= 1.15 ? savedRate : null;

    this.ctx = null;
    this.viVoices = [];
    this.viVoice = null;
    this._speechSeq = 0;
    this._timers = [];
    this._pendingResolves = new Set();
    this._activeSpeech = 0;
    this._keepAlive = null;

    // Neural AI TTS state (Local MIT 3-voice engine or optional Vbee API) & client Blob cache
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

  async refreshVbeeStatus() {
    if (typeof fetch !== 'function') return this.vbeeStatus;
    try {
      const res = await fetch('/api/tts/status', { credentials: 'same-origin' });
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data === 'object') {
          this.vbeeStatus = data;
        }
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
    if (!res.ok) {
      throw new Error(data.error || 'Không thể kết nối Vbee API.');
    }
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
      return `Vbee AI · ${this.getPersona().name}`;
    }
    return this.viVoice?.name || 'Mặc định trình duyệt (vi-VN)';
  }

  getEffectiveRate(gentle = false) {
    const persona = this.getPersona();
    const base = this.customRate ?? persona.localRate;
    return gentle ? Math.max(0.76, base - 0.04) : base;
  }

  setPreferredVoice(name) {
    this.preferredVoiceName = name || '';
    if (this.preferredVoiceName) {
      localStorage.setItem(STORAGE_VOICE_NAME, this.preferredVoiceName);
    } else {
      localStorage.removeItem(STORAGE_VOICE_NAME);
    }
    this._refreshBestLocalVoice();
  }

  setRate(rate) {
    const num = Number(rate);
    if (!Number.isFinite(num)) return;
    const clamped = Math.max(0.75, Math.min(1.12, Math.round(num * 100) / 100));
    this.customRate = clamped;
    localStorage.setItem(STORAGE_VOICE_RATE, String(clamped));
  }

  unlockFromGesture() {
    this._ensureCtx();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.resume();
      } catch {}
    }
  }

  _ensureCtx() {
    if (!this.sfxEnabled) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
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

  _tone(freq, startOffset, duration, type = 'sine', volume = 0.14) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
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

  playCorrect() {
    this._tone(523.25, 0, 0.14, 'triangle', 0.16);
    this._tone(659.25, 0.11, 0.14, 'triangle', 0.16);
    this._tone(783.99, 0.22, 0.26, 'sine', 0.18);
  }

  playRetry() {
    this._tone(330, 0, 0.15, 'sine', 0.11);
    this._tone(277, 0.12, 0.2, 'sine', 0.1);
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.12, 0.24, 0.38, 0.56, 0.68];
    const durs = [0.14, 0.14, 0.16, 0.2, 0.14, 0.45];
    notes.forEach((f, i) => this._tone(f, times[i], durs[i], 'triangle', 0.18));
  }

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
        if (!this._activeSpeech) {
          this._stopKeepAlive();
        } else if (synth.paused) {
          synth.resume();
        }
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
    const cacheKey = `${personaId}|${rate.toFixed(2)}|${fullText}`;
    let audioUrl = this._blobCache.get(cacheKey);

    if (!audioUrl) {
      const ctrl = new AbortController();
      this._abortCtrl = ctrl;
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: fullText.slice(0, 320), profile: personaId, speed: rate }),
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
      this._audioEl = audio;
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        if (this._audioEl === audio) this._audioEl = null;
        this._pendingResolves.delete(cancelCb);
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

  /**
   * Speak via official Vbee AIVoice (if connected) or Local 3-Persona Vietnamese Web Speech.
   */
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

    // 1. Wait briefly for initial /api/tts/status check, then play via Local Neural AI (or Vbee) when active
    const run = async () => {
      if (this._statusPromise) {
        try {
          await Promise.race([this._statusPromise, new Promise((r) => setTimeout(r, 800))]);
        } catch {}
      }
      if (seq !== this._speechSeq) return;
      if (this.vbeeStatus?.connected && typeof Audio !== 'undefined') {
        const joined = phrases.join(' ').slice(0, 340);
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
      this._startKeepAlive();

      const resolve = () => {
        if (done) return;
        done = true;
        this._clearTimer(wd);
        this._pendingResolves.delete(resolve);
        if (seq === this._speechSeq) {
          this._activeSpeech = Math.max(0, this._activeSpeech - 1);
          if (!this._activeSpeech) this._stopKeepAlive();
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
          utter.rate = rate;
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
            const pauseMs = /[!?]$/.test(phrase) ? 280 : /…$/.test(phrase) ? 340 : /,$/.test(phrase) ? 130 : 210;
            this._later(speakNext, pauseMs);
          };

          utter.onend = finishPhrase;
          utter.onerror = finishPhrase;
          const maxWait = Math.min(14000, Math.max(2500, phrase.length * 145));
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
