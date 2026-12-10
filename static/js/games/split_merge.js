/**
 * Topic 2: Tách & Gộp trong phạm vi 5 (Preschool 4-5yo core milestone!)
 * - sm-share-cakes: Interactive splitting 2-5 items onto 2 plates (Thỏ & Mèo)
 * - sm-magic-merge: Merging 2 groups into 1 total group (sum <= 5)
 * - sm-number-house: Ngôi nhà số (3, 4, 5) — find the missing window part
 */

import { sound, VN_NUMBERS } from '../audio.js';
import { renderIconSvg } from '../svg-art.js';
import { shuffle, pickRandom, buildNumberChoices } from './engine.js';

const SM_ITEMS = [
  { key: 'cupcake', label: 'chiếc bánh' },
  { key: 'apple', label: 'quả táo' },
  { key: 'candy', label: 'viên kẹo' },
  { key: 'strawberry', label: 'quả dâu' },
  { key: 'star_gold', label: 'ngôi sao' },
];

export function buildSplitMergeRounds(gameId) {
  if (gameId === 'sm-share-cakes') return buildShareCakes();
  if (gameId === 'sm-magic-merge') return buildMagicMerge();
  return buildNumberHouse();
}

/** Game 2.1: Chia Bánh Cho Hai Bạn (Tách nhóm 3, 4, 5 thành 2 phần) */
function buildShareCakes() {
  const configs = shuffle([
    { total: 4, targetLeft: 1, targetRight: 3 },
    { total: 4, targetLeft: 2, targetRight: 2 },
    { total: 5, targetLeft: 2, targetRight: 3 },
    { total: 5, targetLeft: 1, targetRight: 4 },
    { total: 3, targetLeft: 1, targetRight: 2 },
    { total: 5, targetLeft: 3, targetRight: 2 },
  ]).slice(0, 5);
  const items = shuffle(SM_ITEMS);

  return configs.map((cfg, idx) => {
    const item = items[idx % items.length];
    return {
      prompt: `Có ${cfg.total} ${item.label}. Bé hãy chia cho Thỏ ${cfg.targetLeft} cái, phần còn lại cho Mèo nhé!`,
      speakText: `Có ${cfg.total} ${item.label}. Bé hãy tách ${cfg.targetLeft} cái sang đĩa Thỏ Ngọc, còn lại sang đĩa Mèo Cam rồi bấm Kiểm tra nhé!`,
      hint: `Bấm vào nút "Sang đĩa Thỏ" hoặc "Sang đĩa Mèo" để tách sao cho Thỏ có ${cfg.targetLeft} và Mèo có ${cfg.targetRight}!`,
      render(stage, api) {
        let left = 0;
        let right = 0;

        const repaint = () => {
          const remaining = cfg.total - left - right;
          const tray = stage.querySelector('#sm-tray');
          const lBox = stage.querySelector('#sm-left-items');
          const rBox = stage.querySelector('#sm-right-items');
          const lNum = stage.querySelector('#sm-left-num');
          const rNum = stage.querySelector('#sm-right-num');
          if (!tray) return;

          tray.innerHTML =
            remaining > 0
              ? Array.from({ length: remaining }).map(() => renderIconSvg(item.key, 50)).join('')
              : `<span style="font-weight:800;color:var(--mint-600);">🎉 Đã chia hết ${cfg.total} ${item.label}! Bấm Kiểm tra nhé!</span>`;

          lBox.innerHTML = Array.from({ length: left }).map(() => renderIconSvg(item.key, 44)).join('');
          rBox.innerHTML = Array.from({ length: right }).map(() => renderIconSvg(item.key, 44)).join('');
          lNum.textContent = String(left);
          rNum.textContent = String(right);
        };

        stage.innerHTML = `
          <div style="text-align:center;margin-bottom:14px;">
            <div class="pill pill-sun" style="margin-bottom:10px;">Khay chung: Tổng cộng ${cfg.total} ${item.label}</div>
            <div class="garden-arena" id="sm-tray" style="min-height:92px;padding:12px;"></div>
          </div>

          <div class="two-baskets">
            <div class="basket-box" style="border-color:#FFA8C5;background:#FFF7FA;">
              <div class="basket-label">🐰 Đĩa Thỏ (cần ${cfg.targetLeft})</div>
              <div class="basket-items" id="sm-left-items" style="min-height:54px;"></div>
              <div class="bond-circle" id="sm-left-num" style="width:56px;height:56px;font-size:1.6rem;">0</div>
              <div style="display:flex;gap:8px;">
                <button type="button" class="btn btn-coral btn-sm" id="add-left">➕ Cho Thỏ</button>
                <button type="button" class="btn btn-ghost btn-sm" id="sub-left">↩</button>
              </div>
            </div>

            <div class="bond-diagram">
              <div class="bond-circle total">${cfg.total}</div>
              <div style="font-weight:900;color:var(--ink-500);font-size:0.9rem;">TÁCH THÀNH</div>
              <button type="button" class="btn btn-success" id="btn-check-split">✅ Kiểm tra</button>
            </div>

            <div class="basket-box" style="border-color:#FFC078;background:#FFF9F0;">
              <div class="basket-label">🐱 Đĩa Mèo (phần còn lại)</div>
              <div class="basket-items" id="sm-right-items" style="min-height:54px;"></div>
              <div class="bond-circle" id="sm-right-num" style="width:56px;height:56px;font-size:1.6rem;">0</div>
              <div style="display:flex;gap:8px;">
                <button type="button" class="btn btn-sun btn-sm" id="add-right">➕ Cho Mèo</button>
                <button type="button" class="btn btn-ghost btn-sm" id="sub-right">↩</button>
              </div>
            </div>
          </div>
        `;

        repaint();

        stage.querySelector('#add-left').addEventListener('click', () => {
          if (api.isLocked() || left + right >= cfg.total) return;
          left += 1;
          sound.playCount(left);
          repaint();
        });
        stage.querySelector('#sub-left').addEventListener('click', () => {
          if (api.isLocked() || left <= 0) return;
          left -= 1;
          sound.playTap();
          repaint();
        });
        stage.querySelector('#add-right').addEventListener('click', () => {
          if (api.isLocked() || left + right >= cfg.total) return;
          right += 1;
          sound.playCount(right);
          repaint();
        });
        stage.querySelector('#sub-right').addEventListener('click', () => {
          if (api.isLocked() || right <= 0) return;
          right -= 1;
          sound.playTap();
          repaint();
        });
        stage.querySelector('#btn-check-split').addEventListener('click', () => {
          if (api.isLocked()) return;
          if (left + right < cfg.total) {
            api.markWrong(`Trên khay vẫn còn ${cfg.total - left - right} ${item.label}, bé chia hết ra 2 đĩa nhé!`);
            return;
          }
          if (left === cfg.targetLeft && right === cfg.targetRight) {
            api.markCorrect(`Tuyệt vời! ${cfg.total} tách thành ${left} và ${right}!`);
          } else {
            api.markWrong(`Đĩa Thỏ cần đúng ${cfg.targetLeft} cái nhé, bé bấm ↩ để điều chỉnh lại nha!`);
          }
        });
      },
    };
  });
}

/** Game 2.2: Cỗ Máy Gộp Số Diệu Kỳ (Gộp 2 nhóm <= 5) */
function buildMagicMerge() {
  const pairs = shuffle([
    [1, 1], [1, 2], [2, 1], [2, 2], [1, 3], [3, 1], [2, 3], [3, 2], [1, 4], [4, 1],
  ]).slice(0, 5);
  const items = shuffle(SM_ITEMS);

  return pairs.map(([a, b], idx) => {
    const sum = a + b;
    const item = items[idx % items.length];
    const choices = buildNumberChoices(sum, 2, 5, 4);

    return {
      prompt: `Gộp ${a} ${item.label} với ${b} ${item.label} lại thành tất cả bao nhiêu?`,
      speakText: `Gộp ${a} ${item.label} và ${b} ${item.label} thì được tất cả mấy ${item.label}?`,
      hint: `Bé đếm gộp tất cả các hình ở hai giỏ lại với nhau nhé: ${a} thêm ${b}!`,
      render(stage, api) {
        stage.innerHTML = `
          <div class="two-baskets">
            <div class="basket-box" style="background:#FFF8E7;border-color:#FFD470;">
              <div class="basket-label">Nhóm 1: ${a}</div>
              <div class="basket-items">${Array.from({ length: a }).map(() => renderIconSvg(item.key, 52)).join('')}</div>
              <div class="bond-circle" style="width:58px;height:58px;font-size:1.7rem;">${a}</div>
            </div>

            <div style="text-align:center;">
              <div style="font-family:var(--font-display);font-size:2.6rem;font-weight:800;color:var(--mint-600);">➕</div>
              <div class="pill pill-mint">GỘP LẠI</div>
            </div>

            <div class="basket-box" style="background:#EBF8FF;border-color:#94D0FF;">
              <div class="basket-label">Nhóm 2: ${b}</div>
              <div class="basket-items">${Array.from({ length: b }).map(() => renderIconSvg(item.key, 52)).join('')}</div>
              <div class="bond-circle" style="width:58px;height:58px;font-size:1.7rem;">${b}</div>
            </div>
          </div>

          <div style="display:flex;justify-content:center;align-items:center;gap:14px;margin:16px 0 8px;">
            <span style="font-family:var(--font-display);font-size:1.5rem;font-weight:800;">${a} + ${b} =</span>
            <div class="bond-circle missing" id="merge-answer-slot">?</div>
          </div>

          <div class="choice-grid choice-grid-4">
            ${choices
              .map(
                (n) => `
              <button type="button" class="choice-card num-card" data-val="${n}">
                <span>${n}</span>
                <span class="choice-sub">${VN_NUMBERS[n]}</span>
              </button>`
              )
              .join('')}
          </div>
        `;

        stage.querySelectorAll('.choice-card').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (api.isLocked()) return;
            const picked = Number(btn.dataset.val);
            if (picked === sum) {
              btn.classList.add('is-correct');
              const slot = stage.querySelector('#merge-answer-slot');
              if (slot) {
                slot.classList.remove('missing');
                slot.classList.add('total');
                slot.textContent = String(sum);
              }
              api.markCorrect(`Đúng rồi! ${a} gộp với ${b} bằng ${sum}!`);
            } else {
              btn.classList.add('is-wrong');
              setTimeout(() => btn.classList.remove('is-wrong'), 450);
              api.markWrong(`Bé đếm lại toàn bộ ${item.label} ở cả hai giỏ nhé!`);
            }
          });
        });
      },
    };
  });
}

/** Game 2.3: Ngôi Nhà Số Bí Ẩn (3, 4, 5 — Find missing part) */
function buildNumberHouse() {
  const puzzles = shuffle([
    { total: 3, known: 1, missing: 2 },
    { total: 3, known: 2, missing: 1 },
    { total: 4, known: 1, missing: 3 },
    { total: 4, known: 2, missing: 2 },
    { total: 4, known: 3, missing: 1 },
    { total: 5, known: 1, missing: 4 },
    { total: 5, known: 2, missing: 3 },
    { total: 5, known: 3, missing: 2 },
    { total: 5, known: 4, missing: 1 },
  ]).slice(0, 5);
  const items = shuffle(SM_ITEMS);

  return puzzles.map((pz, idx) => {
    const item = items[idx % items.length];
    const choices = buildNumberChoices(pz.missing, 1, 5, 4);

    return {
      prompt: `Đây là Ngôi Nhà Số ${pz.total}. Ô bên trái có ${pz.known}, vậy ô dấu hỏi (?) cần mấy để đủ ${pz.total}?`,
      speakText: `Ngôi nhà số ${pz.total}! Cửa sổ bên trái có ${pz.known} ${item.label}. Cửa sổ bên phải cần thêm mấy để gộp lại bằng ${pz.total}?`,
      hint: `Bé xòe ${pz.total} ngón tay, gập bớt ${pz.known} ngón xem còn lại mấy ngón nhé!`,
      render(stage, api) {
        stage.innerHTML = `
          <div class="number-house">
            <div class="house-roof">🏠 Số ${pz.total}</div>
            <div class="house-body">
              <div class="house-window">
                <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:4px;">
                  ${Array.from({ length: pz.known }).map(() => renderIconSvg(item.key, 36)).join('')}
                </div>
                <strong style="font-family:var(--font-display);font-size:1.7rem;color:var(--sky-600);">${pz.known}</strong>
              </div>
              <div class="house-window mystery" id="house-mystery-win">
                <span style="font-family:var(--font-display);font-size:2.6rem;color:var(--coral-600);">?</span>
              </div>
            </div>
          </div>

          <div class="choice-grid choice-grid-4">
            ${choices
              .map(
                (n) => `
              <button type="button" class="choice-card" data-val="${n}">
                <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:3px;">
                  ${Array.from({ length: n }).map(() => renderIconSvg(item.key, 30)).join('')}
                </div>
                <span style="font-size:1.7rem;">${n}</span>
              </button>`
              )
              .join('')}
          </div>
        `;

        stage.querySelectorAll('.choice-card').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (api.isLocked()) return;
            const picked = Number(btn.dataset.val);
            if (picked === pz.missing) {
              btn.classList.add('is-correct');
              const win = stage.querySelector('#house-mystery-win');
              if (win) {
                win.classList.remove('mystery');
                win.style.borderColor = 'var(--mint-500)';
                win.style.background = 'var(--mint-100)';
                win.innerHTML = `
                  <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:4px;">
                    ${Array.from({ length: pz.missing }).map(() => renderIconSvg(item.key, 36)).join('')}
                  </div>
                  <strong style="font-family:var(--font-display);font-size:1.7rem;color:#0E6B3E;">${pz.missing}</strong>
                `;
              }
              api.markCorrect(`Quá đỉnh! ${pz.known} và ${pz.missing} tạo thành ngôi nhà số ${pz.total}!`);
            } else {
              btn.classList.add('is-wrong');
              setTimeout(() => btn.classList.remove('is-wrong'), 450);
              api.markWrong(`Nếu chọn ${picked} thì ${pz.known} và ${picked} là ${pz.known + picked}, chưa phải ${pz.total} bé ơi!`);
            }
          });
        });
      },
    };
  });
}
