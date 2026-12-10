/**
 * Topic 5: Thời Gian & Sinh Hoạt (3 interactive games)
 * - time-day-parts: Sáng, Trưa, Chiều, Tối
 * - time-sequence: 3-step chronological story sequencing (Trước - Giữa - Sau)
 * - time-clock-week: Exact-hour analog clock (1h-12h) & Hôm qua / Hôm nay / Ngày mai
 */

import { sound } from '../audio.js';
import { renderTimeScene, renderAnalogClock } from '../svg-art.js';
import { shuffle, buildNumberChoices } from './engine.js';

export function buildTimeRounds(gameId) {
  if (gameId === 'time-day-parts') return buildDayParts();
  if (gameId === 'time-sequence') return buildTimeSequence();
  return buildClockAndWeek();
}

/** Game 5.1: Một Ngày Của Bé (Sáng – Trưa – Chiều – Tối) */
function buildDayParts() {
  const parts = [
    { id: 'morning', label: 'Buổi Sáng', scene: 'morning' },
    { id: 'noon', label: 'Buổi Trưa', scene: 'noon' },
    { id: 'afternoon', label: 'Buổi Chiều', scene: 'afternoon' },
    { id: 'night', label: 'Buổi Tối', scene: 'night' },
  ];

  const questions = shuffle([
    {
      prompt: 'Ông mặt trời thức dậy, gà trống gáy vang, bé đánh răng đi học — đó là buổi nào?',
      answer: 'morning',
      hint: 'Mặt trời mới mọc và bé chuẩn bị đi học là Buổi Sáng đó!',
    },
    {
      prompt: 'Mặt trời lên cao giữa bầu trời, bé ăn cơm và ngủ trưa ở lớp — đó là buổi nào?',
      answer: 'noon',
      hint: 'Lúc mặt trời đứng bóng và bé ngủ trưa là Buổi Trưa!',
    },
    {
      prompt: 'Mặt trời ngả màu cam hoàng hôn, bố mẹ đón bé tan học về nhà — đó là buổi nào?',
      answer: 'afternoon',
      hint: 'Hoàng hôn màu cam khi tan học là Buổi Chiều bé ơi!',
    },
    {
      prompt: 'Bầu trời tối có chị Hằng Nga và nhiều ngôi sao lấp lánh, bé lên giường đi ngủ — là buổi nào?',
      answer: 'night',
      hint: 'Trăng và sao xuất hiện khi bé đi ngủ là Buổi Tối!',
    },
    {
      prompt: 'Sau khi ngủ một giấc thật ngon cả đêm, bé thức dậy đón bình minh — bắt đầu buổi nào?',
      answer: 'morning',
      hint: 'Bình minh sau giấc ngủ đêm là Buổi Sáng tinh mơ!',
    },
  ]);

  return questions.map((q) => {
    const opts = shuffle(parts);
    return {
      prompt: q.prompt,
      speakText: q.prompt,
      hint: q.hint,
      render(stage, api) {
        stage.innerHTML = `
          <div class="choice-grid choice-grid-2">
            ${opts
              .map(
                (p) => `
              <button type="button" class="choice-card" data-val="${p.id}" style="padding:14px;">
                <div style="border-radius:14px;overflow:hidden;">${renderTimeScene(p.scene, 180, 118)}</div>
                <span style="margin-top:4px;font-size:1.25rem;">${p.label}</span>
              </button>`
              )
              .join('')}
          </div>
        `;

        stage.querySelectorAll('.choice-card').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (api.isLocked()) return;
            if (btn.dataset.val === q.answer) {
              btn.classList.add('is-correct');
              const hit = parts.find((x) => x.id === q.answer);
              api.markCorrect(`Chính xác! Đó chính là ${hit.label}!`);
            } else {
              btn.classList.add('is-wrong');
              setTimeout(() => btn.classList.remove('is-wrong'), 450);
              api.markWrong('Bé nhìn bầu trời và đọc lại gợi ý xem là buổi nào nhé!');
            }
          });
        });
      },
    };
  });
}

/** Game 5.2: Câu Chuyện Trước – Sau (3-Step Chronological Sequencing) */
function buildTimeSequence() {
  const stories = shuffle([
    {
      prompt: 'Bé hãy xếp câu chuyện CÂY HOA LỚN LÊN theo đúng thứ tự 1 → 2 → 3 nhé!',
      hint: 'Đầu tiên phải gieo hạt giống, sau đó nảy cây mầm, cuối cùng mới nở hoa rực rỡ!',
      steps: [
        { order: 1, scene: 'seed', label: 'Gieo hạt giống' },
        { order: 2, scene: 'sprout', label: 'Nảy cây mầm' },
        { order: 3, scene: 'bloom', label: 'Hoa nở rực rỡ' },
      ],
    },
    {
      prompt: 'Xếp câu chuyện CHÚ GÀ CON CHÀO ĐỜI theo đúng trình tự thời gian 1 → 2 → 3!',
      hint: 'Bắt đầu là quả trứng tròn, rồi trứng nứt vỏ, cuối cùng gà con chui ra!',
      steps: [
        { order: 1, scene: 'egg', label: 'Quả trứng tròn' },
        { order: 2, scene: 'crack', label: 'Trứng tách vỏ' },
        { order: 3, scene: 'chick', label: 'Gà con chào đời' },
      ],
    },
    {
      prompt: 'Xếp thứ tự LÀM BÁNH SINH NHẬT từ bước đầu tiên đến khi hoàn thành (1 → 2 → 3)!',
      hint: 'Nhào bột trước, cho vào lò nướng giữa, rồi mới có bánh kem thơm ngon!',
      steps: [
        { order: 1, scene: 'dough', label: 'Nhào bột bánh' },
        { order: 2, scene: 'bake', label: 'Nướng trong lò' },
        { order: 3, scene: 'cake', label: 'Bánh thơm ngon' },
      ],
    },
    {
      prompt: 'Xếp các buổi trong ngày theo đúng thứ tự từ SÁNG → TRƯA → TỐI (1 → 2 → 3)!',
      hint: 'Bắt đầu ngày mới là Buổi Sáng, đến Buổi Trưa nắng cao, rồi đến Buổi Tối có trăng sao!',
      steps: [
        { order: 1, scene: 'morning', label: 'Buổi Sáng' },
        { order: 2, scene: 'noon', label: 'Buổi Trưa' },
        { order: 3, scene: 'night', label: 'Buổi Tối' },
      ],
    },
    {
      prompt: 'Xếp thứ tự ánh nắng trong ngày từ TRƯA → CHIỀU → TỐI (1 → 2 → 3)!',
      hint: 'Mặt trời đứng bóng buổi Trưa, rồi ngả hoàng hôn buổi Chiều, cuối cùng tối trời có trăng sao!',
      steps: [
        { order: 1, scene: 'noon', label: 'Buổi Trưa' },
        { order: 2, scene: 'afternoon', label: 'Buổi Chiều' },
        { order: 3, scene: 'night', label: 'Buổi Tối' },
      ],
    },
  ]);

  return stories.map((story) => {
    const initialPool = shuffle(story.steps);
    return {
      prompt: story.prompt,
      speakText: story.prompt,
      hint: story.hint,
      render(stage, api) {
        const placed = [];
        let remaining = [...initialPool];
        const slotLabels = ['Bước 1 (Trước)', 'Bước 2 (Giữa)', 'Bước 3 (Sau)'];

        const repaint = () => {
          stage.innerHTML = `
            <div class="order-slots">
              ${slotLabels
                .map((lbl, idx) => {
                  const st = placed[idx];
                  return `
                    <div class="order-slot" style="${st ? 'border-color:var(--mint-500);background:#F2FFF8;' : ''}">
                      <div class="pill pill-sky" style="font-size:0.8rem;padding:4px 10px;">${lbl}</div>
                      <div style="margin-top:8px;">
                        ${st ? renderTimeScene(st.scene, 148, 96) : '<div style="height:96px;display:grid;place-items:center;color:var(--ink-400);font-weight:800;">Chọn tranh bên dưới</div>'}
                      </div>
                    </div>`;
                })
                .join('')}
            </div>

            <div class="choice-grid" style="grid-template-columns:repeat(${Math.max(1, remaining.length)}, 1fr);">
              ${remaining
                .map(
                  (st) => `
                <button type="button" class="choice-card" data-order="${st.order}" style="padding:12px;">
                  ${renderTimeScene(st.scene, 156, 102)}
                  <span class="choice-sub">${st.label}</span>
                </button>`
                )
                .join('')}
            </div>
          `;

          stage.querySelectorAll('[data-order]').forEach((btn) => {
            btn.addEventListener('click', () => {
              if (api.isLocked()) return;
              const ord = Number(btn.dataset.order);
              const expected = placed.length + 1;
              const picked = remaining.find((x) => x.order === ord);
              if (!picked) return;

              if (ord === expected) {
                sound.playCount(expected);
                placed.push(picked);
                remaining = remaining.filter((x) => x.order !== ord);
                repaint();
                if (remaining.length === 0) {
                  api.markCorrect('Xuất sắc! Bé kể lại trình tự thời gian trước – sau chuẩn quá!');
                }
              } else {
                btn.classList.add('is-wrong');
                setTimeout(() => btn.classList.remove('is-wrong'), 450);
                api.markWrong(`Bức tranh này chưa phải Bước ${expected} đâu, bé nghĩ xem điều gì xảy ra trước nhé!`);
              }
            });
          });
        };

        repaint();
      },
    };
  });
}

/** Game 5.3: Đồng Hồ & Lịch Tuần Vui */
function buildClockAndWeek() {
  const clockScenarios = shuffle([
    { hour: 7, activity: 'bé thức dậy đi học buổi sáng' },
    { hour: 12, activity: 'bé ăn cơm trưa ngon lành' },
    { hour: 3, activity: 'bé ăn bữa phụ buổi chiều' },
    { hour: 5, activity: 'bố mẹ đón bé tan trường' },
    { hour: 9, activity: 'bé đi ngủ buổi tối' },
    { hour: 8, activity: 'bé bắt đầu giờ học toán vui' },
  ]).slice(0, 3);

  const daysOfWeek = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];
  const weekScenarios = shuffle([
    {
      prompt: 'Hôm nay là THỨ BA. Vậy NGÀY MAI là thứ mấy bé ơi?',
      todayIdx: 1,
      answerIdx: 2,
      hint: 'Đếm tiếp sau Thứ Ba trên đoàn tàu các ngày trong tuần: Thứ Hai → Thứ Ba → ...',
    },
    {
      prompt: 'Hôm nay là THỨ NĂM. Vậy NGÀY MAI là thứ mấy?',
      todayIdx: 3,
      answerIdx: 4,
      hint: 'Ngay sau Thứ Năm là Thứ Sáu đó bé!',
    },
    {
      prompt: 'Hôm nay là THỨ TƯ. Vậy HÔM QUA là thứ mấy?',
      todayIdx: 2,
      answerIdx: 1,
      hint: 'Hôm qua đứng ngay trước Thứ Tư trên dãy ngày trong tuần!',
    },
    {
      prompt: 'Hôm nay là THỨ BẢY. Vậy NGÀY MAI (ngày nghỉ cuối tuần) là ngày nào?',
      todayIdx: 5,
      answerIdx: 6,
      hint: 'Sau Thứ Bảy là ngày Chủ Nhật cả nhà đi chơi!',
    },
  ]).slice(0, 2);

  const clockRounds = clockScenarios.map((sc) => {
    const choices = buildNumberChoices(sc.hour, 1, 12, 4);
    return {
      prompt: `Nhìn kim ngắn màu đỏ trên đồng hồ! Lúc ${sc.activity} là MẤY GIỜ đúng?`,
      speakText: `Đồng hồ đang chỉ mấy giờ đúng lúc ${sc.activity}? Bé nhìn kim ngắn màu đỏ nhé!`,
      hint: `Kim dài màu xanh chỉ số 12 là giờ đúng. Bé xem kim ngắn màu đỏ đang chỉ thẳng vào số mấy nhé!`,
      render(stage, api) {
        stage.innerHTML = `
          <div style="display:flex;flex-direction:column;align-items:center;gap:10px;margin-bottom:14px;">
            ${renderAnalogClock(sc.hour, 192)}
            <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
              <span class="pill pill-pink">🔴 Kim ngắn chỉ Giờ</span>
              <span class="pill pill-sky">🔵 Kim dài chỉ số 12 (Giờ đúng)</span>
            </div>
          </div>
          <div class="choice-grid choice-grid-4">
            ${choices
              .map(
                (h) => `
              <button type="button" class="choice-card" data-val="${h}">
                <span style="font-size:1.9rem;">${h}:00</span>
                <span class="choice-sub">${h} giờ đúng</span>
              </button>`
              )
              .join('')}
          </div>
        `;
        stage.querySelectorAll('.choice-card').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (api.isLocked()) return;
            const picked = Number(btn.dataset.val);
            if (picked === sc.hour) {
              btn.classList.add('is-correct');
              api.markCorrect(`Giỏi quá! Đồng hồ chỉ đúng ${sc.hour} giờ!`);
            } else {
              btn.classList.add('is-wrong');
              setTimeout(() => btn.classList.remove('is-wrong'), 450);
              api.markWrong('Bé nhìn kỹ đầu mũi kim ngắn màu đỏ chỉ vào số nào nhé!');
            }
          });
        });
      },
    };
  });

  const weekRounds = weekScenarios.map((ws) => {
    const answerDay = daysOfWeek[ws.answerIdx];
    const distractorIndices = shuffle([0, 1, 2, 3, 4, 5, 6].filter((i) => i !== ws.answerIdx && i !== ws.todayIdx)).slice(0, 3);
    const opts = shuffle([ws.answerIdx, ...distractorIndices]).map((i) => ({ idx: i, name: daysOfWeek[i] }));

    return {
      prompt: ws.prompt,
      speakText: ws.prompt,
      hint: ws.hint,
      render(stage, api) {
        stage.innerHTML = `
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-bottom:18px;background:#F3F8FF;padding:14px;border-radius:20px;border:2px solid #CDE2FA;">
            ${daysOfWeek
              .map((d, i) => {
                const isToday = i === ws.todayIdx;
                return `<div style="padding:8px 12px;border-radius:14px;font-weight:800;font-size:0.88rem;${
                  isToday
                    ? 'background:var(--sun-500);color:#4A2B00;box-shadow:0 4px 0 #D48600;transform:scale(1.06);'
                    : 'background:#FFF;color:var(--ink-700);border:1.5px solid var(--border-soft);'
                }">${isToday ? '⭐ Hôm nay: ' : ''}${d}</div>`;
              })
              .join('')}
          </div>
          <div class="choice-grid choice-grid-4">
            ${opts
              .map(
                (o) => `
              <button type="button" class="choice-card" data-val="${o.idx}">
                <span style="font-size:1.25rem;">📅 ${o.name}</span>
              </button>`
              )
              .join('')}
          </div>
        `;

        stage.querySelectorAll('.choice-card').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (api.isLocked()) return;
            const picked = Number(btn.dataset.val);
            if (picked === ws.answerIdx) {
              btn.classList.add('is-correct');
              api.markCorrect(`Chính xác! Đáp án là ${answerDay}!`);
            } else {
              btn.classList.add('is-wrong');
              setTimeout(() => btn.classList.remove('is-wrong'), 450);
              api.markWrong('Bé nhìn thanh các ngày trong tuần phía trên để tìm ngày liền kề nhé!');
            }
          });
        });
      },
    };
  });

  return shuffle([...clockRounds, ...weekRounds]);
}
