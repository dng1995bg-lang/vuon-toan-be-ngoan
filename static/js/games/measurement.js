/**
 * Topic 4: Kích Thước & Đo Lường (3 interactive games)
 * - meas-compare: Compare tall/short, long/short, big/small (2-3 proportional SVGs)
 * - meas-order: Order 3-4 objects from smallest->largest or tallest->shortest onto pedestals
 * - meas-blocks: Montessori unit-block measurement (count how many colorful blocks long)
 */

import { sound, VN_NUMBERS } from '../audio.js';
import { renderSizedProp } from '../svg-art.js';
import { shuffle, buildNumberChoices } from './engine.js';

export function buildMeasurementRounds(gameId, childAge = 4) {
  if (gameId === 'meas-compare') return buildCompareSize();
  if (gameId === 'meas-order') return buildOrderSize(childAge);
  return buildMeasureBlocks();
}

/** Game 4.1: Thám Tử Kích Thước */
function buildCompareSize() {
  const puzzles = shuffle([
    {
      prompt: 'Bé hãy chọn bạn HƯƠU CAO CỔ nào CAO NHẤT nhé!',
      hint: 'So sánh đỉnh đầu của 3 bạn hươu xem bạn nào vươn cao nhất!',
      kind: 'giraffe',
      targetRank: 2, // highest
      items: [
        { rank: 0, scale: 0.25, color: '#FFD04C', label: 'Hươu A' },
        { rank: 1, scale: 0.62, color: '#FFD04C', label: 'Hươu B' },
        { rank: 2, scale: 1.0, color: '#FFD04C', label: 'Hươu C' },
      ],
    },
    {
      prompt: 'Cây thông nào THẤP NHẤT trong khu rừng?',
      hint: 'Tìm cây thông bé xíu thấp nhất trong 3 cây nhé!',
      kind: 'tree',
      targetRank: 0,
      items: [
        { rank: 0, scale: 0.22, color: '#28C77B', label: 'Cây A' },
        { rank: 1, scale: 0.6, color: '#22A865', label: 'Cây B' },
        { rank: 2, scale: 1.0, color: '#1A8D54', label: 'Cây C' },
      ],
    },
    {
      prompt: 'Chiếc bút chì nào DÀI NHẤT?',
      hint: 'Nhìn chiều ngang của 3 chiếc bút chì xem chiếc nào dài hơn cả!',
      kind: 'pencil',
      targetRank: 2,
      horizontal: true,
      items: [
        { rank: 0, scale: 0.15, color: '#FF6B6B', label: 'Bút Đỏ' },
        { rank: 1, scale: 0.55, color: '#2E9BFF', label: 'Bút Xanh' },
        { rank: 2, scale: 1.0, color: '#FFB800', label: 'Bút Vàng' },
      ],
    },
    {
      prompt: 'Chiếc bút chì nào NGẮN NHẤT?',
      hint: 'Tìm chiếc bút chì ngắn xíu nhất trong 3 chiếc nhé!',
      kind: 'pencil',
      targetRank: 0,
      horizontal: true,
      items: [
        { rank: 0, scale: 0.12, color: '#8B68F6', label: 'Bút Tím' },
        { rank: 1, scale: 0.52, color: '#25C27A', label: 'Bút Xanh Lá' },
        { rank: 2, scale: 0.96, color: '#FF8A3D', label: 'Bút Cam' },
      ],
    },
    {
      prompt: 'Quả bóng nào TO NHẤT?',
      hint: 'Quả bóng to nhất chiếm diện tích lớn nhất trong 3 quả!',
      kind: 'ball',
      targetRank: 2,
      items: [
        { rank: 0, scale: 0.15, color: '#FF6B6B', label: 'Bóng Đỏ' },
        { rank: 1, scale: 0.55, color: '#2E9BFF', label: 'Bóng Xanh' },
        { rank: 2, scale: 1.0, color: '#FFB800', label: 'Bóng Vàng' },
      ],
    },
    {
      prompt: 'Bạn Gấu Nâu nào NHỎ NHẤT?',
      hint: 'Quan sát kích thước 3 bạn Gấu, chọn bạn Gấu nhỏ xíu nhất nhé!',
      kind: 'bear',
      targetRank: 0,
      items: [
        { rank: 0, scale: 0.12, color: '#B5723F', label: 'Gấu Em' },
        { rank: 1, scale: 0.55, color: '#B5723F', label: 'Gấu Anh' },
        { rank: 2, scale: 1.0, color: '#B5723F', label: 'Gấu Bố' },
      ],
    },
  ]).slice(0, 5);

  return puzzles.map((pz) => {
    const shuffled = shuffle(pz.items);
    return {
      prompt: pz.prompt,
      speakText: pz.prompt,
      hint: pz.hint,
      render(stage, api) {
        if (pz.horizontal) {
          stage.innerHTML = `
            <div style="display:flex;flex-direction:column;gap:14px;">
              ${shuffled
                .map(
                  (it, i) => `
                <button type="button" class="choice-card" data-idx="${i}" style="flex-direction:row;justify-content:space-between;padding:14px 22px;min-height:76px;">
                  <div style="display:flex;align-items:center;gap:12px;">${renderSizedProp(pz.kind, it.scale, it.color)}</div>
                  <span class="choice-sub">${it.label}</span>
                </button>`
                )
                .join('')}
            </div>
          `;
        } else {
          stage.innerHTML = `
            <div class="choice-grid choice-grid-3">
              ${shuffled
                .map(
                  (it, i) => `
                <button type="button" class="choice-card" data-idx="${i}" style="min-height:190px;justify-content:flex-end;padding-bottom:14px;">
                  <div style="display:flex;align-items:flex-end;justify-content:center;min-height:142px;">
                    ${renderSizedProp(pz.kind, it.scale, it.color)}
                  </div>
                  <span class="choice-sub">${it.label}</span>
                </button>`
                )
                .join('')}
            </div>
          `;
        }

        stage.querySelectorAll('.choice-card').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (api.isLocked()) return;
            const it = shuffled[Number(btn.dataset.idx)];
            if (it.rank === pz.targetRank) {
              btn.classList.add('is-correct');
              api.markCorrect('Mắt bé quan sát kích thước chuẩn quá!');
            } else {
              btn.classList.add('is-wrong');
              setTimeout(() => btn.classList.remove('is-wrong'), 450);
              api.markWrong('Chưa phải bạn này rồi, bé so sánh lại thật kỹ nhé!');
            }
          });
        });
      },
    };
  });
}

/** Game 4.2: Xếp Hàng Theo Thứ Tự (Ascending or Descending) */
function buildOrderSize(childAge) {
  const count = childAge === 5 ? 4 : 3;
  const scales3 = [0.16, 0.56, 1.0];
  const scales4 = [0.1, 0.38, 0.68, 1.0];
  const scales = count === 4 ? scales4 : scales3;

  const configs = shuffle([
    { kind: 'tree', dir: 'asc', prompt: `Xếp các cây thông từ THẤP đến CAO (1 → ${count})!`, color: '#25C27A' },
    { kind: 'giraffe', dir: 'desc', prompt: `Xếp các bạn hươu từ CAO đến THẤP (1 → ${count})!`, color: '#FFD04C' },
    { kind: 'ball', dir: 'asc', prompt: `Xếp các quả bóng từ NHỎ đến TO (1 → ${count})!`, color: '#2E9BFF' },
    { kind: 'bear', dir: 'desc', prompt: `Xếp gia đình Gấu từ TO đến NHỎ (1 → ${count})!`, color: '#B5723F' },
    { kind: 'ball', dir: 'desc', prompt: `Xếp các quả bóng từ TO đến NHỎ (1 → ${count})!`, color: '#FF6B6B' },
  ]);

  return configs.map((cfg) => {
    const orderedItems = scales.map((sc, idx) => ({ id: idx, rank: idx, scale: sc }));
    const expectedOrder = cfg.dir === 'asc'
      ? orderedItems.map((x) => x.rank)
      : [...orderedItems.map((x) => x.rank)].reverse();
    const poolInitial = shuffle(orderedItems);

    return {
      prompt: cfg.prompt,
      speakText: cfg.prompt,
      hint:
        cfg.dir === 'asc'
          ? 'Bé chọn hình nhỏ nhất / thấp nhất trước cho ô số 1, rồi lớn dần lên nhé!'
          : 'Bé chọn hình to nhất / cao nhất trước cho ô số 1, rồi nhỏ dần lại nhé!',
      render(stage, api) {
        const placed = [];
        let remaining = [...poolInitial];

        const repaint = () => {
          stage.innerHTML = `
            <div class="order-slots">
              ${expectedOrder
                .map((_, slotIdx) => {
                  const item = placed[slotIdx];
                  return `
                    <div class="order-slot" style="${item ? 'border-color:var(--mint-500);background:#F2FFF8;' : ''}">
                      <div class="order-slot-num">${slotIdx + 1}</div>
                      <div style="display:flex;align-items:flex-end;justify-content:center;min-height:92px;">
                        ${item ? renderSizedProp(cfg.kind, item.scale * 0.72, cfg.color) : '<span style="color:var(--ink-400);font-weight:800;">Trống</span>'}
                      </div>
                    </div>`;
                })
                .join('')}
            </div>

            <div style="text-align:center;font-weight:800;color:var(--ink-500);margin-bottom:10px;">
              ${remaining.length > 0 ? `👆 Chọn hình đặt vào ô số ${placed.length + 1}:` : '🎉 Tuyệt vời!'}
            </div>

            <div class="choice-grid" style="grid-template-columns:repeat(${Math.max(1, remaining.length)}, 1fr);">
              ${remaining
                .map(
                  (it) => `
                <button type="button" class="choice-card" data-id="${it.id}" style="min-height:150px;justify-content:flex-end;">
                  ${renderSizedProp(cfg.kind, it.scale * 0.85, cfg.color)}
                </button>`
                )
                .join('')}
            </div>
          `;

          stage.querySelectorAll('[data-id]').forEach((btn) => {
            btn.addEventListener('click', () => {
              if (api.isLocked()) return;
              const id = Number(btn.dataset.id);
              const nextExpectedRank = expectedOrder[placed.length];
              const picked = remaining.find((x) => x.id === id);
              if (!picked) return;

              if (picked.rank === nextExpectedRank) {
                sound.playCount(placed.length + 1);
                placed.push(picked);
                remaining = remaining.filter((x) => x.id !== id);
                repaint();
                if (remaining.length === 0) {
                  api.markCorrect('Xuất sắc! Bé xếp hàng theo thứ tự kích thước chuẩn không cần chỉnh!');
                }
              } else {
                btn.classList.add('is-wrong');
                setTimeout(() => btn.classList.remove('is-wrong'), 450);
                api.markWrong(
                  cfg.dir === 'asc'
                    ? 'Còn có hình nhỏ/thấp hơn nữa đấy, bé tìm hình nhỏ nhất còn lại nhé!'
                    : 'Còn có hình to/cao hơn nữa đấy, bé tìm hình to nhất còn lại nhé!'
                );
              }
            });
          });
        };

        repaint();
      },
    };
  });
}

/** Game 4.3: Đo Bằng Khối Vuông (Unit Block Measurement 2-7 blocks) */
function buildMeasureBlocks() {
  const blockColors = ['#FF6B6B', '#FFB800', '#25C27A', '#2E9BFF', '#8B68F6', '#FF5DA2', '#FF8A3D', '#16B3B8'];
  const lengths = shuffle([2, 3, 4, 5, 6, 7]).slice(0, 5);
  const objects = shuffle([
    { name: 'chiếc bút chì xanh', color: '#2E9BFF' },
    { name: 'chiếc bút chì đỏ', color: '#FF6B6B' },
    { name: 'chiếc bút chì vàng', color: '#FFB800' },
    { name: 'chiếc bút chì tím', color: '#8B68F6' },
    { name: 'chiếc bút chì xanh lá', color: '#25C27A' },
  ]);

  return lengths.map((len, idx) => {
    const obj = objects[idx % objects.length];
    const choices = buildNumberChoices(len, 2, 8, 4);
    const totalPx = len * 56 - 4;

    return {
      prompt: `Bé hãy đếm xem ${obj.name} dài bằng MẤY khối vuông màu bên dưới nhé!`,
      speakText: `Bé đếm các khối vuông thẳng hàng với ${obj.name} xem bút chì dài bằng mấy khối vuông nhé!`,
      hint: `Chạm từng khối vuông bên dưới để đếm 1, 2, 3... cho đến hết đầu bút chì nhé!`,
      render(stage, api) {
        let tapped = 0;

        stage.innerHTML = `
          <div class="measure-stage">
            <div style="display:flex;align-items:center;">
              <svg width="${totalPx}" height="46" viewBox="0 0 ${totalPx} 46" aria-hidden="true">
                <rect x="2" y="8" width="22" height="30" rx="6" fill="#FF8FA3" stroke="#C84660" stroke-width="2.5"/>
                <rect x="24" y="8" width="${Math.max(20, totalPx - 54)}" height="30" fill="${obj.color}" stroke="#1F2A44" stroke-width="2.5"/>
                <polygon points="${totalPx - 30},8 ${totalPx - 2},23 ${totalPx - 30},38" fill="#FDE6B1" stroke="#1F2A44" stroke-width="2.5" stroke-linejoin="round"/>
                <polygon points="${totalPx - 12},17 ${totalPx - 2},23 ${totalPx - 12},29" fill="#1F2A44"/>
              </svg>
            </div>

            <div class="unit-blocks-row" id="unit-row">
              ${Array.from({ length: len })
                .map(
                  (_, i) => `
                <button type="button" class="unit-block" data-bidx="${i}" style="background:${blockColors[i % blockColors.length]};">
                  ?
                </button>`
                )
                .join('')}
            </div>
            <div style="font-weight:800;font-size:0.9rem;color:var(--ink-500);">👆 Chạm vào từng khối vuông để đếm cùng bạn Ếch nhé!</div>
          </div>

          <div class="choice-grid choice-grid-4">
            ${choices
              .map(
                (n) => `
              <button type="button" class="choice-card num-card" data-val="${n}">
                <span>${n}</span>
                <span class="choice-sub">${n} khối vuông</span>
              </button>`
              )
              .join('')}
          </div>
        `;

        stage.querySelectorAll('.unit-block').forEach((blk) => {
          blk.addEventListener('click', () => {
            if (api.isLocked()) return;
            if (blk.dataset.counted) {
              sound.playTap();
              return;
            }
            tapped += 1;
            blk.dataset.counted = '1';
            blk.textContent = String(tapped);
            blk.style.transform = 'scale(1.08)';
            sound.playCount(tapped);
            if (sound.voiceEnabled) sound.speak(VN_NUMBERS[tapped], false);
          });
        });

        stage.querySelectorAll('.choice-card').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (api.isLocked()) return;
            const picked = Number(btn.dataset.val);
            if (picked === len) {
              btn.classList.add('is-correct');
              api.markCorrect(`Tuyệt vời! ${obj.name} dài đúng bằng ${len} khối vuông!`);
            } else {
              btn.classList.add('is-wrong');
              setTimeout(() => btn.classList.remove('is-wrong'), 450);
              api.markWrong('Bé chạm từng khối vuông để đếm lại cho thật chính xác nhé!');
            }
          });
        });
      },
    };
  });
}
