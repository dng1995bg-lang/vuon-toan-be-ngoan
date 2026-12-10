/**
 * Shared Interactive Game Runner Engine for all 18 Preschool Math Games.
 * Manages 5-round progression, voiceover prompts, hints, retries, stars, and clean teardown.
 */

import { sound, randomPraise } from '../audio.js';
import { confetti } from '../confetti.js';
import { renderIconSvg } from '../svg-art.js';
import { escapeHtml } from '../curriculum.js';

export function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function buildNumberChoices(correct, min = 1, max = 10, count = 4) {
  const set = new Set([correct]);
  const pool = [];
  for (let n = min; n <= max; n++) {
    if (n !== correct) pool.push(n);
  }
  const shuffled = shuffle(pool);
  while (set.size < count && shuffled.length > 0) {
    set.add(shuffled.pop());
  }
  return shuffle(Array.from(set));
}

export class GameSessionRunner {
  /**
   * @param {HTMLElement} container
   * @param {object} config { game, topic, child, rounds, onExit, onComplete }
   */
  constructor(container, config) {
    this.container = container;
    this.game = config.game;
    this.topic = config.topic;
    this.child = config.child;
    this.rounds = config.rounds;
    this.onExit = config.onExit;
    this.onComplete = config.onComplete;

    this.currentIdx = 0;
    this.score = 0;
    this.firstTryCorrect = 0;
    this.hadMistakeThisRound = false;
    this.locked = false;
    this.startedAt = Date.now();
    this.playId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `play-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    this.timers = [];
    this.destroyed = false;
  }

  destroy() {
    this.destroyed = true;
    this.timers.forEach((id) => clearTimeout(id));
    this.timers = [];
    sound.stopSpeech();
  }

  _later(fn, ms) {
    const id = setTimeout(() => {
      if (!this.destroyed) fn();
    }, ms);
    this.timers.push(id);
    return id;
  }

  start() {
    this.renderRound();
  }

  renderRound() {
    if (this.destroyed) return;
    if (this.currentIdx >= this.rounds.length) {
      const durationSec = Math.max(1, Math.round((Date.now() - this.startedAt) / 1000));
      sound.playVictory();
      confetti.burst(110);
      this.onComplete({
        playId: this.playId,
        score: this.score,
        total: this.rounds.length,
        firstTryCorrect: this.firstTryCorrect,
        durationSec,
      });
      return;
    }

    const round = this.rounds[this.currentIdx];
    this.hadMistakeThisRound = false;
    this.locked = false;

    const dotsHtml = this.rounds
      .map((_, i) => {
        const cls = i < this.currentIdx ? 'done' : i === this.currentIdx ? 'current' : '';
        return `<div class="round-dot ${cls}" aria-label="Câu ${i + 1}">${i < this.currentIdx ? '✓' : i + 1}</div>`;
      })
      .join('');

    this.container.innerHTML = `
      <div class="game-shell anim-pop">
        <div class="game-topbar">
          <button type="button" class="btn btn-ghost btn-sm" id="game-back-btn">← Quay lại</button>
          <div class="game-progress-dots" role="status" aria-label="Tiến độ câu hỏi">
            ${dotsHtml}
          </div>
          <div class="pill pill-sun">⭐ ${this.score}/${this.rounds.length} câu đúng</div>
        </div>

        <div class="game-board">
          <div class="prompt-bar">
            <div class="prompt-mascot anim-float">${renderIconSvg(this.topic.mascot || 'bear', 58)}</div>
            <div class="prompt-text" id="game-prompt-text">${escapeHtml(round.prompt)}</div>
            <div class="prompt-actions">
              <button type="button" class="btn btn-sky btn-sm btn-primary" id="btn-speak-prompt" title="Nghe đọc câu hỏi">🔊 Nghe</button>
              <button type="button" class="btn btn-sun btn-sm" id="btn-hint-prompt" title="Xem gợi ý">💡 Gợi ý</button>
            </div>
          </div>

          <div id="game-stage-area"></div>

          <div id="game-feedback" class="feedback-banner" aria-live="polite"></div>
        </div>
      </div>
    `;

    this.container.querySelector('#game-back-btn').addEventListener('click', () => {
      sound.playTap();
      this.destroy();
      this.onExit();
    });

    this.container.querySelector('#btn-speak-prompt').addEventListener('click', () => {
      sound.playTap();
      sound.speak(round.speakText || round.prompt, true);
    });

    this.container.querySelector('#btn-hint-prompt').addEventListener('click', () => {
      sound.playTap();
      const hintMsg = round.hint || 'Bé hãy quan sát kỹ hình vẽ và đếm thật chậm nhé!';
      this.showFeedback(hintMsg, 'hint');
      sound.speak(hintMsg, true);
      if (typeof round.onHint === 'function') {
        round.onHint(this.container.querySelector('#game-stage-area'));
      }
    });

    const stage = this.container.querySelector('#game-stage-area');
    const api = {
      markCorrect: (customMsg) => this.handleCorrect(customMsg),
      markWrong: (customMsg) => this.handleWrong(customMsg),
      showHint: (msg) => this.showFeedback(msg, 'hint'),
      isLocked: () => this.locked,
    };

    round.render(stage, api);

    // Speak prompt gently if voice is on
    this._later(() => {
      if (sound.voiceEnabled) {
        sound.speak(round.speakText || round.prompt, false);
      }
    }, 180);
  }

  showFeedback(message, kind = 'ok') {
    const el = this.container.querySelector('#game-feedback');
    if (!el) return;
    el.className = `feedback-banner visible ${kind}`;
    el.textContent = message;
  }

  handleCorrect(customMsg) {
    if (this.locked || this.destroyed) return;
    this.locked = true;
    this.score += 1;
    if (!this.hadMistakeThisRound) {
      this.firstTryCorrect += 1;
    }
    sound.playCorrect();
    confetti.sparkle();
    const praise = customMsg || randomPraise();
    this.showFeedback(`🌟 ${praise}`, 'ok');
    if (sound.voiceEnabled) {
      sound.speak(praise, false);
    }
    this._later(() => {
      this.currentIdx += 1;
      this.renderRound();
    }, 1250);
  }

  handleWrong(customMsg) {
    if (this.locked || this.destroyed) return;
    this.hadMistakeThisRound = true;
    sound.playRetry();
    const msg = customMsg || 'Chưa đúng rồi, bé thử chọn lại lần nữa nhé! 💪';
    this.showFeedback(`💛 ${msg}`, 'retry');
    if (sound.voiceEnabled) {
      sound.speak(msg, false);
    }
  }
}
