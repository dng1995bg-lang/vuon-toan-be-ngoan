/**
 * Topic 6: Quy Luật & Ma Trận Logic (3 signature interactive games!)
 * - pat-train: Pattern sequence trains (ABAB, AABB, ABC, ABBA)
 * - pat-matrix-2x2: 2x2 Attribute Logic Matrix (Row = Shape, Column = Color) with visual clue highlighting
 * - pat-matrix-3x3: 3x3 Preschool Gifted Matrix (Shape × Color 3x3 & Picture Sudoku 3x3)
 */

import { renderIconSvg, renderShapeSvg, SHAPE_COLORS } from '../svg-art.js';
import { shuffle } from './engine.js';

export function buildPatternMatrixRounds(gameId) {
  if (gameId === 'pat-train') return buildPatternTrain();
  if (gameId === 'pat-matrix-2x2') return buildMatrix2x2();
  return buildMatrix3x3();
}

/** Game 6.1: Đoàn Tàu Quy Luật (ABAB, AABB, ABC, ABBA) */
function buildPatternTrain() {
  const tokenBank = [
    { id: 'apple', label: 'Táo đỏ', render: (sz) => renderIconSvg('apple', sz) },
    { id: 'banana', label: 'Chuối vàng', render: (sz) => renderIconSvg('banana', sz) },
    { id: 'strawberry', label: 'Dâu tây', render: (sz) => renderIconSvg('strawberry', sz) },
    { id: 'star_gold', label: 'Ngôi sao', render: (sz) => renderIconSvg('star_gold', sz) },
    { id: 'butterfly', label: 'Bướm xanh', render: (sz) => renderIconSvg('butterfly', sz) },
    { id: 'cupcake', label: 'Bánh ngọt', render: (sz) => renderIconSvg('cupcake', sz) },
    { id: 'circle_red', label: 'Tròn đỏ', render: (sz) => renderShapeSvg('circle', 'red', sz) },
    { id: 'square_blue', label: 'Vuông xanh', render: (sz) => renderShapeSvg('square', 'blue', sz) },
    { id: 'tri_green', label: 'Tam giác xanh', render: (sz) => renderShapeSvg('triangle', 'green', sz) },
  ];

  const schemas = [
    { name: 'ABAB (xen kẽ 2 hình)', seq: [0, 1, 0, 1, 0, 1], missingIdx: 5 },
    { name: 'ABAB (tìm toa ở giữa)', seq: [0, 1, 0, 1, 0, 1], missingIdx: 3 },
    { name: 'AABB (2 giống rồi 2 giống)', seq: [0, 0, 1, 1, 0, 0], missingIdx: 5 },
    { name: 'ABC (lặp lại 3 hình)', seq: [0, 1, 2, 0, 1, 2], missingIdx: 5 },
    { name: 'ABC (tìm hình thứ 5)', seq: [0, 1, 2, 0, 1, 2], missingIdx: 4 },
  ];

  return schemas.map((sch) => {
    const picked = shuffle(tokenBank).slice(0, 4);
    const answerToken = picked[sch.seq[sch.missingIdx]];
    const options = shuffle(picked.slice(0, 3));
    if (!options.some((o) => o.id === answerToken.id)) {
      options[0] = answerToken;
    }
    const finalOpts = shuffle(options);

    return {
      prompt: 'Quan sát quy luật trên đoàn tàu! Toa dấu hỏi (?) là hình nào bé ơi?',
      speakText: 'Bé hãy đọc to thứ tự các hình trên đoàn tàu rồi chọn hình đúng điền vào toa dấu hỏi nhé!',
      hint: `Quy luật của đoàn tàu này là dạng ${sch.name}. Bé đọc nhẩm từ trái sang phải nhé!`,
      render(stage, api) {
        stage.innerHTML = `
          <div style="text-align:center;margin-bottom:10px;">
            <span class="pill pill-pink">🚂 Quy luật: ${sch.name}</span>
          </div>
          <div class="train-track">
            <div style="font-size:2.3rem;margin-right:4px;" aria-hidden="true">🚂</div>
            ${sch.seq
              .map((tokIdx, i) => {
                if (i === sch.missingIdx) {
                  return `<div class="train-car mystery" id="train-missing-car">?</div>`;
                }
                return `<div class="train-car">${picked[tokIdx].render(56)}</div>`;
              })
              .join('')}
          </div>

          <div class="choice-grid choice-grid-3" style="margin-top:26px;">
            ${finalOpts
              .map(
                (o, i) => `
              <button type="button" class="choice-card" data-idx="${i}" style="min-height:118px;">
                ${o.render(62)}
                <span class="choice-sub">${o.label}</span>
              </button>`
              )
              .join('')}
          </div>
        `;

        stage.querySelectorAll('.choice-card').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (api.isLocked()) return;
            const o = finalOpts[Number(btn.dataset.idx)];
            if (o.id === answerToken.id) {
              btn.classList.add('is-correct');
              const miss = stage.querySelector('#train-missing-car');
              if (miss) {
                miss.classList.remove('mystery');
                miss.style.borderColor = 'var(--mint-500)';
                miss.style.background = 'var(--mint-100)';
                miss.innerHTML = answerToken.render(56);
              }
              api.markCorrect(`Tu tu xình xịch! Đúng là ${answerToken.label}, đoàn tàu chạy thôi!`);
            } else {
              btn.classList.add('is-wrong');
              setTimeout(() => btn.classList.remove('is-wrong'), 450);
              api.markWrong('Chưa khớp quy luật lặp của đoàn tàu, bé đọc lại từ đầu tàu nhé!');
            }
          });
        });
      },
    };
  });
}

/** Game 6.2: Ma Trận 2×2 Kỳ Diệu (Row = Shape, Column = Color) */
function buildMatrix2x2() {
  const allShapes = [
    { key: 'circle', name: 'Tròn' },
    { key: 'square', name: 'Vuông' },
    { key: 'triangle', name: 'Tam giác' },
    { key: 'star', name: 'Ngôi sao' },
    { key: 'heart', name: 'Trái tim' },
  ];
  const allColors = ['red', 'blue', 'yellow', 'green', 'purple'];
  const missingPositions = shuffle([
    [1, 1], [1, 0], [0, 1], [1, 1], [0, 0],
  ]);

  return missingPositions.map(([mRow, mCol]) => {
    const shapes = shuffle(allShapes).slice(0, 2);
    const colors = shuffle(allColors).slice(0, 2);

    const ansShape = shapes[mRow];
    const ansColor = colors[mCol];
    const otherShape = shapes[1 - mRow];
    const otherColor = colors[1 - mCol];

    const opts = shuffle([
      { shape: ansShape, color: ansColor, ok: true },
      { shape: ansShape, color: otherColor, ok: false },
      { shape: otherShape, color: ansColor, ok: false },
      { shape: otherShape, color: otherColor, ok: false },
    ]);

    return {
      prompt: 'Nhìn HÀNG NGANG (hình dạng) và CỘT DỌC (màu sắc) của Ma Trận 2×2 để tìm ô dấu hỏi (?) nhé!',
      speakText: 'Quan sát hàng ngang để biết hình gì, và cột dọc để biết màu gì, rồi chọn hình điền vào ô dấu hỏi nhé!',
      hint: `Ô dấu hỏi nằm ở hàng ${ansShape.name} và cột màu ${SHAPE_COLORS[ansColor].name}!`,
      onHint(stage) {
        stage.querySelectorAll(`[data-r="${mRow}"], [data-c="${mCol}"]`).forEach((el) => {
          el.classList.add('highlight-clue');
        });
      },
      render(stage, api) {
        stage.innerHTML = `
          <div class="matrix-wrap">
            <div class="matrix-grid m2-labeled">
              <div class="matrix-header-cell">↘️</div>
              ${colors
                .map(
                  (c, ci) => `
                <div class="matrix-header-cell" data-c="${ci}">
                  <span style="display:inline-block;width:28px;height:28px;border-radius:50%;background:${SHAPE_COLORS[c].fill};border:3px solid ${SHAPE_COLORS[c].stroke};"></span>
                  <span style="margin-top:4px;font-size:0.78rem;">${SHAPE_COLORS[c].name}</span>
                </div>`
                )
                .join('')}

              ${shapes
                .map((sh, ri) => {
                  const rowHeader = `<div class="matrix-header-cell" data-r="${ri}">${renderShapeSvg(sh.key, 'red', 34, { silhouette: true })}</div>`;
                  const rowCells = colors
                    .map((c, ci) => {
                      if (ri === mRow && ci === mCol) {
                        return `<div class="matrix-cell mystery" id="m2-target" data-r="${ri}" data-c="${ci}">?</div>`;
                      }
                      return `<div class="matrix-cell" data-r="${ri}" data-c="${ci}">${renderShapeSvg(sh.key, c, 64, { cute: true })}</div>`;
                    })
                    .join('');
                  return rowHeader + rowCells;
                })
                .join('')}
            </div>
          </div>

          <div class="choice-grid choice-grid-4">
            ${opts
              .map(
                (o, i) => `
              <button type="button" class="choice-card" data-idx="${i}" style="min-height:112px;">
                ${renderShapeSvg(o.shape.key, o.color, 64, { cute: true })}
              </button>`
              )
              .join('')}
          </div>
        `;

        stage.querySelectorAll('.choice-card').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (api.isLocked()) return;
            const o = opts[Number(btn.dataset.idx)];
            if (o.ok) {
              btn.classList.add('is-correct');
              const tgt = stage.querySelector('#m2-target');
              if (tgt) {
                tgt.classList.remove('mystery');
                tgt.style.borderColor = 'var(--mint-500)';
                tgt.style.background = 'var(--mint-100)';
                tgt.innerHTML = renderShapeSvg(ansShape.key, ansColor, 64, { cute: true });
              }
              api.markCorrect(`Siêu thông minh! Hàng ${ansShape.name} + cột màu ${SHAPE_COLORS[ansColor].name}!`);
            } else {
              btn.classList.add('is-wrong');
              setTimeout(() => btn.classList.remove('is-wrong'), 450);
              api.markWrong(`Bé gióng hàng ngang xem là hình gì và gióng cột dọc xem màu gì nhé!`);
            }
          });
        });
      },
    };
  });
}

/** Game 6.3: Ma Trận 3×3 Siêu Trí Tuệ (3×3 Attribute Matrix + 3×3 Picture Sudoku) */
function buildMatrix3x3() {
  const allShapes = [
    { key: 'circle', name: 'Tròn' },
    { key: 'square', name: 'Vuông' },
    { key: 'triangle', name: 'Tam giác' },
    { key: 'star', name: 'Ngôi sao' },
    { key: 'heart', name: 'Trái tim' },
  ];
  const allColors = ['red', 'blue', 'yellow', 'green', 'purple'];

  const rounds = [];

  // 3 Attribute Matrix 3x3 puzzles (Row = Shape, Col = Color)
  const missCoords = shuffle([
    [2, 2], [1, 2], [2, 1], [1, 1], [0, 2],
  ]).slice(0, 3);

  missCoords.forEach(([mRow, mCol]) => {
    const shapes = shuffle(allShapes).slice(0, 3);
    const colors = shuffle(allColors).slice(0, 3);
    const ansShape = shapes[mRow];
    const ansColor = colors[mCol];

    const altShape = shapes[(mRow + 1) % 3];
    const altShape2 = shapes[(mRow + 2) % 3];
    const altColor = colors[(mCol + 1) % 3];
    const altColor2 = colors[(mCol + 2) % 3];

    const opts = shuffle([
      { shape: ansShape, color: ansColor, ok: true },
      { shape: ansShape, color: altColor, ok: false },
      { shape: altShape, color: ansColor, ok: false },
      { shape: altShape2, color: altColor2, ok: false },
    ]);

    rounds.push({
      prompt: 'Thử thách Ma Trận 3×3! Gióng hàng ngang và cột dọc tìm hình ở ô dấu hỏi (?) nhé!',
      speakText: 'Bé nhìn hàng ngang để biết hình dạng và nhìn cột dọc để biết màu sắc của ô dấu hỏi trong bảng 3 nhân 3 nhé!',
      hint: `Ô dấu hỏi ở hàng ${ansShape.name} và cột màu ${SHAPE_COLORS[ansColor].name}!`,
      onHint(stage) {
        stage.querySelectorAll(`[data-r="${mRow}"], [data-c="${mCol}"]`).forEach((el) => {
          el.classList.add('highlight-clue');
        });
      },
      render(stage, api) {
        stage.innerHTML = `
          <div class="matrix-wrap">
            <div class="matrix-grid m3-labeled">
              <div class="matrix-header-cell">3×3</div>
              ${colors
                .map(
                  (c, ci) => `
                <div class="matrix-header-cell" data-c="${ci}">
                  <span style="display:inline-block;width:24px;height:24px;border-radius:50%;background:${SHAPE_COLORS[c].fill};border:2.5px solid ${SHAPE_COLORS[c].stroke};"></span>
                </div>`
                )
                .join('')}
              ${shapes
                .map((sh, ri) => {
                  const rh = `<div class="matrix-header-cell" data-r="${ri}">${renderShapeSvg(sh.key, 'red', 30, { silhouette: true })}</div>`;
                  const cells = colors
                    .map((c, ci) => {
                      if (ri === mRow && ci === mCol) {
                        return `<div class="matrix-cell mystery" id="m3-target" data-r="${ri}" data-c="${ci}">?</div>`;
                      }
                      return `<div class="matrix-cell" data-r="${ri}" data-c="${ci}">${renderShapeSvg(sh.key, c, 56)}</div>`;
                    })
                    .join('');
                  return rh + cells;
                })
                .join('')}
            </div>
          </div>

          <div class="choice-grid choice-grid-4">
            ${opts
              .map(
                (o, i) => `
              <button type="button" class="choice-card" data-idx="${i}" style="min-height:104px;">
                ${renderShapeSvg(o.shape.key, o.color, 58)}
              </button>`
              )
              .join('')}
          </div>
        `;

        stage.querySelectorAll('.choice-card').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (api.isLocked()) return;
            const o = opts[Number(btn.dataset.idx)];
            if (o.ok) {
              btn.classList.add('is-correct');
              const tgt = stage.querySelector('#m3-target');
              if (tgt) {
                tgt.classList.remove('mystery');
                tgt.style.borderColor = 'var(--mint-500)';
                tgt.style.background = 'var(--mint-100)';
                tgt.innerHTML = renderShapeSvg(ansShape.key, ansColor, 56);
              }
              api.markCorrect(`Thiên tài nhí! Hoàn thành Ma Trận 3×3 xuất sắc!`);
            } else {
              btn.classList.add('is-wrong');
              setTimeout(() => btn.classList.remove('is-wrong'), 450);
              api.markWrong('Bé bấm Gợi ý 💡 để thấy hàng ngang và cột dọc giao nhau nhé!');
            }
          });
        });
      },
    });
  });

  // 2 Picture Sudoku 3x3 puzzles (each row & col has all 3 cute icons once!)
  const iconSets = [
    [
      { key: 'apple', name: 'Quả táo' },
      { key: 'banana', name: 'Quả chuối' },
      { key: 'strawberry', name: 'Quả dâu' },
    ],
    [
      { key: 'bear', name: 'Gấu Nâu' },
      { key: 'bunny', name: 'Thỏ Ngọc' },
      { key: 'cat', name: 'Mèo Cam' },
    ],
  ];

  iconSets.forEach((set) => {
    const perm = shuffle(set);
    // Valid 3x3 Latin square
    const grid = [
      [perm[0], perm[1], perm[2]],
      [perm[1], perm[2], perm[0]],
      [perm[2], perm[0], perm[1]],
    ];
    const mRow = 2;
    const mCol = 1;
    const answer = grid[mRow][mCol];
    const opts = shuffle(perm);

    rounds.push({
      prompt: 'Bảng Sudoku 3×3! Mỗi hàng và mỗi cột đều có đủ 3 bạn khác nhau. Ô dấu hỏi (?) thiếu bạn nào?',
      speakText: 'Mỗi hàng ngang và cột dọc đều có đủ 3 hình khác nhau. Bé xem hàng dưới cùng còn thiếu hình nào nhé!',
      hint: `Nhìn hàng có ô dấu hỏi: đã có 2 bạn rồi, bạn còn thiếu chính là ${answer.name}!`,
      onHint(stage) {
        stage.querySelectorAll(`[data-r="${mRow}"], [data-c="${mCol}"]`).forEach((el) => {
          el.classList.add('highlight-clue');
        });
      },
      render(stage, api) {
        stage.innerHTML = `
          <div class="matrix-wrap">
            <div class="matrix-grid m3">
              ${grid
                .map((row, ri) =>
                  row
                    .map((cell, ci) => {
                      if (ri === mRow && ci === mCol) {
                        return `<div class="matrix-cell mystery" id="sudoku-target" data-r="${ri}" data-c="${ci}">?</div>`;
                      }
                      return `<div class="matrix-cell" data-r="${ri}" data-c="${ci}">${renderIconSvg(cell.key, 58)}</div>`;
                    })
                    .join('')
                )
                .join('')}
            </div>
          </div>

          <div class="choice-grid choice-grid-3">
            ${opts
              .map(
                (o, i) => `
              <button type="button" class="choice-card" data-idx="${i}" style="min-height:112px;">
                ${renderIconSvg(o.key, 58)}
                <span class="choice-sub">${o.name}</span>
              </button>`
              )
              .join('')}
          </div>
        `;

        stage.querySelectorAll('.choice-card').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (api.isLocked()) return;
            const o = opts[Number(btn.dataset.idx)];
            if (o.key === answer.key) {
              btn.classList.add('is-correct');
              const tgt = stage.querySelector('#sudoku-target');
              if (tgt) {
                tgt.classList.remove('mystery');
                tgt.style.borderColor = 'var(--mint-500)';
                tgt.style.background = 'var(--mint-100)';
                tgt.innerHTML = renderIconSvg(answer.key, 58);
              }
              api.markCorrect(`Đỉnh cao! Ô dấu hỏi thiếu ${answer.name}!`);
            } else {
              btn.classList.add('is-wrong');
              setTimeout(() => btn.classList.remove('is-wrong'), 450);
              api.markWrong(`Bạn ${o.name} đã xuất hiện ở hàng đó rồi, bé chọn bạn chưa xuất hiện nhé!`);
            }
          });
        });
      },
    });
  });

  return rounds;
}
