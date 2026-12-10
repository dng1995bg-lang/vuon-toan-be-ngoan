/**
 * Natural Gentle Vietnamese Voice Engine ("Cô Trang") + Warm Web Audio Chimes.
 * Features:
 * - Ranked Vietnamese female voice selection (Linh Premium/Enhanced > Linh > Google Tiếng Việt > HoaiMy)
 * - Natural phrasing with phrase-splitting & soft breathing pauses (speakScript)
 * - Per-voice natural rate & pitch tuning (avoids synthetic high-pitch timbre)
 * - Parent Voice Settings persisted in localStorage
 */

import { COACH_LINES, VN_NUMBERS, cleanForSpeech, pickCoachLine } from './coach-lines.js';

const STORAGE_SFX = 'vtbn_sfx_enabled';
const STORAGE_VOICE = 'vtbn_voice_enabled';
const STORAGE_VOICE_NAME = 'vtbn_voice_name';
const STORAGE_VOICE_RATE = 'vtbn_voice_rate';

const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

function scoreVietnameseVoice(v) {
  const lang = (v.lang || '').toLowerCase();
  const name = v.name || '';
  const isVi = lang.startsWith('vi') || /viet|linh|hoaimy|namminh/i.test(name);
  if (!isVi) return -1;

  let score = 10;
  if (/premium|enhanced|natural|neural/i.test(name)) score += 100;
  if (/linh/i.test(name)) score += 65;
  if (/google.*(tiếng việt|vietnamese)/i.test(name)) score += 55;
  if (/hoaimy|hoai my|mai|lan|trang|my/i.test(name)) score += 50;
  // Prefer warm female kindergarten teacher voice over male voices
  if (/namminh|nam minh|an\b|minh\b/i.test(name) && !/hoaimy/i.test(name)) score -= 25;
  if (v.localService === false) score -= 5;
  return score;
}

function defaultRateForVoice(voice) {
  const name = voice?.name || '';
  if (/linh.*(premium|enhanced)/i.test(name)) return 0.94;
  if (/linh/i.test(name)) return 0.91;
  if (/google/i.test(name)) return 0.90;
  return 0.89;
}

class SoundManager {
  constructor() {
    this.sfxEnabled = localStorage.getItem(STORAGE_SFX) !== '0';
    this.voiceEnabled = localStorage.getItem(STORAGE_VOICE) !== '0';
    this.preferredVoiceName = localStorage.getItem(STORAGE_VOICE_NAME) || '';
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
    this._initVoices();
  }

  _initVoices() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const refresh = () => {
      const all = window.speechSynthesis.getVoices() || [];
      const ranked = all
        .map((v) => ({ voice: v, score: scoreVietnameseVoice(v) }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score);
      this.viVoices = ranked.map((x) => x.voice);

      if (this.preferredVoiceName) {
        const chosen = this.viVoices.find((v) => v.name === this.preferredVoiceName);
        if (chosen) {
          this.viVoice = chosen;
          return;
        }
      }
      this.viVoice = this.viVoices[0] || null;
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
    return this.viVoice?.name || 'Mặc định trình duyệt (vi-VN)';
  }

  getEffectiveRate(gentle = false) {
    const base = this.customRate ?? defaultRateForVoice(this.viVoice);
    return gentle ? Math.max(0.76, base - 0.05) : base;
  }

  setPreferredVoice(name) {
    this.preferredVoiceName = name || '';
    if (this.preferredVoiceName) {
      localStorage.setItem(STORAGE_VOICE_NAME, this.preferredVoiceName);
    } else {
      localStorage.removeItem(STORAGE_VOICE_NAME);
    }
    const match = this.viVoices.find((v) => v.name === this.preferredVoiceName);
    this.viVoice = match || this.viVoices[0] || null;
  }

  setRate(rate) {
    const num = Number(rate);
    if (!Number.isFinite(num)) return;
    const clamped = Math.max(0.75, Math.min(1.1, Math.round(num * 100) / 100));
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
    this._tone(277, 0.12, 0.2, 'sine', 0.10);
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

  /** Safari/Chrome sometimes leave speechSynthesis paused or stalled mid-speech; nudge it. */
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
    // Settle any in-flight speakScript() promises so callers never hang.
    const pending = this._pendingResolves;
    this._pendingResolves = new Set();
    pending.forEach((r) => r());
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
  }

  /**
   * Speak a gentle, natural multi-phrase script with soft pauses between phrases.
   * Returns a Promise that resolves when Cô Trang finishes speaking (or if interrupted).
   */
  speakScript(textOrParts, { force = false, gentle = false, interrupt = true } = {}) {
    if (!this.voiceEnabled && !force) return Promise.resolve();
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return Promise.resolve();

    const rawList = Array.isArray(textOrParts) ? textOrParts : [textOrParts];
    const phrases = [];
    for (const item of rawList) {
      const cleaned = cleanForSpeech(item);
      if (!cleaned) continue;
      // Split long sentences on natural Vietnamese punctuation pauses while keeping phrases concise (<160 chars)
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
    const pitch = gentle ? 1.01 : 1.03;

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
            // Soft breath pause: longer after questions/exclamations/ellipses, shorter after commas
            const pauseMs = /[!?]$/.test(phrase) ? 300 : /…$/.test(phrase) ? 360 : /,$/.test(phrase) ? 140 : 220;
            this._later(speakNext, pauseMs);
          };

          utter.onend = finishPhrase;
          utter.onerror = finishPhrase;
          // Watchdog in case browser misses onend on headless/Safari edge cases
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
