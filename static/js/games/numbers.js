/**
 * Topic 1: Số & Lượng trong phạm vi 10 (3 distinct interactive games)
 * - num-count-garden: Tap-to-count objects (1-10) + numeral choice
 * - num-fill-jar: Add/remove objects into basket to reach target number (1-10)
 * - num-compare: Compare two baskets (nhiều hơn, ít hơn, thêm cho bằng nhau)
 */

import { sound, VN_NUMBERS } from '../audio.js';
import { renderIconSvg } from '../svg-art.js';
import { shuffle, pickRandom, buildNumberChoices } from './engine.js';

const COUNT_ITEMS = [
  { key: 'apple', label: 'quả táo', plural: 'quả táo' },
  { key: 'strawberry', label: 'quả dâu', plural: 'quả dâu' },
  { key: 'orange', label: 'quả cam', plural: 'quả cam' },
  { key: 'banana', label: 'quả chuối', plural: 'quả chuối' },
  { key: 'butterfly', label: 'bạn bướm', plural: 'bạn bướm' },
  { key: 'star_gold', label: 'ngôi sao', plural: 'ngôi sao' },
  { key: 'fish', label: 'chú cá vàng', plural: 'chú cá vàng' },
  { key: 'balloon', label: 'quả bóng bay', plural: 'quả bóng bay' },
  { key: 'rose', label: 'bông hoa hồng', plural: 'bông hoa hồng' },
];

export function buildNumberGameRounds(gameId, childAge = 4) {
  if (gameId === 'num-count-garden') return buildCountGarden(childAge);
  if (gameId === 'num-fill-jar') return buildFillJar(childAge);
  return buildCompareBaskets(childAge);
}

/** Game 1.1: Đếm Quả Vườn Xanh (Interactive tap-to-count 1-10) */
function buildCountGarden(childAge) {
  const pool = childAge === 4 ? [2, 3, 4, 5, 6, 7, 8, 9, 10] : [3, 4, 5, 6, 7, 8, 9, 10];
  const targets = shuffle(pool).slice(0, 5);
  const items = shuffle(COUNT_ITEMS);

  return targets.map((target, idx) => {
    const item = items[idx % items.length];
    const choices = buildNumberChoices(target, 1, 10, 4);

    return {
      prompt: `Bé hãy chạm từng ${item.label} để đếm xem có tất cả bao nhiêu nhé!`,
      speakText: `Bé hãy đếm xem có bao nhiêu ${item.label} trong vườn rồi chọn số đúng nhé!`,
      hint: `Bé chạm lần lượt vào từng ${item.label}, mỗi lần chạm máy sẽ đếm giúp bé đó!`,
      render(stage, api) {
        let countedSet = new Map();
        let nextOrder = 1;

        stage.innerHTML = `
          <div class="garden-arena" id="count-arena">
            ${Array.from({ length: target })
              .map(
                (_, i) => `
              <button type="button" class="count-item-btn" data-idx="${i}" aria-label="${item.label} số ${i + 1}">
                ${renderIconSvg(item.key, 54)}
              </button>
            `
              )
              .join('')}
          </div>
          <div style="text-align:center;margin-top:12px;font-weight:800;color:var(--ink-500);" id="count-helper">
            👆 Chạm vào từng hình để đếm thành tiếng, hoặc chọn luôn chữ số bên dưới!
          </div>
          <div class="choice-grid choice-grid-4">
            ${choices
              .map(
                (n) => `
              <button type="button" class="choice-card num-card" data-val="${n}">
                <span>${n}</span>
                <span class="choice-sub">${VN_NUMBERS[n]}</span>
              </button>
            `
              )
              .join('')}
          </div>
        `;

        stage.querySelectorAll('.count-item-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (api.isLocked()) return;
            const i = btn.dataset.idx;
            if (!countedSet.has(i)) {
              const order = nextOrder++;
              countedSet.set(i, order);
              btn.classList.add('counted');
              const badge = document.createElement('span');
              badge.className = 'count-badge';
              badge.textContent = String(order);
              btn.appendChild(badge);
              sound.playCount(order);
              if (sound.voiceEnabled) sound.speak(VN_NUMBERS[order], false);
              const helper = stage.querySelector('#count-helper');
              if (helper) {
                helper.textContent =
                  order === target
                    ? `✨ Bé đã đếm đủ ${order} ${item.plural}! Bây giờ chọn số ${order} bên dưới nhé!`
                    : `Đang đếm: ${order} ${item.plural}...`;
              }
            } else {
              sound.playTap();
            }
          });
        });

        stage.querySelectorAll('.choice-card').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (api.isLocked()) return;
            const picked = Number(btn.dataset.val);
            if (picked === target) {
              btn.classList.add('is-correct');
              api.markCorrect(`Đúng rồi! Có tất cả ${target} ${item.plural}!`);
            } else {
              btn.classList.add('is-wrong');
              setTimeout(() => btn.classList.remove('is-wrong'), 500);
              api.markWrong(`Bé đếm lại từng ${item.label} cẩn thận nhé!`);
            }
          });
        });
      },
    };
  });
}

/** Game 1.2: Bỏ Kẹo Vào Giỏ (Create exact quantity 1-10) */
function buildFillJar(childAge) {
  const pool = childAge === 4 ? [2, 3, 4, 5, 6, 7, 8] : [3, 4, 5, 6, 7, 8, 9, 10];
  const targets = shuffle(pool).slice(0, 5);
  const items = shuffle(COUNT_ITEMS);

  return targets.map((target, idx) => {
    const item = items[idx % items.length];

    return {
      prompt: `Bé hãy bỏ đúng ${target} ${item.plural} vào giỏ cho bạn Gấu nhé!`,
      speakText: `Bé hãy bỏ đúng ${target} ${item.plural} vào giỏ rồi bấm nút Kiểm tra nhé!`,
      hint: `Mỗi lần bấm nút Thêm (+), một ${item.label} sẽ nhảy vào giỏ. Cần đúng ${target} nha!`,
      render(stage, api) {
        let count = 0;

        const repaint = () => {
          const basket = stage.querySelector('#jar-basket');
          const counter = stage.querySelector('#jar-current-count');
          if (!basket || !counter) return;
          counter.textContent = String(count);
          if (count === 0) {
            basket.innerHTML = `<div style="color:var(--ink-400);font-weight:800;font-size:1.05rem;">Giỏ đang trống — bấm nút Thêm (+) bên phải nhé!</div>`;
          } else {
            basket.innerHTML = Array.from({ length: count })
              .map(
                (_, i) => `
                <button type="button" class="count-item-btn counted anim-pop" data-remove="${i}" title="Chạm để lấy ra">
                  ${renderIconSvg(item.key, 50)}
                  <span class="count-badge">${i + 1}</span>
                </button>`
              )
              .join('');
            basket.querySelectorAll('[data-remove]').forEach((b) => {
              b.addEventListener('click', () => {
                if (api.isLocked() || count <= 0) return;
                count -= 1;
                sound.playTap();
                repaint();
              });
            });
          }
        };

        stage.innerHTML = `
          <div class="jar-workspace">
            <div class="jar-basket" id="jar-basket"></div>
            <div class="jar-target-sign">
              <div style="font-weight:800;color:var(--ink-500);font-size:0.9rem;">SỐ CẦN BỎ</div>
              <div class="jar-target-num">${target}</div>
              <div>${renderIconSvg(item.key, 48)}</div>
              <div class="pill pill-sky">Trong giỏ: <strong id="jar-current-count">0</strong></div>
              <div style="display:flex;gap:8px;width:100%;">
                <button type="button" class="btn btn-success" id="btn-add-one" style="flex:1;">➕ Thêm</button>
                <button type="button" class="btn btn-ghost" id="btn-sub-one" title="Bớt 1">➖</button>
              </div>
              <button type="button" class="btn btn-sun" id="btn-check-jar" style="width:100%;">✅ Kiểm tra</button>
            </div>
          </div>
        `;

        repaint();

        stage.querySelector('#btn-add-one').addEventListener('click', () => {
          if (api.isLocked()) return;
          if (count >= 10) {
            api.showHint('Giỏ đã đầy 10 món rồi, bé bấm nút Bớt (➖) nếu thừa nhé!');
            return;
          }
          count += 1;
          sound.playCount(count);
          if (sound.voiceEnabled) sound.speak(VN_NUMBERS[count], false);
          repaint();
        });

        stage.querySelector('#btn-sub-one').addEventListener('click', () => {
          if (api.isLocked() || count <= 0) return;
          count -= 1;
          sound.playTap();
          repaint();
        });

        stage.querySelector('#btn-check-jar').addEventListener('click', () => {
          if (api.isLocked()) return;
          if (count === target) {
            api.markCorrect(`Xuất sắc! Đúng ${target} ${item.plural} trong giỏ rồi!`);
          } else if (count < target) {
            api.markWrong(`Trong giỏ mới có ${count} thôi, bé thêm ${target - count} nữa nhé!`);
          } else {
            api.markWrong(`Trong giỏ có ${count} rồi, nhiều hơn ${target}! Bé bớt ${count - target} ra nhé!`);
          }
        });
      },
    };
  });
}

/** Game 1.3: Cân So Sánh Nhiều – Ít – Bằng Nhau */
function buildCompareBaskets() {
  const modes = shuffle(['more', 'less', 'more', 'equalize', 'less']);
  const items = shuffle(COUNT_ITEMS);

  return modes.map((mode, idx) => {
    const item = items[idx % items.length];
    let leftCount = pickRandom([2, 3, 4, 5, 6, 7, 8]);
    let rightCount = pickRandom([2, 3, 4, 5, 6, 7, 8].filter((n) => n !== leftCount));

    if (mode === 'equalize') {
      const diff = pickRandom([1, 2, 3]);
      leftCount = pickRandom([2, 3, 4, 5]);
      rightCount = leftCount + diff;
      const choices = buildNumberChoices(diff, 1, 5, 4);

      return {
        prompt: `Giỏ Thỏ có ${leftCount} ${item.plural}, giỏ Gấu có ${rightCount} ${item.plural}. Cần thêm mấy ${item.label} vào giỏ Thỏ để hai giỏ BẰNG NHAU?`,
        speakText: `Giỏ Thỏ có ${leftCount}, giỏ Gấu có ${rightCount}. Cần thêm mấy ${item.label} vào giỏ Thỏ để hai giỏ bằng nhau?`,
        hint: `Bé đếm từ ${leftCount} đến ${rightCount} xem thiếu mấy nhé!`,
        render(stage, api) {
          stage.innerHTML = `
            <div class="two-baskets">
              <div class="basket-box">
                <div class="basket-label">🐰 Giỏ Thỏ (${leftCount})</div>
                <div class="basket-items">${Array.from({ length: leftCount }).map(() => renderIconSvg(item.key, 44)).join('')}</div>
              </div>
              <div style="font-family:var(--font-display);font-size:2rem;font-weight:800;color:var(--sky-600);">⚖️</div>
              <div class="basket-box">
                <div class="basket-label">🐻 Giỏ Gấu (${rightCount})</div>
                <div class="basket-items">${Array.from({ length: rightCount }).map(() => renderIconSvg(item.key, 44)).join('')}</div>
              </div>
            </div>
            <div class="choice-grid choice-grid-4">
              ${choices
                .map(
                  (n) => `
                <button type="button" class="choice-card num-card" data-val="${n}">
                  <span>+${n}</span>
                  <span class="choice-sub">Thêm ${n}</span>
                </button>`
                )
                .join('')}
            </div>
          `;
          stage.querySelectorAll('.choice-card').forEach((btn) => {
            btn.addEventListener('click', () => {
              if (api.isLocked()) return;
              const picked = Number(btn.dataset.val);
              if (picked === diff) {
                btn.classList.add('is-correct');
                api.markCorrect(`Đúng rồi! ${leftCount} thêm ${diff} bằng ${rightCount}, hai giỏ bằng nhau rồi!`);
              } else {
                btn.classList.add('is-wrong');
                setTimeout(() => btn.classList.remove('is-wrong'), 450);
                api.markWrong(`Thử đếm lại từ ${leftCount} lên ${rightCount} nhé bé!`);
              }
            });
          });
        },
      };
    }

    const askMore = mode === 'more';
    const correctSide = askMore
      ? leftCount > rightCount ? 'left' : 'right'
      : leftCount < rightCount ? 'left' : 'right';

    return {
      prompt: askMore
        ? `Bé hãy chọn giỏ có NHIỀU ${item.plural} hơn nhé!`
        : `Bé hãy chọn giỏ có ÍT ${item.plural} hơn nhé!`,
      speakText: askMore
        ? `Giỏ nào có nhiều ${item.plural} hơn? Bé bấm vào giỏ đó nhé!`
        : `Giỏ nào có ít ${item.plural} hơn? Bé bấm vào giỏ đó nhé!`,
      hint: `Giỏ Thỏ có ${leftCount}, giỏ Gấu có ${rightCount}. Số nào ${askMore ? 'lớn hơn' : 'nhỏ hơn'} nhỉ?`,
      render(stage, api) {
        stage.innerHTML = `
          <div class="two-baskets">
            <button type="button" class="basket-box clickable" data-side="left">
              <div class="basket-label">🐰 Giỏ Thỏ Ngọc</div>
              <div class="basket-items">${Array.from({ length: leftCount }).map(() => renderIconSvg(item.key, 48)).join('')}</div>
              <div class="pill pill-pink">Chọn giỏ này</div>
            </button>
            <div style="font-family:var(--font-display);font-size:1.7rem;font-weight:800;color:var(--ink-400);">VS</div>
            <button type="button" class="basket-box clickable" data-side="right">
              <div class="basket-label">🐻 Giỏ Gấu Nâu</div>
              <div class="basket-items">${Array.from({ length: rightCount }).map(() => renderIconSvg(item.key, 48)).join('')}</div>
              <div class="pill pill-sun">Chọn giỏ này</div>
            </button>
          </div>
        `;
        stage.querySelectorAll('[data-side]').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (api.isLocked()) return;
            if (btn.dataset.side === correctSide) {
              btn.style.borderColor = 'var(--mint-500)';
              btn.style.background = 'var(--mint-100)';
              api.markCorrect(
                `Chính xác! ${leftCount} và ${rightCount} — bé so sánh ${askMore ? 'nhiều hơn' : 'ít hơn'} rất giỏi!`
              );
            } else {
              btn.classList.add('anim-wiggle');
              setTimeout(() => btn.classList.remove('anim-wiggle'), 450);
              api.markWrong(`Bé đếm số lượng từng giỏ rồi chọn giỏ ${askMore ? 'nhiều hơn' : 'ít hơn'} nhé!`);
            }
          });
        });
      },
    };
  });
}
