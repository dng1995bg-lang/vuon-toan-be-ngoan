/**
 * Topic 3: Toán Tư Duy & Logic (3 interactive games)
 * - think-odd-one: Find the Odd One Out (4 cards, clear preschool classification rule)
 * - think-sort-baskets: Sort 4 mixed items into 2 labeled baskets
 * - think-clue-detective: Multi-attribute 2-clue detective & shadow matching
 */

import { sound } from '../audio.js';
import { renderIconSvg, renderShapeSvg, SHAPE_COLORS } from '../svg-art.js';
import { shuffle } from './engine.js';

export function buildThinkingRounds(gameId) {
  if (gameId === 'think-odd-one') return buildOddOneOut();
  if (gameId === 'think-sort-baskets') return buildSortBaskets();
  return buildClueDetective();
}

/** Game 3.1: Tìm Bạn Khác Biệt */
function buildOddOneOut() {
  const bank = shuffle([
    {
      prompt: 'Trong 4 hình sau, hình nào KHÁC NHÓM với 3 hình còn lại?',
      hint: 'Có 3 loại trái cây ăn được và 1 phương tiện giao thông đấy!',
      explain: 'Ô tô là phương tiện giao thông, còn 3 hình kia đều là trái cây!',
      items: [
        { label: 'Quả táo', svg: renderIconSvg('apple', 68), odd: false },
        { label: 'Quả dâu', svg: renderIconSvg('strawberry', 68), odd: false },
        { label: 'Quả chuối', svg: renderIconSvg('banana', 68), odd: false },
        { label: 'Xe ô tô', svg: renderIconSvg('car', 68), odd: true },
      ],
    },
    {
      prompt: 'Bé tinh mắt tìm xem hình nào có MÀU SẮC khác với 3 hình còn lại?',
      hint: 'Có 3 hình cùng màu đỏ và 1 hình có màu khác!',
      explain: 'Hình tròn xanh dương khác màu với 3 hình màu đỏ!',
      items: [
        { label: 'Tròn đỏ', svg: renderShapeSvg('circle', 'red', 68), odd: false },
        { label: 'Vuông đỏ', svg: renderShapeSvg('square', 'red', 68), odd: false },
        { label: 'Tam giác đỏ', svg: renderShapeSvg('triangle', 'red', 68), odd: false },
        { label: 'Tròn xanh', svg: renderShapeSvg('circle', 'blue', 68), odd: true },
      ],
    },
    {
      prompt: 'Hình nào có HÌNH DẠNG khác với 3 hình còn lại?',
      hint: 'Có 3 hình vuông và 1 hình có 3 cạnh nhọn!',
      explain: 'Hình tam giác khác với 3 hình vuông!',
      items: [
        { label: 'Vuông vàng', svg: renderShapeSvg('square', 'yellow', 68), odd: false },
        { label: 'Vuông xanh', svg: renderShapeSvg('square', 'green', 68), odd: false },
        { label: 'Vuông tím', svg: renderShapeSvg('square', 'purple', 68), odd: false },
        { label: 'Tam giác cam', svg: renderShapeSvg('triangle', 'orange', 68), odd: true },
      ],
    },
    {
      prompt: 'Bạn nào sống DƯỚI NƯỚC, khác với 3 bạn biết bay trên bầu trời?',
      hint: 'Ong, bướm và cú mèo đều có cánh bay được đó bé!',
      explain: 'Chú cá vàng bơi dưới nước, còn 3 bạn kia đều biết bay!',
      items: [
        { label: 'Bạn bướm', svg: renderIconSvg('butterfly', 68), odd: false },
        { label: 'Bạn ong', svg: renderIconSvg('bee', 68), odd: false },
        { label: 'Bạn cú mèo', svg: renderIconSvg('owl', 68), odd: false },
        { label: 'Chú cá vàng', svg: renderIconSvg('fish', 68), odd: true },
      ],
    },
    {
      prompt: 'Trong 4 đồ vật sau, món nào KHÔNG PHẢI đồ ăn ngọt?',
      hint: 'Có 3 món bánh kẹo và hoa quả ăn được, 1 món là đồ chơi bay lên trời!',
      explain: 'Bóng bay là đồ chơi, không ăn được như bánh, kẹo và táo!',
      items: [
        { label: 'Bánh ngọt', svg: renderIconSvg('cupcake', 68), odd: false },
        { label: 'Viên kẹo', svg: renderIconSvg('candy', 68), odd: false },
        { label: 'Quả cam', svg: renderIconSvg('orange', 68), odd: false },
        { label: 'Bóng bay', svg: renderIconSvg('balloon', 68), odd: true },
      ],
    },
    {
      prompt: 'Bạn nào KHÔNG PHẢI động vật bốn chân/thú nhỏ trong rừng?',
      hint: 'Gấu, Thỏ và Cáo là các bạn động vật, còn 1 hình là phương tiện chạy trên đường ray!',
      explain: 'Đoàn tàu là phương tiện giao thông, không phải bạn động vật!',
      items: [
        { label: 'Gấu Nâu', svg: renderIconSvg('bear', 68), odd: false },
        { label: 'Thỏ Ngọc', svg: renderIconSvg('bunny', 68), odd: false },
        { label: 'Cáo Nhỏ', svg: renderIconSvg('fox', 68), odd: false },
        { label: 'Đoàn tàu', svg: renderIconSvg('train', 68), odd: true },
      ],
    },
  ]).slice(0, 5);

  return bank.map((q) => {
    const cards = shuffle(q.items);
    return {
      prompt: q.prompt,
      speakText: q.prompt,
      hint: q.hint,
      render(stage, api) {
        stage.innerHTML = `
          <div class="choice-grid choice-grid-4">
            ${cards
              .map(
                (c, i) => `
              <button type="button" class="choice-card" data-idx="${i}" style="min-height:142px;">
                ${c.svg}
                <span class="choice-sub">${c.label}</span>
              </button>`
              )
              .join('')}
          </div>
        `;
        stage.querySelectorAll('.choice-card').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (api.isLocked()) return;
            const c = cards[Number(btn.dataset.idx)];
            if (c.odd) {
              btn.classList.add('is-correct');
              api.markCorrect(`Đúng rồi! ${q.explain}`);
            } else {
              btn.classList.add('is-wrong');
              setTimeout(() => btn.classList.remove('is-wrong'), 450);
              api.markWrong(`"${c.label}" cùng nhóm với 2 bạn khác đấy, bé tìm bạn khác biệt nhé!`);
            }
          });
        });
      },
    };
  });
}

/** Game 3.2: Phân Loại Về Đúng Giỏ */
function buildSortBaskets() {
  const levels = shuffle([
    {
      prompt: 'Bé hãy xếp các hình về đúng giỏ: HÌNH TRÒN và HÌNH VUÔNG!',
      hint: 'Hình tròn lăn được không có góc nhọn, hình vuông có 4 góc vuông vắn!',
      left: { id: 'circle', label: '🔵 Giỏ Hình Tròn', icon: renderShapeSvg('circle', 'blue', 34) },
      right: { id: 'square', label: '🟧 Giỏ Hình Vuông', icon: renderShapeSvg('square', 'orange', 34) },
      items: [
        { name: 'Tròn đỏ', group: 'circle', svg: renderShapeSvg('circle', 'red', 54) },
        { name: 'Vuông xanh', group: 'square', svg: renderShapeSvg('square', 'green', 54) },
        { name: 'Tròn vàng', group: 'circle', svg: renderShapeSvg('circle', 'yellow', 54) },
        { name: 'Vuông tím', group: 'square', svg: renderShapeSvg('square', 'purple', 54) },
      ],
    },
    {
      prompt: 'Phân loại theo màu sắc: MÀU ĐỎ và MÀU XANH DƯƠNG nhé!',
      hint: 'Nhìn màu của từng hình rồi bấm vào giỏ có cùng màu nha bé!',
      left: { id: 'red', label: '❤️ Giỏ Màu Đỏ', icon: renderShapeSvg('heart', 'red', 34) },
      right: { id: 'blue', label: '💙 Giỏ Xanh Dương', icon: renderShapeSvg('star', 'blue', 34) },
      items: [
        { name: 'Sao đỏ', group: 'red', svg: renderShapeSvg('star', 'red', 54) },
        { name: 'Tròn xanh', group: 'blue', svg: renderShapeSvg('circle', 'blue', 54) },
        { name: 'Tim đỏ', group: 'red', svg: renderShapeSvg('heart', 'red', 54) },
        { name: 'Vuông xanh', group: 'blue', svg: renderShapeSvg('square', 'blue', 54) },
      ],
    },
    {
      prompt: 'Bé hãy đưa các bạn về đúng nhà: ĐỘNG VẬT và TRÁI CÂY nhé!',
      hint: 'Con vật biết chạy nhảy, còn trái cây thì dùng để ăn ngon miệng!',
      left: { id: 'animal', label: '🐾 Nhà Động Vật', icon: renderIconSvg('bear', 36) },
      right: { id: 'fruit', label: '🍎 Giỏ Trái Cây', icon: renderIconSvg('apple', 36) },
      items: [
        { name: 'Thỏ Ngọc', group: 'animal', svg: renderIconSvg('bunny', 54) },
        { name: 'Quả dâu', group: 'fruit', svg: renderIconSvg('strawberry', 54) },
        { name: 'Mèo Cam', group: 'animal', svg: renderIconSvg('cat', 54) },
        { name: 'Quả cam', group: 'fruit', svg: renderIconSvg('orange', 54) },
      ],
    },
    {
      prompt: 'Phân loại theo hình dạng: NGÔI SAO và TRÁI TIM nhé!',
      hint: 'Ngôi sao có 5 cánh nhọn tỏa sáng, trái tim có 2 đường cong mềm mại!',
      left: { id: 'star', label: '⭐ Giỏ Ngôi Sao', icon: renderShapeSvg('star', 'yellow', 34) },
      right: { id: 'heart', label: '💖 Giỏ Trái Tim', icon: renderShapeSvg('heart', 'red', 34) },
      items: [
        { name: 'Sao vàng', group: 'star', svg: renderShapeSvg('star', 'yellow', 54) },
        { name: 'Tim tím', group: 'heart', svg: renderShapeSvg('heart', 'purple', 54) },
        { name: 'Sao xanh', group: 'star', svg: renderShapeSvg('star', 'blue', 54) },
        { name: 'Tim đỏ', group: 'heart', svg: renderShapeSvg('heart', 'red', 54) },
      ],
    },
    {
      prompt: 'Phân loại đồ dùng: PHƯƠNG TIỆN đi lại và ĐỒ ĂN ngon!',
      hint: 'Ô tô, tàu hỏa, tên lửa dùng để di chuyển; bánh, kẹo để ăn nhé!',
      left: { id: 'vehicle', label: '🚗 Phương Tiện', icon: renderIconSvg('car', 36) },
      right: { id: 'food', label: '🧁 Đồ Ăn Ngon', icon: renderIconSvg('cupcake', 36) },
      items: [
        { name: 'Xe hơi', group: 'vehicle', svg: renderIconSvg('car', 54) },
        { name: 'Bánh ngọt', group: 'food', svg: renderIconSvg('cupcake', 54) },
        { name: 'Đoàn tàu', group: 'vehicle', svg: renderIconSvg('train', 54) },
        { name: 'Viên kẹo', group: 'food', svg: renderIconSvg('candy', 54) },
      ],
    },
  ]);

  return levels.map((lvl) => {
    const queue = shuffle(lvl.items);
    return {
      prompt: lvl.prompt,
      speakText: lvl.prompt,
      hint: lvl.hint,
      render(stage, api) {
        let index = 0;
        const leftBag = [];
        const rightBag = [];

        const repaint = () => {
          const current = queue[index];
          stage.innerHTML = `
            <div class="sort-queue">
              ${
                current
                  ? `<div class="sort-item-card anim-pop">
                      ${current.svg}
                      <span>${current.name}</span>
                    </div>`
                  : `<div class="pill pill-mint" style="font-size:1.1rem;padding:10px 20px;">🎉 Xếp xong hết rồi!</div>`
              }
            </div>
            <div style="text-align:center;font-weight:800;color:var(--ink-500);margin-bottom:14px;">
              ${current ? `👆 Bấm vào giỏ phù hợp để bỏ "${current.name}" vào nhé! (Còn ${queue.length - index} món)` : ''}
            </div>
            <div class="two-baskets" style="grid-template-columns:1fr 1fr;">
              <button type="button" class="basket-box clickable" data-bag="${lvl.left.id}" style="background:#F5FAFF;border-color:#9BD0FF;">
                <div class="basket-label" style="display:flex;align-items:center;gap:8px;">${lvl.left.icon} ${lvl.left.label}</div>
                <div class="basket-items">${leftBag.map((it) => it.svg).join('')}</div>
              </button>
              <button type="button" class="basket-box clickable" data-bag="${lvl.right.id}" style="background:#FFF8EC;border-color:#FFD27A;">
                <div class="basket-label" style="display:flex;align-items:center;gap:8px;">${lvl.right.icon} ${lvl.right.label}</div>
                <div class="basket-items">${rightBag.map((it) => it.svg).join('')}</div>
              </button>
            </div>
          `;

          stage.querySelectorAll('[data-bag]').forEach((btn) => {
            btn.addEventListener('click', () => {
              if (api.isLocked() || !current) return;
              const chosen = btn.dataset.bag;
              if (chosen === current.group) {
                sound.playCount(index + 1);
                if (chosen === lvl.left.id) leftBag.push(current);
                else rightBag.push(current);
                index += 1;
                repaint();
                if (index >= queue.length) {
                  api.markCorrect('Xuất sắc! Bé phân loại tất cả về đúng giỏ rồi!');
                }
              } else {
                btn.classList.add('anim-wiggle');
                setTimeout(() => btn.classList.remove('anim-wiggle'), 450);
                api.markWrong(`"${current.name}" không thuộc giỏ này đâu, bé thử giỏ bên kia nhé!`);
              }
            });
          });
        };

        repaint();
      },
    };
  });
}

/** Game 3.3: Thám Tử Suy Luận 2 Dấu Hiệu (2 Attributes & Shadow Match) */
function buildClueDetective() {
  const shapes = [
    { key: 'circle', name: 'HÌNH TRÒN' },
    { key: 'square', name: 'HÌNH VUÔNG' },
    { key: 'triangle', name: 'HÌNH TAM GIÁC' },
    { key: 'star', name: 'NGÔI SAO' },
    { key: 'heart', name: 'TRÁI TIM' },
  ];
  const colorKeys = ['red', 'blue', 'yellow', 'green', 'purple'];

  const rounds = [];
  // 3 two-attribute logic puzzles + 2 shadow matching puzzles
  const pickedShapes = shuffle(shapes);
  const pickedColors = shuffle(colorKeys);

  for (let i = 0; i < 3; i++) {
    const targetShape = pickedShapes[i];
    const altShape = pickedShapes[(i + 1) % pickedShapes.length];
    const targetColor = pickedColors[i];
    const altColor = pickedColors[(i + 1) % pickedColors.length];
    const colorVN = SHAPE_COLORS[targetColor].name.toUpperCase();

    const options = shuffle([
      { shape: targetShape.key, color: targetColor, ok: true },
      { shape: targetShape.key, color: altColor, ok: false },
      { shape: altShape.key, color: targetColor, ok: false },
      { shape: altShape.key, color: altColor, ok: false },
    ]);

    rounds.push({
      prompt: `Thám tử nhí tìm giúp: ${targetShape.name} và có màu ${colorVN}!`,
      speakText: `Bé hãy tìm hình thỏa mãn cả 2 dấu hiệu: vừa là ${targetShape.name}, vừa có màu ${colorVN}!`,
      hint: `Kiểm tra 2 điều: đúng hình ${targetShape.name.toLowerCase()} VÀ đúng màu ${SHAPE_COLORS[targetColor].name} nhé!`,
      render(stage, api) {
        stage.innerHTML = `
          <div style="display:flex;justify-content:center;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
            <div class="pill pill-sky">🔎 Dấu hiệu 1: ${targetShape.name}</div>
            <div class="pill pill-pink">🎨 Dấu hiệu 2: MÀU ${colorVN}</div>
          </div>
          <div class="choice-grid choice-grid-4">
            ${options
              .map(
                (o, idx) => `
              <button type="button" class="choice-card" data-idx="${idx}" style="min-height:130px;">
                ${renderShapeSvg(o.shape, o.color, 74, { cute: true })}
              </button>`
              )
              .join('')}
          </div>
        `;
        stage.querySelectorAll('.choice-card').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (api.isLocked()) return;
            const o = options[Number(btn.dataset.idx)];
            if (o.ok) {
              btn.classList.add('is-correct');
              api.markCorrect(`Siêu thám tử! Đúng là ${targetShape.name.toLowerCase()} màu ${SHAPE_COLORS[targetColor].name}!`);
            } else {
              btn.classList.add('is-wrong');
              setTimeout(() => btn.classList.remove('is-wrong'), 450);
              api.markWrong(`Hình này mới đúng 1 dấu hiệu hoặc chưa đúng cả 2, bé kiểm tra lại nhé!`);
            }
          });
        });
      },
    });
  }

  // 2 Shadow matching rounds
  const shadowTargets = shuffle(shapes).slice(0, 2);
  shadowTargets.forEach((tShape, idx) => {
    const distractors = shuffle(shapes.filter((s) => s.key !== tShape.key)).slice(0, 3);
    const opts = shuffle([
      { ...tShape, ok: true },
      ...distractors.map((d) => ({ ...d, ok: false })),
    ]);
    const color = pickedColors[(idx + 2) % pickedColors.length];

    rounds.push({
      prompt: 'Bé hãy tìm chiếc BÓNG ĐEN khớp với hình bên trên nhé!',
      speakText: 'Quan sát đường viền của hình bên trên rồi chọn chiếc bóng đen giống hệt nhé!',
      hint: `Hình mẫu là ${tShape.name.toLowerCase()}, chiếc bóng cũng có hình dáng giống hệt như vậy!`,
      render(stage, api) {
        stage.innerHTML = `
          <div style="display:flex;justify-content:center;margin-bottom:18px;">
            <div style="background:#FFF9E6;border:3px solid #FAD564;border-radius:26px;padding:18px 34px;display:flex;flex-direction:column;align-items:center;gap:6px;">
              ${renderShapeSvg(tShape.key, color, 86, { cute: true })}
              <span style="font-weight:800;color:#8A5400;">Hình mẫu</span>
            </div>
          </div>
          <div class="choice-grid choice-grid-4">
            ${opts
              .map(
                (o, i) => `
              <button type="button" class="choice-card" data-idx="${i}" style="min-height:126px;">
                ${renderShapeSvg(o.key, 'red', 72, { silhouette: true })}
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
              api.markCorrect('Mắt bé tinh quá! Ghép đúng chiếc bóng rồi!');
            } else {
              btn.classList.add('is-wrong');
              setTimeout(() => btn.classList.remove('is-wrong'), 450);
              api.markWrong('Đường viền của bóng này chưa khớp với hình mẫu, bé thử bóng khác nhé!');
            }
          });
        });
      },
    });
  });

  return shuffle(rounds);
}
