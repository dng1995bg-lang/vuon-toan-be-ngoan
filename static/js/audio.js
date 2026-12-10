/**
 * Kid-Friendly Web Audio Synthesizer + Vietnamese Voiceover (SpeechSynthesis).
 * Zero external MP3 files required — crisp musical chimes & gentle feedback.
 */

const STORAGE_SFX = 'vtbn_sfx_enabled';
const STORAGE_VOICE = 'vtbn_voice_enabled';

const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

class SoundManager {
  constructor() {
    this.sfxEnabled = localStorage.getItem(STORAGE_SFX) !== '0';
    this.voiceEnabled = localStorage.getItem(STORAGE_VOICE) !== '0';
    this.ctx = null;
    this.viVoice = null;
    this._initVoices();
  }

  _initVoices() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const pick = () => {
      const voices = window.speechSynthesis.getVoices() || [];
      this.viVoice =
        voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('vi')) ||
        voices.find((v) => /viet/i.test(v.name || '')) ||
        null;
    };
    pick();
    if (typeof window.speechSynthesis.onvoiceschanged !== 'undefined') {
      window.speechSynthesis.onvoiceschanged = pick;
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

  _tone(freq, startOffset, duration, type = 'sine', volume = 0.16) {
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
    this._tone(520, 0, 0.09, 'triangle', 0.13);
  }

  playCount(index1Based) {
    const idx = Math.max(0, Math.min(PENTATONIC.length - 1, (index1Based || 1) - 1));
    this._tone(PENTATONIC[idx], 0, 0.22, 'triangle', 0.17);
  }

  playCorrect() {
    this._tone(523.25, 0, 0.15, 'triangle', 0.18);
    this._tone(659.25, 0.11, 0.15, 'triangle', 0.18);
    this._tone(783.99, 0.22, 0.28, 'sine', 0.2);
  }

  playRetry() {
    // Gentle warm marimba nudge, never harsh or scary for preschoolers
    this._tone(330, 0, 0.16, 'sine', 0.13);
    this._tone(277, 0.13, 0.22, 'sine', 0.12);
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.12, 0.24, 0.38, 0.56, 0.68];
    const durs = [0.14, 0.14, 0.16, 0.2, 0.14, 0.45];
    notes.forEach((f, i) => this._tone(f, times[i], durs[i], 'triangle', 0.2));
  }

  stopSpeech() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
  }

  speak(text, force = false) {
    if (!text) return;
    if (!this.voiceEnabled && !force) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'vi-VN';
      if (this.viVoice) utter.voice = this.viVoice;
      utter.rate = 0.94;
      utter.pitch = 1.1;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech synthesis errors on headless browsers
    }
  }
}

export const sound = new SoundManager();

export const VN_NUMBERS = [
  'Không', 'Một', 'Hai', 'Ba', 'Bốn', 'Năm', 'Sáu', 'Bảy', 'Tám', 'Chín', 'Mười',
];

export const PRAISE_PHRASES = [
  'Giỏi quá bé ơi!',
  'Xuất sắc luôn!',
  'Chính xác rồi! Bé thông minh lắm!',
  'Tuyệt vời! Tặng bé một ngôi sao nhé!',
  'Hoan hô! Bé làm đúng rồi!',
];

export function randomPraise() {
  return PRAISE_PHRASES[Math.floor(Math.random() * PRAISE_PHRASES.length)];
}
